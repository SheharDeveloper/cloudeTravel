<?php

namespace Database\Seeders;

use App\Models\Country;
use App\Models\State;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use ZipArchive;

/**
 * Imports countries and their states from the Excel file in database/data/
 * (first .xlsx found):
 *   tab 1 "countries": id, code, name, continent, wikipedia_link, keywords
 *   tab 2 "regions":   id, code, local_code, name, continent, iso_country, wikipedia_link, keywords
 *
 * Countries are matched by code: the name is updated, missing ones are added.
 * States are matched by code (e.g. IN-HP): updated or added. Safe to run again.
 *
 *   php artisan migrate
 *   php artisan db:seed --class=StateSeeder
 */
class StateSeeder extends Seeder
{
    public function run(): void
    {
        $file = collect(glob(database_path('data/*.xlsx')))->first();
        if (! $file) {
            throw new RuntimeException('Put the Excel file in database/data/ (an .xlsx file).');
        }
        $this->command?->info('Reading ' . basename($file));

        [$countrySheet, $stateSheet] = $this->readSheets($file);

        DB::transaction(function () use ($countrySheet, $stateSheet) {
            // Countries: by code
            $added = $renamed = 0;
            foreach ($this->rows($countrySheet) as $row) {
                $code = strtoupper(trim((string) ($row['code'] ?? '')));
                $name = trim((string) ($row['name'] ?? ''));
                if ($code === '' || $name === '') {
                    continue;
                }
                $country = Country::where('countryCode', $code)->first();
                if (! $country) {
                    Country::create(['countryCode' => $code, 'countryName' => $name]);
                    $added++;
                } elseif ($country->countryName !== $name) {
                    $country->update(['countryName' => $name]);
                    $renamed++;
                }
            }
            $this->command?->info("Countries: {$added} added, {$renamed} renamed.");

            // States: by code, under their country
            $countryIds = Country::pluck('id', 'countryCode');
            $states = $skipped = 0;
            foreach ($this->rows($stateSheet) as $row) {
                $code = strtoupper(trim((string) ($row['code'] ?? '')));
                $iso = strtoupper(trim((string) ($row['iso_country'] ?? '')));
                $name = trim((string) ($row['name'] ?? ''));
                $countryId = $countryIds[$iso] ?? null;
                if ($code === '' || $name === '' || ! $countryId) {
                    $skipped++;
                    continue;
                }
                // The part after "IN-" (kept as text: "02", not 2)
                $local = str_starts_with($code, $iso . '-') ? substr($code, strlen($iso) + 1) : (string) ($row['local_code'] ?? '');

                State::updateOrCreate(['code' => $code], [
                    'country_id' => $countryId,
                    'country_code' => $iso,
                    'local_code' => $local !== '' ? $local : null,
                    'name' => $name,
                ]);
                $states++;
            }
            $this->command?->info("States: {$states} imported" . ($skipped ? ", {$skipped} skipped (no code, name or country)" : '') . '.');
        });
    }

    /** Each data row as [header => value] */
    private function rows(array $sheet): \Generator
    {
        $header = array_map(fn ($h) => strtolower(trim((string) $h)), array_shift($sheet) ?? []);
        foreach ($sheet as $cells) {
            $row = [];
            foreach ($header as $i => $key) {
                $row[$key] = $cells[$i] ?? null;
            }
            yield $row;
        }
    }

    /**
     * The workbook's first two sheets, each as rows of cell values. A small
     * .xlsx reader (zip + XML), so no spreadsheet library is needed.
     */
    private function readSheets(string $file): array
    {
        $zip = new ZipArchive();
        if ($zip->open($file) !== true) {
            throw new RuntimeException("Can't open {$file}.");
        }

        // Shared strings (most text cells point here)
        $strings = [];
        if (($xml = $zip->getFromName('xl/sharedStrings.xml')) !== false) {
            foreach (simplexml_load_string($xml)->si as $si) {
                $strings[] = isset($si->t) ? (string) $si->t : implode('', array_map('strval', $si->xpath('.//*[local-name()="t"]')));
            }
        }

        // The sheets in tab order → their files
        $workbook = simplexml_load_string($zip->getFromName('xl/workbook.xml'));
        $rels = simplexml_load_string($zip->getFromName('xl/_rels/workbook.xml.rels'));
        $targets = [];
        foreach ($rels->Relationship as $rel) {
            $targets[(string) $rel['Id']] = ltrim(str_replace('/xl/', '', (string) $rel['Target']), '/');
        }
        $sheets = [];
        foreach ($workbook->sheets->sheet as $sheet) {
            $rid = (string) $sheet->attributes('r', true)->id;
            $sheets[] = 'xl/' . $targets[$rid];
        }
        if (count($sheets) < 2) {
            throw new RuntimeException('The Excel file needs two tabs: countries, then states.');
        }

        $read = function (string $path) use ($zip, $strings): array {
            $rows = [];
            foreach (simplexml_load_string($zip->getFromName($path))->sheetData->row as $row) {
                $cells = [];
                foreach ($row->c as $c) {
                    // Column from the reference (A1 → 0, B1 → 1…): empty cells are skipped in the file
                    $letters = preg_replace('/\d+/', '', (string) $c['r']);
                    $col = 0;
                    foreach (str_split($letters) as $ch) {
                        $col = $col * 26 + (ord($ch) - 64);
                    }
                    $type = (string) $c['t'];
                    $value = match ($type) {
                        's' => $strings[(int) $c->v] ?? '',
                        'inlineStr' => (string) $c->is->t,
                        default => (string) $c->v,
                    };
                    $cells[$col - 1] = $value;
                }
                $rows[] = $cells;
            }

            return $rows;
        };

        $result = [$read($sheets[0]), $read($sheets[1])];
        $zip->close();

        return $result;
    }
}

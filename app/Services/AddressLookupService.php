<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

/**
 * UK addresses for a postcode (Ideal Postcodes). Each address comes back
 * ready for the address forms: lines, town, county, country and postcode.
 * The API URL and key are in .env (IDEAL_POSTCODES_URL, IDEAL_POSTCODES_KEY).
 */
class AddressLookupService
{
    /** "ub24db" / "UB2 4DB" → "UB2 4DB" (null when it can't be a UK postcode) */
    public function normalise(string $postcode): ?string
    {
        $pc = strtoupper(preg_replace('/\s+/', '', $postcode));
        if (! preg_match('/^[A-Z]{1,2}[0-9][A-Z0-9]?[0-9][A-Z]{2}$/', $pc)) {
            return null;
        }

        return substr($pc, 0, -3) . ' ' . substr($pc, -3);
    }

    /**
     * @return array<int, array{id: string, label: string, lines: string[], address: string, organisation: string, street: string,
     *                          town: string, county: string, country: string, postcode: string}>
     *
     * @throws RuntimeException when the lookup service can't be reached or refuses the request
     */
    public function lookup(string $postcode): array
    {
        $pc = $this->normalise($postcode);
        if (! $pc) {
            return [];
        }

        $config = config('address.ideal_postcodes');
        if (empty($config['key'])) {
            throw new RuntimeException('Address lookup is not set up (IDEAL_POSTCODES_KEY is missing).');
        }

        return Cache::remember('address-lookup:' . str_replace(' ', '', $pc), now()->addMinutes($config['cache_minutes']), function () use ($pc, $config) {
            $response = Http::timeout($config['timeout'])->acceptJson()
                ->get(rtrim($config['url'], '/') . '/postcodes/' . rawurlencode(str_replace(' ', '', $pc)), ['api_key' => $config['key']]);

            // 404: the postcode doesn't exist
            if ($response->status() === 404) {
                return [];
            }
            if (! $response->successful()) {
                Log::warning('Address lookup failed', ['postcode' => $pc, 'status' => $response->status(), 'code' => $response->json('code')]);
                throw new RuntimeException($response->status() === 402
                    ? 'Address lookup is unavailable (lookup balance used up).'
                    : 'Address lookup is unavailable right now. Please type the address.');
            }

            return collect($response->json('result') ?? [])->map(fn (array $a) => $this->format($a))->values()->all();
        });
    }

    /** One API address as the forms use it */
    private function format(array $a): array
    {
        $lines = array_values(array_filter([trim($a['line_1'] ?? ''), trim($a['line_2'] ?? ''), trim($a['line_3'] ?? '')]));
        $town = trim($a['post_town'] ?? '');
        $county = trim($a['county'] ?? '') ?: trim($a['traditional_county'] ?? '');
        $postcode = trim($a['postcode'] ?? '');

        return [
            'id' => (string) ($a['id'] ?? ($a['udprn'] ?? md5(json_encode($a)))),
            'label' => implode(', ', array_filter([...$lines, $town])),
            'lines' => $lines,
            'address' => implode("\n", $lines),
            'organisation' => trim($a['organisation_name'] ?? ''),
            // the street on its own (staff / agency forms keep it apart)
            'street' => trim(implode(' ', array_filter([trim($a['dependant_thoroughfare'] ?? ''), trim($a['thoroughfare'] ?? '')]))),
            'town' => $town,
            'county' => $county,
            // The UK country (England, Scotland…) is kept apart from the postal country
            'region' => trim($a['country'] ?? ''),
            'country' => 'United Kingdom',
            'postcode' => $postcode,
        ];
    }
}

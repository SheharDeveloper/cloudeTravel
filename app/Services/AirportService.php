<?php

namespace App\Services;

use Illuminate\Http\Client\Pool;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * Airports from freeairportdb.com (free, no key).
 *
 * Every airport with an IATA code is kept in database/data/airports.json, so
 * searches don't wait for the API. `php artisan airports:refresh` downloads the
 * list again. Without that file the API is asked directly, as described below.
 *
 * The API can filter by country and type, not by state, and returns at most
 * 100 rows a call. So a country's large + medium airports (the ones with
 * scheduled flights) are fetched page by page, cached for a week, and
 * filtered here by state: each airport's region_code ("IN-HP") is the
 * code in our states table.
 */
class AirportService
{
    private const API = 'https://api.freeairportdb.com/v1/airports';
    private const TYPES = ['large_airport', 'medium_airport'];
    private const PAGE = 100;
    private const CACHE_DAYS = 7;

    private ?array $stored = null;

    private function file(): string
    {
        return database_path('data/airports.json');
    }

    /** The saved airports ([] when the file is missing or unreadable) */
    private function stored(): array
    {
        return $this->stored ??= is_file($this->file())
            ? (json_decode((string) file_get_contents($this->file()), true) ?: [])
            : [];
    }

    /**
     * Downloads every airport with an IATA code into the file and returns how
     * many there are. Throws, leaving the old file as it is, if a page fails.
     */
    public function refresh(): int
    {
        $airports = [];
        foreach ([...self::TYPES, 'small_airport'] as $type) {
            $offset = 0;
            do {
                $offsets = range($offset, $offset + 4 * self::PAGE, self::PAGE);
                $pages = Http::pool(fn (Pool $pool) => array_map(
                    fn ($o) => $pool->timeout(20)->retry(3, 1000, throw: false)->acceptJson()
                        ->get(self::API, ['type' => $type, 'limit' => self::PAGE, 'offset' => $o]),
                    $offsets
                ));
                $found = 0;
                $total = 0;
                foreach ($pages as $page) {
                    if ($page instanceof \Throwable || ! $page->successful()) {
                        throw new \RuntimeException("The airport API failed for {$type} near row {$offset}.");
                    }
                    $total = (int) $page->json('total');
                    foreach ($page->json('data') ?? [] as $row) {
                        if ($a = $this->normalise($row)) {
                            $airports[$a['iata']] ??= $a;
                            $found++;
                        }
                    }
                }
                $offset += 5 * self::PAGE;
                // The API lists the airports without a code last
            } while ($found > 0 && $offset < $total);
        }

        if (! $airports) {
            throw new \RuntimeException('The airport API returned no airports.');
        }

        ksort($airports);
        $airports = array_map(fn ($a) => $a + ['search' => $this->plain("{$a['iata']} {$a['city']} {$a['name']} {$a['country_name']}")], array_values($airports));
        file_put_contents($this->file(), json_encode($airports, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR), LOCK_EX);
        $this->stored = null;

        return count($airports);
    }

    /** Lower case without accents: "Zürich" → "zurich" */
    private function plain(string $text): string
    {
        return mb_strtolower(Str::ascii($text));
    }

    /** Without the text that is only used for searching */
    private function output(array $airports): array
    {
        return array_map(function ($a) {
            unset($a['search']);

            return $a;
        }, array_values($airports));
    }

    /** A country's airports with an IATA code, largest first */
    public function forCountry(string $countryCode): array
    {
        $code = strtoupper(trim($countryCode));
        if (! preg_match('/^[A-Z]{2}$/', $code)) {
            return [];
        }

        if ($stored = $this->stored()) {
            return $this->sorted($this->output(array_filter(
                $stored,
                fn ($a) => $a['country_code'] === $code && in_array($a['type'], self::TYPES, true)
            )));
        }

        $airports = Cache::get("airports:country:{$code}");
        if (is_array($airports)) {
            return $airports;
        }

        $airports = [];
        $complete = true;
        foreach (self::TYPES as $type) {
            for ($offset = 0; $offset < 2000; $offset += self::PAGE) {
                $page = $this->call(['country' => $code, 'type' => $type, 'limit' => self::PAGE, 'offset' => $offset]);
                if ($page === null) {
                    $complete = false;
                    break 2;
                }
                foreach ($page['data'] ?? [] as $row) {
                    if ($a = $this->normalise($row)) {
                        $airports[] = $a;
                    }
                }
                if ($offset + self::PAGE >= (int) ($page['total'] ?? 0)) {
                    break;
                }
            }
        }

        $airports = $this->sorted($airports);
        // A failed call isn't cached for long, so it is tried again soon
        Cache::put("airports:country:{$code}", $airports, $complete ? now()->addDays(self::CACHE_DAYS) : now()->addMinutes(5));

        return $airports;
    }

    /**
     * The airports of a state ("IN-HP"). `fallback` tells whether the state has
     * none, so the country's are returned instead (the field stays choosable).
     */
    public function forState(string $countryCode, ?string $stateCode): array
    {
        $all = $this->forCountry($countryCode);
        $state = strtoupper(trim((string) $stateCode));
        if ($state === '') {
            return ['airports' => $all, 'fallback' => false];
        }

        $inState = array_values(array_filter($all, fn ($a) => $a['region_code'] === $state));

        return $inState
            ? ['airports' => $inState, 'fallback' => false]
            : ['airports' => $all, 'fallback' => true];
    }

    /** How many airports the flight search list shows */
    public const SEARCH_LIMIT = 10;

    /** The list shown before anything is typed: /v1/airports (large airports), 10 */
    public function defaults(): array
    {
        if ($stored = $this->stored()) {
            return $this->output(array_slice(array_filter($stored, fn ($a) => $a['type'] === 'large_airport'), 0, self::SEARCH_LIMIT));
        }

        return Cache::remember('airports:default10', now()->addDays(self::CACHE_DAYS), function () {
            $page = $this->call(['type' => 'large_airport', 'limit' => self::SEARCH_LIMIT]);

            return array_slice(array_values(array_filter(array_map(fn ($r) => $this->normalise($r), $page['data'] ?? []))), 0, self::SEARCH_LIMIT);
        });
    }

    /**
     * What the flight search list shows, at most 10:
     * - nothing typed: the default list (/v1/airports);
     * - three letters ("DEL"): that airport by code (/v1/airports/DEL); if no
     *   airport has that code ("lon"), a normal search;
     * - anything else: /v1/airports?q=…
     */
    public function search(string $query): array
    {
        $q = trim($query);
        if ($q === '') {
            return $this->defaults();
        }
        if (mb_strlen($q) < 2) {
            return [];
        }

        if ($stored = $this->stored()) {
            $byCode = array_filter($stored, fn ($a) => $a['iata'] === strtoupper($q));
            $plain = $this->plain($q);
            $found = $byCode ?: $this->ranked(array_filter($stored, fn ($a) => str_contains($a['search'], $plain)), $q);

            return $this->output(array_slice($found, 0, self::SEARCH_LIMIT));
        }

        if (preg_match('/^[A-Za-z]{3}$/', $q)) {
            $byCode = Cache::remember('airports:code:' . strtoupper($q), now()->addDays(self::CACHE_DAYS), fn () => $this->byCode($q) ?? false);
            if ($byCode) {
                return [$byCode];
            }
        }

        return Cache::remember('airports:q10:' . md5(mb_strtolower($q)), now()->addDay(), function () use ($q) {
            // 100 rows are ranked here and the best 10 kept (the API lists by code,
            // not by best match). Lower case: the API treats "DEL" as an exact
            // code, "del" also matches names.
            $page = $this->call(['q' => mb_strtolower($q), 'limit' => self::PAGE]);
            $found = array_values(array_filter(array_map(fn ($r) => $this->normalise($r), $page['data'] ?? [])));
            $found = $this->ranked($found, $q);

            return array_slice(array_values($found), 0, self::SEARCH_LIMIT);
        });
    }

    /** One airport by its IATA code (/airports/DEL), or null when there is none */
    public function byCode(string $code): ?array
    {
        $code = strtoupper(trim($code));
        if (! preg_match('/^[A-Z]{3}$/', $code)) {
            return null;
        }

        $row = $this->call([], '/' . $code, quiet404: true);

        return is_array($row['data'] ?? null) ? $this->normalise($row['data']) : null;
    }

    private function call(array $query, string $path = '', bool $quiet404 = false): ?array
    {
        try {
            $response = Http::timeout(15)->acceptJson()->get(self::API . $path, $query);
            if ($quiet404 && $response->status() === 404) {
                return null; // e.g. no airport has that code
            }
            if ($response->successful()) {
                return $response->json();
            }
            Log::warning('Airport API error', ['status' => $response->status(), 'query' => $query]);
        } catch (\Throwable $e) {
            Log::warning('Airport API unreachable', ['error' => $e->getMessage(), 'query' => $query]);
        }

        return null;
    }

    /** Only what the forms need; airports without an IATA code are left out */
    private function normalise(array $r): ?array
    {
        if (empty($r['iata'])) {
            return null;
        }

        return [
            'iata' => strtoupper((string) $r['iata']),
            'icao' => $r['icao'] ?? null,
            'name' => (string) ($r['name'] ?? ''),
            'city' => (string) ($r['municipality'] ?? ''),
            'region_code' => strtoupper((string) ($r['region_code'] ?? '')),
            'region_name' => (string) ($r['region_name'] ?? ''),
            'country_code' => strtoupper((string) ($r['country_code'] ?? '')),
            'country_name' => (string) ($r['country_name'] ?? ''),
            'type' => (string) ($r['type'] ?? ''),
        ];
    }

    /**
     * Best match first: the code itself, then a city starting with the text,
     * then a word in the city / airport name starting with it, then the rest;
     * bigger airports first within each.
     */
    private function ranked(array $airports, string $q): array
    {
        $q = $this->plain($q);
        $startsWord = fn (string $s) => (bool) preg_match('/(^|[\s\-\/(])' . preg_quote($q, '/') . '/', $s);
        $size = ['large_airport' => 0, 'medium_airport' => 1, 'small_airport' => 2];
        $score = function (array $a) use ($q, $startsWord, $size) {
            $city = $this->plain($a['city']);
            $match = match (true) {
                mb_strtolower($a['iata']) === $q => 0,
                str_starts_with($city, $q) => 1,
                $startsWord($city) || $startsWord($this->plain($a['name'])) => 2,
                default => 3,
            };

            return [$match, $size[$a['type']] ?? 3, $a['city'] === '' ? 1 : 0, $a['city'], $a['name']];
        };
        $airports = array_values($airports);
        $scores = array_map($score, $airports);
        array_multisort($scores, $airports);

        return $airports;
    }

    /** Large airports first, then by city */
    private function sorted(array $airports): array
    {
        usort($airports, fn ($a, $b) => [$a['type'] !== 'large_airport', $a['city'], $a['name']] <=> [$b['type'] !== 'large_airport', $b['city'], $b['name']]);

        return $airports;
    }
}

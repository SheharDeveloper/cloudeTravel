<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Airports from freeairportdb.com (free, no key).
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

    /** A country's airports with an IATA code, largest first */
    public function forCountry(string $countryCode): array
    {
        $code = strtoupper(trim($countryCode));
        if (! preg_match('/^[A-Z]{2}$/', $code)) {
            return [];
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

    /** Free text (city, airport name, IATA code): any airport worldwide */
    public function search(string $query): array
    {
        $q = trim($query);
        if (mb_strlen($q) < 2) {
            return [];
        }

        return Cache::remember('airports:q:' . md5(mb_strtolower($q)), now()->addDay(), function () use ($q) {
            $page = $this->call(['q' => $q, 'limit' => self::PAGE]);
            $found = array_filter(array_map(fn ($r) => $this->normalise($r), $page['data'] ?? []));

            // Only airports with scheduled flights
            return $this->sorted(array_values(array_filter($found, fn ($a) => in_array($a['type'], self::TYPES, true))));
        });
    }

    private function call(array $query): ?array
    {
        try {
            $response = Http::timeout(15)->acceptJson()->get(self::API, $query);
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

    /** Large airports first, then by city */
    private function sorted(array $airports): array
    {
        usort($airports, fn ($a, $b) => [$a['type'] !== 'large_airport', $a['city'], $a['name']] <=> [$b['type'] !== 'large_airport', $b['city'], $b['name']]);

        return $airports;
    }
}

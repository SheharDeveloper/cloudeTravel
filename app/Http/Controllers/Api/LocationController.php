<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Country;
use App\Models\State;
use App\Services\AirportService;
use Illuminate\Http\Request;

/**
 * Country → State → Airport, for the flight search (public, read-only).
 */
class LocationController extends Controller
{
    public function __construct(protected AirportService $airports) {}

    /** Every country, with its flag */
    public function countries()
    {
        return response()->json(
            Country::orderBy('countryName')->get(['uid', 'countryCode', 'countryName'])
                ->map(fn ($c) => ['uid' => $c->uid, 'countryCode' => $c->countryCode, 'countryName' => $c->countryName, 'flag_url' => $c->flag_url])
        );
    }

    /** A country's states ("IN" → Himachal Pradesh, Punjab…) */
    public function states(string $country)
    {
        return response()->json(
            State::where('country_code', strtoupper($country))
                ->where('name', '!=', '(unassigned)')
                ->orderBy('name')
                ->get(['code', 'name'])
        );
    }

    /** The airports of a state (or the country's when the state has none) */
    public function airports(Request $request)
    {
        $data = $request->validate([
            'country' => 'required|string|size:2',
            'state' => 'nullable|string|max:20',
        ]);

        return response()->json($this->airports->forState($data['country'], $data['state'] ?? null));
    }

    /** Any airport by city, name or IATA code (no text: the default list) */
    public function search(Request $request)
    {
        $q = (string) ($request->validate(['q' => 'nullable|string|max:100'])['q'] ?? '');

        return response()->json(['airports' => $this->airports->search($q)]);
    }
}

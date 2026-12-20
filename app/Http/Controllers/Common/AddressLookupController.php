<?php

namespace App\Http\Controllers\Common;

use App\Http\Controllers\Controller;
use App\Services\AddressLookupService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use RuntimeException;

/** "Find address": the UK addresses at a postcode, for the address forms */
class AddressLookupController extends Controller
{
    public function __construct(protected AddressLookupService $addresses) {}

    public function __invoke(Request $request): JsonResponse
    {
        $postcode = (string) $request->validate(['postcode' => 'required|string|max:12'])['postcode'];

        if (! $this->addresses->normalise($postcode)) {
            return response()->json(['message' => 'Enter a valid UK postcode, e.g. UB2 4DB.'], 422);
        }

        try {
            $list = $this->addresses->lookup($postcode);
        } catch (RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 503);
        }

        return response()->json([
            'postcode' => $this->addresses->normalise($postcode),
            'addresses' => $list,
            'message' => $list ? null : 'No addresses found for this postcode.',
        ]);
    }
}

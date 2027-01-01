<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Agency;
use App\Models\Booking;
use App\Services\BookingService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;

class BookingController extends Controller
{
    protected BookingService $bookingService;

    public function __construct(BookingService $bookingService)
    {
        $this->bookingService = $bookingService;
    }

    /**
     * Display a listing of the resource.
     */
    public function index(Request $request)
    {
        $perPage = $request->get('per_page', 15);
        $service = $request->get('service');
        $status = $request->get('status');

        if ($service && $status) {
            return $this->bookingService->getByServiceAndStatus($service, $status, $perPage);
        } elseif ($service) {
            return $this->bookingService->getByService($service, $perPage);
        } elseif ($status) {
            return $this->bookingService->getByStatus($status, $perPage);
        }

        return $this->bookingService->getAll($perPage);
    }

    /**
     * Show the form for creating a new resource.
     */
    public function create()
    {
        //
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'type' => 'required|string|in:flight,hotel,visa,package,transport',
            'first_name' => 'required|string|min:2',
            'email' => 'required|email',
            'country_code' => 'required|string',
            'phone' => 'required|string',
            'status' => 'required|string|in:pending,confirmed,cancelled,completed',
            'flight_data' => 'nullable|array',
            // Flight search: Country → State → Airport of each side (saved inside flight_data)
            'flight_data.fromCountry' => 'nullable|string|max:255',
            'flight_data.fromCountryCode' => 'nullable|string|max:10',
            'flight_data.fromState' => 'nullable|string|max:255',
            'flight_data.fromStateCode' => 'nullable|string|max:20',
            'flight_data.fromAirport' => 'nullable|string|max:255',
            'flight_data.fromAirportCode' => 'nullable|string|max:10',
            'flight_data.fromAirportCity' => 'nullable|string|max:255',
            'flight_data.toCountry' => 'nullable|string|max:255',
            'flight_data.toCountryCode' => 'nullable|string|max:10',
            'flight_data.toState' => 'nullable|string|max:255',
            'flight_data.toStateCode' => 'nullable|string|max:20',
            'flight_data.toAirport' => 'nullable|string|max:255',
            'flight_data.toAirportCode' => 'nullable|string|max:10',
            'flight_data.toAirportCity' => 'nullable|string|max:255',
            // Multi city: 2 to 6 flights, each with its airports and date
            'flight_data.tripType' => 'nullable|string|in:oneway,roundtrip,multicity',
            'flight_data.legs' => 'nullable|array|min:2|max:6|required_if:flight_data.tripType,multicity',
            'flight_data.legs.*.fromAirportCode' => 'required_with:flight_data.legs|string|max:10',
            'flight_data.legs.*.toAirportCode' => 'required_with:flight_data.legs|string|max:10',
            'flight_data.legs.*.departureDate' => 'required_with:flight_data.legs|date',
            'flight_data.legs.*.from' => 'nullable|string|max:500',
            'flight_data.legs.*.to' => 'nullable|string|max:500',
            'hotel_data' => 'nullable|array',
            'visa_data' => 'nullable|array',
            'package_data' => 'nullable|array',
            'airport_transport_data' => 'nullable|array',
            'visa_type_id' => 'nullable|integer',
            'special_offer_id' => 'nullable|integer',
        ]);

        // The nested rules above would keep only those keys: save the whole flight search (dates, passengers, class…)
        if ($request->has('flight_data')) {
            $validated['flight_data'] = $request->input('flight_data');
        }

        // The enquiry belongs to the agency whose website it was sent from
        $tenant = $request->attributes->get('tenant');
        $agency = $tenant ? Agency::where('tenant_id', $tenant->id)->first() : null;
        if ($agency) {
            $validated['owner_type'] = Agency::class;
            $validated['owner_id'] = $agency->id;
        }

        try {
            $booking = Booking::create($validated);

            return response()->json([
                'success' => true,
                'message' => 'Booking submitted successfully',
                'booking' => $booking,
            ], 201);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'Error creating booking: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Display the specified resource.
     */
    public function show(Booking $booking)
    {
        $this->authorizeViewer($booking);

        return response()->json([
            'success' => true,
            'booking' => $booking,
            // Quotes made from this enquiry (Create Quotation), newest first
            'travel_quotes' => $booking->travelQuotes()->latest()
                ->get(['id', 'uid', 'display_name', 'check_in_date', 'checkout_date', 'total_price', 'created_at']),
            // Travel quotes are an agency feature: only agency staff get "Create Quotation"
            'can_quote' => \Illuminate\Support\Facades\Auth::guard('agency')->check(),
        ]);
    }

    /**
     * Show the form for editing the specified resource.
     */
    public function edit(string $id)
    {
        //
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(Request $request, Booking $booking)
    {
        $this->authorizeViewer($booking);

        $validated = $request->validate([
            'notes' => 'nullable|string',
            'status' => 'nullable|string|in:pending,confirmed,completed,cancelled',
        ]);

        try {
            $booking->update($validated);

            return response()->json([
                'success' => true,
                'message' => 'Booking updated successfully',
                'booking' => $booking,
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'Error updating booking: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(string $id)
    {
        //
    }

    /** Agency staff may open only their own agency's enquiries (the superadmin: all) */
    private function authorizeViewer(Booking $booking): void
    {
        abort_unless(Booking::visibleToViewer()->whereKey($booking->id)->exists(), 404);
    }
}

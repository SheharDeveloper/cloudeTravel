<?php

namespace App\Services;

use App\Models\Booking;
use Illuminate\Pagination\LengthAwarePaginator;

class BookingService
{
    protected Booking $model;

    public function __construct(Booking $model)
    {
        $this->model = $model;
    }

    /**
     * Get all bookings with pagination
     */
    public function getAll(int $perPage = 15): LengthAwarePaginator
    {
        return $this->model->visibleToViewer()->latest()->paginate($perPage);
    }

    /**
     * Get bookings by service type
     */
    public function getByService(string $service, int $perPage = 15): LengthAwarePaginator
    {
        return $this->model->visibleToViewer()
            ->where('type', $service)
            ->latest()
            ->paginate($perPage);
    }

    /**
     * Get bookings by status
     */
    public function getByStatus(string $status, int $perPage = 15): LengthAwarePaginator
    {
        return $this->model->visibleToViewer()
            ->where('status', $status)
            ->latest()
            ->paginate($perPage);
    }

    /**
     * Get bookings by both service and status
     */
    public function getByServiceAndStatus(string $service, string $status, int $perPage = 15): LengthAwarePaginator
    {
        return $this->model->visibleToViewer()
            ->where('type', $service)
            ->where('status', $status)
            ->latest()
            ->paginate($perPage);
    }

    /**
     * Create a new booking
     */
    public function create(array $data): Booking
    {
        return $this->model->create($data);
    }

    /**
     * Create flight booking
     */
    public function createFlightBooking(array $formData, array $searchParams): Booking
    {
        $data = [
            'service' => 'flight',
            'name' => $this->formatName($formData['firstName'], $formData['lastName'] ?? null),
            'email' => $formData['email'],
            'phone' => $formData['phone'] ?? null,
            'country' => $searchParams['fromCity'] ?? null,
            'total_members' => $searchParams['adults'] + $searchParams['children'] + $searchParams['infants'],
            'travel_date' => $searchParams['departureDate'] ?? null,
            'from_city' => $searchParams['fromCity'] ?? null,
            'to_city' => $searchParams['toCity'] ?? null,
            'trip_type' => $searchParams['tripType'] ?? null,
            'return_date' => $searchParams['returnDate'] ?? null,
            'travel_class' => $searchParams['selectedClass'] ?? null,
            'notes' => $this->generateFlightNotes($searchParams),
            'status' => 'pending',
        ];

        return $this->create($data);
    }

    /**
     * Create hotel booking
     */
    public function createHotelBooking(array $formData, array $searchParams): Booking
    {
        $data = [
            'service' => 'hotel',
            'name' => $this->formatName($formData['firstName'], $formData['lastName'] ?? null),
            'email' => $formData['email'],
            'phone' => $formData['phone'] ?? null,
            'country' => $searchParams['city'] ?? null,
            'total_members' => $searchParams['guests'] ?? 1,
            'hotel_city' => $searchParams['city'] ?? null,
            'check_in_date' => $searchParams['checkInDate'] ?? null,
            'check_out_date' => $searchParams['checkOutDate'] ?? null,
            'rooms' => $searchParams['rooms'] ?? 1,
            'guests' => $searchParams['guests'] ?? 1,
            'notes' => $this->generateHotelNotes($searchParams),
            'status' => 'pending',
        ];

        return $this->create($data);
    }

    /**
     * Create visa booking
     */
    public function createVisaBooking(array $formData, array $searchParams): Booking
    {
        $data = [
            'service' => 'visa',
            'name' => $this->formatName($formData['firstName'], $formData['lastName'] ?? null),
            'email' => $formData['email'],
            'phone' => $formData['phone'] ?? null,
            'country' => $searchParams['destinationCountry'] ?? null,
            'travel_date' => $searchParams['travelDate'] ?? null,
            'destination' => $searchParams['destinationCountry'] ?? null,
            'passport_country' => $searchParams['passportCountry'] ?? null,
            'visa_type' => $searchParams['visaType'] ?? null,
            'total_members' => $searchParams['numberOfTravelers'] ?? 1,
            'notes' => $this->generateVisaNotes($searchParams),
            'status' => 'pending',
        ];

        return $this->create($data);
    }

    /**
     * Create package booking
     */
    public function createPackageBooking(array $formData, array $searchParams): Booking
    {
        $data = [
            'service' => 'package',
            'name' => $formData['firstName'] ?? 'Guest',
            'email' => $formData['email'],
            'phone' => $formData['phone'] ?? null,
            'destination' => $searchParams['destinationCountry'] ?? $searchParams['selectedCountry'] ?? null,
            'hotel_city' => $searchParams['hotelName'] ?? $searchParams['selectedCity'] ?? null,
            'check_in_date' => $searchParams['checkInDate'] ?? null,
            'check_out_date' => $searchParams['checkOutDate'] ?? null,
            'rooms' => $searchParams['rooms'] ?? 1,
            'guests' => $searchParams['guests'] ?? $searchParams['adults'] ?? 1,
            'total_members' => $searchParams['total_members'] ?? $searchParams['adults'] ?? 1,
            'from_city' => $searchParams['selectedAirport'] ?? null,
            'notes' => $this->generatePackageNotes($searchParams),
            'status' => 'pending',
        ];

        return $this->create($data);
    }

    /**
     * Create airport transfer booking
     */
    public function createAirportTransferBooking(array $formData, array $searchParams): Booking
    {
        $data = [
            'service' => 'airport-transfer',
            'name' => $formData['firstName'] ?? 'Guest',
            'email' => $formData['email'],
            'phone' => $formData['phone'] ?? null,
            'country' => $searchParams['pickupAirport'] ?? null,
            'from_city' => $searchParams['pickupAirport'] ?? null,
            'to_city' => $searchParams['destinationLocation'] ?? null,
            'travel_date' => $searchParams['pickupDate'] ?? null,
            'total_members' => $searchParams['passengers'] ?? 1,
            'notes' => $this->generateAirportTransferNotes($searchParams),
            'status' => 'pending',
        ];

        return $this->create($data);
    }

    /**
     * Update booking status
     */
    public function updateStatus(Booking $booking, string $status): Booking
    {
        $booking->update(['status' => $status]);
        return $booking;
    }

    /**
     * Get bookings for admin with filters and search
     */
    public function getForAdmin(int $perPage = 15, int $page = 1, ?string $service = null, ?string $status = null, ?string $search = null): LengthAwarePaginator
    {
        $query = $this->model->query()->visibleToViewer()->with('owner');

        if ($service) {
            $query->where('type', $service);
        }

        if ($status) {
            $query->where('status', $status);
        }

        if ($search) {
            $query->where(function ($q) use ($search) {
                $q->where('first_name', 'like', "%{$search}%")
                  ->orWhere('name', 'like', "%{$search}%")
                  ->orWhere('email', 'like', "%{$search}%");
            });
        }

        return $query->latest()->paginate($perPage, ['*'], 'page', $page);
    }

    /**
     * Get booking counts by status, for dashboard summary cards
     */
    public function getStats(): array
    {
        return [
            'total' => $this->model->visibleToViewer()->count(),
            'confirmed' => $this->model->visibleToViewer()->where('status', 'confirmed')->count(),
            'pending' => $this->model->visibleToViewer()->where('status', 'pending')->count(),
            'cancelled' => $this->model->visibleToViewer()->where('status', 'cancelled')->count(),
        ];
    }

    /**
     * Get booking by id
     */
    public function getById(int $id): ?Booking
    {
        return $this->model->find($id);
    }

    /**
     * Delete booking
     */
    public function delete(Booking $booking): bool
    {
        return $booking->delete();
    }

    /**
     * Format full name from first and last name
     */
    private function formatName(string $firstName, ?string $lastName = null): string
    {
        $lastName = $lastName ?? '';
        return trim("{$firstName} {$lastName}");
    }

    /**
     * Generate flight booking notes
     */
    private function generateFlightNotes(array $searchParams): string
    {
        return sprintf(
            'Trip Type: %s, Adults: %d, Children: %d, Infants: %d, Class: %s',
            $searchParams['tripType'] ?? 'N/A',
            $searchParams['adults'] ?? 0,
            $searchParams['children'] ?? 0,
            $searchParams['infants'] ?? 0,
            $searchParams['selectedClass'] ?? 'N/A'
        );
    }

    /**
     * Generate hotel booking notes
     */
    private function generateHotelNotes(array $searchParams): string
    {
        return sprintf(
            'Rooms: %d, Guests: %d',
            $searchParams['rooms'] ?? 1,
            $searchParams['guests'] ?? 1
        );
    }

    /**
     * Generate visa booking notes
     */
    private function generateVisaNotes(array $searchParams): string
    {
        return sprintf(
            'Passport Country: %s, Destination: %s, Visa Type: %s, Travelers: %d, Travel Date: %s',
            $searchParams['passportCountry'] ?? 'N/A',
            $searchParams['destinationCountry'] ?? 'N/A',
            $searchParams['visaType'] ?? 'N/A',
            $searchParams['numberOfTravelers'] ?? 1,
            $searchParams['travelDate'] ?? 'N/A'
        );
    }

    /**
     * Generate package booking notes
     */
    private function generatePackageNotes(array $searchParams): string
    {
        $packageInfo = '';
        if (!empty($searchParams['packageUid']) || !empty($searchParams['packageName'])) {
            $packageInfo = sprintf(
                'Package: %s (UID: %s) | ',
                $searchParams['packageName'] ?? 'N/A',
                $searchParams['packageUid'] ?? 'N/A'
            );
        }

        return $packageInfo . sprintf(
            'Destination: %s, Hotel: %s, Airport: %s, Duration: %d days, Guests: %d, Rooms: %d',
            $searchParams['destinationCountry'] ?? $searchParams['selectedCountry'] ?? 'N/A',
            $searchParams['hotelName'] ?? $searchParams['selectedCity'] ?? 'N/A',
            $searchParams['selectedAirport'] ?? 'N/A',
            $searchParams['duration'] ?? $searchParams['nights'] ?? 0,
            $searchParams['guests'] ?? $searchParams['adults'] ?? 1,
            $searchParams['rooms'] ?? 1
        );
    }

    /**
     * Generate airport transfer booking notes
     */
    private function generateAirportTransferNotes(array $searchParams): string
    {
        $notes = sprintf(
            'Trip Type: %s, Pickup From: %s, Drop-off At: %s, Pickup Date: %s, Pickup Time: %s, Passengers: %d',
            $searchParams['tripType'] ?? 'N/A',
            $searchParams['pickupAirport'] ?? 'N/A',
            $searchParams['destinationLocation'] ?? 'N/A',
            $searchParams['pickupDate'] ?? 'N/A',
            $searchParams['pickupTime'] ?? 'N/A',
            $searchParams['passengers'] ?? 1
        );

        // Add return trip details if it's a return trip
        if (($searchParams['tripType'] ?? '') === 'return') {
            $notes .= ' | Return Trip - Pickup From: ' . ($searchParams['returnPickupLocation'] ?? 'N/A')
                . ', Drop-off At: ' . ($searchParams['returnDestinationLocation'] ?? 'N/A')
                . ', Date: ' . ($searchParams['returnDate'] ?? 'N/A')
                . ', Time: ' . ($searchParams['returnTime'] ?? 'N/A');
        }

        return $notes;
    }
}

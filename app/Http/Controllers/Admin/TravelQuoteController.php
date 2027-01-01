<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\TravelQuote;
use App\Services\CountryService;
use App\Services\TravelQuote\TravelQuoteService;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;
use Illuminate\Support\Facades\Auth;

class TravelQuoteController extends Controller implements HasMiddleware
{
    protected $travelQuoteService;
    protected CountryService $countryService;

    /**
     * Travel quotes are an agency feature: an agency creates and manages its own.
     * The superadmin doesn't use them (403).
     */
    public static function middleware(): array
    {
        return [
            new Middleware(function ($request, \Closure $next) {
                abort_unless(Auth::guard('agency')->check(), 403, 'Travel quotes are available to agencies only.');

                return $next($request);
            }),
        ];
    }

    /**
     * Constructor - Inject TravelQuoteService
     */
    public function __construct(TravelQuoteService $travelQuoteService, CountryService $countryService)
    {
        $this->travelQuoteService = $travelQuoteService;
        $this->countryService = $countryService;
    }

    /**
     * Display all travel quotes
     */
    public function index(Request $request)
    {
        $travelQuotes = $this->travelQuoteService->getAllQuotes();
        $currencySymbol = config('currency.symbol', '£');
        $currencyCode = config('currency.code', 'GBP');

        return inertia('Admin/TravelQuote/Index', [
            'travelQuotes' => $travelQuotes,
            'currencySymbol' => $currencySymbol,
            'currencyCode' => $currencyCode,
            // The country boxes (hotel, flight route, visa) list these, with flags
            'countries' => $this->countryService->all(),
            // Bookings → Create Quotation: the enquiry the new quote is filled from
            'fromBooking' => $request->filled('booking')
                ? \App\Models\Booking::visibleToViewer()->where('uid', $request->input('booking'))->first()
                : null,
        ]);
    }

    /** booking_id sent with a quote: only one of this agency's own enquiries is kept */
    private function ownBookingId(Request $request): ?int
    {
        if (! $request->filled('booking_id')) {
            return null;
        }

        return \App\Models\Booking::visibleToViewer()->whereKey($request->integer('booking_id'))->value('id');
    }

    /**
     * Store a new travel quote
     */
    public function store(Request $request)
    {
        try {
            $validated = $request->validate([
                'display_name' => 'required|string',
                'check_in_date' => 'required|date',
                'checkout_date' => 'required|date|after_or_equal:check_in_date',
                'night' => 'required|integer|min:1',
                'hotel_details' => 'nullable|string',
                'flight_details' => 'nullable|string',
                'visa_details' => 'nullable|string',
                'travel_details' => 'nullable|string',
                'expiry_date' => 'nullable|date',
                'half_board' => 'nullable|string',
                'all_inclusive' => 'nullable|string',
                'show_hotel_name' => 'nullable|boolean',
                'show_individual_price' => 'nullable|boolean',
                'per_person_pricing' => 'nullable|boolean',
                'total_price' => 'nullable|numeric|min:0',
                'adults' => 'nullable|integer|min:0',
                'children' => 'nullable|integer|min:0',
                'infants' => 'nullable|integer|min:0',
                'price_summary' => 'nullable|string',
                'created_at' => 'nullable|date',
                'images.*' => 'nullable|image|max:20480',
            ], [
                'images.*.max' => 'Each image must be 20 MB or smaller.',
                'images.*.image' => 'Only image files (JPG, PNG, WEBP, GIF) can be uploaded.',
            ]);

            // Parse JSON details if they are strings
            if (!empty($validated['hotel_details'])) {
                $validated['hotel_details'] = json_decode($validated['hotel_details'], true);
            }
            if (!empty($validated['flight_details'])) {
                $validated['flight_details'] = json_decode($validated['flight_details'], true);
            }
            if (!empty($validated['visa_details'])) {
                $validated['visa_details'] = json_decode($validated['visa_details'], true);
            }
            if (!empty($validated['travel_details'])) {
                $validated['travel_details'] = json_decode($validated['travel_details'], true);
            }
            if (!empty($validated['price_summary'])) {
                $validated['price_summary'] = json_decode($validated['price_summary'], true);
            }

            // Upload images if provided
            if ($request->hasFile('images')) {
                $imagePaths = $this->travelQuoteService->uploadImages($request->file('images'));
                $validated['images'] = $imagePaths;
            }

            $validated['booking_id'] = $this->ownBookingId($request);

            $this->travelQuoteService->createQuote($validated);

            // Made from an enquiry: back to that booking, where the quote is now listed
            if ($validated['booking_id']) {
                $booking = \App\Models\Booking::find($validated['booking_id']);

                return redirect('/admin/bookings/' . $booking->uid)->with('success', 'Travel Quote created successfully');
            }

            return back()->with('success', 'Travel Quote created successfully');
        } catch (\Illuminate\Validation\ValidationException $e) {
            throw $e;
        } catch (\Exception $e) {
            \Log::error('Travel Quote Store Error: ' . $e->getMessage(), ['exception' => $e]);
            return back()->withErrors(['error' => 'Failed to create travel quote: ' . $e->getMessage()]);
        }
    }

    /**
     * Show a single travel quote
     */
    public function show(TravelQuote $travelQuote)
    {
        $quote = $this->travelQuoteService->getQuoteByUid($travelQuote->uid);
        $feedback = $quote->feedback ?? [];

        return inertia('Admin/TravelQuote/Show', [
            'travelQuote' => $quote,
            // The enquiry it was made from (link back to the booking)
            'booking' => $quote->booking_id
                ? \App\Models\Booking::visibleToViewer()->whereKey($quote->booking_id)->first(['id', 'uid', 'first_name', 'type', 'status'])
                : null,
            'feedback' => $feedback,
            // Invoice tab: the customers who accepted, and their invoices once generated
            'invoices' => app(\App\Services\TravelQuote\QuoteInvoiceService::class)->invoicesFor($quote),
        ]);
    }

    /** Invoice tab → "Generate Invoice" for a customer who accepted this quote, with the invoice form's details. */
    public function generateInvoice(Request $request, TravelQuote $travelQuote, int $feedback)
    {
        $this->travelQuoteService->authorizeOwner($travelQuote);
        $response = $travelQuote->feedback()->where('status', 'accept')->whereNotNull('email')->findOrFail($feedback);
        $invoice = app(\App\Services\TravelQuote\QuoteInvoiceService::class)
            ->generate($travelQuote, $response, $this->validateInvoiceCustomer($request));

        return back()->with('success', "Invoice {$invoice->invoice_number} generated.");
    }

    /** Invoice tab → "Edit Invoice": the customer's name, contact details and address. */
    public function updateInvoice(Request $request, TravelQuote $travelQuote, string $invoice)
    {
        $this->travelQuoteService->authorizeOwner($travelQuote);
        $service = app(\App\Services\TravelQuote\QuoteInvoiceService::class);
        $booking = $service->updateCustomer($service->findInvoice($travelQuote, $invoice), $this->validateInvoiceCustomer($request));

        return back()->with('success', "Invoice {$booking->invoice_number} updated.");
    }

    /** The "To" part of the invoice, from the invoice form. */
    private function validateInvoiceCustomer(Request $request): array
    {
        return $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|max:255',
            'phone' => 'nullable|string|max:30',
            'address' => 'nullable|string|max:500',
            'city' => 'nullable|string|max:100',
            'state' => 'nullable|string|max:100',
            'zip_code' => 'nullable|string|max:20',
            'country' => 'nullable|string|max:100',
        ]);
    }

    /**
     * Update a travel quote
     */
    public function update(Request $request, TravelQuote $travelQuote)
    {
        $this->travelQuoteService->authorizeOwner($travelQuote);
        try {
            $validated = $request->validate([
                'display_name' => 'required|string',
                'check_in_date' => 'required|date',
                'checkout_date' => 'required|date|after_or_equal:check_in_date',
                'night' => 'required|integer|min:1',
                'hotel_details' => 'nullable|string',
                'flight_details' => 'nullable|string',
                'visa_details' => 'nullable|string',
                'travel_details' => 'nullable|string',
                'expiry_date' => 'nullable|date',
                'half_board' => 'nullable|string',
                'all_inclusive' => 'nullable|string',
                'show_hotel_name' => 'nullable|boolean',
                'show_individual_price' => 'nullable|boolean',
                'per_person_pricing' => 'nullable|boolean',
                'total_price' => 'nullable|numeric|min:0',
                'adults' => 'nullable|integer|min:0',
                'children' => 'nullable|integer|min:0',
                'infants' => 'nullable|integer|min:0',
                'price_summary' => 'nullable|string',
                'created_at' => 'nullable|date',
                'images.*' => 'nullable|image|max:20480',
            ], [
                'images.*.max' => 'Each image must be 20 MB or smaller.',
                'images.*.image' => 'Only image files (JPG, PNG, WEBP, GIF) can be uploaded.',
            ]);

            // Parse JSON details if they are strings
            if (!empty($validated['hotel_details'])) {
                $validated['hotel_details'] = json_decode($validated['hotel_details'], true);
            }
            if (!empty($validated['flight_details'])) {
                $validated['flight_details'] = json_decode($validated['flight_details'], true);
            }
            if (!empty($validated['visa_details'])) {
                $validated['visa_details'] = json_decode($validated['visa_details'], true);
            }
            if (!empty($validated['travel_details'])) {
                $validated['travel_details'] = json_decode($validated['travel_details'], true);
            }
            if (!empty($validated['price_summary'])) {
                $validated['price_summary'] = json_decode($validated['price_summary'], true);
            }

            // Handle image uploads and replacements
            if ($request->hasFile('images')) {
                // Delete old images
                if ($travelQuote->images && is_array($travelQuote->images)) {
                    $this->travelQuoteService->deleteAllImages($travelQuote->images);
                }

                // Upload new images
                $imagePaths = $this->travelQuoteService->uploadImages($request->file('images'));
                $validated['images'] = $imagePaths;
            }

            $this->travelQuoteService->updateQuote($travelQuote, $validated);

            return back()->with('success', 'Travel Quote updated successfully');
        } catch (\Illuminate\Validation\ValidationException $e) {
            throw $e;
        } catch (\Exception $e) {
            \Log::error('Travel Quote Update Error: ' . $e->getMessage(), ['exception' => $e]);
            return back()->withErrors(['error' => 'Failed to update travel quote: ' . $e->getMessage()]);
        }
    }

    /**
     * Delete a travel quote
     */
    public function destroy($id)
    {
        // Find quote by ID or uid
        $travelQuote = TravelQuote::ownedByCurrentAgency()
            ->where(fn ($q) => $q->where('id', $id)->orWhere('uid', $id))
            ->firstOrFail();

        // Delete all associated images
        if ($travelQuote->images && is_array($travelQuote->images)) {
            $this->travelQuoteService->deleteAllImages($travelQuote->images);
        }

        $this->travelQuoteService->deleteQuote($travelQuote);

        // Return JSON response for API requests, redirect for web requests
        if (request()->expectsJson()) {
            return response()->json(['success' => true, 'message' => 'Travel Quote deleted successfully']);
        }

        return redirect()->route('admin.travel-quote.index')->with('success', 'Travel Quote deleted successfully');
    }
}

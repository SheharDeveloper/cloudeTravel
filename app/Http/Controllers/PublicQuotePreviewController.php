<?php

namespace App\Http\Controllers;

use App\Models\Agency;
use App\Models\TravelQuote;
use App\Services\TravelQuote\TravelQuoteService;

class PublicQuotePreviewController extends Controller
{
    protected $travelQuoteService;

    public function __construct(TravelQuoteService $travelQuoteService)
    {
        $this->travelQuoteService = $travelQuoteService;
    }

    public function __invoke($uid)
    {
        $travelQuote = $this->travelQuoteService->getPublicQuotePreview($uid);

        // Check if ANY non-inactive feedback exists for this quote
        $activeFeedback = null;
        if ($travelQuote->feedback && $travelQuote->feedback->count() > 0) {
            $activeFeedback = $travelQuote->feedback->where('status', '!=', 'inactive')->first();
        }
        $hasPreviousFeedback = $activeFeedback ? true : false;
        $feedbackStatus = $activeFeedback ? $activeFeedback->status : null;

        return inertia('Public/QuotePreview', [
            'travelQuote' => $travelQuote,
            // The booking's service (flight, visa…), for the date's name. Only the type: this page is public
            'service' => $travelQuote->booking()->value('type'),
            'hasPreviousFeedback' => $hasPreviousFeedback,
            'feedbackStatus' => $feedbackStatus,
            'brand' => $this->brand($travelQuote),
        ]);
    }

    /**
     * Whose logo and contact details the customer sees: the agency that made the
     * quote (its website Contact Info first, then its registration details).
     * A quote with no agency shows CloudTravel's.
     */
    private function brand(TravelQuote $quote): array
    {
        $agency = $quote->owner instanceof Agency ? $quote->owner : null;

        if (! $agency) {
            $tenant = request()->attributes->get('tenant');
            $agency = $tenant ? Agency::where('tenant_id', $tenant->id)->first() : null;
        }

        if (! $agency) {
            return [
                'name' => 'CloudTravel Ltd',
                'logo' => '/images/newlogo.jpeg',
                'email' => 'info@cloudtravel.co.uk',
                'phone' => '0203 500 0000',
                'address' => 'London, United Kingdom',
            ];
        }

        $contact = $agency->contactInfo;
        $location = $contact?->location
            ?: implode(', ', array_filter([$agency->city, $agency->state, $agency->country]));

        return [
            'name' => $agency->agency_name,
            'logo' => $contact?->logo ?: ($agency->logo ?: '/images/newlogo.jpeg'),
            'email' => $contact?->email ?: $agency->email,
            'phone' => $contact?->phone ?: $agency->phone_number,
            'address' => implode(', ', array_filter([$contact?->address ?: $agency->address, $location])),
        ];
    }
}

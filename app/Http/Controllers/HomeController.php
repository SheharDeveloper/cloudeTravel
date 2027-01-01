<?php

namespace App\Http\Controllers;

use App\Models\Agency;
use App\Services\DocumentService;
use App\Services\SettingsService;
use App\Services\VisaService;

class HomeController extends Controller
{
    protected $documentService;
    protected $settingsService;
    protected VisaService $visaService;

    public function __construct(DocumentService $documentService, SettingsService $settingsService, VisaService $visaService)
    {
        $this->visaService = $visaService;
        $this->documentService = $documentService;
        $this->settingsService = $settingsService;
    }

    public function index()
    {
        // The central (superadmin) domain shows the CloudTravel Partner page;
        // an agency's domain (a tenant resolved for the request) keeps its home page
        $tenant = request()->attributes->get('tenant');
        if (! $tenant) {
            return view('partner.landing');
        }

        $documents = $this->documentService->getActiveDocuments();
        $isreviewEnabled = $this->settingsService->getIsreviewEnabled();

        return inertia('home', [
            'documents' => $documents,
            'isreviewEnabled' => $isreviewEnabled,
            'searchTabs' => $this->searchTabs(),
            'featuredVisas' => $this->visaService->featured(),
            'visas' => $this->visaService->active(),
            // The offers section's heading and text, as this agency wrote them
            'offersText' => $this->settingsService->getOffersText(Agency::where('tenant_id', $tenant->id)->value('id')),
        ]);
    }

    /**
     * The search tabs this agency's home page shows: one per service the agency has
     * been given. An agency with no services saved yet keeps all the tabs.
     */
    private function searchTabs(): array
    {
        $tabs = config('services.home_tabs', []);
        $tenant = request()->attributes->get('tenant');
        $agency = $tenant ? Agency::where('tenant_id', $tenant->id)->first() : null;

        $services = $agency
            ? $agency->agencyServices()->where('status', 1)->pluck('service_name')->all()
            : [];

        if (empty($services)) {
            return array_keys($tabs);
        }

        return array_keys(array_filter($tabs, fn ($service) => in_array($service, $services, true)));
    }
}

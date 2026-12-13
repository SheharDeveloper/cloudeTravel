<?php

namespace App\Http\Controllers;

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
        if (! request()->attributes->get('tenant')) {
            return view('partner.landing');
        }

        $documents = $this->documentService->getActiveDocuments();
        $isreviewEnabled = $this->settingsService->getIsreviewEnabled();

        return inertia('home', [
            'documents' => $documents,
            'isreviewEnabled' => $isreviewEnabled,
            'featuredVisas' => $this->visaService->featured(),
            'visas' => $this->visaService->active(),
        ]);
    }
}

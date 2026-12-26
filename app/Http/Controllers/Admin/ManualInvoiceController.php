<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Services\InvoiceTypeService;
use App\Services\ManualInvoiceService;
use Illuminate\Http\Request;
use Inertia\Inertia;

/**
 * Invoices → "Create Invoice": the receiver, then one or more service lines.
 * Choosing Visa Services opens the visa steps; the booked visa comes back here
 * as a line of the same invoice.
 */
class ManualInvoiceController extends Controller
{
    public function __construct(
        protected ManualInvoiceService $invoices,
        protected InvoiceTypeService $types,
    ) {}

    public function create(Request $request)
    {
        // Back from the visa steps: the form as it was, with the booked visa on its line
        $draft = $request->boolean('resume') ? $this->invoices->draft() : null;
        // An Edit of a saved invoice coming back needs the Edit permission, a new invoice Create
        abort_unless(
            ! empty($draft['state']['editing']) ? $this->types->can('edit') : $this->types->can('create'),
            403
        );
        if (! $request->boolean('resume')) {
            $this->invoices->forgetDraft();
        }

        return $this->formPage($draft['state'] ?? null);
    }

    /**
     * Invoices → Edit (anything) / Amendment (names only) of a Create Invoice
     * invoice: the same form, filled from the saved invoice.
     */
    public function edit(string $uid, string $mode)
    {
        abort_unless($this->types->can($mode === 'amend' ? 'amendment' : 'edit'), 403);
        $invoice = $this->invoices->ownedInvoice($uid);
        $this->refuseLocked($invoice);
        $this->invoices->forgetDraft();

        return $this->formPage($this->invoices->stateFromInvoice($invoice, $mode));
    }

    /** Saves an Edit or an Amendment, recorded on the invoice (INVE… / INVA…) */
    public function update(Request $request, string $uid)
    {
        $mode = $request->input('mode') === 'amend' ? 'amend' : 'edit';
        abort_unless($this->types->can($mode === 'amend' ? 'amendment' : 'edit'), 403);
        $invoice = $this->invoices->ownedInvoice($uid);
        $this->refuseLocked($invoice);

        $data = $mode === 'amend'
            ? $request->validate([
                'lines' => 'nullable|array',
                'visa_names' => 'nullable|array',
                'bill_name' => 'nullable|string|max:255',
            ])
            : $this->validated($request) + $request->validate(['visa_names' => 'nullable|array']);

        // Before the change: what the invoice said, and what saving must not lose (payments, history…)
        $invoices = app(\App\Services\InvoiceService::class);
        $before = $invoices->snapshot($invoice);
        $kept = array_intersect_key($invoice->details ?? [], array_flip(\App\Services\InvoiceService::KEPT_ON_EDIT));

        if ($mode === 'amend') {
            $this->invoices->amendNames($invoice, $data);
        } else {
            // Visa applicants' names corrected on the form go to their visa bookings first
            foreach ($data['visa_names'] ?? [] as $visaUid => $names) {
                $this->invoices->renameApplicants((string) $visaUid, is_array($names) ? $names : []);
            }
            $this->invoices->updateInvoice($invoice, $data);
        }

        $invoice = $invoice->fresh();
        $invoices->recordChange($invoice, $before, $kept, $mode);
        $number = $invoice->fresh()->invoice_number;

        return redirect()->route('admin.invoices.index')
            ->with('success', $mode === 'amend' ? "Invoice {$number} amended." : "Invoice {$number} updated.");
    }

    /** A refunded or B2B invoice can't be changed */
    private function refuseLocked(\App\Models\ServiceBooking $invoice): void
    {
        abort_if(! empty($invoice->details['refund']), 403, "A refunded invoice can't be edited or amended.");
        abort_if(\App\Services\B2bInvoiceService::isB2b($invoice), 403, "A B2B invoice can't be edited or amended.");
    }

    /** The form page: empty, back from the visa steps, or filled from a saved invoice */
    private function formPage(?array $state)
    {
        $visaLines = collect($state['lines'] ?? [])
            ->pluck('visa_booking')->filter()
            ->mapWithKeys(fn ($uid) => [$uid => $this->invoices->visaLine($uid)])
            ->filter()->all();

        // Living In: the draft's, else the site's default country; it sets the currency
        $livingIn = $state['living_in'] ?? $this->invoices->defaultLivingIn();

        return Inertia::render('Admin/Invoices/Create', [
            'clients' => $this->invoices->clients(),
            // flag_url (appended) needs the country code
            'countries' => \App\Models\Country::orderBy('countryName')->get(['uid', 'countryName', 'countryCode']),
            'livingIn' => $livingIn,
            'livingCurrency' => $this->invoices->currencyFor($livingIn),
            'services' => $this->types->allowedTypes(),
            'today' => now()->toDateString(),
            'draft' => $state,
            'visaLines' => (object) $visaLines,
            'currencySymbol' => config('currency.symbol', '£'),
        ]);
    }

    /** "Visa Services" chosen on a line: keep the form, then open the visa steps */
    public function startVisa(Request $request)
    {
        // Also from Edit: a visa line added to a saved invoice
        abort_unless($this->types->can('create') || $this->types->can('edit'), 403);
        $state = $request->validate(['state' => 'required|array'])['state'];
        $this->invoices->keepDraft($state);

        // Same Living In (currency), the flight's destination and the client's citizenship
        [$route, $query] = $this->invoices->visaStartRoute();

        return redirect()->route($route, $query);
    }

    /**
     * Edit of a saved invoice → "Edit Visa" on its visa line: keep the form, then
     * open the same visa steps as a visa invoice's Edit (search, choose the visa,
     * applicants). Saving there updates that visa booking and comes back here.
     */
    public function editVisa(Request $request)
    {
        abort_unless($this->types->can('edit'), 403);
        $data = $request->validate(['state' => 'required|array', 'visa_booking' => 'required|string']);
        $state = $data['state'];
        $uid = $data['visa_booking'];

        // Only a visa that is on this form, and only while editing a saved invoice
        abort_unless(! empty($state['editing']['uid']) && ($state['editing']['mode'] ?? '') === 'edit', 403);
        abort_unless(collect($state['lines'] ?? [])->contains(fn ($l) => ($l['visa_booking'] ?? null) === $uid), 404);
        $booking = $this->invoices->ownedVisaBooking($uid);

        $state['editing_visa'] = $booking->uid;
        $this->invoices->keepDraft($state);

        $bookings = app(\App\Services\InvoiceService::class);
        $bookings->rememberChangeMode($booking->uid, 'edit');

        return redirect()->route('admin.visa-search', app(\App\Services\VisaRequirementsService::class)->editStartParams($booking));
    }

    /** Living In changed on the form: the currency the invoice is billed in */
    public function currency(Request $request)
    {
        abort_unless($this->types->can('create'), 403);
        $uid = $request->validate(['country' => 'nullable|string|exists:countries,uid'])['country'] ?? null;

        return response()->json($this->invoices->currencyFor($uid));
    }

    public function store(Request $request)
    {
        abort_unless($this->types->can('create'), 403);

        $invoice = $this->invoices->store($this->validated($request));

        return redirect()->route('admin.invoices.index')
            ->with('success', "Invoice {$invoice->invoice_number} created.");
    }

    /** The whole form, checked (Create, and Edit of a saved invoice) */
    private function validated(Request $request): array
    {
        return $request->validate([
            'package' => 'boolean',
            'living_in' => 'nullable|string|exists:countries,uid',
            'client' => 'required|string',
            'date' => 'required|date',
            'different_name' => 'boolean',
            'bill_name' => 'nullable|string|max:255|required_if:different_name,true',
            'bill_address' => 'nullable|string|max:1000',
            'lines' => 'required|array|min:1',
            'lines.*.service' => 'required|string',
            'lines.*.visa_booking' => 'nullable|string',
            'lines.*.fields' => 'nullable|array',
            'lines.*.flight' => 'nullable|array',
            'lines.*.fee' => 'nullable|numeric|min:0',
            'lines.*.service_charge' => 'nullable|numeric|min:0',
        ], [
            'client.required' => 'Choose the receiver (Bill To).',
            'bill_name.required_if' => 'Enter the name to put on the invoice.',
            'lines.required' => 'Add at least one service.',
            'lines.*.service.required' => 'Select the service for every line.',
        ]);
    }

    /** Leaves the visa steps without booking: back to the form as it was */
    public function cancelVisa()
    {
        return redirect()->route('admin.invoices.create', ['resume' => 1]);
    }
}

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
        abort_unless($this->types->can('create'), 403);

        // Back from the visa steps: the form as it was, with the booked visa on its line
        $draft = $request->boolean('resume') ? $this->invoices->draft() : null;
        if (! $request->boolean('resume')) {
            $this->invoices->forgetDraft();
        }

        $state = $draft['state'] ?? null;
        $visaLines = collect($state['lines'] ?? [])
            ->pluck('visa_booking')->filter()
            ->mapWithKeys(fn ($uid) => [$uid => $this->invoices->visaLine($uid)])
            ->filter()->all();

        return Inertia::render('Admin/Invoices/Create', [
            'clients' => $this->invoices->clients(),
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
        abort_unless($this->types->can('create'), 403);
        $state = $request->validate(['state' => 'required|array'])['state'];
        $this->invoices->keepDraft($state);

        return redirect()->route('admin.visa-search');
    }

    public function store(Request $request)
    {
        abort_unless($this->types->can('create'), 403);

        $data = $request->validate([
            'package' => 'boolean',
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

        $invoice = $this->invoices->store($data);

        return redirect()->route('admin.invoices.index')
            ->with('success', "Invoice {$invoice->invoice_number} created.");
    }

    /** Leaves the visa steps without booking: back to the form as it was */
    public function cancelVisa()
    {
        return redirect()->route('admin.invoices.create', ['resume' => 1]);
    }
}

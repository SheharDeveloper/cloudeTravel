<?php

namespace App\Services;

use App\Models\Agency;
use App\Models\ServiceBooking;
use App\Models\Visa;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

/**
 * B2B invoice: the superadmin bills an agency for one of its visa bookings.
 * It's a service booking invoice like the others (same numbers, list, view and
 * Pay), issued by the superadmin, marked details.b2b, at the superadmin's own
 * price: per applicant the embassy fee, the visa's service fee and the tax on
 * it — without the agency's commission — in the booking's currency at the
 * booking's rate. A B2B invoice can't be edited, amended or refunded; only
 * payments are recorded on it.
 */
class B2bInvoiceService
{
    /** Whether an invoice is a B2B invoice (locked: no edit / amendment / refund). */
    public static function isB2b(ServiceBooking $booking): bool
    {
        return ! empty(($booking->details ?? [])['b2b']);
    }

    /** The agency a booking belongs to, or null (the superadmin's own booking: nothing to bill). */
    public function agencyOf(ServiceBooking $booking): ?Agency
    {
        $booking->loadMissing('owner');

        return $booking->owner instanceof Agency ? $booking->owner : null;
    }

    /**
     * The superadmin's price for this booking: exactly what the superadmin
     * created on the visa's cost row (embassy fee and service fee) plus the tax
     * on that service fee (the booking country's Tax Setup, e.g. GST 10%), in the
     * superadmin's currency — nothing the agency added (its commission / service
     * charge or its currency conversion).
     */
    public function quote(ServiceBooking $booking): ?array
    {
        if ($booking->service !== 'visa' || self::isB2b($booking) || ! $this->agencyOf($booking)) {
            return null;
        }
        $d = $booking->details ?? [];
        $row = Visa::where('uid', $d['visa_uid'] ?? null)->first()?->costDetails()->find($d['visa_cost_id'] ?? null);
        if (! $row) {
            return null;
        }

        // Only the applications the agency has sent to the superadmin are billed
        $count = $this->sentApplications($booking)->count();
        if ($count < 1) {
            return null;
        }
        $embassy = round((float) ($row->embassy_fee ?? $row->credit_amount ?? 0), 2);
        $service = round((float) ($row->service_fee ?? 0), 2);
        // Tax: the booking country's Tax Setup (e.g. GST 10%) on the superadmin's service fee,
        // the same rule the agency's price used (the cost row's own tax when it has one)
        $taxes = array_values(array_map(fn ($t) => ['name' => $t['name'] ?? 'Tax', 'percent' => (float) ($t['percent'] ?? 0)], $d['taxes'] ?? []));
        $taxPercent = (float) collect($taxes)->sum('percent');
        $rowTax = (float) ($row->tax_fee ?? $row->tax_amount ?? 0);
        $tax = round($rowTax > 0 ? $rowTax : $service * $taxPercent / 100, 2);

        return [
            // The superadmin's own currency (the visa's prices are set in it)
            'currency_symbol' => (string) config('currency.symbol', '£'),
            'currency_code' => (string) config('currency.code', 'GBP'),
            'passengers' => $count,
            'embassy_fee' => $embassy,
            'service_fee' => $service,
            'tax_fee' => $tax,
            'taxes' => $taxes,
            'base_amount' => round($embassy * $count, 2),
            'service_amount' => round($service * $count, 2),
            'tax_amount' => round($tax * $count, 2),
            'total_amount' => round(($embassy + $service + $tax) * $count, 2),
            // What the agency charged its client (in its own currency), to compare
            'agency_total' => round((float) $booking->total_amount, 2),
            'agency_currency_symbol' => (string) $booking->currency_symbol,
        ];
    }

    /** The booking's applications the agency has sent to the superadmin (the ones billed). */
    public function sentApplications(ServiceBooking $booking)
    {
        return $booking->applications()->whereNotNull('sent_to_admin_at')->orderBy('id')->get();
    }

    /** The applicant names on the B2B invoice: only the sent applications. */
    private function applicantNames(ServiceBooking $booking): array
    {
        return $this->sentApplications($booking)
            ->map(fn ($a) => trim("{$a->first_name} {$a->last_name}"))->filter()->values()->all();
    }

    /** The B2B invoice made for this agency booking, if any. */
    public function forBooking(ServiceBooking $booking): ?ServiceBooking
    {
        return ServiceBooking::where('details->b2b->booking_uid', $booking->uid)
            ->where('status', '!=', 'cancelled')
            ->first();
    }

    /**
     * The superadmin a B2B invoice is issued by: the signed-in superadmin, else
     * (e.g. the agency's Send to Admin made it) the first superadmin user.
     */
    public function issuer(): ?\App\Models\User
    {
        $user = Auth::guard('web')->user();
        if ($user && method_exists($user, 'hasRole') && $user->hasRole('superadmin')) {
            return $user;
        }

        return \App\Models\User::role('superadmin')->orderBy('id')->first();
    }

    /**
     * Send to Admin: makes the booking's B2B invoice with the sent applications,
     * or adds a newly sent application to the invoice it already has. Never
     * stops the send: a problem is only logged.
     */
    public function generateIfMissing(ServiceBooking $booking): ?ServiceBooking
    {
        try {
            if (! $this->quote($booking)) {
                return null;
            }
            $invoice = $this->forBooking($booking);

            return $invoice ? $this->syncApplicants($invoice, $booking) : $this->generate($booking);
        } catch (\Throwable $e) {
            report($e);

            return null;
        }
    }

    /** Generates the booking's B2B invoice (once), issued by the superadmin to the agency. */
    public function generate(ServiceBooking $booking): ServiceBooking
    {
        if ($this->forBooking($booking)) {
            throw ValidationException::withMessages(['b2b' => 'This booking already has a B2B invoice.']);
        }
        $quote = $this->quote($booking);
        $agency = $this->agencyOf($booking);
        if (! $agency || $booking->service !== 'visa') {
            throw ValidationException::withMessages(['b2b' => 'A B2B invoice is only for an agency\'s visa booking.']);
        }
        if (! $quote) {
            throw ValidationException::withMessages(['b2b' => 'No application of this booking has been sent to the admin yet.']);
        }
        $superadmin = $this->issuer();
        $agencyName = $agency->agency_name ?: ($agency->legal_name ?: 'Agency');
        $d = $booking->details ?? [];
        $applicants = $this->applicantNames($booking);

        return ServiceBooking::create([
            'service' => 'visa',
            'owner_type' => $superadmin ? get_class($superadmin) : null,
            'owner_id' => $superadmin?->id,
            'client_id' => null,
            'service_date' => $booking->service_date,
            'passengers' => $quote['passengers'],
            'currency_code' => $quote['currency_code'],
            'currency_symbol' => $quote['currency_symbol'],
            'base_amount' => $quote['base_amount'],
            'service_fee' => $quote['service_amount'],
            'tax_amount' => $quote['tax_amount'],
            'total_amount' => $quote['total_amount'],
            'status' => 'pending',
            'details' => collect($d)->only([
                'visa_uid', 'visa_name', 'visa_cost_id', 'visa_type', 'validity', 'processing_time',
                'origin', 'origin_uid', 'destination', 'destination_uid', 'destination_flag', 'living_in', 'living_in_uid',
            ])->all() + [
                // Per applicant, at the superadmin's price
                'embassy_fee' => $quote['embassy_fee'],
                'service_fee' => $quote['service_fee'],
                'tax_fee' => $quote['tax_fee'],
                'taxes' => $quote['taxes'],
                // Billed to the agency (the invoice's receiver)
                'customer' => ['name' => $agencyName, 'email' => $agency->email ?? null, 'phone' => $agency->phone_number ?? null],
                'b2b' => [
                    'agency_id' => $agency->id,
                    'agency_name' => $agencyName,
                    'booking_uid' => $booking->uid,
                    'booking_invoice' => $booking->invoice_number,
                    'applicants' => $applicants,
                ],
            ],
        ]);
    }

    /**
     * Brings an existing B2B invoice in line with the sent applications (a
     * later Send to Admin adds that applicant and its amount). Payments already
     * recorded stay; the pending amount grows.
     */
    public function syncApplicants(ServiceBooking $invoice, ServiceBooking $booking): ServiceBooking
    {
        $quote = $this->quote($booking);
        if (! $quote) {
            return $invoice;
        }
        $details = $invoice->details ?? [];
        $details['b2b']['applicants'] = $this->applicantNames($booking);
        $invoice->update([
            'passengers' => $quote['passengers'],
            'base_amount' => $quote['base_amount'],
            'service_fee' => $quote['service_amount'],
            'tax_amount' => $quote['tax_amount'],
            'total_amount' => $quote['total_amount'],
            'details' => $details,
        ]);

        return $invoice;
    }

    /** For the application page's B2B Invoice tab. */
    public function summary(ServiceBooking $invoice, InvoiceService $invoices): array
    {
        $row = $invoices->rowFor($invoice);

        return [
            'uid' => $invoice->uid,
            'invoice_number' => $invoice->invoice_number,
            'date' => $invoice->created_at?->toIso8601String(),
            'currency_symbol' => $invoice->currency_symbol,
            'base_amount' => (float) $invoice->base_amount,
            'service_amount' => (float) $invoice->service_fee,
            'tax_amount' => (float) $invoice->tax_amount,
            'total_amount' => (float) $invoice->total_amount,
            'passengers' => (int) $invoice->passengers,
            'paid_amount' => $row['paid_amount'],
            'pending_amount' => $row['pending_amount'],
            'payment_status' => $row['payment_status'],
            'agency' => $invoice->details['b2b']['agency_name'] ?? null,
        ];
    }
}

<?php

namespace App\Services;

use App\Models\Agency;
use App\Models\Client;
use App\Models\ServiceBooking;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * "Create Invoice": one invoice with several service lines (Flight, Hotel,
 * Insurance… and Visa). A visa line is booked through the normal visa steps:
 * the form is kept in the session meanwhile, and the visa booking made there
 * comes back as a line of this same invoice.
 */
class ManualInvoiceService
{
    public const SERVICE = 'manual';
    private const DRAFT = 'invoice_draft';

    public function __construct(
        protected ContactInfoService $contactInfoService,
        protected InvoiceTypeService $types,
    ) {}

    /* ---------- The form kept while a visa is booked ---------- */

    /** The form as it was when the visa steps started (null when none is open) */
    public function draft(): ?array
    {
        $draft = session(self::DRAFT);

        // A form left more than a day ago is dropped
        if ($draft && (time() - ($draft['at'] ?? 0)) > 86400) {
            $this->forgetDraft();

            return null;
        }

        return $draft;
    }

    public function keepDraft(array $state): void
    {
        session([self::DRAFT => ['state' => $state, 'at' => time()]]);
    }

    public function forgetDraft(): void
    {
        session()->forget(self::DRAFT);
    }

    /** The invoice's client, for the visa Apply step to start with */
    public function draftClientUid(): ?string
    {
        return $this->draft()['state']['client'] ?? null;
    }

    /**
     * A visa was just booked while the Create Invoice form was open: it becomes
     * the form's waiting Visa line (or a new one). True when it was taken.
     */
    public function attachVisaBooking(ServiceBooking $booking): bool
    {
        $draft = $this->draft();
        if (! $draft) {
            return false;
        }

        $lines = $draft['state']['lines'] ?? [];
        $index = collect($lines)->search(fn ($l) => ($l['service'] ?? '') === 'visa' && empty($l['visa_booking']));
        if ($index === false) {
            $lines[] = ['key' => uniqid('l', true), 'service' => 'visa', 'fields' => []];
            $index = count($lines) - 1;
        }
        $lines[$index]['visa_booking'] = $booking->uid;
        $draft['state']['lines'] = $lines;
        // The booking's client becomes the invoice's receiver when none was chosen
        if (empty($draft['state']['client']) && $booking->client) {
            $draft['state']['client'] = $booking->client->uid;
        }

        $this->keepDraft($draft['state']);

        return true;
    }

    /* ---------- What the form shows ---------- */

    /** The owner's clients, each with their address and family (for the Bill To part) */
    public function clients(): array
    {
        return $this->ownedClients()
            ->with('address', 'passport', 'familyMembers')
            ->orderBy('name')
            ->get()
            ->map(fn (Client $c) => [
                'uid' => $c->uid,
                'name' => trim(($c->title ? $c->title . ' ' : '') . $c->name),
                // For the Bill To search
                'cid' => $c->cid,
                'phone' => $c->phone,
                'email' => $c->email,
                'address' => implode("\n", array_filter([
                    $c->address?->address, $c->address?->city, $c->address?->state,
                    $c->address?->zip_code, $c->nationality, $c->address?->country,
                ])),
                // Flight passengers: "Self" fills these, "Family" lists the members
                'self' => [
                    'title' => (string) $c->title,
                    'first_name' => (string) ($c->first_name ?: Str::before(trim((string) $c->name), ' ')),
                    'last_name' => (string) ($c->last_name ?: (str_contains(trim((string) $c->name), ' ') ? Str::after(trim((string) $c->name), ' ') : '')),
                    'dob' => $c->dob?->format('Y-m-d') ?? '',
                ],
                'family' => $c->familyMembers->map(fn ($m) => [
                    'id' => $m->id,
                    'name' => (string) $m->name,
                    'relation' => (string) $m->relation,
                    'dob' => $m->dob?->format('Y-m-d') ?? '',
                ])->values()->all(),
            ])->values()->all();
    }

    /** A visa line's details, from its booking (read-only on the form) */
    public function visaLine(?string $uid): ?array
    {
        $booking = $uid ? $this->owned()->where('service', 'visa')->where('uid', $uid)
            ->with('applications', 'client.familyMembers', 'client.passport')->first() : null;
        if (! $booking) {
            return null;
        }
        $d = $booking->details ?? [];

        return [
            'uid' => $booking->uid,
            'invoice_number' => $booking->invoice_number,
            'visa_country' => $d['destination'] ?? null,
            'visa_type' => trim(implode(' · ', array_filter([$d['visa_name'] ?? null, $d['visa_type'] ?? null]))),
            'origin' => $d['origin'] ?? null,
            'currency_symbol' => $booking->currency_symbol,
            'visa_fee' => round((float) $booking->base_amount, 2),
            'service_charge' => round((float) $booking->service_fee, 2),
            'tax' => round((float) $booking->tax_amount, 2),
            'amount' => round((float) $booking->total_amount, 2),
            'applicants' => $booking->applications->map(function ($a) use ($booking, $d) {
                $member = $a->client_family_member_id
                    ? $booking->client?->familyMembers->firstWhere('id', $a->client_family_member_id) : null;
                $dob = $member?->dob ?? ($a->relation === 'self' ? $booking->client?->dob : null);

                return [
                    'id' => $a->id,
                    'name' => trim("{$a->first_name} {$a->last_name}"),
                    'passport_origin' => $a->nationality ?: ($booking->client?->passport?->place_of_issue ?? ($d['origin'] ?? null)),
                    'passport_number' => $a->passport_number,
                    'dob' => $dob ? \Illuminate\Support\Carbon::parse($dob)->toDateString() : null,
                ];
            })->values()->all(),
        ];
    }

    /* ---------- Saving ---------- */

    public function store(array $data): ServiceBooking
    {
        $allowed = $this->types->allowedTypes();
        $owner = $this->contactInfoService->currentOwner();

        $client = $this->ownedClients()->where('uid', $data['client'])->firstOrFail();

        $items = [];
        $visaBookings = [];
        foreach ($data['lines'] as $i => $line) {
            $service = $line['service'];
            if (! isset($allowed[$service])) {
                throw ValidationException::withMessages(["lines.{$i}.service" => 'This service is not available for your account.']);
            }

            if ($service === 'visa') {
                $visa = $this->visaLine($line['visa_booking'] ?? null);
                if (! $visa) {
                    throw ValidationException::withMessages(["lines.{$i}.service" => 'Book the visa for this line first (it opens the visa steps).']);
                }
                $booking = $this->owned()->where('uid', $visa['uid'])->first();
                if (! empty($booking->details['combined_invoice'])) {
                    throw ValidationException::withMessages(["lines.{$i}.service" => "Visa booking {$booking->invoice_number} is already on invoice {$booking->details['combined_invoice']}."]);
                }
                $visaBookings[] = $booking;
                $items[] = [
                    'service' => 'visa',
                    'label' => InvoiceTypeService::TYPES_LABELS['visa'],
                    'visa_booking' => $visa['uid'],
                    'visa_invoice_number' => $visa['invoice_number'],
                    'fields' => [
                        'visa_country' => $visa['visa_country'],
                        'visa_type' => $visa['visa_type'],
                        'applicants' => collect($visa['applicants'])->pluck('name')->implode(', '),
                    ],
                    'applicants' => $visa['applicants'],
                    'passengers' => count($visa['applicants']),
                    'fee' => $visa['visa_fee'],
                    'service_charge' => $visa['service_charge'],
                    'tax' => $visa['tax'],
                    'amount' => $visa['amount'],
                ];
                continue;
            }

            $charge = round((float) ($line['service_charge'] ?? 0), 2);

            // Flight: journey, segments and passengers; its fare is the passengers' fare sell
            if ($service === 'flight' && is_array($line['flight'] ?? null)) {
                $flight = $this->flightData($line['flight']);
                if (! $flight['passengers']) {
                    throw ValidationException::withMessages(["lines.{$i}.flight" => 'Add at least one passenger (first name) to the flight.']);
                }
                $fee = round(collect($flight['passengers'])->sum('fare_sell'), 2);
                $items[] = [
                    'service' => $service,
                    'label' => $allowed[$service],
                    'fields' => $this->flightSummary($flight),
                    'flight' => $flight,
                    'passengers' => count($flight['passengers']),
                    'cost' => round(collect($flight['passengers'])->sum('fare_cost'), 2),
                    'fee' => $fee,
                    'service_charge' => $charge,
                    'tax' => 0,
                    'amount' => round($fee + $charge, 2),
                ];
                continue;
            }

            $fee = round((float) ($line['fee'] ?? 0), 2);
            $items[] = [
                'service' => $service,
                'label' => $allowed[$service],
                'fields' => array_map(fn ($v) => is_scalar($v) ? (string) $v : '', $line['fields'] ?? []),
                'passengers' => max(1, (int) ($line['fields']['passengers'] ?? 1)),
                'fee' => $fee,
                'service_charge' => $charge,
                'tax' => 0,
                'amount' => round($fee + $charge, 2),
            ];
        }

        if (! $items) {
            throw ValidationException::withMessages(['lines' => 'Add at least one service.']);
        }

        $sum = fn (string $key) => round(collect($items)->sum($key), 2);
        // A visa booking's currency is the invoice's (all lines are billed in it)
        $currency = $visaBookings
            ? ['code' => $visaBookings[0]->currency_code, 'symbol' => $visaBookings[0]->currency_symbol]
            : ['code' => config('currency.code', 'GBP'), 'symbol' => config('currency.symbol', '£')];

        $billName = ! empty($data['different_name']) && trim((string) ($data['bill_name'] ?? '')) !== ''
            ? trim($data['bill_name']) : $client->name;

        return DB::transaction(function () use ($owner, $client, $data, $items, $visaBookings, $sum, $currency, $billName) {
            $invoice = ServiceBooking::create([
                'service' => self::SERVICE,
                'owner_type' => $owner ? get_class($owner) : null,
                'owner_id' => $owner?->id,
                'client_id' => $client->id,
                'service_date' => $data['date'],
                'passengers' => max(1, (int) collect($items)->max('passengers')),
                'currency_code' => $currency['code'],
                'currency_symbol' => $currency['symbol'],
                'base_amount' => $sum('fee'),
                'service_fee' => $sum('service_charge'),
                'tax_amount' => $sum('tax'),
                'total_amount' => $sum('amount'),
                'status' => 'pending',
                'details' => [
                    'title' => collect($items)->pluck('label')->unique()->implode(' · '),
                    'package' => ! empty($data['package']),
                    // "To": the client, or the different name typed in, with the address as entered
                    'bill_to' => [
                        'name' => $billName,
                        'lines' => array_values(array_filter(array_map('trim', preg_split('/\r?\n/', (string) ($data['bill_address'] ?? ''))))),
                    ],
                    'items' => $items,
                    'visa_bookings' => collect($visaBookings)->pluck('uid')->all(),
                ],
            ]);

            // The visa bookings are billed on this invoice now (not as invoices of their own)
            foreach ($visaBookings as $booking) {
                $booking->update(['details' => array_merge($booking->details ?? [], [
                    'combined_invoice' => $invoice->invoice_number,
                    'combined_invoice_uid' => $invoice->uid,
                ])]);
            }

            $this->forgetDraft();

            return $invoice;
        });
    }

    /* ---------- Helpers ---------- */

    /** A flight line as typed, kept to known keys: up to 5 segments each way, passengers with a first name */
    private function flightData(array $f): array
    {
        $text = fn ($v, int $max = 120) => mb_substr(trim(is_scalar($v) ? (string) $v : ''), 0, $max);
        $segKeys = ['airline', 'flight_no', 'from', 'from_country', 'from_terminal', 'departure', 'to', 'to_country', 'to_terminal', 'arrival', 'duration', 'baggage', 'travel_class'];
        $journey = match ($f['journey'] ?? '') {
            'return', 'round_trip' => 'return',
            'multi_city' => 'multi_city',
            default => 'one_way',
        };
        $segments = fn ($list) => collect(is_array($list) ? $list : [])->take($journey === 'multi_city' ? 8 : 5)
            ->map(fn ($seg) => collect($segKeys)->mapWithKeys(fn ($k) => [$k => $text(is_array($seg) ? ($seg[$k] ?? '') : '')])->all())
            ->values()->all();

        return [
            'journey' => $journey,
            'stops' => $journey === 'multi_city' ? 0 : max(0, min(4, (int) ($f['stops'] ?? 0))),
            'universal_pnr' => $text($f['universal_pnr'] ?? ''),
            'pnr' => $text($f['pnr'] ?? ''),
            'eticket' => $text($f['eticket'] ?? ''),
            'booking_date' => $text($f['booking_date'] ?? '', 10),
            'airline_ref' => $text($f['airline_ref'] ?? ''),
            'outbound' => $segments($f['outbound'] ?? []),
            'inbound' => $journey === 'return' ? $segments($f['inbound'] ?? []) : [],
            'passengers' => collect(is_array($f['passengers'] ?? null) ? $f['passengers'] : [])
                ->filter(fn ($p) => is_array($p) && trim((string) ($p['first_name'] ?? '')) !== '')
                ->take(50)
                ->map(fn ($p) => [
                    'source' => in_array($p['source'] ?? '', ['self', 'family', 'other'], true) ? $p['source'] : 'other',
                    'pax_type' => in_array($p['pax_type'] ?? '', ['Adult', 'Child', 'Infant'], true) ? $p['pax_type'] : 'Adult',
                    'title' => $text($p['title'] ?? '', 10),
                    'first_name' => $text($p['first_name']),
                    'last_name' => $text($p['last_name'] ?? ''),
                    'dob' => $text($p['dob'] ?? '', 10),
                    'ticket_no' => $text($p['ticket_no'] ?? ''),
                    'fare_cost' => round(max(0, (float) ($p['fare_cost'] ?? 0)), 2),
                    'fare_sell' => round(max(0, (float) ($p['fare_sell'] ?? 0)), 2),
                ])->values()->all(),
        ];
    }

    /** The short text lines a flight shows in lists (the invoice prints the segments in full) */
    private function flightSummary(array $flight): array
    {
        $out = $flight['outbound'];
        $first = $out[0] ?? [];
        $last = $out ? $out[count($out) - 1] : [];

        return array_filter([
            'journey' => ['one_way' => 'One Way', 'return' => 'Return', 'multi_city' => 'Multi City'][$flight['journey']] ?? 'One Way',
            'airline' => $first['airline'] ?? '',
            'pnr' => $flight['pnr'],
            'from' => $first['from'] ?? '',
            'to' => $last['to'] ?? '',
            'departure_date' => $first['departure'] ?? '',
            'return_date' => $flight['inbound'][0]['departure'] ?? '',
            'passengers' => (string) count($flight['passengers']),
        ], fn ($v) => $v !== '');
    }

    private function ownedClients()
    {
        $owner = $this->contactInfoService->currentOwner();

        return Client::where('owner_type', $owner ? get_class($owner) : null)->where('owner_id', $owner?->id);
    }

    private function owned()
    {
        $owner = $this->contactInfoService->currentOwner();

        return ServiceBooking::where('owner_type', $owner ? get_class($owner) : null)->where('owner_id', $owner?->id);
    }
}

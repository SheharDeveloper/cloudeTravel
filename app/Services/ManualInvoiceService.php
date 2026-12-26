<?php

namespace App\Services;

use App\Models\Agency;
use App\Models\Client;
use App\Models\Country;
use App\Models\ServiceBooking;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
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
        protected PriceCalculationService $prices,
        protected SettingsService $settings,
    ) {}

    /* ---------- Living In: the invoice's currency ---------- */

    /** The country Living In starts on: the site's default (tax) country */
    public function defaultLivingIn(): ?string
    {
        $id = $this->settings->getDefaultTaxCountryId();

        return $id ? Country::whereKey($id)->value('uid') : null;
    }

    /**
     * The currency for a Living In country — the same one the visa steps price
     * the visa in for that country, so every line of the invoice is in it.
     */
    public function currencyFor(?string $countryUid): array
    {
        $country = $countryUid ? Country::where('uid', $countryUid)->first() : null;
        $c = $this->prices->forCountry($country);

        return ['code' => $c['code'], 'symbol' => $c['symbol'], 'note' => $c['note'] ?? null];
    }

    /* ---------- Opening the visa steps from the invoice ---------- */

    /**
     * Where Visa Services starts: Living In as the invoice's, the destination
     * the flight lands in, and the client's citizenship (or Living In). With
     * both countries known the results open directly.
     */
    public function visaStartRoute(): array
    {
        $state = $this->draft()['state'] ?? [];
        $livingIn = $this->countryUid($state['living_in'] ?? null);
        $flight = $this->draftFlight($state);

        $to = null;
        if ($flight) {
            $outbound = array_values(array_filter($flight['outbound'] ?? [], 'is_array'));
            $last = $outbound ? $outbound[count($outbound) - 1] : [];
            $to = $this->countryByName($last['to_country'] ?? null);
        }

        $client = ! empty($state['client']) ? $this->ownedClients()->where('uid', $state['client'])->first() : null;
        $from = $this->countryByName($client?->nationality) ?? ($livingIn ? Country::where('uid', $livingIn)->first() : null);

        $query = array_filter(['from' => $from?->uid, 'to' => $to?->uid, 'living_in' => $livingIn]);

        return $from && $to
            ? ['admin.visa-search.result', $query]
            : ['admin.visa-search', $query];
    }

    /**
     * What the visa Apply step starts with when Create Invoice opened it: the
     * flight's departure date and its passengers (Self, family, others).
     */
    public function visaApplyPreset(): ?array
    {
        $state = $this->draft()['state'] ?? null;
        if (! $state) {
            return null;
        }
        $flight = $this->draftFlight($state);
        $first = $flight ? (array_values(array_filter($flight['outbound'] ?? [], 'is_array'))[0] ?? []) : [];
        $date = substr((string) ($first['departure'] ?? ''), 0, 10);

        $passengers = collect($flight['passengers'] ?? [])
            ->filter(fn ($p) => is_array($p) && trim((string) ($p['first_name'] ?? '')) !== '')
            ->map(fn ($p) => [
                'source' => in_array($p['source'] ?? '', ['self', 'family', 'other'], true) ? $p['source'] : 'other',
                // A Family passenger keeps the member's id ("member")
                'family_id' => ($p['source'] ?? '') === 'family' && is_numeric($p['member'] ?? null) ? (int) $p['member'] : null,
                'first_name' => trim((string) $p['first_name']),
                'last_name' => trim((string) ($p['last_name'] ?? '')),
            ])->values()->all();

        return [
            'date' => preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) ? $date : null,
            'passengers' => $passengers,
        ];
    }

    /** The first flight line of the form being kept, if any */
    private function draftFlight(array $state): ?array
    {
        foreach ($state['lines'] ?? [] as $line) {
            if (($line['service'] ?? '') === 'flight' && is_array($line['flight'] ?? null)) {
                return $line['flight'];
            }
        }

        return null;
    }

    private function countryUid(?string $uid): ?string
    {
        return $uid && Country::where('uid', $uid)->exists() ? $uid : null;
    }

    /** "India" → India; a nationality like "Indian" → India when only one country fits */
    private function countryByName(?string $name): ?Country
    {
        $name = trim((string) $name);
        if ($name === '') {
            return null;
        }
        $exact = Country::whereRaw('LOWER(countryName) = ?', [mb_strtolower($name)])->first();
        if ($exact) {
            return $exact;
        }
        if (mb_strlen($name) < 5) {
            return null;
        }
        // Nationalities: Indian, Pakistani, Nepalese… → the country they start like
        $stem = mb_substr($name, 0, max(4, mb_strlen($name) - 3));
        $matches = Country::where('countryName', 'like', $stem . '%')->limit(2)->get();

        return $matches->count() === 1 ? $matches->first() : null;
    }

    /* ---------- The form kept while a visa is booked ---------- */

    /**
     * The form as it was when the visa steps started (null when none is open).
     *
     * Kept on the server (cache), not in the session: the session lives in a
     * browser cookie, and a form with a flight on it is bigger than the 4 KB a
     * cookie may hold — the browser would drop it and the visa would be booked
     * as an invoice of its own. The session only remembers which draft is open.
     */
    public function draft(): ?array
    {
        $key = session(self::DRAFT);
        if (! is_string($key)) {
            return null;
        }

        $draft = Cache::get($key);
        // A form left more than a day ago is dropped
        if (! is_array($draft) || (time() - ($draft['at'] ?? 0)) > 86400) {
            $this->forgetDraft();

            return null;
        }

        return $draft;
    }

    public function keepDraft(array $state): void
    {
        $key = session(self::DRAFT);
        if (! is_string($key) || ! str_starts_with($key, self::DRAFT . ':')) {
            $key = self::DRAFT . ':' . Str::random(40);
            session([self::DRAFT => $key]);
        }
        Cache::put($key, ['state' => $state, 'at' => time()], now()->addDay());
    }

    public function forgetDraft(): void
    {
        $key = session(self::DRAFT);
        if (is_string($key)) {
            Cache::forget($key);
        }
        session()->forget(self::DRAFT);
    }

    /** Whether Create Invoice is waiting for a visa (the visa pages show a banner) */
    public function draftOpen(): bool
    {
        return is_string(session(self::DRAFT));
    }

    /** While "Edit Visa" of a Create Invoice Edit is open: which visa, for which invoice (the visa pages' banners) */
    public function draftVisaEdit(): ?array
    {
        if (! $this->draftOpen()) {
            return null;
        }
        $state = $this->draft()['state'] ?? [];

        return empty($state['editing_visa']) ? null : [
            'visa' => $state['editing_visa'],
            'invoice' => $state['editing']['invoice_number'] ?? null,
        ];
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
                    // Edit / Amendment correct these
                    'first_name' => (string) $a->first_name,
                    'last_name' => (string) $a->last_name,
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
        $owner = $this->contactInfoService->currentOwner();
        [$client, $items, $visaBookings, $currency, $billName] = $this->build($data);
        $sum = fn (string $key) => round(collect($items)->sum($key), 2);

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
                'details' => $this->detailsFor($data, $items, $visaBookings, $billName),
            ]);

            // The visa bookings are billed on this invoice now (not as invoices of their own)
            $this->combineVisas($invoice, $visaBookings);
            $this->forgetDraft();

            return $invoice;
        });
    }

    /* ---------- Edit / Amendment of a saved invoice ---------- */

    /** A saved invoice of this kind (Create Invoice), owned by the current account */
    public function ownedInvoice(string $uid): ServiceBooking
    {
        return $this->owned()->where('service', self::SERVICE)->where('uid', $uid)->firstOrFail();
    }

    public function ownedVisaBooking(string $uid): ServiceBooking
    {
        return $this->owned()->where('service', 'visa')->where('uid', $uid)->firstOrFail();
    }

    /**
     * A visa booking was just saved in the visa Edit steps. When the Edit of a
     * Create Invoice invoice sent it there ("Edit Visa"), true: the form opens
     * again with the updated visa on its line.
     */
    public function returnFromVisaEdit(ServiceBooking $booking): bool
    {
        $draft = $this->draft();
        if (! $draft || ($draft['state']['editing_visa'] ?? null) !== $booking->uid) {
            return false;
        }
        unset($draft['state']['editing_visa']);
        $this->keepDraft($draft['state']);

        return true;
    }

    /**
     * The form, filled from a saved invoice (Edit / Amendment open it like this).
     * `editing` tells the form which invoice it changes and how.
     */
    public function stateFromInvoice(ServiceBooking $b, string $mode): array
    {
        $d = $b->details ?? [];
        $billName = (string) ($d['bill_to']['name'] ?? '');
        $clientName = (string) ($b->client?->name ?? '');

        $lines = collect($d['items'] ?? [])->values()->map(function ($item, $i) {
            $base = ['key' => 'saved' . $i, 'service' => (string) ($item['service'] ?? ''), 'fields' => [], 'fee' => '', 'service_charge' => ''];
            if (($item['service'] ?? '') === 'visa') {
                return $base + ['visa_booking' => $item['visa_booking'] ?? null];
            }
            if (($item['service'] ?? '') === 'flight' && ! empty($item['flight'])) {
                $flight = $item['flight'];
                $flight['passengers'] = collect($flight['passengers'] ?? [])->map(fn ($p) => array_merge($p, [
                    'member' => (string) ($p['member'] ?? ''),
                    'fare_cost' => (string) ($p['fare_cost'] ?? ''),
                    'fare_sell' => (string) ($p['fare_sell'] ?? ''),
                ]))->values()->all();

                return array_merge($base, ['service_charge' => (string) ($item['service_charge'] ?? ''), 'flight' => $flight]);
            }

            return array_merge($base, [
                'fields' => $item['fields'] ?? [],
                'fee' => (string) ($item['fee'] ?? ''),
                'service_charge' => (string) ($item['service_charge'] ?? ''),
            ]);
        })->all();

        return [
            'package' => ! empty($d['package']),
            'client' => (string) ($b->client?->uid ?? ''),
            'date' => $b->service_date?->toDateString() ?? now()->toDateString(),
            'living_in' => $d['living_in_uid'] ?? null,
            'different_name' => $billName !== '' && $billName !== $clientName,
            'bill_name' => $billName !== $clientName ? $billName : '',
            'bill_address' => implode("\n", $d['bill_to']['lines'] ?? []),
            'lines' => $lines,
            'editing' => ['uid' => $b->uid, 'invoice_number' => $b->invoice_number, 'mode' => $mode === 'amend' ? 'amend' : 'edit'],
        ];
    }

    /**
     * Edit: everything on the invoice can change (lines, prices, client, date…).
     * A visa line removed from it goes back to being an invoice of its own;
     * one added is billed here. Returns the booking (not yet renumbered).
     */
    public function updateInvoice(ServiceBooking $invoice, array $data): ServiceBooking
    {
        [$client, $items, $visaBookings, $currency, $billName] = $this->build($data, $invoice);
        $sum = fn (string $key) => round(collect($items)->sum($key), 2);

        return DB::transaction(function () use ($invoice, $client, $data, $items, $visaBookings, $sum, $currency, $billName) {
            $kept = collect($visaBookings)->pluck('uid')->all();
            // Visa bookings taken off the invoice: billed on their own again
            foreach ($this->owned()->where('service', 'visa')->whereIn('uid', $invoice->details['visa_bookings'] ?? [])->get() as $old) {
                if (! in_array($old->uid, $kept, true)) {
                    $details = $old->details ?? [];
                    unset($details['combined_invoice'], $details['combined_invoice_uid']);
                    $old->update(['details' => $details]);
                }
            }

            $invoice->update([
                'client_id' => $client->id,
                'service_date' => $data['date'],
                'passengers' => max(1, (int) collect($items)->max('passengers')),
                'currency_code' => $currency['code'],
                'currency_symbol' => $currency['symbol'],
                'base_amount' => $sum('fee'),
                'service_fee' => $sum('service_charge'),
                'tax_amount' => $sum('tax'),
                'total_amount' => $sum('amount'),
                'details' => $this->detailsFor($data, $items, $visaBookings, $billName),
            ]);
            $this->combineVisas($invoice, $visaBookings);
            $this->forgetDraft();

            return $invoice;
        });
    }

    /**
     * Amendment: only the spelling of the names — the flight passengers' title,
     * first and last name, the visa applicants' first and last name (on their
     * visa booking too) and the name on the invoice. Nothing else changes.
     *
     * $data: lines (in the invoice's order, as the form sends them),
     * visa_names [visa uid => [application id => {first_name, last_name}]], bill_name.
     */
    public function amendNames(ServiceBooking $invoice, array $data): ServiceBooking
    {
        $d = $invoice->details ?? [];
        $text = fn ($v) => mb_substr(trim(is_scalar($v) ? (string) $v : ''), 0, 120);
        $sent = array_values($data['lines'] ?? []);

        return DB::transaction(function () use ($invoice, $d, $text, $sent, $data) {
            foreach ($d['items'] ?? [] as $i => $item) {
                // Flight passengers: names only, matched by their place in the list
                if (($item['service'] ?? '') === 'flight' && ! empty($item['flight']['passengers'])) {
                    $typed = $sent[$i]['flight']['passengers'] ?? [];
                    foreach ($item['flight']['passengers'] as $k => $p) {
                        if (! isset($typed[$k]) || trim((string) ($typed[$k]['first_name'] ?? '')) === '') {
                            continue;
                        }
                        $d['items'][$i]['flight']['passengers'][$k]['title'] = mb_substr($text($typed[$k]['title'] ?? ''), 0, 10);
                        $d['items'][$i]['flight']['passengers'][$k]['first_name'] = $text($typed[$k]['first_name']);
                        $d['items'][$i]['flight']['passengers'][$k]['last_name'] = $text($typed[$k]['last_name'] ?? '');
                    }
                }

                // Visa applicants: names on the visa booking's applications, then the line again
                if (($item['service'] ?? '') === 'visa' && ! empty($item['visa_booking'])) {
                    $this->renameApplicants($item['visa_booking'], $data['visa_names'][$item['visa_booking']] ?? []);
                    $visa = $this->visaLine($item['visa_booking']);
                    if ($visa) {
                        $d['items'][$i]['applicants'] = $visa['applicants'];
                        $d['items'][$i]['fields']['applicants'] = collect($visa['applicants'])->pluck('name')->implode(', ');
                    }
                }
            }

            // The name on the invoice (only when it isn't the client's own)
            if (! empty($d['bill_to']['name']) && $d['bill_to']['name'] !== $invoice->client?->name && trim((string) ($data['bill_name'] ?? '')) !== '') {
                $d['bill_to']['name'] = $text($data['bill_name']);
            }

            $invoice->update(['details' => $d]);
            $this->forgetDraft();

            return $invoice;
        });
    }

    /** Edit / Amendment: a visa line's applicants renamed (first and last name only) */
    public function renameApplicants(string $visaUid, array $names): void
    {
        if (! $names) {
            return;
        }
        $visa = $this->owned()->where('service', 'visa')->where('uid', $visaUid)->with('applications')->first();
        foreach ($visa?->applications ?? [] as $application) {
            $typed = $names[$application->id] ?? null;
            if (! is_array($typed) || trim((string) ($typed['first_name'] ?? '')) === '') {
                continue;
            }
            $application->update([
                'first_name' => mb_substr(trim((string) $typed['first_name']), 0, 120),
                'last_name' => mb_substr(trim((string) ($typed['last_name'] ?? '')), 0, 120),
            ]);
        }
    }

    /** The invoice's details as saved (the bill-to part, its lines and visa bookings) */
    private function detailsFor(array $data, array $items, array $visaBookings, string $billName): array
    {
        return [
            'title' => collect($items)->pluck('label')->unique()->implode(' · '),
            'package' => ! empty($data['package']),
            'living_in_uid' => $this->countryUid($data['living_in'] ?? null),
            // "To": the client, or the different name typed in, with the address as entered
            'bill_to' => [
                'name' => $billName,
                'lines' => array_values(array_filter(array_map('trim', preg_split('/\r?\n/', (string) ($data['bill_address'] ?? ''))))),
            ],
            'items' => $items,
            'visa_bookings' => collect($visaBookings)->pluck('uid')->all(),
        ];
    }

    /** The visa bookings are billed on this invoice (not as invoices of their own) */
    private function combineVisas(ServiceBooking $invoice, array $visaBookings): void
    {
        foreach ($visaBookings as $booking) {
            $booking->update(['details' => array_merge($booking->details ?? [], [
                'combined_invoice' => $invoice->invoice_number,
                'combined_invoice_uid' => $invoice->uid,
            ])]);
        }
    }

    /**
     * The form's lines checked and priced: [client, items, visa bookings, currency, bill name].
     * $current: the invoice being edited (its own visa bookings may stay on it).
     */
    private function build(array $data, ?ServiceBooking $current = null): array
    {
        $allowed = $this->types->allowedTypes();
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
                // Already billed on another invoice (on the one being edited it may stay)
                if (! empty($booking->details['combined_invoice']) && ($booking->details['combined_invoice_uid'] ?? null) !== $current?->uid) {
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

        // Living In sets the invoice's currency; every line is billed in it
        $livingIn = $this->countryUid($data['living_in'] ?? null);
        $currency = $livingIn
            ? $this->currencyFor($livingIn)
            : ($visaBookings
                ? ['code' => $visaBookings[0]->currency_code, 'symbol' => $visaBookings[0]->currency_symbol]
                : ['code' => config('currency.code', 'GBP'), 'symbol' => config('currency.symbol', '£')]);

        // A visa priced in another currency would be added up wrongly
        foreach ($visaBookings as $booking) {
            if ($booking->currency_code && strtoupper($booking->currency_code) !== strtoupper((string) $currency['code'])) {
                throw ValidationException::withMessages(['living_in' => "Visa booking {$booking->invoice_number} is priced in {$booking->currency_code}, but this invoice is in {$currency['code']}. Set Living In to match the visa, or remove the visa line and book it again."]);
            }
        }

        $billName = ! empty($data['different_name']) && trim((string) ($data['bill_name'] ?? '')) !== ''
            ? trim($data['bill_name']) : $client->name;

        return [$client, $items, $visaBookings, $currency, $billName];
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
                    // a Family passenger: which member (Edit opens it again with them chosen)
                    'member' => ($p['source'] ?? '') === 'family' && is_numeric($p['member'] ?? null) ? (string) (int) $p['member'] : '',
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

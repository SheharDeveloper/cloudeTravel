<?php

namespace App\Services;

use App\Models\Agency;
use App\Models\FinanceEntry;
use App\Models\ServiceBooking;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Auth;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;

/**
 * Finance & Accounting: the signed-in side's OWN invoices only.
 *
 *  - Superadmin: CloudTravel's invoices: to its own clients, and the trade
 *    (B2B) invoices it bills agencies. Agencies' invoices to their clients
 *    are not included. The "Billed to" table splits them: direct clients,
 *    then each agency (trade).
 *  - Agency: that agency's invoices to its clients, nothing else.
 *
 * Money is added up in one currency at a time (£ and ₹ are never mixed).
 * Rejected and cancelled invoices are counted, but not in the money totals.
 * Amounts per invoice come from InvoiceService::amounts(), so they match the
 * Invoices page.
 */
class FinanceService
{
    public const PAYMENT_STATUSES = ['paid' => 'Paid', 'partial' => 'Partly paid', 'unpaid' => 'Unpaid', 'refunded' => 'Refunded'];

    /** "Billed to" filter value for the superadmin's own clients (not trade). */
    public const CLIENTS = 'clients';

    private const VOID = ['rejected', 'cancelled'];

    public function __construct(protected InvoiceService $invoices, protected ContactInfoService $contactInfo)
    {
    }

    /** True for the superadmin side (CloudTravel), false for an agency. */
    public function isPlatform(): bool
    {
        return $this->contactInfo->currentOwner() instanceof User;
    }

    /**
     * The currencies invoiced in the period, most used first: [code, symbol,
     * count]; then those only used by passbook entries; else the default one.
     */
    public function currencies(array $filters): array
    {
        $list = $this->period($filters)
            ->selectRaw('currency_code, MAX(currency_symbol) as symbol, COUNT(*) as count')
            ->groupBy('currency_code')
            ->orderByDesc('count')
            ->get()
            ->map(fn ($r) => ['code' => (string) $r->currency_code, 'symbol' => (string) $r->symbol, 'count' => (int) $r->count])
            ->all();

        $codes = array_column($list, 'code');
        foreach ($this->entries()->selectRaw('currency_code, MAX(currency_symbol) as symbol')->groupBy('currency_code')->get() as $e) {
            if (! in_array($e->currency_code, $codes, true)) {
                $list[] = ['code' => (string) $e->currency_code, 'symbol' => (string) $e->symbol, 'count' => 0];
                $codes[] = $e->currency_code;
            }
        }
        if (! $list) {
            $list[] = ['code' => (string) config('currency.code', 'GBP'), 'symbol' => (string) config('currency.symbol', '£'), 'count' => 0];
        }

        return $list;
    }

    // ─── Profit ─────────────────────────────────────────────────────────────

    /**
     * Profit for the period (one currency):
     *  revenue  = what was invoiced, less VAT and discounts given (a refunded
     *             invoice: only the charges kept back);
     *  cost     = embassy fees (visa) + supplier costs (flight fare cost);
     *  gross    = revenue − cost;
     *  net      = gross + other income − expenses (passbook entries dated in
     *             the period; an embassy fee paid for an invoice is already its
     *             cost, so it is not counted again).
     */
    public function profit(array $filters): array
    {
        $bookings = $this->period($filters)->where('currency_code', $filters['currency'])->get();
        $paid = $this->costPaid($bookings->pluck('id')->all());

        $t = ['revenue' => 0.0, 'embassy' => 0.0, 'supplier' => 0.0, 'cost' => 0.0, 'gross' => 0.0, 'embassy_paid' => 0.0, 'embassy_due' => 0.0, 'supplier_paid' => 0.0, 'supplier_due' => 0.0];
        foreach ($bookings as $b) {
            if (in_array($b->status, self::VOID, true)) {
                continue;
            }
            $p = $this->profitOf($b, $this->invoices->amounts($b), $paid[$b->id] ?? []);
            $t['revenue'] += $p['revenue'];
            $t['embassy'] += $p['embassy_cost'];
            $t['supplier'] += $p['supplier_cost'];
            $t['cost'] += $p['cost'];
            $t['gross'] += $p['profit'];
            $t['embassy_paid'] += $p['embassy_paid'];
            $t['embassy_due'] += $p['embassy_due'];
            $t['supplier_paid'] += $p['supplier_paid'];
            $t['supplier_due'] += $p['supplier_due'];
        }

        // An embassy fee / vendor paid FOR an invoice is that invoice's cost (above), not an expense
        $entries = $this->entriesInPeriod($filters)->get(['direction', 'category', 'amount', 'service_booking_id']);
        $expenses = $entries->filter(fn ($e) => $e->direction === FinanceEntry::OUT && ! (in_array($e->category, FinanceEntry::COST_CATEGORIES, true) && $e->service_booking_id));
        $t['expenses'] = (float) $expenses->sum('amount');
        $t['expense_count'] = $expenses->count();
        $t['other_income'] = (float) $entries->where('direction', FinanceEntry::IN)->sum('amount');
        $t['net'] = $t['gross'] + $t['other_income'] - $t['expenses'];
        $t['margin'] = $t['revenue'] > 0 ? round($t['net'] / $t['revenue'] * 100, 1) : null;

        // Expenses by category (largest first)
        $t['by_category'] = $expenses->groupBy('category')
            ->map(fn ($g, $cat) => ['category' => $cat, 'label' => FinanceEntry::categoryLabel($cat), 'amount' => round((float) $g->sum('amount'), 2), 'count' => $g->count()])
            ->sortByDesc('amount')->values()->all();

        return array_map(fn ($v) => is_float($v) ? round($v, 2) : $v, $t);
    }

    /**
     * One invoice's profit. $paid: what the passbook shows paid for it
     * ['embassy' => …, 'supplier' => …]. The cost is what the invoice says
     * (embassy fee, flight fare cost) or, when more was paid (or the invoice
     * has no cost, e.g. a hotel), what was actually paid.
     */
    private function profitOf(ServiceBooking $b, array $a, array $paid): array
    {
        $embassyFee = $this->embassyCost($b);
        $supplierFee = $this->supplierCost($b);
        $refunded = $a['payment_status'] === 'refunded';
        // Deducted automatically once the client has paid something (unless paid by hand in the passbook)
        $auto = $this->autoDeducted($b, $a, $paid);
        $embassyPaid = (float) ($paid['embassy'] ?? 0) + $auto['embassy'];
        $supplierPaid = (float) ($paid['supplier'] ?? 0) + $auto['supplier'];

        if ($refunded) {
            // Refunded: only the charges kept back were earned; the cost is what was actually paid out
            $revenue = (float) ($b->details['refund']['total_charges'] ?? 0);
            $embassyCost = $embassyPaid;
            $supplierCost = $supplierPaid;
        } else {
            $revenue = $a['total'] - (float) $b->tax_amount - $a['discount_given'];
            $embassyCost = max($embassyFee, $embassyPaid);
            $supplierCost = max($supplierFee, $supplierPaid);
        }

        return [
            'revenue' => round($revenue, 2),
            'embassy_cost' => round($embassyCost, 2),
            'supplier_cost' => round($supplierCost, 2),
            'cost' => round($embassyCost + $supplierCost, 2),
            'profit' => round($revenue - $embassyCost - $supplierCost, 2),
            // To pay for this invoice, and what is paid of it (passbook)
            'embassy_fee' => round($embassyFee, 2),
            'embassy_paid' => round($embassyPaid, 2),
            'embassy_due' => $refunded ? 0.0 : round(max($embassyFee - $embassyPaid, 0), 2),
            'supplier_fee' => round($supplierFee, 2),
            'supplier_paid' => round($supplierPaid, 2),
            'supplier_due' => $refunded ? 0.0 : round(max($supplierFee - $supplierPaid, 0), 2),
            'embassy_auto' => $auto['embassy'] > 0,
            'supplier_auto' => $auto['supplier'] > 0,
        ];
    }

    /**
     * The embassy fee and vendor cost on the invoice are deducted in the
     * passbook automatically once the client has paid (on the day of the
     * first payment). Not when that cost was already paid by hand ("Deduct
     * embassy fee" / "Pay vendor"), nor on a refunded or void invoice.
     */
    private function autoDeducted(ServiceBooking $b, array $a, array $paid): array
    {
        if ($a['paid'] <= 0 || $a['payment_status'] === 'refunded' || in_array($b->status, self::VOID, true)) {
            return ['embassy' => 0.0, 'supplier' => 0.0];
        }

        return [
            'embassy' => isset($paid['embassy']) ? 0.0 : $this->embassyCost($b),
            'supplier' => isset($paid['supplier']) ? 0.0 : $this->supplierCost($b),
        ];
    }

    /** Embassy fees on the invoice: a visa booking's base amount, or the visa lines of a Create Invoice invoice. */
    private function embassyCost(ServiceBooking $b): float
    {
        if ($b->service === 'visa') {
            return (float) $b->base_amount;
        }
        if ($b->service === 'manual') {
            return (float) collect($b->details['items'] ?? [])->where('service', 'visa')->sum(fn ($i) => (float) ($i['fee'] ?? 0));
        }

        return 0.0;
    }

    /** Supplier costs entered on the invoice (a flight's fare cost). */
    private function supplierCost(ServiceBooking $b): float
    {
        return $b->service === 'manual'
            ? (float) collect($b->details['items'] ?? [])->sum(fn ($i) => (float) ($i['cost'] ?? 0))
            : 0.0;
    }

    /** Paid for each invoice (passbook): [invoice id => ['embassy' => …, 'supplier' => …]]. */
    private function costPaid(array $bookingIds): array
    {
        if (! $bookingIds) {
            return [];
        }

        $paid = [];
        $rows = $this->entries()
            ->whereIn('category', FinanceEntry::COST_CATEGORIES)
            ->whereIn('service_booking_id', $bookingIds)
            ->groupBy('service_booking_id', 'category')
            ->selectRaw('service_booking_id, category, SUM(amount) as paid')
            ->get();
        foreach ($rows as $r) {
            $paid[$r->service_booking_id][$r->category === 'embassy_fee' ? 'embassy' : 'supplier'] = (float) $r->paid;
        }

        return $paid;
    }

    // ─── Passbook ───────────────────────────────────────────────────────────

    /**
     * The passbook (one currency): money in (client payments, other income)
     * and out (refunds, expenses, embassy fees paid), oldest first, with the
     * running balance. Before the period: one opening balance line.
     */
    public function passbook(array $filters): array
    {
        $currency = $filters['currency'];
        $lines = collect();

        $bookings = $this->owned()
            ->whereNull('details->combined_invoice')
            ->where('currency_code', $currency)
            ->with('client:id,cid,name')
            ->get();
        $costPaid = $this->costPaid($bookings->pluck('id')->all());

        foreach ($bookings as $b) {
            $d = $b->details ?? [];
            $who = ! empty($d['b2b']) ? ($d['b2b']['agency_name'] ?? 'Agency') : ($b->client?->name ?? ($d['customer']['name'] ?? ''));
            $firstPayment = null;
            foreach ($this->invoices->paymentList($b) as $i => $p) {
                $amount = round((float) ($p['amount'] ?? 0), 2);
                if ($amount <= 0 || empty($p['paid_on'])) {
                    continue;
                }
                $firstPayment ??= ['date' => substr((string) $p['paid_on'], 0, 10), 'sort' => (string) ($p['recorded_at'] ?? $p['paid_on'])];
                $lines->push([
                    'key' => "pay-{$b->id}-{$i}",
                    'date' => substr((string) $p['paid_on'], 0, 10),
                    'sort' => (string) ($p['recorded_at'] ?? $p['paid_on']),
                    'kind' => 'payment',
                    'title' => 'Payment received',
                    'payee' => $who ?: null,
                    'detail' => collect($p['methods'] ?? [])->filter(fn ($v) => (float) $v > 0)->keys()->map(fn ($m) => InvoiceService::PAYMENT_MODES[$m] ?? $m)->implode(', '),
                    'invoice_number' => $b->invoice_number,
                    'invoice_uid' => $b->uid,
                    'in' => $amount,
                    'out' => 0.0,
                    'entry_uid' => null,
                ]);
            }

            // The embassy fee / vendor cost on the invoice, deducted automatically once the client has paid
            if ($firstPayment) {
                $auto = $this->autoDeducted($b, $this->invoices->amounts($b), $costPaid[$b->id] ?? []);
                $service = $b->service === 'manual' ? collect($d['items'] ?? [])->where('service', '!=', 'visa')->pluck('label')->filter()->unique()->implode(', ') : '';
                foreach (['embassy' => ['Embassy fee deducted', 'Embassy', 'embassy'], 'supplier' => ['Vendor cost deducted', $service ? "Vendor ({$service})" : 'Vendor / supplier', 'vendor']] as $type => [$title, $payee, $kind]) {
                    if ($auto[$type] <= 0) {
                        continue;
                    }
                    $lines->push([
                        'key' => "auto-{$type}-{$b->id}",
                        'date' => $firstPayment['date'],
                        'sort' => $firstPayment['sort'] . '~' . $type, // just after the payment
                        'kind' => $kind,
                        'title' => $title,
                        'payee' => $payee,
                        'detail' => 'Automatic, from the invoice',
                        'invoice_number' => $b->invoice_number,
                        'invoice_uid' => $b->uid,
                        'in' => 0.0,
                        'out' => round($auto[$type], 2),
                        'entry_uid' => null,
                    ]);
                }
            }
            if (! empty($d['refund']['refund_amount']) && (float) $d['refund']['refund_amount'] > 0) {
                $lines->push([
                    'key' => "ref-{$b->id}",
                    'date' => substr((string) ($d['refund']['at'] ?? $b->updated_at), 0, 10),
                    'sort' => (string) ($d['refund']['at'] ?? $b->updated_at),
                    'kind' => 'refund',
                    'title' => 'Refund to client',
                    'payee' => $who ?: null,
                    'detail' => InvoiceService::PAYMENT_MODES[$d['refund']['mode'] ?? ''] ?? '',
                    'invoice_number' => $b->invoice_number,
                    'invoice_uid' => $b->uid,
                    'in' => 0.0,
                    'out' => round((float) $d['refund']['refund_amount'], 2),
                    'entry_uid' => null,
                ]);
            }
        }

        foreach ($this->entries()->where('currency_code', $currency)->with('booking:id,uid,invoice_number')->get() as $e) {
            $lines->push([
                'key' => "ent-{$e->id}",
                'date' => $e->entry_date->toDateString(),
                'sort' => $e->entry_date->toDateString() . ' ' . $e->created_at?->format('H:i:s'),
                'kind' => $e->direction === FinanceEntry::IN ? 'income' : match ($e->category) { 'embassy_fee' => 'embassy', 'supplier' => 'vendor', default => 'expense' },
                'title' => FinanceEntry::categoryLabel($e->category),
                'payee' => $e->payee,
                'detail' => trim(implode(' · ', array_filter([$e->note, $e->reference ? "Ref {$e->reference}" : null, InvoiceService::PAYMENT_MODES[$e->payment_mode] ?? null]))),
                'invoice_number' => $e->booking?->invoice_number,
                'invoice_uid' => $e->booking?->uid,
                'in' => $e->direction === FinanceEntry::IN ? $e->amount : 0.0,
                'out' => $e->direction === FinanceEntry::OUT ? $e->amount : 0.0,
                'entry_uid' => $e->uid,
            ]);
        }

        $lines = $lines->sortBy([['date', 'asc'], ['sort', 'asc']])->values();
        $start = $filters['start'] ?? null;
        $end = $filters['end'] ?? null;

        $opening = round($lines->filter(fn ($l) => $start && $l['date'] < $start)->sum(fn ($l) => $l['in'] - $l['out']), 2);
        $rows = [];
        $balance = $opening;
        foreach ($lines as $l) {
            if (($start && $l['date'] < $start) || ($end && $l['date'] > $end)) {
                continue;
            }
            $balance = round($balance + $l['in'] - $l['out'], 2);
            unset($l['sort']);
            $rows[] = $l + ['balance' => $balance];
        }

        return [
            'opening' => $opening,
            'total_in' => round(collect($rows)->sum('in'), 2),
            'total_out' => round(collect($rows)->sum('out'), 2),
            'closing' => $balance,
            'rows' => $rows,
        ];
    }

    // ─── Dashboard ──────────────────────────────────────────────────────────

    public const BOOKING_STAGES = ['pending' => 'Pending', 'confirmed' => 'Confirmed', 'processing' => 'Processing', 'completed' => 'Completed', 'cancelled' => 'Cancelled', 'rejected' => 'Rejected'];

    /**
     * The dashboard (one currency): payment stages and booking stages of the
     * period's invoices, money in / out month by month, the latest passbook
     * lines and the largest amounts still owed.
     */
    public function dashboard(array $filters): array
    {
        $currency = $filters['currency'];
        $bookings = $this->period($filters)->where('currency_code', $currency)->get();

        // Payment stages: how many invoices, and how much, at each stage
        $payment = [];
        foreach (self::PAYMENT_STATUSES as $key => $label) {
            $payment[$key] = ['key' => $key, 'label' => $label, 'count' => 0, 'total' => 0.0, 'outstanding' => 0.0];
        }
        $booking = [];
        foreach ($bookings as $b) {
            $status = (string) ($b->status ?: 'pending');
            $booking[$status] ??= ['key' => $status, 'label' => self::BOOKING_STAGES[$status] ?? ucfirst($status), 'count' => 0];
            $booking[$status]['count']++;
            if (in_array($b->status, self::VOID, true)) {
                continue;
            }
            $a = $this->invoices->amounts($b);
            $p = &$payment[$a['payment_status']];
            $p['count']++;
            $p['total'] += $a['total'];
            $p['outstanding'] += $a['outstanding'];
            unset($p);
        }
        // Booking stages in their usual order, others after
        $order = array_flip(array_keys(self::BOOKING_STAGES));
        uasort($booking, fn ($x, $y) => ($order[$x['key']] ?? 99) <=> ($order[$y['key']] ?? 99));

        // Month by month: invoiced (by invoice date) and the passbook's money in / out
        $months = $this->months($filters);
        $monthly = array_fill_keys($months, null);
        foreach ($months as $m) {
            $monthly[$m] = ['month' => $m, 'invoiced' => 0.0, 'in' => 0.0, 'out' => 0.0];
        }
        $allTime = $this->owned()->whereNull('details->combined_invoice')->where('currency_code', $currency)
            ->whereDate('created_at', '>=', reset($months) . '-01')->get();
        foreach ($allTime as $b) {
            $m = $b->created_at?->format('Y-m');
            if ($m && isset($monthly[$m]) && ! in_array($b->status, self::VOID, true)) {
                $monthly[$m]['invoiced'] += $this->invoices->amounts($b)['total'];
            }
        }
        // …and the balance carried in from before the first month (for the balance line)
        $balanceBefore = 0.0;
        $firstMonth = reset($months);
        foreach ($this->passbook(['currency' => $currency])['rows'] as $row) {
            $m = substr($row['date'], 0, 7);
            if ($m < $firstMonth) {
                $balanceBefore += $row['in'] - $row['out'];
            } elseif (isset($monthly[$m])) {
                $monthly[$m]['in'] += $row['in'];
                $monthly[$m]['out'] += $row['out'];
            }
        }
        $running = $balanceBefore;
        foreach ($monthly as $m => $r) {
            $running += $r['in'] - $r['out'];
            $monthly[$m]['balance'] = round($running, 2);
        }

        // The passbook for the period: balance and the latest lines
        $book = $this->passbook($filters);

        // Largest amounts still owed
        $owed = $this->filteredRows(['currency' => $currency, 'start' => $filters['start'] ?? null, 'end' => $filters['end'] ?? null])
            ->filter(fn ($r) => ! $r['void'] && $r['outstanding'] > 0)
            ->sortByDesc('outstanding')->take(6)
            ->map(fn ($r) => array_intersect_key($r, array_flip(['uid', 'invoice_number', 'invoice_date', 'billed_to', 'service_name', 'total', 'paid', 'outstanding', 'payment_status'])))
            ->values()->all();

        $round = fn ($v) => is_float($v) ? round($v, 2) : $v;

        return [
            'payment_stages' => array_values(array_map(fn ($r) => array_map($round, $r), $payment)),
            'booking_stages' => array_values($booking),
            'monthly' => array_values(array_map(fn ($r) => array_map($round, $r), $monthly)),
            'cash' => ['opening' => $book['opening'], 'in' => $book['total_in'], 'out' => $book['total_out'], 'closing' => $book['closing']],
            'recent' => array_slice(array_reverse($book['rows']), 0, 8),
            'balance_before' => round($balanceBefore, 2),
            // Money out in the period by type (the pie)
            'out_by_kind' => collect($book['rows'])->where('out', '>', 0)->groupBy('kind')
                ->map(fn ($g, $kind) => ['kind' => $kind, 'amount' => round((float) $g->sum('out'), 2), 'count' => $g->count()])
                ->sortByDesc('amount')->values()->all(),
            'owed' => $owed,
        ];
    }

    /** The months the chart shows: the period's (at most the last 12), else the last 12 up to this month. */
    private function months(array $filters): array
    {
        // Immutable dates: every step is reassigned
        $end = \Carbon\CarbonImmutable::parse($filters['end'] ?? 'now')->startOfMonth();
        $start = ! empty($filters['start']) ? \Carbon\CarbonImmutable::parse($filters['start'])->startOfMonth() : $end->subMonths(11);
        if ($start > $end) {
            $start = $end;
        }
        if ($start < $end->subMonths(11)) {
            $start = $end->subMonths(11);
        }

        $months = [];
        for ($m = $start, $i = 0; $m <= $end && $i < 12; $m = $m->addMonth(), $i++) {
            $months[] = $m->format('Y-m');
        }

        return $months;
    }

    // ─── Expenses / income (passbook entries) ───────────────────────────────

    /** Adds an expense or other income. "Deduct embassy fee": category embassy_fee + the invoice's uid. */
    public function addEntry(array $data): FinanceEntry
    {
        $owner = $this->contactInfo->currentOwner();
        $booking = ! empty($data['invoice']) ? $this->find($data['invoice']) : null;
        $currency = $booking
            ? ['code' => $booking->currency_code, 'symbol' => $booking->currency_symbol]
            : ['code' => $data['currency_code'], 'symbol' => $this->symbolFor($data['currency_code'])];
        $by = Auth::guard('agency')->user() ?? Auth::guard('web')->user();

        return FinanceEntry::create([
            'owner_type' => $owner ? get_class($owner) : null,
            'owner_id' => $owner?->id,
            'direction' => $data['direction'],
            'category' => $data['category'],
            'payee' => trim((string) ($data['payee'] ?? '')) ?: null,
            'amount' => round((float) $data['amount'], 2),
            'currency_code' => $currency['code'],
            'currency_symbol' => $currency['symbol'],
            'entry_date' => $data['entry_date'],
            'payment_mode' => $data['payment_mode'] ?? null,
            'reference' => $data['reference'] ?? null,
            'note' => $data['note'] ?? null,
            'service_booking_id' => $booking?->id,
            'created_by_type' => $by ? get_class($by) : null,
            'created_by_id' => $by?->id,
        ]);
    }

    public function deleteEntry(string $uid): void
    {
        $this->entries()->where('uid', $uid)->firstOrFail()->delete();
    }

    /** The symbol of a currency used here (invoices / entries), else the default one. */
    private function symbolFor(string $code): string
    {
        foreach ($this->currencies([]) as $c) {
            if ($c['code'] === $code) {
                return $c['symbol'];
            }
        }

        return $code === config('currency.code', 'GBP') ? (string) config('currency.symbol', '£') : $code;
    }

    /** This side's own passbook entries. */
    private function entries(): Builder
    {
        $owner = $this->contactInfo->currentOwner();

        return FinanceEntry::query()
            ->where('owner_type', $owner ? get_class($owner) : null)
            ->where('owner_id', $owner?->id);
    }

    private function entriesInPeriod(array $filters): Builder
    {
        return $this->entries()
            ->where('currency_code', $filters['currency'])
            ->when(! empty($filters['start']), fn ($q) => $q->whereDate('entry_date', '>=', $filters['start']))
            ->when(! empty($filters['end']), fn ($q) => $q->whereDate('entry_date', '<=', $filters['end']));
    }

    /**
     * The totals for one currency and, for the superadmin, who it billed:
     * its direct clients, then each agency (trade invoices).
     */
    public function overview(array $filters): array
    {
        $bookings = $this->period($filters)
            ->where('currency_code', $filters['currency'])
            ->get(['id', 'status', 'total_amount', 'details']);

        $empty = fn () => ['count' => 0, 'total' => 0.0, 'paid' => 0.0, 'outstanding' => 0.0, 'refunded' => 0.0];
        $totals = $empty() + ['discount_given' => 0.0, 'void' => 0, 'trade_outstanding' => 0.0, 'statuses' => array_fill_keys(array_keys(self::PAYMENT_STATUSES), 0)];
        $clients = $empty();
        $trade = []; // agency id => figures

        foreach ($bookings as $b) {
            if (in_array($b->status, self::VOID, true)) {
                $totals['void']++;
                continue;
            }
            $a = $this->invoices->amounts($b);
            $b2bAgency = $b->details['b2b']['agency_id'] ?? null;

            $totals['count']++;
            $totals['total'] += $a['total'];
            $totals['paid'] += $a['paid'];
            $totals['discount_given'] += $a['discount_given'];
            $totals['outstanding'] += $a['outstanding'];
            $totals['refunded'] += $a['refunded'];
            $totals['statuses'][$a['payment_status']]++;

            if ($b2bAgency) {
                $totals['trade_outstanding'] += $a['outstanding'];
                $row = &$trade[(int) $b2bAgency];
            } else {
                $row = &$clients;
            }
            $row ??= $empty();
            $row['count']++;
            $row['total'] += $a['total'];
            $row['paid'] += $a['paid'];
            $row['outstanding'] += $a['outstanding'];
            $row['refunded'] += $a['refunded'];
            unset($row);
        }

        $round = fn (array $r) => array_map(fn ($v) => is_float($v) ? round($v, 2) : $v, $r);

        return [
            'totals' => $round($totals),
            // Superadmin only: direct clients, then every agency (also those with nothing in this period)
            'billed_to' => $this->isPlatform() ? [
                ['key' => self::CLIENTS, 'name' => 'Direct clients', 'type' => 'clients', 'figures' => $round($clients)],
                ...Agency::orderBy('agency_name')->get(['id', 'agency_name'])->map(fn (Agency $ag) => [
                    'key' => (string) $ag->id,
                    'name' => $ag->agency_name,
                    'type' => 'trade',
                    'figures' => $round($trade[$ag->id] ?? $empty()),
                ])->all(),
            ] : null,
        ];
    }

    /** The invoice list (one currency), filtered by who was billed, payment status and search. */
    public function invoiceList(array $filters, int $perPage): LengthAwarePaginator
    {
        $rows = $this->filteredRows($filters);
        $page = max(1, (int) ($filters['page'] ?? 1));

        return new LengthAwarePaginator(
            $rows->forPage($page, $perPage)->values(),
            $rows->count(),
            $perPage,
            $page,
            ['path' => request()->url(), 'query' => request()->query()],
        );
    }

    /** The same rows, all of them (for the CSV export). */
    public function exportRows(array $filters): Collection
    {
        return $this->filteredRows($filters);
    }

    /** One of this side's own invoices, to view its document. */
    public function find(string $uid): ServiceBooking
    {
        return $this->owned()->where('uid', $uid)->firstOrFail();
    }

    // ─── Internals ──────────────────────────────────────────────────────────

    /** This side's own invoices (the superadmin's, or the agency's). */
    private function owned(): Builder
    {
        $owner = $this->contactInfo->currentOwner();

        return ServiceBooking::query()
            ->where('owner_type', $owner ? get_class($owner) : null)
            ->where('owner_id', $owner?->id);
    }

    /** Own invoices in the date range (by invoice date); a visa billed on a Create Invoice invoice counts once. */
    private function period(array $filters): Builder
    {
        return $this->owned()
            ->whereNull('details->combined_invoice')
            ->when(! empty($filters['start']), fn ($q) => $q->whereDate('created_at', '>=', $filters['start']))
            ->when(! empty($filters['end']), fn ($q) => $q->whereDate('created_at', '<=', $filters['end']));
    }

    private function filteredRows(array $filters): Collection
    {
        $search = trim((string) ($filters['search'] ?? ''));
        $billedTo = $this->isPlatform() ? (string) ($filters['billed_to'] ?? '') : '';
        $status = (string) ($filters['payment_status'] ?? '');

        $bookings = $this->period($filters)
            ->where('currency_code', $filters['currency'])
            // Superadmin: its direct clients, or one agency's trade invoices
            ->when($billedTo === self::CLIENTS, fn ($q) => $q->whereNull('details->b2b'))
            ->when(ctype_digit($billedTo), fn ($q) => $q->where('details->b2b->agency_id', (int) $billedTo))
            ->when($search !== '', fn ($q) => $q->where(fn ($w) => $w
                ->where('invoice_number', 'like', "%{$search}%")
                ->orWhere('details->base_invoice_number', 'like', "%{$search}%")
                ->orWhere('details->customer->name', 'like', "%{$search}%")
                ->orWhere('details->b2b->agency_name', 'like', "%{$search}%")
                ->orWhereHas('client', fn ($c) => $c->where('name', 'like', "%{$search}%")->orWhere('cid', 'like', "%{$search}%"))))
            ->with('client:id,cid,name')
            ->latest('id')
            ->get();

        $paid = $this->costPaid($bookings->pluck('id')->all());

        return $bookings
            ->map(fn (ServiceBooking $b) => $this->row($b, $paid[$b->id] ?? []))
            ->when(isset(self::PAYMENT_STATUSES[$status]), fn ($rows) => $rows->filter(fn ($r) => ! $r['void'] && $r['payment_status'] === $status))
            ->values();
    }

    private function row(ServiceBooking $b, array $paid = []): array
    {
        $d = $b->details ?? [];
        $b2b = $d['b2b'] ?? null;
        $amounts = $this->invoices->amounts($b);
        $void = in_array($b->status, self::VOID, true);

        return [
            'uid' => $b->uid,
            'invoice_number' => $b->invoice_number,
            'invoice_date' => $b->created_at?->toIso8601String(),
            // client: to a client; trade: the superadmin billing an agency (B2B)
            'type' => $b2b ? 'trade' : 'client',
            'billed_to' => $b2b
                ? ($b2b['agency_name'] ?? 'Agency')
                : ($b->client?->name ?? ($d['customer']['name'] ?? null)),
            'billed_to_ref' => $b2b ? ($b2b['booking_invoice'] ?? null) : $b->client?->cid,
            'service_name' => $b->service === 'manual' && ! empty($d['items'])
                ? collect($d['items'])->map(fn ($i) => $i['label'] ?? (InvoiceService::SERVICES[$i['service'] ?? ''] ?? ucfirst((string) ($i['service'] ?? ''))))->filter()->unique()->implode(', ')
                : (InvoiceService::SERVICES[$b->service] ?? ucfirst($b->service)),
            'currency_symbol' => $b->currency_symbol,
            'void' => $void,
            'booking_status' => $b->status,
            // revenue, cost, profit, embassy_fee / embassy_paid / embassy_due (void: no profit)
            'profit' => $void ? null : $this->profitOf($b, $amounts, $paid),
        ] + $amounts;
    }
}

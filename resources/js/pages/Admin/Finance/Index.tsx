import { useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { ProtectedRoute } from '@/lib/ProtectedRoute';
import DatePicker from '@/components/DatePicker';
import FinanceDashboard, { DASHBOARD_STYLES, type DashboardData } from '@/components/finance/FinanceDashboard';

type Figures = { count: number; total: number; paid: number; outstanding: number; refunded: number };
type Totals = Figures & { discount_given: number; void: number; trade_outstanding: number; statuses: Record<string, number> };
type BilledToRow = { key: string; name: string; type: 'clients' | 'trade'; figures: Figures };
type Currency = { code: string; symbol: string; count: number };
type InvoiceProfit = {
    revenue: number; embassy_cost: number; supplier_cost: number; cost: number; profit: number;
    embassy_fee: number; embassy_paid: number; embassy_due: number;
    supplier_fee: number; supplier_paid: number; supplier_due: number;
    // Deducted automatically in the passbook (the client has paid; nothing recorded by hand)
    embassy_auto: boolean; supplier_auto: boolean;
};
type InvoiceRow = {
    uid: string; invoice_number: string; invoice_date: string | null; type: 'client' | 'trade';
    billed_to: string | null; billed_to_ref: string | null; service_name: string; currency_symbol: string;
    void: boolean; booking_status: string; total: number; paid: number; discount_given: number;
    outstanding: number; refunded: number; payment_status: 'paid' | 'partial' | 'unpaid' | 'refunded';
    profit: InvoiceProfit | null;
};
type Profit = {
    revenue: number; embassy: number; supplier: number; cost: number; gross: number; embassy_paid: number; embassy_due: number;
    supplier_paid: number; supplier_due: number;
    expenses: number; expense_count: number; other_income: number; net: number; margin: number | null;
    by_category: { category: string; label: string; amount: number; count: number }[];
};
type PassbookRow = {
    key: string; date: string; kind: 'payment' | 'refund' | 'income' | 'expense' | 'embassy' | 'vendor'; title: string; payee: string | null; detail: string;
    invoice_number: string | null; invoice_uid: string | null; in: number; out: number; balance: number; entry_uid: string | null;
};
type Passbook = { opening: number; total_in: number; total_out: number; closing: number; rows: PassbookRow[] };
type Paginated<T> = { data: T[]; total: number; from: number | null; to: number | null; current_page: number; last_page: number; links: { url: string | null; label: string; active: boolean }[] };
type Filters = { start: string | null; end: string | null; search: string; billed_to: string; payment_status: string; currency: string | null; per_page: number; tab: Tab };
type Tab = 'dashboard' | 'invoices' | 'passbook' | 'expenses';

interface Props {
    currencies: Currency[];
    // billed_to: superadmin only (direct clients, then each agency's trade invoices)
    overview: { totals: Totals; billed_to: BilledToRow[] | null };
    profit: Profit;
    invoices: Paginated<InvoiceRow> | null;
    passbook: Passbook | null;
    // Dashboard tab only
    dashboard: DashboardData | null;
    filters: Filters;
    paymentStatuses: Record<string, string>;
    // true: the superadmin (CloudTravel's own invoices); false: an agency (its own)
    isPlatform: boolean;
    canManage: boolean;
    expenseCategories: Record<string, string>;
    incomeCategories: Record<string, string>;
    paymentModes: Record<string, string>;
}

type EntryForm = {
    direction: 'in' | 'out'; category: string; payee: string; amount: string; entry_date: string; payment_mode: string;
    reference: string; note: string; invoice: string; invoice_label: string;
};

const STATUS_BADGE: Record<string, string> = { paid: 'bg-success', partial: 'bg-warning text-dark', unpaid: 'bg-danger', refunded: 'bg-secondary' };
const KIND: Record<PassbookRow['kind'], { icon: string; tone: string }> = {
    payment: { icon: 'fa-arrow-down', tone: 'success' },
    income: { icon: 'fa-plus', tone: 'success' },
    refund: { icon: 'fa-rotate-left', tone: 'secondary' },
    expense: { icon: 'fa-arrow-up', tone: 'danger' },
    embassy: { icon: 'fa-passport', tone: 'warning' },
    vendor: { icon: 'fa-handshake', tone: 'info' },
};
// Passbook filter: which lines to show
const PB_FILTERS: Record<string, { label: string; match: (r: PassbookRow) => boolean }> = {
    all: { label: 'All', match: () => true },
    in: { label: 'Money in', match: (r) => r.in > 0 },
    out: { label: 'Money out', match: (r) => r.out > 0 },
    embassy: { label: 'Embassy paid', match: (r) => r.kind === 'embassy' },
    vendor: { label: 'Vendors paid', match: (r) => r.kind === 'vendor' },
    expense: { label: 'Expenses', match: (r) => r.kind === 'expense' },
};

const today = () => new Date().toISOString().slice(0, 10);
const fmtDate = (d: string | null) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

const toQuery = (f: Partial<Filters>) =>
    new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v !== null && v !== undefined).map(([k, v]) => [k, String(v)])).toString();

/**
 * Finance & Accounting: the signed-in side's own invoices only — the
 * superadmin's (its clients + trade invoices to agencies) or the agency's.
 * Totals are in one currency at a time (the tabs). Profit = invoiced (less
 * VAT) − embassy / supplier costs − expenses. The Passbook lists money in
 * and out with the running balance; expenses and income are added here.
 */
export default function FinanceIndex() {
    const { currencies, overview, profit, invoices, passbook, dashboard, filters, paymentStatuses, isPlatform, canManage, expenseCategories, incomeCategories, paymentModes } = usePage().props as unknown as Props;
    const [form, setForm] = useState({ start: filters.start ?? '', end: filters.end ?? '', search: filters.search ?? '' });
    const [entry, setEntry] = useState<EntryForm | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);
    const symbol = currencies.find((c) => c.code === filters.currency)?.symbol ?? '';
    const money = (n: number) => `${n < 0 ? '−' : ''}${symbol}${Math.abs(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const go = (changes: Partial<Filters>) => {
        const next = { ...filters, ...form, ...changes };
        if (next.tab === 'dashboard') delete (next as Partial<Filters>).tab;
        router.get('/admin/finance', Object.fromEntries(new URLSearchParams(toQuery(next))), { preserveState: true, preserveScroll: true, replace: true });
    };
    const clear = () => {
        setForm({ start: '', end: '', search: '' });
        router.get('/admin/finance', { ...(filters.currency ? { currency: filters.currency } : {}), ...(filters.tab !== 'dashboard' ? { tab: filters.tab } : {}) }, { preserveScroll: true });
    };
    const hasFilters = !!(filters.start || filters.end || filters.search || filters.billed_to || filters.payment_status);
    const billedToName = overview.billed_to?.find((r) => r.key === filters.billed_to)?.name;
    const sum = (key: keyof Figures) => (overview.billed_to ?? []).reduce((s, r) => s + r.figures[key], 0);
    const exportQuery = toQuery({ ...filters, per_page: undefined, tab: undefined });

    const openEntry = (direction: 'in' | 'out', preset: Partial<EntryForm> = {}) => {
        setErrors({});
        setEntry({ direction, category: '', payee: '', amount: '', entry_date: today(), payment_mode: 'bank_transfer', reference: '', note: '', invoice: '', invoice_label: '', ...preset });
    };
    const deductEmbassy = (r: InvoiceRow) =>
        openEntry('out', {
            category: 'embassy_fee',
            // Auto-deducted: record the actual amount paid instead (it replaces the automatic line)
            amount: String(r.profit?.embassy_auto ? r.profit.embassy_fee : (r.profit?.embassy_due ?? '')),
            invoice: r.uid,
            invoice_label: `${r.invoice_number} · ${r.billed_to ?? ''}`,
            note: `Embassy fee for ${r.invoice_number}`,
        });
    // A vendor / supplier paid for this invoice (airline, hotel, transport…): the fare cost still to pay, if known
    const payVendor = (r: InvoiceRow) =>
        openEntry('out', {
            category: 'supplier',
            amount: r.profit?.supplier_auto ? String(r.profit.supplier_fee) : r.profit && r.profit.supplier_due > 0 ? String(r.profit.supplier_due) : '',
            invoice: r.uid,
            invoice_label: `${r.invoice_number} · ${r.billed_to ?? ''}`,
            note: `${r.service_name} for ${r.invoice_number}`,
        });
    const [pbFilter, setPbFilter] = useState('all');
    // Expenses tab: which payments out to show
    const [expFilter, setExpFilter] = useState('all');
    const pbRows = (passbook?.rows ?? []).filter(PB_FILTERS[pbFilter].match);
    const saveEntry = (e: React.FormEvent) => {
        e.preventDefault();
        if (!entry) return;
        setSaving(true);
        const { invoice_label: _label, ...data } = entry;
        router.post('/admin/finance/entries', { ...data, currency_code: filters.currency, invoice: data.invoice || null }, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => setEntry(null),
            onError: (errs) => setErrors(errs as Record<string, string>),
            onFinish: () => setSaving(false),
        });
    };
    const deleteEntry = (uid: string) => {
        if (!confirm('Delete this entry from the passbook?')) return;
        router.delete(`/admin/finance/entries/${uid}`, { preserveScroll: true, preserveState: true });
    };

    return (
        <ProtectedRoute>
            <Head title="Finance & Accounting" />
            <style>{STYLES}</style>

            <div className="page-title d-flex justify-content-between align-items-center flex-wrap gap-2">
                <div>
                    <h4 className="mb-0">Finance &amp; Accounting</h4>
                    <small className="text-muted">{isPlatform ? 'CloudTravel\'s own invoices: to its clients, and trade (B2B) invoices to agencies.' : 'Your agency\'s own invoices to its clients.'}</small>
                </div>
                <div className="d-flex gap-2 flex-wrap align-items-center">
                    {canManage && (
                        <>
                            <button type="button" className="btn btn-sm btn-danger" onClick={() => openEntry('out')}><i className="fa fa-minus-circle me-1"></i>Add Expense</button>
                            <button type="button" className="btn btn-sm btn-outline-success" onClick={() => openEntry('in')}><i className="fa fa-plus-circle me-1"></i>Add Income</button>
                        </>
                    )}
                    {currencies.length > 0 && (
                        <div className="btn-group" role="group" aria-label="Currency">
                            {currencies.map((c) => (
                                <button
                                    key={c.code}
                                    type="button"
                                    className={`btn btn-sm ${c.code === filters.currency ? 'btn-primary' : 'btn-outline-primary'}`}
                                    onClick={() => go({ currency: c.code, billed_to: '', payment_status: '' })}
                                >
                                    {c.symbol} {c.code} <span className="opacity-75">({c.count})</span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Period + search */}
            <div className="card h-auto mb-3">
                <div className="card-body">
                    <form className="row g-3 align-items-end" onSubmit={(e) => { e.preventDefault(); go({}); }}>
                        <div className="col-md-3">
                            <label className="form-label small text-muted">From</label>
                            <DatePicker value={form.start} onChange={(v) => setForm({ ...form, start: v })} maxDate={form.end || undefined} autoSelect={true} />
                        </div>
                        <div className="col-md-3">
                            <label className="form-label small text-muted">To</label>
                            <DatePicker value={form.end} onChange={(v) => setForm({ ...form, end: v })} minDate={form.start || undefined} autoSelect={true} />
                        </div>
                        <div className="col-md-4">
                            <label className="form-label small text-muted">Search invoices</label>
                            <input className="form-control" placeholder={isPlatform ? 'Invoice no, client name / ID, agency…' : 'Invoice no, client name / ID…'} value={form.search} onChange={(e) => setForm({ ...form, search: e.target.value })} />
                        </div>
                        <div className="col-md-2 d-flex gap-2">
                            <button type="submit" className="btn btn-primary flex-fill"><i className="fa fa-search me-1"></i>Apply</button>
                            {hasFilters && <button type="button" className="btn btn-outline-secondary" onClick={clear}>Clear</button>}
                        </div>
                    </form>
                </div>
            </div>

            {/* Tabs */}
            <ul className="nav nav-tabs fin-tabs mb-3">
                {([
                    ['dashboard', 'fa-gauge-high', 'Dashboard'],
                    ['invoices', 'fa-file-invoice', 'Invoices & Profit'],
                    ['passbook', 'fa-book', 'Passbook'],
                    ['expenses', 'fa-receipt', 'Expenses'],
                ] as [Tab, string, string][]).map(([key, icon, label]) => (
                    <li key={key} className="nav-item">
                        <button type="button" className={`nav-link ${filters.tab === key ? 'active' : ''}`} onClick={() => go({ tab: key })}>
                            <i className={`fa ${icon} me-1`}></i>{label}
                        </button>
                    </li>
                ))}
            </ul>

            {/* Dashboard: invoice totals, profit & loss, then the dashboard */}
            {filters.tab === 'dashboard' && (<>
            {/* Invoice totals */}
            <div className="row g-3 mb-3">
                <Stat label="Total Invoiced" value={money(overview.totals.total)} sub={`${overview.totals.count} invoice(s)`} icon="fa-file-invoice" tone="primary" />
                <Stat label="Received" value={money(overview.totals.paid)} sub={overview.totals.discount_given > 0 ? `+ ${money(overview.totals.discount_given)} discounts` : `${overview.totals.statuses.paid ?? 0} paid in full`} icon="fa-circle-check" tone="success" />
                <Stat label="Outstanding" value={money(overview.totals.outstanding)} sub={`${(overview.totals.statuses.unpaid ?? 0) + (overview.totals.statuses.partial ?? 0)} unpaid / part paid`} icon="fa-hourglass-half" tone="danger" />
                <Stat label="Refunded" value={money(overview.totals.refunded)} sub={`${overview.totals.statuses.refunded ?? 0} refunded${overview.totals.void ? ` · ${overview.totals.void} void` : ''}`} icon="fa-rotate-left" tone="secondary" />
                {isPlatform && <Stat label="Trade (B2B) Receivable" value={money(overview.totals.trade_outstanding)} sub="Owed to CloudTravel by agencies" icon="fa-building" tone="warning" />}
            </div>

            {/* Profit */}
            <div className="card h-auto mb-3">
                <div className="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
                    <h6 className="card-title mb-0"><i className="fa-solid fa-chart-line me-2 text-success"></i>Profit &amp; Loss</h6>
                    <small className="text-muted">Invoiced (less VAT &amp; discounts) − embassy &amp; supplier costs − expenses</small>
                </div>
                <div className="card-body">
                    <div className="fin-pl">
                        <PlBox label="Revenue (ex VAT)" value={money(profit.revenue)} />
                        <span className="fin-op">−</span>
                        <PlBox
                            label="Embassy & supplier cost"
                            value={money(profit.cost)}
                            sub={<>Embassy {money(profit.embassy)}{profit.supplier > 0 && <> · Supplier {money(profit.supplier)}</>}</>}
                            tone="warning"
                        />
                        <span className="fin-op">=</span>
                        <PlBox label="Gross Profit" value={money(profit.gross)} tone={profit.gross >= 0 ? 'success' : 'danger'} />
                        {profit.other_income > 0 && (
                            <>
                                <span className="fin-op">+</span>
                                <PlBox label="Other income" value={money(profit.other_income)} tone="success" />
                            </>
                        )}
                        <span className="fin-op">−</span>
                        <PlBox label="Expenses" value={money(profit.expenses)} sub={`${profit.expense_count} entr${profit.expense_count === 1 ? 'y' : 'ies'}`} tone="danger" />
                        <span className="fin-op">=</span>
                        <PlBox
                            label="Net Profit"
                            value={money(profit.net)}
                            sub={profit.margin !== null ? `${profit.margin}% margin` : undefined}
                            tone={profit.net >= 0 ? 'success' : 'danger'}
                            strong
                        />
                    </div>
                    <div className="d-flex flex-wrap gap-3 mt-3 small">
                        <span className="text-muted">
                            <i className="fa fa-passport me-1 text-warning"></i>Embassy fees paid: <b>{money(profit.embassy_paid)}</b>
                            {profit.embassy_due > 0 && <> · still to pay: <b className="text-danger">{money(profit.embassy_due)}</b></>}
                        </span>
                        <span className="text-muted">
                            <i className="fa fa-handshake me-1 text-info"></i>Vendors paid: <b>{money(profit.supplier_paid)}</b>
                            {profit.supplier_due > 0 && <> · still to pay: <b className="text-danger">{money(profit.supplier_due)}</b></>}
                        </span>
                        {profit.by_category.map((c) => (
                            <span key={c.category} className="badge bg-light text-dark border fw-normal">{c.label}: <b>{money(c.amount)}</b></span>
                        ))}
                    </div>
                </div>
            </div>

            {dashboard && (
                <FinanceDashboard
                    data={dashboard}
                    categories={profit.by_category}
                    money={money}
                    onTab={(tab) => go({ tab })}
                    canManage={canManage}
                    onAddExpense={() => openEntry('out')}
                />
            )}
            </>)}

            {/* Superadmin: who it billed — its direct clients, then each agency (trade invoices) */}
            {isPlatform && overview.billed_to && filters.tab === 'invoices' && (
                <div className="card h-auto mb-3">
                    <div className="card-header d-flex justify-content-between align-items-center">
                        <h6 className="card-title mb-0">Billed To: clients &amp; agencies</h6>
                        <small className="text-muted">Click a row to see its invoices below</small>
                    </div>
                    <div className="card-body p-0">
                        <div className="table-responsive">
                            <table className="table table-hover mb-0 fin-table">
                                <thead>
                                    <tr>
                                        <th>Billed To</th>
                                        <th>Type</th>
                                        <th className="text-end">Invoices</th>
                                        <th className="text-end">Invoiced</th>
                                        <th className="text-end">Received</th>
                                        <th className="text-end">Outstanding</th>
                                        <th className="text-end">Refunded</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {overview.billed_to.map((r) => (
                                        <tr key={r.key} className={`fin-row ${filters.billed_to === r.key ? 'table-active' : ''} ${r.type === 'trade' ? 'fin-trade' : ''}`} onClick={() => go({ billed_to: filters.billed_to === r.key ? '' : r.key })}>
                                            <td className="fw-semibold">
                                                <i className={`fa ${r.type === 'clients' ? 'fa-users text-primary' : 'fa-building text-muted'} me-2`}></i>{r.name}
                                            </td>
                                            <td>{r.type === 'clients' ? <span className="badge bg-primary">Clients</span> : <span className="badge bg-dark">Trade (B2B)</span>}</td>
                                            <td className="text-end">{r.figures.count}</td>
                                            <td className="text-end">{money(r.figures.total)}</td>
                                            <td className="text-end text-success">{money(r.figures.paid)}</td>
                                            <td className={`text-end ${r.figures.outstanding > 0 ? 'text-danger fw-semibold' : ''}`}>{money(r.figures.outstanding)}</td>
                                            <td className="text-end">{money(r.figures.refunded)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot>
                                    <tr className="fw-bold">
                                        <td colSpan={2}>Total</td>
                                        <td className="text-end">{sum('count')}</td>
                                        <td className="text-end">{money(sum('total'))}</td>
                                        <td className="text-end">{money(sum('paid'))}</td>
                                        <td className="text-end">{money(sum('outstanding'))}</td>
                                        <td className="text-end">{money(sum('refunded'))}</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {filters.tab === 'invoices' && invoices && (
                <div className="card h-auto fin-tab-card">
                    <div className="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
                        <div className="d-flex align-items-center gap-2 flex-wrap">
                            <h6 className="card-title mb-0">All Invoices</h6>
                            {billedToName && (
                                <span className="badge bg-primary">
                                    {billedToName}
                                    <button type="button" className="btn-close btn-close-white ms-2" style={{ fontSize: 8 }} aria-label="Show all" onClick={() => go({ billed_to: '' })}></button>
                                </span>
                            )}
                        </div>
                        <div className="d-flex gap-2 flex-wrap">
                            <select className="form-select form-select-sm" style={{ width: 175 }} value={filters.payment_status} onChange={(e) => go({ payment_status: e.target.value })}>
                                <option value="">All payments</option>
                                {Object.entries(paymentStatuses).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                            </select>
                            <select className="form-select form-select-sm" style={{ width: 135 }} value={filters.per_page} onChange={(e) => go({ per_page: Number(e.target.value) })}>
                                {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n} / page</option>)}
                            </select>
                            <a href={`/admin/finance/export?${exportQuery}`} className="btn btn-success btn-sm"><i className="fa fa-file-csv me-1"></i>Export CSV</a>
                        </div>
                    </div>
                    <div className="card-body p-0">
                        <div className="table-responsive">
                            <table className="table table-hover mb-0 align-middle fin-table">
                                <thead>
                                    <tr>
                                        <th>Invoice</th>
                                        <th>Date</th>
                                        <th>Billed To</th>
                                        <th>Service</th>
                                        <th className="text-end">Total</th>
                                        <th className="text-end">Received</th>
                                        <th className="text-end">Outstanding</th>
                                        <th className="text-end">Cost</th>
                                        <th className="text-end">Profit</th>
                                        <th>Status</th>
                                        <th></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {invoices.data.length === 0 && (
                                        <tr><td colSpan={11} className="text-center text-muted py-4">No invoices match.</td></tr>
                                    )}
                                    {invoices.data.map((r) => (
                                        <tr key={r.uid} className={r.void ? 'text-muted' : ''}>
                                            <td className="fw-semibold">
                                                {r.invoice_number}
                                                {r.type === 'trade' && <span className="badge bg-dark ms-1">B2B</span>}
                                            </td>
                                            <td>{fmtDate(r.invoice_date)}</td>
                                            <td>
                                                {r.billed_to ?? '—'}
                                                {r.billed_to_ref && <div className="small text-muted">{r.billed_to_ref}</div>}
                                            </td>
                                            <td>{r.service_name}</td>
                                            <td className="text-end">{r.currency_symbol}{r.total.toFixed(2)}</td>
                                            <td className="text-end text-success">{r.currency_symbol}{r.paid.toFixed(2)}</td>
                                            <td className={`text-end ${r.outstanding > 0 && !r.void ? 'text-danger fw-semibold' : ''}`}>{r.currency_symbol}{r.outstanding.toFixed(2)}</td>
                                            <td className="text-end">
                                                {r.profit ? (
                                                    <>
                                                        {r.currency_symbol}{r.profit.cost.toFixed(2)}
                                                        {r.profit.embassy_fee > 0 && (
                                                            <div className={`small ${r.profit.embassy_due > 0 ? 'text-danger' : 'text-success'}`}>
                                                                {r.profit.embassy_due > 0
                                                                    ? <>Embassy due {r.currency_symbol}{r.profit.embassy_due.toFixed(2)}</>
                                                                    : <><i className="fa fa-check me-1"></i>Embassy {r.profit.embassy_auto ? 'deducted (auto)' : 'paid'}</>}
                                                            </div>
                                                        )}
                                                        {(r.profit.supplier_fee > 0 || r.profit.supplier_paid > 0) && (
                                                            <div className={`small ${r.profit.supplier_due > 0 ? 'text-danger' : 'text-success'}`}>
                                                                {r.profit.supplier_due > 0
                                                                    ? <>Vendor due {r.currency_symbol}{r.profit.supplier_due.toFixed(2)}</>
                                                                    : <><i className="fa fa-check me-1"></i>Vendor {r.profit.supplier_auto ? 'deducted (auto)' : `paid ${r.currency_symbol}${r.profit.supplier_paid.toFixed(2)}`}</>}
                                                            </div>
                                                        )}
                                                    </>
                                                ) : '—'}
                                            </td>
                                            <td className={`text-end fw-semibold ${r.profit ? (r.profit.profit >= 0 ? 'text-success' : 'text-danger') : ''}`}>
                                                {r.profit ? `${r.profit.profit < 0 ? '−' : ''}${r.currency_symbol}${Math.abs(r.profit.profit).toFixed(2)}` : '—'}
                                            </td>
                                            <td>
                                                {r.void
                                                    ? <span className="badge bg-light text-dark border">{r.booking_status === 'rejected' ? 'Rejected' : 'Cancelled'}</span>
                                                    : <span className={`badge ${STATUS_BADGE[r.payment_status]}`}>{paymentStatuses[r.payment_status]}</span>}
                                            </td>
                                            <td className="text-end">
                                                <div className="d-inline-flex gap-1">
                                                    {canManage && r.profit && (r.profit.embassy_due > 0 || r.profit.embassy_auto) && (
                                                        <button type="button" className="btn btn-outline-warning btn-sm" title="Deduct embassy fee (paid to the embassy)" onClick={() => deductEmbassy(r)}>
                                                            <i className="fa fa-passport"></i>
                                                        </button>
                                                    )}
                                                    {canManage && r.profit && (
                                                        <button type="button" className={`btn btn-sm ${r.profit.supplier_due > 0 ? 'btn-outline-danger' : 'btn-outline-info'}`} title="Pay vendor / supplier (airline, hotel…)" onClick={() => payVendor(r)}>
                                                            <i className="fa fa-handshake"></i>
                                                        </button>
                                                    )}
                                                    <a href={`/admin/finance/invoices/${r.uid}`} target="_blank" rel="noreferrer" className="btn btn-outline-primary btn-sm" title="View invoice">
                                                        <i className="fa fa-eye"></i>
                                                    </a>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                    <div className="card-footer d-flex justify-content-between align-items-center flex-wrap gap-2">
                        <small className="text-muted">Showing {invoices.from ?? 0}–{invoices.to ?? 0} of {invoices.total}</small>
                        {invoices.last_page > 1 && (
                            <ul className="pagination pagination-sm mb-0">
                                {invoices.links.map((link, idx) => (
                                    <li key={idx} className={`page-item ${link.active ? 'active' : ''} ${link.url ? '' : 'disabled'}`}>
                                        <button type="button" className="page-link" onClick={() => link.url && router.visit(link.url, { preserveState: true, preserveScroll: true })} dangerouslySetInnerHTML={{ __html: link.label }} />
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
            )}

            {filters.tab === 'passbook' && passbook && (
                <div className="card h-auto fin-tab-card">
                    <div className="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
                        <div>
                            <h6 className="card-title mb-0">Passbook ({filters.currency})</h6>
                            <small className="text-muted">Client payments, refunds, embassy fees paid, expenses and other income — with the running balance.</small>
                        </div>
                        <div className="d-flex gap-2 flex-wrap">
                            <div className="btn-group btn-group-sm" role="group" aria-label="Show">
                                {Object.entries(PB_FILTERS).map(([k, f]) => (
                                    <button key={k} type="button" className={`btn ${pbFilter === k ? 'btn-dark' : 'btn-outline-secondary'}`} onClick={() => setPbFilter(k)}>{f.label}</button>
                                ))}
                            </div>
                            <a href={`/admin/finance/passbook/export?${exportQuery}`} className="btn btn-success btn-sm"><i className="fa fa-file-csv me-1"></i>Export CSV</a>
                        </div>
                    </div>
                    <div className="card-body p-0">
                        <div className="table-responsive">
                            <table className="table mb-0 align-middle fin-table fin-passbook">
                                <thead>
                                    <tr>
                                        <th>Date</th>
                                        <th>Particulars</th>
                                        <th>Paid To / From</th>
                                        <th>Invoice</th>
                                        <th className="text-end">Money In</th>
                                        <th className="text-end">Money Out</th>
                                        <th className="text-end">Balance</th>
                                        <th></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr className="fin-balance-row">
                                        <td>{filters.start ? fmtDate(filters.start) : ''}</td>
                                        <td colSpan={5} className="fw-semibold">Opening balance</td>
                                        <td className="text-end fw-bold">{money(passbook.opening)}</td>
                                        <td></td>
                                    </tr>
                                    {pbRows.length === 0 && (
                                        <tr><td colSpan={8} className="text-center text-muted py-4">No money {pbFilter === 'all' ? 'in or out' : `(${PB_FILTERS[pbFilter].label.toLowerCase()})`} in this period.</td></tr>
                                    )}
                                    {pbRows.map((r) => (
                                        <tr key={r.key}>
                                            <td>{fmtDate(r.date)}</td>
                                            <td style={{ whiteSpace: 'normal', minWidth: 220 }}>
                                                <i className={`fa ${KIND[r.kind].icon} text-${KIND[r.kind].tone} me-2`}></i>
                                                <span className="fw-semibold">{r.title}</span>
                                                {r.detail && <div className="small text-muted ms-4">{r.detail}</div>}
                                            </td>
                                            <td style={{ whiteSpace: 'normal' }}>
                                                {r.payee
                                                    ? <><small className="text-muted d-block">{r.in > 0 ? 'From' : 'Paid to'}</small>{r.payee}</>
                                                    : '—'}
                                            </td>
                                            <td>
                                                {r.invoice_uid
                                                    ? <a href={`/admin/finance/invoices/${r.invoice_uid}`} target="_blank" rel="noreferrer">{r.invoice_number}</a>
                                                    : '—'}
                                            </td>
                                            <td className="text-end text-success">{r.in ? money(r.in) : ''}</td>
                                            <td className="text-end text-danger">{r.out ? money(r.out) : ''}</td>
                                            <td className={`text-end fw-semibold ${r.balance < 0 ? 'text-danger' : ''}`}>{money(r.balance)}</td>
                                            <td className="text-end">
                                                {canManage && r.entry_uid && (
                                                    <button type="button" className="btn btn-link btn-sm text-danger p-0" title="Delete entry" onClick={() => deleteEntry(r.entry_uid!)}>
                                                        <i className="fa fa-trash"></i>
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot>
                                    <tr className="fin-balance-row fw-bold">
                                        <td>{filters.end ? fmtDate(filters.end) : ''}</td>
                                        <td colSpan={3}>Closing balance</td>
                                        <td className="text-end text-success">{money(passbook.total_in)}</td>
                                        <td className="text-end text-danger">{money(passbook.total_out)}</td>
                                        <td className={`text-end ${passbook.closing < 0 ? 'text-danger' : ''}`}>{money(passbook.closing)}</td>
                                        <td></td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* Expenses: everything paid out in the period (expenses, embassy fees, vendors, refunds) */}
            {filters.tab === 'expenses' && passbook && (() => {
                const out = passbook.rows.filter((r) => r.out > 0);
                const shown = out.filter((r) => expFilter === 'all' || r.kind === expFilter);
                const byKind = (k: string) => out.filter((r) => r.kind === k).reduce((s, r) => s + r.out, 0);
                const total = out.reduce((s, r) => s + r.out, 0);
                const kinds: [string, string, string, string][] = [
                    ['expense', 'Expenses', 'fa-receipt', 'danger'],
                    ['embassy', 'Embassy fees', 'fa-passport', 'warning'],
                    ['vendor', 'Vendors / suppliers', 'fa-handshake', 'info'],
                    ['refund', 'Refunds to clients', 'fa-rotate-left', 'secondary'],
                ];
                return (
                    <>
                        <div className="row g-3 mb-3">
                            <Stat label="Total money out" value={money(total)} sub={`${out.length} payment(s)`} icon="fa-arrow-up" tone="dark" />
                            {kinds.map(([k, label, icon, tone]) => (
                                <Stat key={k} label={label} value={money(byKind(k))} sub={`${out.filter((r) => r.kind === k).length} payment(s)`} icon={icon} tone={tone} />
                            ))}
                        </div>
                        {profit.by_category.length > 0 && (
                            <div className="card h-auto mb-3">
                                <div className="card-header"><h6 className="card-title mb-0">Expenses by category</h6></div>
                                <div className="card-body d-flex flex-wrap gap-2">
                                    {profit.by_category.map((c) => (
                                        <span key={c.category} className="badge bg-light text-dark border fw-normal fs-6 px-3 py-2">{c.label}: <b>{money(c.amount)}</b> <span className="text-muted">({c.count})</span></span>
                                    ))}
                                </div>
                            </div>
                        )}
                        <div className="card h-auto fin-tab-card">
                            <div className="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
                                <div>
                                    <h6 className="card-title mb-0">Money out ({filters.currency})</h6>
                                    <small className="text-muted">Expenses you added, embassy fees and vendor costs (automatic or paid by hand) and refunds.</small>
                                </div>
                                <div className="d-flex gap-2 flex-wrap">
                                    <div className="btn-group btn-group-sm" role="group" aria-label="Show">
                                        {[['all', 'All'], ...kinds.map(([k, l]) => [k, l])].map(([k, l]) => (
                                            <button key={k} type="button" className={`btn ${expFilter === k ? 'btn-dark' : 'btn-outline-secondary'}`} onClick={() => setExpFilter(k)}>{l}</button>
                                        ))}
                                    </div>
                                    {canManage && <button type="button" className="btn btn-danger btn-sm" onClick={() => openEntry('out')}><i className="fa fa-minus-circle me-1"></i>Add Expense</button>}
                                </div>
                            </div>
                            <div className="card-body p-0">
                                <div className="table-responsive">
                                    <table className="table mb-0 align-middle fin-table fin-passbook">
                                        <thead>
                                            <tr><th>Date</th><th>Particulars</th><th>Paid To</th><th>Invoice</th><th className="text-end">Amount</th><th></th></tr>
                                        </thead>
                                        <tbody>
                                            {shown.length === 0 && <tr><td colSpan={6} className="text-center text-muted py-4">Nothing paid out in this period.</td></tr>}
                                            {shown.map((r) => (
                                                <tr key={r.key}>
                                                    <td>{fmtDate(r.date)}</td>
                                                    <td style={{ whiteSpace: 'normal', minWidth: 220 }}>
                                                        <i className={`fa ${KIND[r.kind].icon} text-${KIND[r.kind].tone} me-2`}></i>
                                                        <span className="fw-semibold">{r.title}</span>
                                                        {r.detail && <div className="small text-muted ms-4">{r.detail}</div>}
                                                    </td>
                                                    <td style={{ whiteSpace: 'normal' }}>{r.payee ?? '—'}</td>
                                                    <td>{r.invoice_uid ? <a href={`/admin/finance/invoices/${r.invoice_uid}`} target="_blank" rel="noreferrer">{r.invoice_number}</a> : '—'}</td>
                                                    <td className="text-end text-danger fw-semibold">{money(r.out)}</td>
                                                    <td className="text-end">
                                                        {canManage && r.entry_uid && (
                                                            <button type="button" className="btn btn-link btn-sm text-danger p-0" title="Delete entry" onClick={() => deleteEntry(r.entry_uid!)}><i className="fa fa-trash"></i></button>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                        <tfoot>
                                            <tr className="fin-balance-row fw-bold">
                                                <td colSpan={4}>Total {expFilter !== 'all' ? `(${kinds.find(([k]) => k === expFilter)?.[1]})` : ''}</td>
                                                <td className="text-end text-danger">{money(shown.reduce((s, r) => s + r.out, 0))}</td>
                                                <td></td>
                                            </tr>
                                        </tfoot>
                                    </table>
                                </div>
                            </div>
                        </div>
                    </>
                );
            })()}

            {/* Add expense / income */}
            {entry && (
                <>
                    <div className="modal fade show d-block" tabIndex={-1} role="dialog" onClick={() => !saving && setEntry(null)}>
                        <div className="modal-dialog modal-dialog-centered" role="document" onClick={(e) => e.stopPropagation()}>
                            <form className="modal-content" onSubmit={saveEntry}>
                                <div className="modal-header">
                                    <h5 className="modal-title">
                                        {entry.invoice
                                            ? (entry.category === 'embassy_fee' ? 'Deduct embassy fee' : 'Pay vendor / supplier')
                                            : entry.direction === 'out' ? 'Add Expense' : 'Add Income'}
                                    </h5>
                                    <button type="button" className="btn-close" aria-label="Close" onClick={() => setEntry(null)}></button>
                                </div>
                                <div className="modal-body">
                                    {entry.invoice && (
                                        <div className="alert alert-warning py-2 small">
                                            <i className={`fa ${entry.category === 'embassy_fee' ? 'fa-passport' : 'fa-handshake'} me-1`}></i>For invoice <b>{entry.invoice_label}</b>. It is taken out of the passbook (in place of the automatic deduction) and counted as this invoice's cost, not again as an expense.
                                        </div>
                                    )}
                                    <div className="row g-3">
                                        <div className="col-md-6">
                                            <label className="form-label">Category <span className="text-danger">*</span></label>
                                            <select className={`form-select ${errors.category ? 'is-invalid' : ''}`} value={entry.category} onChange={(e) => setEntry({ ...entry, category: e.target.value })} disabled={!!entry.invoice}>
                                                <option value="">Choose…</option>
                                                {Object.entries(entry.direction === 'out' ? expenseCategories : incomeCategories).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                                            </select>
                                            {errors.category && <div className="invalid-feedback">{errors.category}</div>}
                                        </div>
                                        <div className="col-md-6">
                                            <label className="form-label">Amount ({symbol}) <span className="text-danger">*</span></label>
                                            <input type="number" step="0.01" min="0.01" className={`form-control ${errors.amount ? 'is-invalid' : ''}`} value={entry.amount} onChange={(e) => setEntry({ ...entry, amount: e.target.value })} />
                                            {errors.amount && <div className="invalid-feedback">{errors.amount}</div>}
                                        </div>
                                        <div className="col-md-6">
                                            <label className="form-label">Date <span className="text-danger">*</span></label>
                                            <DatePicker value={entry.entry_date} onChange={(v) => setEntry({ ...entry, entry_date: v })} autoSelect={true} />
                                            {errors.entry_date && <div className="text-danger small">{errors.entry_date}</div>}
                                        </div>
                                        <div className="col-md-6">
                                            <label className="form-label">Paid by</label>
                                            <select className="form-select" value={entry.payment_mode} onChange={(e) => setEntry({ ...entry, payment_mode: e.target.value })}>
                                                <option value="">—</option>
                                                {Object.entries(paymentModes).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                                            </select>
                                        </div>
                                        <div className="col-12">
                                            <label className="form-label">{entry.direction === 'out' ? 'Paid to' : 'Received from'}</label>
                                            <input
                                                className="form-control"
                                                maxLength={120}
                                                placeholder={entry.category === 'embassy_fee' ? 'e.g. High Commission of India / VFS Global' : entry.direction === 'out' ? 'Vendor / supplier name (airline, hotel, landlord…)' : 'Name'}
                                                value={entry.payee}
                                                onChange={(e) => setEntry({ ...entry, payee: e.target.value })}
                                            />
                                        </div>
                                        <div className="col-12">
                                            <label className="form-label">Reference</label>
                                            <input className="form-control" maxLength={120} placeholder="Receipt / transaction no." value={entry.reference} onChange={(e) => setEntry({ ...entry, reference: e.target.value })} />
                                        </div>
                                        <div className="col-12">
                                            <label className="form-label">Note</label>
                                            <textarea className="form-control" rows={2} maxLength={500} value={entry.note} onChange={(e) => setEntry({ ...entry, note: e.target.value })} />
                                        </div>
                                    </div>
                                    {errors.invoice && <div className="text-danger small mt-2">{errors.invoice}</div>}
                                </div>
                                <div className="modal-footer">
                                    <button type="button" className="btn btn-outline-secondary" onClick={() => setEntry(null)} disabled={saving}>Cancel</button>
                                    <button type="submit" className={`btn ${entry.direction === 'out' ? 'btn-danger' : 'btn-success'}`} disabled={saving}>
                                        {saving ? 'Saving…' : 'Save'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                    <div className="modal-backdrop fade show"></div>
                </>
            )}
        </ProtectedRoute>
    );
}

function Stat({ label, value, sub, icon, tone }: { label: string; value: string; sub: string; icon: string; tone: string }) {
    return (
        <div className="col-12 col-sm-6 col-xl">
            <div className={`card h-100 fin-stat border-start border-4 border-${tone}`}>
                <div className="card-body py-3">
                    <div className="d-flex justify-content-between align-items-start">
                        <small className="text-muted">{label}</small>
                        <i className={`fa-solid ${icon} text-${tone}`}></i>
                    </div>
                    <div className="fs-5 fw-bold mt-1">{value}</div>
                    <small className="text-muted">{sub}</small>
                </div>
            </div>
        </div>
    );
}

function PlBox({ label, value, sub, tone = 'primary', strong = false }: { label: string; value: string; sub?: React.ReactNode; tone?: string; strong?: boolean }) {
    return (
        <div className={`fin-pl-box border-${tone} ${strong ? 'fin-pl-strong' : ''}`}>
            <small className="text-muted d-block">{label}</small>
            <div className={`fw-bold text-${tone === 'primary' ? 'dark' : tone} ${strong ? 'fs-4' : 'fs-5'}`}>{value}</div>
            {sub && <small className="text-muted">{sub}</small>}
        </div>
    );
}

const STYLES = DASHBOARD_STYLES + `
.fin-table th { white-space: nowrap; font-size: 12px; text-transform: uppercase; color: #475569; }
.fin-table td { white-space: nowrap; }
.fin-trade { background: #fffbeb; }
.fin-row { cursor: pointer; }
.fin-stat { height: auto; }
.fin-pl { display: flex; align-items: stretch; gap: 10px; flex-wrap: wrap; }
.fin-pl-box { flex: 1 1 150px; border: 1px solid #e2e8f0; border-top-width: 3px; border-radius: 8px; padding: 10px 14px; background: #fff; }
.fin-pl-strong { background: #f8fafc; }
.fin-op { align-self: center; font-size: 22px; font-weight: 700; color: #94a3b8; }
.fin-tabs .nav-link { cursor: pointer; font-weight: 600; }
.fin-tab-card { }
.fin-balance-row td { background: #f1f5f9 !important; }
.fin-passbook tbody tr:not(.fin-balance-row):hover td { background: #f8fafc; }
`;

import { useState } from 'react';
import { router } from '@inertiajs/react';
import ConfirmDialog from '@/components/ConfirmDialog';

interface B2bQuote {
    currency_symbol: string;
    passengers: number;
    embassy_fee: number;
    service_fee: number;
    tax_fee: number;
    taxes: { name: string; percent: number }[];
    base_amount: number;
    service_amount: number;
    tax_amount: number;
    total_amount: number;
    agency_total: number;
    agency_currency_symbol?: string;
}

interface B2bInvoiceSummary {
    uid: string;
    invoice_number: string;
    date: string | null;
    currency_symbol: string;
    base_amount: number;
    service_amount: number;
    tax_amount: number;
    total_amount: number;
    passengers: number;
    paid_amount: number;
    pending_amount: number;
    payment_status: 'paid' | 'partial' | 'unpaid' | 'refunded';
    agency: string | null;
}

export interface B2bData {
    invoice: B2bInvoiceSummary | null;
    quote: B2bQuote | null;
    can_generate: boolean;
    can_pay: boolean;
}

const money = (symbol: string, n: number) => `${symbol}${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const STATUS: Record<string, { label: string; cls: string }> = {
    paid: { label: 'Paid', cls: 'bg-success' },
    partial: { label: 'Partially paid', cls: 'bg-warning text-dark' },
    unpaid: { label: 'Unpaid', cls: 'bg-danger' },
    refunded: { label: 'Refunded', cls: 'bg-primary' },
};

/**
 * B2B Invoice: the superadmin bills the agency for this booking at the
 * superadmin's own price (embassy fee + service fee + tax, without the
 * agency's commission). Once generated it's locked — only payments are
 * recorded (superadmin). The agency views it.
 */
export default function B2bInvoiceTab({ applicationUid, data }: { applicationUid: string; data: B2bData }) {
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);
    const { invoice, quote } = data;

    const generate = () => {
        setBusy(true);
        router.post(`/admin/visa-applications/${applicationUid}/b2b-invoice`, {}, {
            preserveScroll: true,
            onFinish: () => {
                setBusy(false);
                setConfirming(false);
            },
        });
    };

    const breakdown = (q: { currency_symbol: string; passengers: number; base_amount: number; service_amount: number; tax_amount: number; total_amount: number }) => (
        <table className="table table-sm mb-0">
            <tbody>
                <tr><td>Embassy fee <small className="text-muted">× {q.passengers}</small></td><td className="text-end">{money(q.currency_symbol, q.base_amount)}</td></tr>
                <tr><td>Service fee <small className="text-muted">× {q.passengers}</small></td><td className="text-end">{money(q.currency_symbol, q.service_amount)}</td></tr>
                <tr><td>Tax</td><td className="text-end">{money(q.currency_symbol, q.tax_amount)}</td></tr>
                <tr className="fw-bold"><td>Total</td><td className="text-end">{money(q.currency_symbol, q.total_amount)}</td></tr>
            </tbody>
        </table>
    );

    return (
        <div className="card" style={{ height: 'auto' }}>
            <ConfirmDialog
                isOpen={confirming}
                title="Generate B2B invoice?"
                message={quote ? `An invoice of ${money(quote.currency_symbol, quote.total_amount)} will be issued to the agency. It can't be edited afterwards — only payments are recorded.` : ''}
                confirmText="Generate"
                loadingText="Generating..."
                isLoading={busy}
                onConfirm={generate}
                onCancel={() => setConfirming(false)}
            />
            <div className="card-header">
                <h6 className="card-title mb-0"><i className="fas fa-file-invoice me-2 text-primary"></i>B2B Invoice</h6>
                <small className="text-muted">Superadmin → agency, at the superadmin's price (without the agency's service charge).</small>
            </div>
            <div className="card-body">
                {invoice ? (
                    <div className="row g-4">
                        <div className="col-lg-6">
                            <div className="d-flex align-items-center gap-2 mb-2 flex-wrap">
                                <h5 className="mb-0">{invoice.invoice_number}</h5>
                                <span className="badge bg-dark"><i className="fa fa-lock me-1"></i>B2B · locked</span>
                                <span className={`badge ${STATUS[invoice.payment_status]?.cls ?? 'bg-secondary'}`}>{STATUS[invoice.payment_status]?.label ?? invoice.payment_status}</span>
                            </div>
                            <p className="small text-muted mb-3">
                                To <strong className="text-body">{invoice.agency ?? 'the agency'}</strong>
                                {invoice.date && <> · {new Date(invoice.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</>}
                            </p>
                            {breakdown({ ...invoice, currency_symbol: invoice.currency_symbol })}
                        </div>
                        <div className="col-lg-6">
                            <div className="border rounded p-3 h-100 d-flex flex-column">
                                <div className="d-flex justify-content-between"><span className="text-muted">Paid</span><strong className="text-success">{money(invoice.currency_symbol, invoice.paid_amount)}</strong></div>
                                <div className="d-flex justify-content-between mt-1"><span className="text-muted">Balance due</span><strong className={invoice.pending_amount > 0 ? 'text-danger' : ''}>{money(invoice.currency_symbol, invoice.pending_amount)}</strong></div>
                                <div className="alert alert-light border small mt-3 mb-3">
                                    <i className="fa fa-lock me-1"></i>Issued by the superadmin: it can't be edited, amended or refunded. {data.can_pay ? 'Record the agency\'s payments from Invoices → Pay.' : 'The superadmin records your payments.'}
                                </div>
                                <div className="d-flex flex-wrap gap-2 mt-auto">
                                    <a href={`/admin/invoices/${invoice.uid}`} className="btn btn-sm btn-outline-primary"><i className="fa fa-eye me-1"></i>View invoice</a>
                                    {data.can_pay && invoice.pending_amount > 0 && (
                                        <a href={`/admin/invoices?search=${encodeURIComponent(invoice.invoice_number)}`} className="btn btn-sm btn-success">
                                            <i className="fa fa-credit-card me-1"></i>Record payment
                                        </a>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                ) : quote ? (
                    <div className="row g-4">
                        <div className="col-lg-6">
                            <h6 className="fw-semibold">The superadmin's price for this booking</h6>
                            <p className="small text-muted mb-1">As set on the visa's cost — without the agency's service charge.</p>
                            <p className="small text-muted mb-2">
                                Per applicant: embassy fee {money(quote.currency_symbol, quote.embassy_fee)} · service fee {money(quote.currency_symbol, quote.service_fee)}
                                {quote.tax_fee > 0 && <> · tax {money(quote.currency_symbol, quote.tax_fee)}{quote.taxes.length ? ` (${quote.taxes.map((t) => `${t.name} ${t.percent}%`).join(', ')})` : ''}</>}
                            </p>
                            {breakdown(quote)}
                        </div>
                        <div className="col-lg-6">
                            <div className="border rounded p-3 h-100 d-flex flex-column">
                                <div className="small text-muted mb-1">The agency charged its client</div>
                                <div className="fw-semibold mb-3">{money(quote.agency_currency_symbol ?? quote.currency_symbol, quote.agency_total)} <small className="text-muted fw-normal">(its own price — not on the B2B invoice)</small></div>
                                <p className="small text-muted">Once generated, the invoice can't be edited — only payments are recorded. The agency sees it here and in its Invoices.</p>
                                {data.can_generate && (
                                    <button type="button" className="btn btn-primary mt-auto align-self-start" onClick={() => setConfirming(true)}>
                                        <i className="fa fa-file-invoice me-1"></i>Generate B2B invoice
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="text-center text-muted py-5">
                        <i className="fas fa-file-invoice d-block mb-2" style={{ fontSize: 40, color: '#ccc' }}></i>
                        No B2B invoice yet.
                    </div>
                )}
            </div>
        </div>
    );
}

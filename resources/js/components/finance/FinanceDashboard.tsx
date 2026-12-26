import { useState } from 'react';

/**
 * Finance → Dashboard (one currency, the chosen period): the cash position,
 * payment stages and booking stages, money in / out month by month, expenses
 * by category, the latest passbook lines and the largest amounts still owed.
 */

export type Stage = { key: string; label: string; count: number; total?: number; outstanding?: number };
export type MonthRow = { month: string; invoiced: number; in: number; out: number; balance: number };
export type RecentRow = { key: string; date: string; kind: string; title: string; payee: string | null; invoice_number: string | null; invoice_uid: string | null; in: number; out: number; balance: number };
export type OwedRow = { uid: string; invoice_number: string; invoice_date: string | null; billed_to: string | null; service_name: string; total: number; paid: number; outstanding: number; payment_status: string };
export type DashboardData = {
    payment_stages: Stage[];
    booking_stages: Stage[];
    monthly: MonthRow[];
    cash: { opening: number; in: number; out: number; closing: number };
    recent: RecentRow[];
    owed: OwedRow[];
    balance_before: number;
    out_by_kind: { kind: string; amount: number; count: number }[];
};
type Category = { category: string; label: string; amount: number; count: number };

// Validated default palette (dataviz reference): slot 1 blue = money in, slot 2 orange = money out
const IN_COLOR = '#257de0';
const OUT_COLOR = '#f47230';
// Status (reserved for states, always with an icon + label)
const STAGE_STYLE: Record<string, { icon: string; color: string; bg: string }> = {
    unpaid: { icon: 'fa-circle-exclamation', color: '#c62828', bg: '#fdecea' },
    partial: { icon: 'fa-hourglass-half', color: '#a86400', bg: '#fff4de' },
    paid: { icon: 'fa-circle-check', color: '#1b7a34', bg: '#e7f6eb' },
    refunded: { icon: 'fa-rotate-left', color: '#5b6472', bg: '#eef0f3' },
};
const BOOKING_ICON: Record<string, string> = {
    pending: 'fa-clock', confirmed: 'fa-thumbs-up', processing: 'fa-gears', completed: 'fa-flag-checkered', cancelled: 'fa-ban', rejected: 'fa-xmark',
};

const monthLabel = (m: string, long = false) =>
    new Date(`${m}-01T00:00:00`).toLocaleDateString('en-GB', long ? { month: 'long', year: 'numeric' } : { month: 'short' });
const fmtDate = (d: string | null) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

export default function FinanceDashboard({ data, categories, money, onTab, canManage, onAddExpense }: {
    data: DashboardData;
    categories: Category[];
    money: (n: number) => string;
    onTab: (tab: 'invoices' | 'passbook' | 'expenses') => void;
    canManage: boolean;
    onAddExpense: () => void;
}) {
    const flow = ['unpaid', 'partial', 'paid'];
    const stages = Object.fromEntries(data.payment_stages.map((s) => [s.key, s]));
    const invoiceCount = data.payment_stages.reduce((s, r) => s + r.count, 0);

    return (
        <div className="fin-dash">
            {/* Cash position (passbook) */}
            <div className="row g-3 mb-3">
                <CashTile label="Cash in hand" sub="Passbook closing balance" value={money(data.cash.closing)} icon="fa-wallet" tone={data.cash.closing < 0 ? 'danger' : 'primary'} strong />
                <CashTile label="Money in" sub="Payments & other income" value={money(data.cash.in)} icon="fa-arrow-down" tone="success" />
                <CashTile label="Money out" sub="Expenses, embassy, vendors, refunds" value={money(data.cash.out)} icon="fa-arrow-up" tone="danger" />
                <CashTile label="Opening balance" sub="Before this period" value={money(data.cash.opening)} icon="fa-flag" tone="secondary" />
            </div>

            {/* Payment stages: Unpaid → Partly paid → Paid (Refunded aside) */}
            <div className="card h-auto mb-3">
                <div className="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
                    <h6 className="card-title mb-0"><i className="fa-solid fa-route me-2 text-primary"></i>Payment stages</h6>
                    <button type="button" className="btn btn-link btn-sm p-0" onClick={() => onTab('invoices')}>All invoices <i className="fa fa-arrow-right ms-1"></i></button>
                </div>
                <div className="card-body">
                    <div className="fin-stages">
                        {flow.map((k, i) => {
                            const s = stages[k];
                            if (!s) return null;
                            return (
                                <div key={k} className="d-contents">
                                    <StageCard stage={s} money={money} share={invoiceCount ? s.count / invoiceCount : 0} />
                                    {i < flow.length - 1 && <div className="fin-stage-arrow" aria-hidden="true"><i className="fa fa-chevron-right"></i></div>}
                                </div>
                            );
                        })}
                        {stages.refunded && (
                            <>
                                <div className="fin-stage-gap" aria-hidden="true"></div>
                                <StageCard stage={stages.refunded} money={money} share={invoiceCount ? stages.refunded.count / invoiceCount : 0} />
                            </>
                        )}
                    </div>

                    {/* Booking stages */}
                    {data.booking_stages.length > 0 && (
                        <div className="mt-3 pt-3 border-top">
                            <div className="small text-muted fw-semibold mb-2">Booking stages</div>
                            <div className="d-flex flex-wrap gap-2">
                                {data.booking_stages.map((b) => (
                                    <span key={b.key} className="fin-chip">
                                        <i className={`fa ${BOOKING_ICON[b.key] ?? 'fa-circle'} me-1`}></i>{b.label}
                                        <b className="ms-2">{b.count}</b>
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <div className="row g-3 mb-3">
                {/* Cash balance month by month (line) */}
                <div className="col-xl-8">
                    <BalanceLine rows={data.monthly} money={money} />
                </div>
                {/* Where the money went (pie) */}
                <div className="col-xl-4">
                    <OutDonut rows={data.out_by_kind} money={money} />
                </div>
            </div>

            <div className="row g-3 mb-3">
                {/* Money in / out by month */}
                <div className="col-xl-8">
                    <MonthlyChart rows={data.monthly} money={money} />
                </div>
                {/* Expenses by category */}
                <div className="col-xl-4">
                    <div className="card h-100">
                        <div className="card-header d-flex justify-content-between align-items-center">
                            <h6 className="card-title mb-0"><i className="fa-solid fa-receipt me-2 text-danger"></i>Expenses by category</h6>
                            <button type="button" className="btn btn-link btn-sm p-0" onClick={() => onTab('expenses')}>Details <i className="fa fa-arrow-right ms-1"></i></button>
                        </div>
                        <div className="card-body">
                            {categories.length === 0 ? (
                                <div className="text-center text-muted py-4">
                                    <i className="fa fa-receipt fa-2x mb-2 opacity-50 d-block"></i>
                                    No expenses in this period.
                                    {canManage && <div className="mt-2"><button type="button" className="btn btn-sm btn-outline-danger" onClick={onAddExpense}><i className="fa fa-plus me-1"></i>Add Expense</button></div>}
                                </div>
                            ) : (
                                <CategoryBars rows={categories} money={money} />
                            )}
                        </div>
                    </div>
                </div>
            </div>

            <div className="row g-3 mb-3">
                {/* Latest passbook lines */}
                <div className="col-xl-7">
                    <div className="card h-100">
                        <div className="card-header d-flex justify-content-between align-items-center">
                            <h6 className="card-title mb-0"><i className="fa-solid fa-book me-2 text-primary"></i>Recent passbook entries</h6>
                            <button type="button" className="btn btn-link btn-sm p-0" onClick={() => onTab('passbook')}>Open passbook <i className="fa fa-arrow-right ms-1"></i></button>
                        </div>
                        <div className="card-body p-0">
                            {data.recent.length === 0 ? (
                                <div className="text-center text-muted py-4">No money in or out in this period.</div>
                            ) : (
                                <ul className="list-unstyled mb-0 fin-recent">
                                    {data.recent.map((r) => (
                                        <li key={r.key} className="d-flex align-items-center gap-3">
                                            <span className={`fin-recent-icon ${r.in > 0 ? 'in' : 'out'}`} aria-hidden="true"><i className={`fa ${r.in > 0 ? 'fa-arrow-down' : 'fa-arrow-up'}`}></i></span>
                                            <div className="flex-grow-1 min-w-0">
                                                <div className="fw-semibold text-truncate">{r.title}{r.payee && <span className="text-muted fw-normal"> · {r.payee}</span>}</div>
                                                <small className="text-muted">
                                                    {fmtDate(r.date)}
                                                    {r.invoice_uid && <> · <a href={`/admin/finance/invoices/${r.invoice_uid}`} target="_blank" rel="noreferrer">{r.invoice_number}</a></>}
                                                </small>
                                            </div>
                                            <div className="text-end">
                                                <div className={`fw-bold ${r.in > 0 ? 'text-success' : 'text-danger'}`}>{r.in > 0 ? `+${money(r.in)}` : `−${money(r.out)}`}</div>
                                                <small className="text-muted">Bal {money(r.balance)}</small>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                </div>
                {/* Still owed */}
                <div className="col-xl-5">
                    <div className="card h-100">
                        <div className="card-header d-flex justify-content-between align-items-center">
                            <h6 className="card-title mb-0"><i className="fa-solid fa-hourglass-half me-2 text-warning"></i>Still to collect</h6>
                            <button type="button" className="btn btn-link btn-sm p-0" onClick={() => onTab('invoices')}>All invoices <i className="fa fa-arrow-right ms-1"></i></button>
                        </div>
                        <div className="card-body p-0">
                            {data.owed.length === 0 ? (
                                <div className="text-center text-muted py-4"><i className="fa fa-circle-check text-success me-1"></i>Nothing outstanding in this period.</div>
                            ) : (
                                <ul className="list-unstyled mb-0 fin-recent">
                                    {data.owed.map((o) => (
                                        <li key={o.uid} className="d-flex align-items-center gap-3">
                                            <div className="flex-grow-1 min-w-0">
                                                <div className="fw-semibold text-truncate">{o.billed_to ?? '—'}</div>
                                                <small className="text-muted">
                                                    <a href={`/admin/finance/invoices/${o.uid}`} target="_blank" rel="noreferrer">{o.invoice_number}</a> · {o.service_name}
                                                </small>
                                                <div className="fin-mini-bar mt-1" title={`${money(o.paid)} of ${money(o.total)} received`}>
                                                    <span style={{ width: `${o.total > 0 ? Math.min(100, (o.paid / o.total) * 100) : 0}%` }}></span>
                                                </div>
                                            </div>
                                            <div className="text-end">
                                                <div className="fw-bold text-danger">{money(o.outstanding)}</div>
                                                <small className="text-muted">of {money(o.total)}</small>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

function CashTile({ label, sub, value, icon, tone, strong = false }: { label: string; sub: string; value: string; icon: string; tone: string; strong?: boolean }) {
    return (
        <div className="col-12 col-sm-6 col-xl-3">
            <div className={`card h-100 fin-cash ${strong ? 'fin-cash-strong' : ''}`}>
                <div className="card-body py-3 d-flex align-items-center gap-3">
                    <span className={`fin-cash-icon text-${tone} bg-${tone} bg-opacity-10`}><i className={`fa-solid ${icon}`}></i></span>
                    <div className="min-w-0">
                        <small className="text-muted d-block">{label}</small>
                        <div className={`fw-bold ${strong ? 'fs-4' : 'fs-5'} ${tone === 'danger' && strong ? 'text-danger' : ''}`}>{value}</div>
                        <small className="text-muted">{sub}</small>
                    </div>
                </div>
            </div>
        </div>
    );
}

function StageCard({ stage, money, share }: { stage: Stage; money: (n: number) => string; share: number }) {
    const st = STAGE_STYLE[stage.key] ?? STAGE_STYLE.refunded;
    return (
        <div className="fin-stage" style={{ borderTopColor: st.color }}>
            <div className="d-flex align-items-center gap-2 mb-1">
                <span className="fin-stage-icon" style={{ color: st.color, background: st.bg }}><i className={`fa-solid ${st.icon}`}></i></span>
                <span className="fw-semibold">{stage.label}</span>
                <span className="ms-auto fs-5 fw-bold">{stage.count}</span>
            </div>
            <div className="small text-muted">Invoiced <b className="text-dark">{money(stage.total ?? 0)}</b></div>
            {(stage.outstanding ?? 0) > 0 && <div className="small text-muted">Still owed <b className="text-danger">{money(stage.outstanding ?? 0)}</b></div>}
            <div className="fin-stage-share mt-2" title={`${Math.round(share * 100)}% of invoices`}>
                <span style={{ width: `${share * 100}%`, background: st.color }}></span>
            </div>
            <small className="text-muted">{Math.round(share * 100)}% of invoices</small>
        </div>
    );
}

/** Grouped bars: money in and money out per month (one axis, same unit), hover for the month's figures */
function MonthlyChart({ rows, money }: { rows: MonthRow[]; money: (n: number) => string }) {
    const [hover, setHover] = useState<number | null>(null);
    const [table, setTable] = useState(false);
    const W = 720, H = 260, padL = 64, padR = 12, padT = 14, padB = 30;
    const max = Math.max(1, ...rows.map((r) => Math.max(r.in, r.out)));
    // A rounded axis maximum and 4 grid steps
    const pow = Math.pow(10, Math.floor(Math.log10(max)));
    const top = Math.ceil(max / pow) * pow;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * top);
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const slot = plotW / Math.max(rows.length, 1);
    const barW = Math.min(18, Math.max(4, (slot - 10) / 2));
    const y = (v: number) => padT + plotH - (v / top) * plotH;
    const short = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(v >= 1e4 ? 0 : 1)}k` : `${Math.round(v)}`);
    const totals = rows.reduce((t, r) => ({ in: t.in + r.in, out: t.out + r.out, invoiced: t.invoiced + r.invoiced }), { in: 0, out: 0, invoiced: 0 });
    const h = hover !== null ? rows[hover] : null;

    return (
        <div className="card h-100">
            <div className="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
                <h6 className="card-title mb-0"><i className="fa-solid fa-chart-column me-2 text-primary"></i>Money in &amp; out by month</h6>
                <div className="d-flex align-items-center gap-3 small">
                    <span><span className="fin-key" style={{ background: IN_COLOR }}></span>Money in</span>
                    <span><span className="fin-key" style={{ background: OUT_COLOR }}></span>Money out</span>
                    <button type="button" className="btn btn-link btn-sm p-0" onClick={() => setTable((t) => !t)}>{table ? 'Chart' : 'Table'}</button>
                </div>
            </div>
            <div className="card-body">
                <div className="d-flex flex-wrap gap-4 mb-2 small">
                    <span className="text-muted">In <b className="text-dark">{money(totals.in)}</b></span>
                    <span className="text-muted">Out <b className="text-dark">{money(totals.out)}</b></span>
                    <span className="text-muted">Net <b className={totals.in - totals.out < 0 ? 'text-danger' : 'text-success'}>{money(totals.in - totals.out)}</b></span>
                    <span className="text-muted">Invoiced <b className="text-dark">{money(totals.invoiced)}</b></span>
                </div>
                {table ? (
                    <div className="table-responsive">
                        <table className="table table-sm mb-0">
                            <thead><tr><th>Month</th><th className="text-end">Invoiced</th><th className="text-end">Money in</th><th className="text-end">Money out</th><th className="text-end">Net</th></tr></thead>
                            <tbody>
                                {rows.map((r) => (
                                    <tr key={r.month}>
                                        <td>{monthLabel(r.month, true)}</td>
                                        <td className="text-end">{money(r.invoiced)}</td>
                                        <td className="text-end">{money(r.in)}</td>
                                        <td className="text-end">{money(r.out)}</td>
                                        <td className={`text-end fw-semibold ${r.in - r.out < 0 ? 'text-danger' : ''}`}>{money(r.in - r.out)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="position-relative">
                        <svg viewBox={`0 0 ${W} ${H}`} className="w-100" role="img" aria-label="Money in and money out by month" onMouseLeave={() => setHover(null)}>
                            {ticks.map((t) => (
                                <g key={t}>
                                    <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="#e6e9ee" strokeWidth={1} />
                                    <text x={padL - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#6b7280">{short(t)}</text>
                                </g>
                            ))}
                            {rows.map((r, i) => {
                                const cx = padL + slot * i + slot / 2;
                                return (
                                    <g key={r.month}>
                                        {hover === i && <rect x={padL + slot * i + 2} y={padT} width={slot - 4} height={plotH} fill="#f1f5f9" rx={4} />}
                                        <Bar x={cx - barW - 1} w={barW} top={y(r.in)} base={y(0)} color={IN_COLOR} />
                                        <Bar x={cx + 1} w={barW} top={y(r.out)} base={y(0)} color={OUT_COLOR} />
                                        <text x={cx} y={H - 10} textAnchor="middle" fontSize="11" fill={hover === i ? '#111827' : '#6b7280'} fontWeight={hover === i ? 600 : 400}>{monthLabel(r.month)}</text>
                                        {/* Hit target: the whole month column */}
                                        <rect x={padL + slot * i} y={padT} width={slot} height={plotH + padB} fill="transparent" onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0} aria-label={`${monthLabel(r.month, true)}: in ${money(r.in)}, out ${money(r.out)}`} />
                                    </g>
                                );
                            })}
                            <line x1={padL} x2={W - padR} y1={y(0)} y2={y(0)} stroke="#9ca3af" strokeWidth={1} />
                        </svg>
                        {h && hover !== null && (
                            <div className="fin-tip" style={{ left: `${((padL + slot * hover + slot / 2) / W) * 100}%` }}>
                                <div className="fw-semibold mb-1">{monthLabel(h.month, true)}</div>
                                <div><span className="fin-key" style={{ background: IN_COLOR }}></span>In <b>{money(h.in)}</b></div>
                                <div><span className="fin-key" style={{ background: OUT_COLOR }}></span>Out <b>{money(h.out)}</b></div>
                                <div className="text-muted">Net <b className={h.in - h.out < 0 ? 'text-danger' : 'text-dark'}>{money(h.in - h.out)}</b></div>
                                <div className="text-muted">Invoiced <b className="text-dark">{money(h.invoiced)}</b></div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

/** A bar with a 4px rounded top, square at the baseline */
function Bar({ x, w, top, base, color }: { x: number; w: number; top: number; base: number; color: string }) {
    const h = base - top;
    if (h <= 0.5) return null;
    const r = Math.min(4, w / 2, h);
    return <path d={`M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${base} Z`} fill={color} />;
}

/** One series, sorted largest first: single hue, value labels in text colour */
function CategoryBars({ rows, money }: { rows: Category[]; money: (n: number) => string }) {
    const max = Math.max(1, ...rows.map((r) => r.amount));
    const total = rows.reduce((s, r) => s + r.amount, 0);
    return (
        <div className="d-flex flex-column gap-3">
            {rows.map((r) => (
                <div key={r.category} title={`${r.label}: ${money(r.amount)} (${r.count} entr${r.count === 1 ? 'y' : 'ies'})`}>
                    <div className="d-flex justify-content-between small mb-1">
                        <span className="fw-semibold">{r.label}</span>
                        <span><b>{money(r.amount)}</b> <span className="text-muted">· {Math.round((r.amount / (total || 1)) * 100)}%</span></span>
                    </div>
                    <div className="fin-hbar"><span style={{ width: `${(r.amount / max) * 100}%` }}></span></div>
                </div>
            ))}
            <div className="d-flex justify-content-between small border-top pt-2">
                <span className="text-muted">Total expenses</span><b>{money(total)}</b>
            </div>
        </div>
    );
}

/** Line: the passbook balance at the end of each month (one series), crosshair + tooltip on hover */
function BalanceLine({ rows, money }: { rows: MonthRow[]; money: (n: number) => string }) {
    const [hover, setHover] = useState<number | null>(null);
    const W = 720, H = 250, padL = 64, padR = 16, padT = 16, padB = 30;
    const values = rows.map((r) => r.balance);
    const lo = Math.min(0, ...values), hi = Math.max(1, ...values);
    const pow = Math.pow(10, Math.floor(Math.log10(Math.max(hi - lo, 1))));
    const top = Math.ceil(hi / pow) * pow, bottom = lo < 0 ? Math.floor(lo / pow) * pow : 0;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const x = (i: number) => padL + (rows.length > 1 ? (i / (rows.length - 1)) * plotW : plotW / 2);
    const y = (v: number) => padT + plotH - ((v - bottom) / (top - bottom || 1)) * plotH;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => bottom + t * (top - bottom));
    const short = (v: number) => { const a = Math.abs(v); const t = a >= 1e6 ? `${(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `${(a / 1e3).toFixed(a >= 1e4 ? 0 : 1)}k` : `${Math.round(a)}`; return v < 0 ? `−${t}` : t; };
    const path = rows.map((r, i) => `${i ? 'L' : 'M'}${x(i)},${y(r.balance)}`).join(' ');
    const area = rows.length ? `${path} L${x(rows.length - 1)},${y(Math.max(bottom, 0))} L${x(0)},${y(Math.max(bottom, 0))} Z` : '';
    const last = rows[rows.length - 1];
    const first = rows[0];
    const change = last && first ? last.balance - (first.balance - first.in + first.out) : 0;
    const h = hover !== null ? rows[hover] : null;

    return (
        <div className="card h-100">
            <div className="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
                <h6 className="card-title mb-0"><i className="fa-solid fa-chart-line me-2 text-primary"></i>Cash balance by month</h6>
                <small className="text-muted">Passbook balance at each month end</small>
            </div>
            <div className="card-body">
                <div className="d-flex flex-wrap gap-4 mb-2 small">
                    <span className="text-muted">Now <b className={last && last.balance < 0 ? 'text-danger' : 'text-dark'}>{money(last?.balance ?? 0)}</b></span>
                    <span className="text-muted">Change over {rows.length} month{rows.length === 1 ? '' : 's'} <b className={change < 0 ? 'text-danger' : 'text-success'}>{change >= 0 ? '+' : ''}{money(change)}</b></span>
                </div>
                <div className="position-relative">
                    <svg viewBox={`0 0 ${W} ${H}`} className="w-100" role="img" aria-label="Cash balance at the end of each month" onMouseLeave={() => setHover(null)}>
                        <defs>
                            <linearGradient id="finBalFill" x1="0" x2="0" y1="0" y2="1">
                                <stop offset="0%" stopColor={IN_COLOR} stopOpacity="0.18" />
                                <stop offset="100%" stopColor={IN_COLOR} stopOpacity="0.02" />
                            </linearGradient>
                        </defs>
                        {ticks.map((t) => (
                            <g key={t}>
                                <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#9ca3af' : '#e6e9ee'} strokeWidth={1} />
                                <text x={padL - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#6b7280">{short(t)}</text>
                            </g>
                        ))}
                        {area && <path d={area} fill="url(#finBalFill)" />}
                        <path d={path} fill="none" stroke={IN_COLOR} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                        {hover !== null && h && (
                            <>
                                <line x1={x(hover)} x2={x(hover)} y1={padT} y2={padT + plotH} stroke="#94a3b8" strokeDasharray="3 3" />
                                <circle cx={x(hover)} cy={y(h.balance)} r={5} fill={IN_COLOR} stroke="#fff" strokeWidth={2} />
                            </>
                        )}
                        {/* Last point, labelled */}
                        {last && hover === null && (
                            <circle cx={x(rows.length - 1)} cy={y(last.balance)} r={4} fill={IN_COLOR} stroke="#fff" strokeWidth={2} />
                        )}
                        {rows.map((r, i) => (
                            <g key={r.month}>
                                <text x={x(i)} y={H - 10} textAnchor="middle" fontSize="11" fill={hover === i ? '#111827' : '#6b7280'} fontWeight={hover === i ? 600 : 400}>{monthLabel(r.month)}</text>
                                <rect x={x(i) - plotW / Math.max(rows.length - 1, 1) / 2} y={padT} width={plotW / Math.max(rows.length - 1, 1)} height={plotH + padB} fill="transparent" onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0} aria-label={`${monthLabel(r.month, true)}: balance ${money(r.balance)}`} />
                            </g>
                        ))}
                    </svg>
                    {h && hover !== null && (
                        <div className="fin-tip" style={{ left: `${(x(hover) / W) * 100}%` }}>
                            <div className="fw-semibold mb-1">{monthLabel(h.month, true)}</div>
                            <div>Balance <b className={h.balance < 0 ? 'text-danger' : ''}>{money(h.balance)}</b></div>
                            <div className="text-muted">In {money(h.in)} · Out {money(h.out)}</div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

// Each type of payment out keeps its colour (validated categorical slots 1–4, fixed order)
const OUT_KINDS: Record<string, { label: string; color: string; icon: string }> = {
    expense: { label: 'Expenses', color: '#257de0', icon: 'fa-receipt' },
    embassy: { label: 'Embassy fees', color: '#f47230', icon: 'fa-passport' },
    vendor: { label: 'Vendors / suppliers', color: '#00b894', icon: 'fa-handshake' },
    refund: { label: 'Refunds', color: '#f2a600', icon: 'fa-rotate-left' },
};

/** Pie (donut): money out in the period by type, with a legend that carries the names and amounts */
function OutDonut({ rows, money }: { rows: { kind: string; amount: number; count: number }[]; money: (n: number) => string }) {
    const [hover, setHover] = useState<string | null>(null);
    const total = rows.reduce((s, r) => s + r.amount, 0);
    const R = 80, r0 = 52, C = 100;
    let angle = -Math.PI / 2;
    const arcs = rows.map((r) => {
        const a = total > 0 ? (r.amount / total) * Math.PI * 2 : 0;
        const start = angle, end = angle + a;
        angle = end;
        const large = a > Math.PI ? 1 : 0;
        const p = (rad: number, rr: number) => `${C + rr * Math.cos(rad)},${C + rr * Math.sin(rad)}`;
        // A full circle can't be one arc: draw it as two halves
        const d = a >= Math.PI * 2 - 1e-6
            ? `M${p(start, R)} A${R},${R} 0 1 1 ${p(start + Math.PI, R)} A${R},${R} 0 1 1 ${p(start, R)} M${p(start, r0)} A${r0},${r0} 0 1 0 ${p(start + Math.PI, r0)} A${r0},${r0} 0 1 0 ${p(start, r0)} Z`
            : `M${p(start, R)} A${R},${R} 0 ${large} 1 ${p(end, R)} L${p(end, r0)} A${r0},${r0} 0 ${large} 0 ${p(start, r0)} Z`;
        return { ...r, d };
    });
    const focus = rows.find((r) => r.kind === hover);

    return (
        <div className="card h-100">
            <div className="card-header">
                <h6 className="card-title mb-0"><i className="fa-solid fa-chart-pie me-2 text-warning"></i>Where the money went</h6>
            </div>
            <div className="card-body">
                {total <= 0 ? (
                    <div className="text-center text-muted py-5"><i className="fa fa-chart-pie fa-2x mb-2 opacity-50 d-block"></i>Nothing paid out in this period.</div>
                ) : (
                    <>
                        <div className="d-flex justify-content-center">
                            <svg viewBox="0 0 200 200" style={{ width: '100%', maxWidth: 220 }} role="img" aria-label="Money out by type" onMouseLeave={() => setHover(null)}>
                                {arcs.map((a) => (
                                    <path key={a.kind} d={a.d} fill={OUT_KINDS[a.kind]?.color ?? '#94a3b8'} fillRule="evenodd" stroke="#fff" strokeWidth={2}
                                        opacity={hover && hover !== a.kind ? 0.35 : 1} onMouseEnter={() => setHover(a.kind)} style={{ cursor: 'pointer', transition: 'opacity .15s' }}>
                                        <title>{`${OUT_KINDS[a.kind]?.label ?? a.kind}: ${money(a.amount)} (${Math.round((a.amount / total) * 100)}%)`}</title>
                                    </path>
                                ))}
                                <text x={C} y={C - 4} textAnchor="middle" fontSize="11" fill="#6b7280">{focus ? OUT_KINDS[focus.kind]?.label ?? focus.kind : 'Total out'}</text>
                                <text x={C} y={C + 14} textAnchor="middle" fontSize="15" fontWeight="700" fill="#111827">{money(focus ? focus.amount : total)}</text>
                            </svg>
                        </div>
                        <ul className="list-unstyled mb-0 mt-3">
                            {rows.map((r) => {
                                const k = OUT_KINDS[r.kind] ?? { label: r.kind, color: '#94a3b8', icon: 'fa-circle' };
                                return (
                                    <li key={r.kind} className={`d-flex align-items-center gap-2 py-1 fin-legend-row ${hover === r.kind ? 'active' : ''}`} onMouseEnter={() => setHover(r.kind)} onMouseLeave={() => setHover(null)}>
                                        <span className="fin-key" style={{ background: k.color }}></span>
                                        <span className="small"><i className={`fa ${k.icon} text-muted me-1`}></i>{k.label}</span>
                                        <span className="ms-auto small"><b>{money(r.amount)}</b> <span className="text-muted">{Math.round((r.amount / total) * 100)}%</span></span>
                                    </li>
                                );
                            })}
                        </ul>
                    </>
                )}
            </div>
        </div>
    );
}

export const DASHBOARD_STYLES = `
.fin-legend-row { border-radius: 6px; padding-left: 6px; padding-right: 6px; cursor: default; }
.fin-legend-row.active { background: #f1f5f9; }
.fin-dash .d-contents { display: contents; }
.fin-cash { height: auto; }
.fin-cash-strong { background: linear-gradient(135deg, #f5f8ff, #fff); border: 1px solid #dbe6ff; }
.fin-cash-icon { width: 44px; height: 44px; border-radius: 12px; display: inline-flex; align-items: center; justify-content: center; font-size: 18px; flex-shrink: 0; }
.fin-stages { display: grid; grid-template-columns: 1fr auto 1fr auto 1fr 18px 1fr; align-items: stretch; gap: 8px; }
.fin-stage { border: 1px solid #e5e7eb; border-top: 4px solid; border-radius: 10px; padding: 12px 14px; background: #fff; min-width: 0; }
.fin-stage-icon { width: 30px; height: 30px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; }
.fin-stage-arrow { align-self: center; color: #94a3b8; font-size: 16px; }
.fin-stage-share, .fin-mini-bar, .fin-hbar { height: 6px; border-radius: 4px; background: #eef1f5; overflow: hidden; }
.fin-stage-share span, .fin-mini-bar span, .fin-hbar span { display: block; height: 100%; border-radius: 4px; }
.fin-mini-bar span { background: #1b7a34; }
.fin-hbar { height: 10px; }
.fin-hbar span { background: #257de0; }
.fin-chip { display: inline-flex; align-items: center; border: 1px solid #e5e7eb; border-radius: 999px; padding: 5px 12px; font-size: 13px; background: #f8fafc; color: #334155; }
.fin-key { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; }
.fin-tip { position: absolute; top: 4px; transform: translateX(-50%); background: #fff; border: 1px solid #e5e7eb; border-radius: 8px; box-shadow: 0 6px 18px rgba(15,23,42,.12); padding: 8px 10px; font-size: 12px; pointer-events: none; white-space: nowrap; z-index: 2; }
.fin-recent li { padding: 10px 16px; border-bottom: 1px solid #f1f3f6; }
.fin-recent li:last-child { border-bottom: 0; }
.fin-recent-icon { width: 34px; height: 34px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
.fin-recent-icon.in { background: #e7f6eb; color: #1b7a34; }
.fin-recent-icon.out { background: #fdecea; color: #c62828; }
.min-w-0 { min-width: 0; }
@media (max-width: 991.98px) {
    .fin-stages { grid-template-columns: 1fr 1fr; }
    .fin-stage-arrow, .fin-stage-gap { display: none; }
}
@media (max-width: 575.98px) { .fin-stages { grid-template-columns: 1fr; } }
`;

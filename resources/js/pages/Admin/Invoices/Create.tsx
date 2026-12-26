import { useEffect, useMemo, useRef, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import toast, { Toaster } from 'react-hot-toast';
import { ProtectedRoute } from '@/lib/ProtectedRoute';
import DatePicker from '@/components/DatePicker';
import FlightServiceForm, { emptyFlight, flightTotals, normaliseFlight, type FlightClient, type FlightData } from '@/components/invoice/FlightServiceForm';
import CountryPicker, { type CountryOption } from '@/components/CountryPicker';

interface ClientOption extends FlightClient { uid: string; name: string; cid?: string | null; phone?: string | null; email?: string | null; address: string }

/** Bill To: type to search the clients by name, client ID, phone or email */
function ClientSearch({ clients, value, onChange, invalid }: { clients: ClientOption[]; value: string; onChange: (uid: string) => void; invalid?: boolean }) {
    const [open, setOpen] = useState(false);
    const [term, setTerm] = useState('');
    const [active, setActive] = useState(0);
    const box = useRef<HTMLDivElement>(null);
    const chosen = clients.find((c) => c.uid === value);

    useEffect(() => {
        const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, []);

    const q = term.trim().toLowerCase();
    const found = (q ? clients.filter((c) => [c.name, c.cid, c.phone, c.email].some((v) => (v ?? '').toLowerCase().includes(q))) : clients).slice(0, 50);

    const pick = (c: ClientOption) => { onChange(c.uid); setTerm(''); setOpen(false); };
    const onKey = (e: React.KeyboardEvent) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, found.length - 1)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
        else if (e.key === 'Enter' && open && found[active]) { e.preventDefault(); pick(found[active]); }
        else if (e.key === 'Escape') setOpen(false);
    };

    return (
        <div ref={box} style={{ position: 'relative' }}>
            <div className="input-group">
                <span className="input-group-text bg-white"><i className="fa fa-search text-muted"></i></span>
                <input
                    type="text"
                    className={`form-control ${invalid ? 'is-invalid' : ''}`}
                    placeholder="Search client by name, client ID, phone or email"
                    value={open ? term : (chosen ? `${chosen.name}${chosen.cid ? ` (${chosen.cid})` : ''}` : '')}
                    onChange={(e) => { setTerm(e.target.value); setActive(0); setOpen(true); }}
                    onFocus={() => { setTerm(''); setActive(0); setOpen(true); }}
                    onKeyDown={onKey}
                    autoComplete="off"
                />
                {value && (
                    <button type="button" className="btn btn-outline-secondary" title="Clear" onClick={() => { onChange(''); setTerm(''); }}>
                        <i className="fa fa-times"></i>
                    </button>
                )}
            </div>
            {open && (
                <div className="border rounded bg-white shadow-sm" style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 1050, maxHeight: 280, overflowY: 'auto' }}>
                    {found.length === 0 && <div className="px-3 py-2 text-muted small">No client matches "{term}"</div>}
                    {found.map((c, i) => (
                        <div
                            key={c.uid}
                            onMouseDown={(e) => { e.preventDefault(); pick(c); }}
                            onMouseEnter={() => setActive(i)}
                            className="px-3 py-2 border-bottom"
                            style={{ cursor: 'pointer', background: i === active ? '#eef5fb' : c.uid === value ? '#f6faf2' : '#fff' }}
                        >
                            <div className="fw-semibold">{c.name}{c.cid && <span className="text-muted fw-normal small ms-2">{c.cid}</span>}</div>
                            {(c.phone || c.email) && <div className="small text-muted">{[c.phone, c.email].filter(Boolean).join(' · ')}</div>}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
interface VisaApplicant { id: number; name: string; first_name: string; last_name: string; passport_origin: string | null; passport_number: string | null; dob: string | null }
// Edit (anything) / Amendment (names only) of a saved invoice
interface Editing { uid: string; invoice_number: string; mode: 'edit' | 'amend' }
type VisaNames = Record<string, Record<number, { first_name: string; last_name: string }>>;
interface VisaLine {
    uid: string; invoice_number: string; visa_country: string | null; visa_type: string; origin: string | null;
    currency_symbol: string; visa_fee: number; service_charge: number; tax: number; amount: number; applicants: VisaApplicant[];
}
interface Line {
    key: string;
    service: string;
    fields: Record<string, string>;
    fee: string;
    service_charge: string;
    visa_booking?: string | null;
    flight?: FlightData | null; // Flight: journey, segments and passengers
}
interface DraftState {
    package: boolean; client: string; date: string; different_name: boolean; living_in?: string | null;
    bill_name: string; bill_address: string; lines: Line[];
    editing?: Editing | null;
}
interface Props {
    clients: ClientOption[];
    services: Record<string, string>;
    today: string;
    draft: DraftState | null;
    visaLines: Record<string, VisaLine>;
    currencySymbol: string;
    // Living In: the country whose currency the invoice is billed in (the visa is priced in it too)
    countries: CountryOption[];
    livingIn: string | null;
    livingCurrency: { code: string; symbol: string; note: string | null };
    errors: Record<string, string>;
    flash?: { success?: string | null };
}

type FieldDef = { key: string; label: string; type?: 'text' | 'date' | 'number' };

/** The fields each service line asks for (Visa comes from its visa booking) */
const FIELDS: Record<string, FieldDef[]> = {
    flight: [
        { key: 'airline', label: 'Airline' }, { key: 'flight_no', label: 'Flight No.' }, { key: 'pnr', label: 'PNR' },
        { key: 'from', label: 'From' }, { key: 'to', label: 'To' },
        { key: 'departure_date', label: 'Departure Date', type: 'date' }, { key: 'return_date', label: 'Return Date', type: 'date' },
        { key: 'passengers', label: 'Passengers', type: 'number' },
    ],
    hotel: [
        { key: 'hotel_name', label: 'Hotel Name' }, { key: 'city', label: 'City / Country' }, { key: 'board', label: 'Board Basis' },
        { key: 'check_in', label: 'Check-in', type: 'date' }, { key: 'check_out', label: 'Check-out', type: 'date' },
        { key: 'rooms', label: 'Rooms', type: 'number' }, { key: 'passengers', label: 'Guests', type: 'number' },
    ],
    insurance: [
        { key: 'provider', label: 'Insurance Provider' }, { key: 'policy_no', label: 'Policy No.' },
        { key: 'start_date', label: 'Cover From', type: 'date' }, { key: 'end_date', label: 'Cover To', type: 'date' },
        { key: 'passengers', label: 'Persons', type: 'number' },
    ],
    sightseeing: [
        { key: 'description', label: 'Tour / Sightseeing' }, { key: 'city', label: 'City' },
        { key: 'date', label: 'Date', type: 'date' }, { key: 'passengers', label: 'Persons', type: 'number' },
    ],
    local_transport: [
        { key: 'description', label: 'Transport' }, { key: 'pickup', label: 'Pick-up' }, { key: 'drop_off', label: 'Drop-off' },
        { key: 'date', label: 'Date', type: 'date' }, { key: 'passengers', label: 'Persons', type: 'number' },
    ],
    other: [
        { key: 'description', label: 'Description' }, { key: 'date', label: 'Date', type: 'date' },
        { key: 'passengers', label: 'Persons', type: 'number' },
    ],
    car_rental: [
        { key: 'car_type', label: 'Car Type' }, { key: 'pickup', label: 'Pick-up' }, { key: 'drop_off', label: 'Drop-off' },
        { key: 'start_date', label: 'From', type: 'date' }, { key: 'end_date', label: 'To', type: 'date' },
    ],
};

const FEE_LABEL: Record<string, string> = { flight: 'Fare', hotel: 'Hotel Cost', insurance: 'Premium' };

const newLine = (): Line => ({ key: `l${Date.now()}${Math.random().toString(36).slice(2, 6)}`, service: '', fields: {}, fee: '', service_charge: '' });
const num = (v: string | number | undefined | null) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/**
 * Invoices → Create Invoice: the receiver (Bill To), then one card per service.
 * Choosing "Visa Services" opens the visa steps; the booked visa comes back as
 * that card, on this same invoice.
 */
export default function CreateInvoice() {
    const { clients, services, today, draft, visaLines, currencySymbol, countries, livingIn: startLivingIn, livingCurrency, errors, flash } = usePage().props as unknown as Props;

    const [isPackage, setIsPackage] = useState(draft?.package ?? false);
    const [client, setClient] = useState(draft?.client ?? '');
    const [date, setDate] = useState(draft?.date ?? today);
    const [livingIn, setLivingIn] = useState<string>(startLivingIn ?? '');
    const [currency, setCurrency] = useState(livingCurrency);
    const [differentName, setDifferentName] = useState(draft?.different_name ?? false);
    const [billName, setBillName] = useState(draft?.bill_name ?? '');
    const [billAddress, setBillAddress] = useState(draft?.bill_address ?? '');
    const [lines, setLines] = useState<Line[]>(draft?.lines?.length
        ? draft.lines.map((l) => ({ ...newLine(), ...l, fields: l.fields ?? {}, flight: l.service === 'flight' ? normaliseFlight(l.flight, today) : null }))
        : [newLine()]);
    const [applicantOf, setApplicantOf] = useState<Record<string, number>>({});
    const [showTotals, setShowTotals] = useState(false);
    const [saving, setSaving] = useState(false);

    // Editing a saved invoice: Edit changes anything, Amendment only the spelling of the names
    const editing = draft?.editing ?? null;
    const amend = editing?.mode === 'amend';
    // Visa applicants' names, as corrected on the form (saved on their visa booking)
    const [visaNames, setVisaNames] = useState<VisaNames>(() => Object.fromEntries(Object.values(visaLines).map((v) => [
        v.uid, Object.fromEntries(v.applicants.map((a) => [a.id, { first_name: a.first_name ?? '', last_name: a.last_name ?? '' }])),
    ])));
    const setVisaName = (visaUid: string, id: number, patch: Partial<{ first_name: string; last_name: string }>) =>
        setVisaNames((all) => ({ ...all, [visaUid]: { ...(all[visaUid] ?? {}), [id]: { ...(all[visaUid]?.[id] ?? { first_name: '', last_name: '' }), ...patch } } }));

    useEffect(() => { if (flash?.success) toast.success(flash.success); }, [flash?.success]);
    useEffect(() => {
        const list = Object.values(errors ?? {});
        if (list.length) toast.error(list.join('\n'), { duration: 7000 });
    }, [errors]);

    const state = (): DraftState => ({
        package: isPackage, client, date, living_in: livingIn || null, different_name: differentName, bill_name: billName, bill_address: billAddress, lines,
        // Edit: a visa added on the way keeps the form on this invoice
        editing,
    });

    // Living In changed: its currency becomes the invoice's
    const chooseLivingIn = async (uid: string) => {
        if (lines.some((l) => l.visa_booking)) {
            toast.error('Remove the visa line first: it was priced for the current Living In.');
            return;
        }
        setLivingIn(uid);
        try {
            const res = await fetch(`/admin/invoices/create/currency?country=${encodeURIComponent(uid)}`, { headers: { Accept: 'application/json' } });
            if (res.ok) {
                const c = await res.json();
                setCurrency(c);
                if (c.note) toast(c.note, { icon: 'ℹ️' });
            }
        } catch {
            toast.error('Could not load the currency for this country.');
        }
    };

    // The client's address fills the billing address (it can be changed)
    const chooseClient = (uid: string) => {
        setClient(uid);
        const c = clients.find((x) => x.uid === uid);
        setBillAddress(c?.address ?? '');
    };

    const updateLine = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
    const updateField = (key: string, field: string, value: string) =>
        setLines((ls) => ls.map((l) => (l.key === key ? { ...l, fields: { ...l.fields, [field]: value } } : l)));
    const removeLine = (key: string) => setLines((ls) => (ls.length > 1 ? ls.filter((l) => l.key !== key) : [newLine()]));

    // Visa Services: keep this form and open the visa steps (the booked visa comes back here)
    const chooseService = (line: Line, service: string) => {
        if (service === 'visa' && !line.visa_booking) {
            const next = lines.map((l) => (l.key === line.key ? { ...l, service: 'visa', fields: {}, fee: '', service_charge: '' } : l));
            router.post('/admin/invoices/create/visa', { state: { ...state(), lines: next } as any });
            return;
        }
        // A new flight's Booking Date starts as the invoice date
        updateLine(line.key, { service, fields: {}, fee: '', service_charge: '', visa_booking: null, flight: service === 'flight' ? emptyFlight(date || today) : null });
    };

    // Edit → "Edit Visa": keep this form and open the visa's Edit steps (search, choose the visa, applicants);
    // saving there updates the visa booking and comes back here
    const editVisa = (visaUid: string) => {
        router.post('/admin/invoices/create/visa/edit', { state: state() as any, visa_booking: visaUid });
    };

    // Invoice date changed: flights whose Booking Date was the old date (or empty) follow it;
    // a Booking Date changed by hand stays as it is
    const chooseDate = (next: string) => {
        setLines((ls) => ls.map((l) => (l.flight && (!l.flight.booking_date || l.flight.booking_date === date)
            ? { ...l, flight: { ...l.flight, booking_date: next } }
            : l)));
        setDate(next);
    };

    // Each line's amounts (a visa line: its booking's)
    const lineTotals = (l: Line) => {
        const visa = l.visa_booking ? visaLines[l.visa_booking] : null;
        if (visa) return { fee: visa.visa_fee, charge: visa.service_charge, tax: visa.tax, amount: visa.amount };
        // a flight's fare is what its passengers are sold at
        const fee = l.service === 'flight' && l.flight ? flightTotals(l.flight).sell : num(l.fee), charge = num(l.service_charge);
        return { fee, charge, tax: 0, amount: fee + charge };
    };
    const totals = useMemo(() => lines.filter((l) => l.service).reduce((t, l) => {
        const x = lineTotals(l);
        return { fee: t.fee + x.fee, charge: t.charge + x.charge, tax: t.tax + x.tax, amount: t.amount + x.amount };
    }, { fee: 0, charge: 0, tax: 0, amount: 0 }), [lines, visaLines]);

    const symbol = currency?.symbol || Object.values(visaLines)[0]?.currency_symbol || currencySymbol;
    const money = (v: number) => `${symbol}${v.toFixed(2)}`;

    const save = () => {
        if (!client) { toast.error('Choose the receiver (Bill To).'); return; }
        const used = lines.filter((l) => l.service);
        if (!used.length) { toast.error('Add at least one service.'); return; }
        if (used.some((l) => l.service === 'visa' && !l.visa_booking)) { toast.error('Book the visa for the Visa Services line first.'); return; }
        if (used.some((l) => l.service === 'flight' && !l.flight?.journey)) { toast.error('Select the journey type of the flight.'); return; }
        if (used.some((l) => l.service === 'flight' && !l.flight?.passengers.some((p) => p.first_name.trim()))) { toast.error('Add at least one passenger (first name) to the flight.'); return; }
        if (used.some((l) => l.visa_booking && Object.values(visaNames[l.visa_booking] ?? {}).some((n) => !n.first_name.trim()))) { toast.error('Every visa applicant needs a first name.'); return; }
        setSaving(true);
        const payload = {
            package: isPackage, client, date, living_in: livingIn || null, different_name: differentName, bill_name: billName, bill_address: billAddress,
            lines: used.map((l) => ({ service: l.service, visa_booking: l.visa_booking ?? null, fields: l.fields, flight: l.service === 'flight' ? l.flight : null, fee: lineTotals(l).fee || 0, service_charge: l.service_charge || 0 })),
        };
        if (editing) {
            // Edit / Amendment: saved on the same invoice (it becomes INVE… / INVA…)
            router.put(`/admin/invoices/${editing.uid}/manual`, { ...payload, mode: editing.mode, visa_names: visaNames } as any, { onFinish: () => setSaving(false) });
            return;
        }
        router.post('/admin/invoices/create', payload as any, { onFinish: () => setSaving(false) });
    };
    const pageTitle = editing ? `${amend ? 'Amendment' : 'Edit Invoice'} — ${editing.invoice_number}` : 'Create Invoice';

    const label = (text: string) => <label className="form-label small mb-1">{text}</label>;

    return (
        <ProtectedRoute>
            <Head title={pageTitle} />
            <Toaster position="top-right" />

            <div className="page-title mb-4">
                <nav aria-label="breadcrumb">
                    <ol className="breadcrumb">
                        <li><h1>Invoice</h1></li>
                        <li className="breadcrumb-item"><a href="/dashboard"><i className="fa fa-home me-2"></i>Home</a></li>
                        <li className="breadcrumb-item"><a href="/admin/invoices">Invoice</a></li>
                        <li className="breadcrumb-item active">{editing ? (amend ? 'Amendment' : 'Edit Invoice') : 'Create Invoice'}</li>
                    </ol>
                </nav>
            </div>

            {/* Editing a saved invoice: what this screen may change */}
            {editing && (
                <div className={`alert ${amend ? 'alert-warning' : 'alert-info'} d-flex align-items-start gap-2`}>
                    <i className={`fa ${amend ? 'fa-file-signature' : 'fa-pen-to-square'} mt-1`}></i>
                    <div>
                        {amend ? (
                            <><strong>Amendment of {editing.invoice_number}:</strong> only the spelling of the names can be corrected: flight passengers, visa applicants and the name on the invoice. Everything else is locked. Once saved it becomes INVA….</>
                        ) : (
                            <><strong>Editing {editing.invoice_number}:</strong> every detail can be changed. Payments already recorded stay on the invoice. Once saved it becomes INVE….</>
                        )}
                    </div>
                </div>
            )}

            {/* Receiver */}
            <div className="card mb-3" style={{ height: 'auto', borderTop: '3px solid #3c8dbc' }}>
                <div className="card-body">
                    <h4 className="text-center text-primary fw-normal pb-3 mb-3 border-bottom">{pageTitle}</h4>

                    <div className="mb-2">
                        <label className="me-3 fw-bold"><input type="radio" className="me-1" disabled={amend} checked={isPackage} onChange={() => setIsPackage(true)} />Package</label>
                        <label className="fw-bold"><input type="radio" className="me-1" disabled={amend} checked={!isPackage} onChange={() => setIsPackage(false)} />NonPackage</label>
                    </div>
                    <h5 className="mb-3">To,</h5>
                    <h5 className="mb-3">RECEIVER (BILL TO)</h5>

                    <div className="row g-3">
                        <div className="col-md-8">
                            <fieldset disabled={amend} style={{ display: 'contents' }}>
                                <ClientSearch clients={clients} value={client} onChange={chooseClient} invalid={Boolean(errors?.client)} />
                                {clients.length === 0 && <div className="form-text">No clients yet. Add one under Clients Management first.</div>}
                                <label className="mt-2 d-block">
                                    <input type="checkbox" className="me-1" checked={differentName} onChange={(e) => setDifferentName(e.target.checked)} />
                                    Create invoice for Different Name
                                </label>
                            </fieldset>
                            {/* The name on the invoice: its spelling can be amended */}
                            {differentName && (
                                <input type="text" className={`form-control mt-1 ${errors?.bill_name ? 'is-invalid' : ''}`} placeholder="NAME ON THE INVOICE"
                                    value={billName} onChange={(e) => setBillName(e.target.value)} />
                            )}
                            <textarea className="form-control mt-2" rows={5} placeholder="ENTER BILLING ADDRESS" disabled={amend} value={billAddress} onChange={(e) => setBillAddress(e.target.value)} />
                        </div>
                        <div className="col-md-4">
                            <fieldset disabled={amend} style={{ display: 'contents' }}>
                                <DatePicker value={date} onChange={chooseDate} />
                                <label className="form-label small mb-1 mt-3">Living In <span className="text-muted">(sets the currency)</span></label>
                                <CountryPicker countries={countries} value={livingIn} onChange={chooseLivingIn} invalid={Boolean(errors?.living_in)} />
                            </fieldset>
                            <div className="form-text">
                                Invoice currency: <strong>{currency?.code} ({symbol})</strong> — the visa is priced in it too.
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Service lines */}
            {lines.map((line) => {
                const visa = line.visa_booking ? visaLines[line.visa_booking] : null;
                const chosenApplicant = visa ? (visa.applicants.find((a) => a.id === applicantOf[line.key]) ?? visa.applicants[0]) : null;
                const t = lineTotals(line);

                return (
                    <div key={line.key} className="card mb-3" style={{ height: 'auto', borderTop: '3px solid #3c8dbc' }}>
                        <div className="card-body">
                            <div className="row g-3">
                                <div className="col-md-4">
                                    {label('Select Service')}
                                    <select className="form-select" value={line.service} onChange={(e) => chooseService(line, e.target.value)} disabled={Boolean(visa) || amend}>
                                        <option value="">--select--</option>
                                        {Object.entries(services).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                                    </select>
                                </div>

                                {/* Visa: the booked visa (from the visa steps) */}
                                {line.service === 'visa' && visa && (
                                    <>
                                        <div className="col-md-4">
                                            {label('Visa Applicant')}
                                            <select className="form-select" value={chosenApplicant?.id ?? ''} onChange={(e) => setApplicantOf({ ...applicantOf, [line.key]: Number(e.target.value) })}>
                                                {visa.applicants.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                                            </select>
                                        </div>
                                        <div className="col-md-8 d-flex align-items-end gap-2 flex-wrap">
                                            <span className="badge bg-light text-dark border">Visa booking {visa.invoice_number} · {visa.applicants.length} applicant(s)</span>
                                            {/* Edit: the same visa steps as a visa invoice's Edit (search, choose the visa, applicants), then back here */}
                                            {editing && !amend && (
                                                <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => editVisa(visa.uid)}>
                                                    <i className="fa fa-search me-1"></i>Edit Visa (search &amp; choose)
                                                </button>
                                            )}
                                        </div>
                                        <div className="col-md-3">{label('Name Of Visa Applicant')}<input className="form-control" readOnly value={chosenApplicant?.name ?? ''} /></div>
                                        <div className="col-md-3">{label('Passport Origin')}<input className="form-control" readOnly value={chosenApplicant?.passport_origin ?? ''} /></div>
                                        <div className="col-md-3">{label('Passport No.')}<input className="form-control" readOnly value={chosenApplicant?.passport_number ?? ''} /></div>
                                        <div className="col-md-3">{label('Passport Member DOB')}<input className="form-control" readOnly value={chosenApplicant?.dob ?? ''} /></div>
                                        <div className="col-md-4">{label('Visa Country')}<input className="form-control" readOnly value={visa.visa_country ?? ''} /></div>
                                        <div className="col-md-4">{label('Visa Type')}<input className="form-control" readOnly value={visa.visa_type} /></div>
                                        <div className="col-md-4">{label('Visa Fee')}<input className="form-control" readOnly value={visa.visa_fee.toFixed(2)} /></div>
                                        <div className="col-md-4">{label('Service Charge')}<input className="form-control" readOnly value={visa.service_charge.toFixed(2)} /></div>
                                        {visa.tax > 0 && <div className="col-md-4">{label('VAT')}<input className="form-control" readOnly value={visa.tax.toFixed(2)} /></div>}
                                        <div className="col-md-4">{label('Amount')}<input className="form-control bg-light" readOnly value={visa.amount.toFixed(2)} /></div>

                                        {/* Edit / Amendment: the applicants' names can be corrected (saved on the visa booking too) */}
                                        {editing && (
                                            <div className="col-12">
                                                <div className="border rounded p-2" style={{ background: '#fffdf5' }}>
                                                    <div className="fw-semibold small mb-2"><i className="fa fa-spell-check me-1 text-warning"></i>Visa applicants' names</div>
                                                    {visa.applicants.map((a, n) => (
                                                        <div key={a.id} className="row g-2 align-items-center mb-1">
                                                            <div className="col-auto small text-muted" style={{ width: 28 }}>{n + 1}.</div>
                                                            <div className="col-md-4">
                                                                <input className="form-control form-control-sm" placeholder="First Name" value={visaNames[visa.uid]?.[a.id]?.first_name ?? ''}
                                                                    onChange={(e) => setVisaName(visa.uid, a.id, { first_name: e.target.value })} />
                                                            </div>
                                                            <div className="col-md-4">
                                                                <input className="form-control form-control-sm" placeholder="Last Name" value={visaNames[visa.uid]?.[a.id]?.last_name ?? ''}
                                                                    onChange={(e) => setVisaName(visa.uid, a.id, { last_name: e.target.value })} />
                                                            </div>
                                                            {a.passport_number && <div className="col small text-muted">Passport {a.passport_number}</div>}
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </>
                                )}
                                {line.service === 'visa' && !visa && (
                                    <div className="col-md-8 d-flex align-items-end">
                                        <div className="alert alert-info small mb-0 w-100">Opening the visa steps… the booked visa is added to this invoice.</div>
                                    </div>
                                )}

                                {/* Other services: their fields, then the amounts */}
                                {line.service && line.service !== 'visa' && (
                                    <>
                                        {line.service === 'flight' && line.flight && (
                                            <FlightServiceForm value={line.flight} countries={countries} currency={symbol} namesOnly={amend} client={clients.find((c) => c.uid === client) ?? null} onChange={(flight) => updateLine(line.key, { flight })} />
                                        )}
                                        <fieldset disabled={amend} style={{ display: 'contents' }}>
                                        {line.service !== 'flight' && (FIELDS[line.service] ?? FIELDS.other).map((f) => (
                                            <div key={f.key} className="col-md-4">
                                                {label(f.label)}
                                                <input
                                                    type={f.type ?? 'text'}
                                                    min={f.type === 'number' ? 0 : undefined}
                                                    className="form-control"
                                                    value={line.fields[f.key] ?? ''}
                                                    onChange={(e) => updateField(line.key, f.key, e.target.value)}
                                                />
                                            </div>
                                        ))}
                                        {(line.service !== 'flight' || line.flight?.journey) && (
                                            <>
                                        <div className="col-md-4">
                                            {label(FEE_LABEL[line.service] ?? 'Cost')}
                                            {line.service === 'flight'
                                                ? <input className="form-control bg-light" readOnly value={t.fee.toFixed(2)} title="Total fare sell of the passengers" />
                                                : <input type="number" min={0} step="0.01" className="form-control" value={line.fee} onChange={(e) => updateLine(line.key, { fee: e.target.value })} />}
                                        </div>
                                        <div className="col-md-4">
                                            {label('Service Charge')}
                                            <input type="number" min={0} step="0.01" className="form-control" value={line.service_charge} onChange={(e) => updateLine(line.key, { service_charge: e.target.value })} />
                                        </div>
                                        <div className="col-md-4">
                                            {label('Amount')}
                                            <input className="form-control bg-light" readOnly value={t.amount.toFixed(2)} />
                                        </div>
                                            </>
                                        )}
                                        </fieldset>
                                    </>
                                )}
                            </div>
                            {!amend && (
                                <div className="text-end mt-3">
                                    <button type="button" className="btn btn-danger btn-sm" onClick={() => removeLine(line.key)}>Remove</button>
                                </div>
                            )}
                        </div>
                    </div>
                );
            })}

            {!amend && (
                <div className="text-center mb-3">
                    <button type="button" className="btn btn-success" style={{ background: '#7cc520', borderColor: '#7cc520' }} onClick={() => setLines((ls) => [...ls, newLine()])}>
                        ADD SERVICE
                    </button>
                </div>
            )}

            {/* Final value, then save */}
            <div className="card" style={{ height: 'auto', borderTop: '3px solid #3c8dbc' }}>
                <div className="card-body text-center">
                    <button type="button" className="btn btn-info text-white" onClick={() => setShowTotals(true)}>Calculate Final Value</button>

                    {showTotals && (
                        <div className="mt-3 mx-auto" style={{ maxWidth: 420 }}>
                            <table className="table table-sm mb-3 text-start">
                                <tbody>
                                    <tr><td>Fees</td><td className="text-end">{money(totals.fee)}</td></tr>
                                    <tr><td>Service Charges</td><td className="text-end">{money(totals.charge)}</td></tr>
                                    {totals.tax > 0 && <tr><td>VAT</td><td className="text-end">{money(totals.tax)}</td></tr>}
                                    <tr className="fw-bold"><td>Final Value</td><td className="text-end">{money(totals.amount)}</td></tr>
                                </tbody>
                            </table>
                            <button type="button" className="btn btn-primary px-4" disabled={saving} onClick={save}>
                                {saving ? 'Saving…' : editing ? (amend ? 'Save Amendment' : 'Save Changes') : 'Save Invoice'}
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </ProtectedRoute>
    );
}

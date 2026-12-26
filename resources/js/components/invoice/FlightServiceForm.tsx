import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import DatePicker from '@/components/DatePicker';
import CountryPicker, { type CountryOption } from '@/components/CountryPicker';

/** One leg of the journey (Segment-1, Segment-2, …) */
export interface FlightSegment {
    airline: string; flight_no: string;
    from: string; from_country: string; from_terminal: string; departure: string;
    to: string; to_country: string; to_terminal: string; arrival: string;
    duration: string; baggage: string; travel_class: string;
}
/** Who a passenger is: the Bill To client, one of their family, or someone typed in */
export type PaxSource = 'self' | 'family' | 'other';
export interface FlightPassenger {
    source: PaxSource; member: string;
    pax_type: string; title: string; first_name: string; last_name: string; dob: string; ticket_no: string;
    fare_cost: string; fare_sell: string;
}
export type Journey = '' | 'one_way' | 'return' | 'multi_city';
export interface FlightData {
    journey: Journey;
    stops: number; // One Way / Return: stops each way (segments = stops + 1)
    universal_pnr: string; pnr: string; eticket: string; booking_date: string; airline_ref: string;
    outbound: FlightSegment[];
    inbound: FlightSegment[]; // Return only: the way back
    passengers: FlightPassenger[];
}

/** The Bill To client as the form gets it */
export interface FlightClient {
    uid: string;
    self?: { title: string; first_name: string; last_name: string; dob: string };
    family?: { id: number; name: string; relation: string; dob: string }[];
}

export const MAX_STOPS = 4;          // 0 (Direct) … 4 stops = 1 … 5 segments
export const MAX_MULTI_CITY = 8;     // Multi City: segments added one by one
const CLASSES = ['Economy', 'Premium Economy', 'Business', 'First'];
const PAX_TYPES = ['Adult', 'Child', 'Infant'];
const TITLES = ['Mr', 'Mrs', 'Ms', 'Miss', 'Mstr'];

export const emptySegment = (): FlightSegment => ({
    airline: '', flight_no: '', from: '', from_country: '', from_terminal: '', departure: '',
    to: '', to_country: '', to_terminal: '', arrival: '', duration: '', baggage: '', travel_class: 'Economy',
});
export const emptyPassenger = (): FlightPassenger => ({
    source: 'other', member: '', pax_type: 'Adult', title: '', first_name: '', last_name: '', dob: '', ticket_no: '', fare_cost: '', fare_sell: '',
});
export const emptyFlight = (today = ''): FlightData => ({
    journey: '', stops: 0, universal_pnr: '', pnr: '', eticket: '', booking_date: today, airline_ref: '',
    outbound: [], inbound: [], passengers: [emptyPassenger()],
});
/** A saved/old flight brought up to date (older drafts said "round_trip") */
export const normaliseFlight = (f: Partial<FlightData> & { journey?: string } | null | undefined, today = ''): FlightData => {
    const base = { ...emptyFlight(today), ...(f ?? {}) } as FlightData;
    if ((f?.journey as string) === 'round_trip') base.journey = 'return';
    base.passengers = (base.passengers?.length ? base.passengers : [emptyPassenger()]).map((p) => ({ ...emptyPassenger(), ...p }));
    return base;
};

const n = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export const flightTotals = (f: FlightData) => ({
    cost: f.passengers.reduce((s, p) => s + n(p.fare_cost), 0),
    sell: f.passengers.reduce((s, p) => s + n(p.fare_sell), 0),
});

/** Adult / Child (2–11) / Infant (under 2), from the date of birth */
function paxTypeFor(dob: string): string {
    const d = Date.parse(dob);
    if (!Number.isFinite(d)) return 'Adult';
    const years = (Date.now() - d) / (365.25 * 24 * 3600 * 1000);
    return years < 2 ? 'Infant' : years < 12 ? 'Child' : 'Adult';
}

/** "2h 35m" from two date-times (both in local time as typed) */
function durationBetween(a: string, b: string): string {
    const start = Date.parse(a), end = Date.parse(b);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return '';
    const mins = Math.round((end - start) / 60000);
    return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
}

/** Keeps the segment list at `count`, keeping what was typed in the ones that stay */
const resize = (list: FlightSegment[], count: number) =>
    count <= list.length ? list.slice(0, count) : [...list, ...Array.from({ length: count - list.length }, emptySegment)];

const small = { fontSize: 13 } as const;
// the theme's select padding hides the text in narrow cells
const tight = { fontSize: 13, padding: '4px 22px 4px 8px', backgroundPosition: 'right 6px center', minWidth: 0 } as const;
const lbl = (text: string) => <label className="form-label mb-1 fw-semibold" style={{ fontSize: 12 }}>{text}</label>;

function Segments({ title, start, list, onChange, removable, countries }: {
    title?: string; start: number; list: FlightSegment[]; onChange: (list: FlightSegment[]) => void; removable?: boolean; countries: CountryOption[];
}) {
    const set = (i: number, patch: Partial<FlightSegment>) => onChange(list.map((s, k) => {
        if (k !== i) return s;
        const next = { ...s, ...patch };
        // fill the duration from the times, unless it was typed by hand
        if (('departure' in patch || 'arrival' in patch) && (!s.duration || s.duration === durationBetween(s.departure, s.arrival))) {
            next.duration = durationBetween(next.departure, next.arrival);
        }
        return next;
    }));
    const input = (i: number, key: keyof FlightSegment, placeholder: string, type = 'text') => (
        <input type={type} className="form-control form-control-sm" style={small} placeholder={placeholder}
            value={list[i][key]} onChange={(e) => set(i, { [key]: e.target.value } as Partial<FlightSegment>)} />
    );

    return (
        <>
            {title && <h6 className="mb-2 mt-1 text-primary">{title}</h6>}
            {list.map((seg, i) => (
                <div key={i} className="border rounded p-2 mb-2" style={{ background: '#fafcff' }}>
                    <div className="d-flex justify-content-between align-items-center mb-2">
                        <span className="fw-bold" style={small}>Segment-{start + i}</span>
                        {removable && list.length > 1 && (
                            <button type="button" className="btn btn-link btn-sm text-danger p-0" onClick={() => onChange(list.filter((_, k) => k !== i))}>
                                <i className="fa fa-times me-1" />Remove segment
                            </button>
                        )}
                    </div>
                    <div className="row g-2">
                        <div className="col-md-3">{lbl('Airline Name')}{input(i, 'airline', 'e.g. Emirates')}</div>
                        <div className="col-md-2">{lbl('Flight No')}{input(i, 'flight_no', 'Flight No.')}</div>
                        <div className="col-md-2">{lbl('Travel Class')}
                            <select className="form-select form-select-sm" style={small} value={seg.travel_class} onChange={(e) => set(i, { travel_class: e.target.value })}>
                                {CLASSES.map((c) => <option key={c}>{c}</option>)}
                            </select>
                        </div>
                        <div className="col-md-2">{lbl('Baggage')}{input(i, 'baggage', 'e.g. 30 kg')}</div>
                        <div className="col-md-3">{lbl('Duration')}{input(i, 'duration', 'e.g. 7h 05m')}</div>

                        <div className="col-md-3">{lbl('Departure (Airport Name)')}{input(i, 'from', 'e.g. London Heathrow (LHR)')}</div>
                        <div className="col-md-3">{lbl('Departure Country')}
                            <CountryPicker small by="name" countries={countries} value={seg.from_country} placeholder="Departure Country" onChange={(name) => set(i, { from_country: name })} />
                        </div>
                        <div className="col-md-2">{lbl('Departure Terminal')}{input(i, 'from_terminal', 'Terminal')}</div>
                        <div className="col-md-4">{lbl('Departure (Date & Time)')}{input(i, 'departure', '', 'datetime-local')}</div>

                        <div className="col-md-3">{lbl('Arrival (Airport Name)')}{input(i, 'to', 'e.g. Dubai (DXB)')}</div>
                        <div className="col-md-3">{lbl('Arrival Country')}
                            <CountryPicker small by="name" countries={countries} value={seg.to_country} placeholder="Arrival Country" onChange={(name) => set(i, { to_country: name })} />
                        </div>
                        <div className="col-md-2">{lbl('Arrival Terminal')}{input(i, 'to_terminal', 'Terminal')}</div>
                        <div className="col-md-4">{lbl('Arrival (Date & Time)')}{input(i, 'arrival', '', 'datetime-local')}</div>
                    </div>
                </div>
            ))}
        </>
    );
}

/**
 * Flight line of Create Invoice. Journey type first; then
 *  - One Way: Number Of Stops → that many + 1 segments
 *  - Return: Number Of Stops (each way) → outbound and return segments
 *  - Multi City: segments added with "Add Segment"
 * then references and passengers (Self = the Bill To client, Family = one of their members, Other = typed in).
 */
export default function FlightServiceForm({ value, onChange, currency, client, countries = [], namesOnly = false }: {
    value: FlightData; onChange: (f: FlightData) => void; currency: string; client: FlightClient | null; countries?: CountryOption[];
    // Amendment: only the passengers' title, first and last name can change
    namesOnly?: boolean;
}) {
    const f = value;
    const set = (patch: Partial<FlightData>) => onChange({ ...f, ...patch });
    const totals = flightTotals(f);
    const family = client?.family ?? [];

    /** A passenger filled from the client (Self) or one of their family */
    const fillFrom = (p: FlightPassenger, source: PaxSource, member = ''): FlightPassenger => {
        if (source === 'self' && client?.self) {
            const me = client.self;
            return { ...p, source, member: '', title: TITLES.includes(me.title) ? me.title : '', first_name: me.first_name, last_name: me.last_name, dob: me.dob, pax_type: paxTypeFor(me.dob) };
        }
        if (source === 'family') {
            const m = family.find((x) => String(x.id) === member);
            if (!m) return { ...p, source, member: '', title: '', first_name: '', last_name: '', dob: '', pax_type: 'Adult' };
            const [first, ...rest] = m.name.trim().split(/\s+/);
            return { ...p, source, member, title: '', first_name: first ?? '', last_name: rest.join(' '), dob: m.dob, pax_type: paxTypeFor(m.dob) };
        }
        return { ...p, source: 'other', member: '', title: '', first_name: '', last_name: '', dob: '', pax_type: 'Adult' };
    };
    const setPax = (i: number, patch: Partial<FlightPassenger>) => set({ passengers: f.passengers.map((p, k) => (k === i ? { ...p, ...patch } : p)) });
    const choosePaxSource = (i: number, source: PaxSource) => {
        if (source !== 'other' && !client) { toast.error('Choose the receiver (Bill To) first.'); return; }
        if (source === 'family' && family.length === 0) { toast.error('This client has no family members saved.'); return; }
        set({ passengers: f.passengers.map((p, k) => (k === i ? fillFrom(p, source) : p)) });
    };

    // Bill To changed: Self / Family passengers follow the new client
    // (not when the form opens: a saved or kept flight keeps its passengers as they were)
    const lastClient = useRef(client?.uid);
    useEffect(() => {
        if (lastClient.current === client?.uid) return;
        lastClient.current = client?.uid;
        if (!f.passengers.some((p) => p.source !== 'other')) return;
        set({
            passengers: f.passengers.map((p) => {
                if (p.source === 'other') return p;
                if (!client) return fillFrom(p, 'other');
                return p.source === 'self' ? fillFrom(p, 'self') : fillFrom(p, 'family', family.some((m) => String(m.id) === p.member) ? p.member : '');
            }),
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [client?.uid]);

    const chooseJourney = (journey: Journey) => {
        if (journey === 'multi_city') set({ journey, stops: 0, outbound: f.outbound.length ? f.outbound : [emptySegment()], inbound: [] });
        else if (journey) set({ journey, outbound: resize(f.outbound, f.stops + 1), inbound: journey === 'return' ? resize(f.inbound, f.stops + 1) : [] });
        else set({ journey, outbound: [], inbound: [] });
    };
    const chooseStops = (stops: number) => set({
        stops,
        outbound: resize(f.outbound, stops + 1),
        inbound: f.journey === 'return' ? resize(f.inbound, stops + 1) : [],
    });

    const ref = (key: 'universal_pnr' | 'pnr' | 'eticket' | 'airline_ref', text: string) => (
        <div className="col">{lbl(text)}
            <input className="form-control form-control-sm" style={small} value={f[key]} onChange={(e) => set({ [key]: e.target.value } as Partial<FlightData>)} />
        </div>
    );

    // Amendment: everything but the names is shown, locked
    const lockStyle = { display: 'contents' } as const;

    return (
        <>
            <fieldset disabled={namesOnly} style={lockStyle}>
            <div className="col-md-4">
                <label className="form-label small mb-1">Select Journey Type</label>
                <select className="form-select" value={f.journey} onChange={(e) => chooseJourney(e.target.value as Journey)}>
                    <option value="">--select--</option>
                    <option value="one_way">One Way</option>
                    <option value="return">Return</option>
                    <option value="multi_city">Multi City</option>
                </select>
            </div>
            {(f.journey === 'one_way' || f.journey === 'return') ? (
                <div className="col-md-4">
                    <label className="form-label small mb-1">Select Number Of Stops{f.journey === 'return' ? ' (each way)' : ''}</label>
                    <select className="form-select" value={f.stops} onChange={(e) => chooseStops(Number(e.target.value))}>
                        {Array.from({ length: MAX_STOPS + 1 }, (_, s) => <option key={s} value={s}>{s === 0 ? '0 (Direct)' : s}</option>)}
                    </select>
                </div>
            ) : <div className="col-md-4" />}
            </fieldset>

            {/* Nothing more until the journey type is chosen */}
            {f.journey && (
                <>
                    <fieldset disabled={namesOnly} style={lockStyle}>
                    <div className="col-12">
                        <div className="row g-2 row-cols-1 row-cols-md-5">
                            {ref('universal_pnr', 'UNIVERSAL PNR')}
                            {ref('pnr', 'PNR')}
                            {ref('eticket', 'E-TICKET NO')}
                            <div className="col">{lbl('Booking Date')}<DatePicker value={f.booking_date} onChange={(d) => set({ booking_date: d })} inputStyle={{ height: 31, fontSize: 13 }} /></div>
                            {ref('airline_ref', 'AIRLINE REF NO')}
                        </div>
                    </div>

                    <div className="col-12">
                        {f.journey === 'return' ? (
                            <>
                                <Segments countries={countries} title="Outbound" start={1} list={f.outbound} onChange={(outbound) => set({ outbound })} />
                                <Segments countries={countries} title="Return" start={f.outbound.length + 1} list={f.inbound} onChange={(inbound) => set({ inbound })} />
                            </>
                        ) : (
                            <Segments countries={countries} start={1} list={f.outbound} onChange={(outbound) => set({ outbound })} removable={f.journey === 'multi_city'} />
                        )}
                        {f.journey === 'multi_city' && (
                            <div className="text-end">
                                <button type="button" className="btn btn-info btn-sm text-white" disabled={f.outbound.length >= MAX_MULTI_CITY}
                                    onClick={() => set({ outbound: [...f.outbound, emptySegment()] })}>
                                    <i className="fa fa-plus me-1" />Add Segment
                                </button>
                            </div>
                        )}
                    </div>
                    </fieldset>

                    {/* Passengers */}
                    <div className="col-12">
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <h6 className="mb-0 text-primary">Passengers</h6>
                            {namesOnly ? (
                                <span className="small text-muted"><i className="fa fa-lock me-1" />Amendment: only the names can be corrected</span>
                            ) : (
                                <button type="button" className="btn btn-info btn-sm text-white" onClick={() => set({ passengers: [...f.passengers, emptyPassenger()] })}>
                                    <i className="fa fa-plus me-1" />Add Passenger
                                </button>
                            )}
                        </div>
                        <div className="table-responsive">
                            <table className="table table-bordered table-sm align-middle mb-0" style={small}>
                                <thead className="table-light">
                                    <tr>
                                        <th style={{ width: 170 }}>Passenger</th><th style={{ width: 100 }}>Pax Type*</th><th style={{ width: 85 }}>Title</th>
                                        <th>First Name*</th><th>Last Name</th><th style={{ width: 160 }}>Date of Birth</th><th>Ticket No</th>
                                        <th style={{ width: 105 }}>Fare Cost</th><th style={{ width: 105 }}>Fare Sell</th><th style={{ width: 36 }} />
                                    </tr>
                                </thead>
                                <tbody>
                                    {f.passengers.map((p, i) => (
                                        <tr key={i}>
                                            <td><fieldset disabled={namesOnly} style={lockStyle}>
                                                <select className="form-select form-select-sm" style={tight} value={p.source} onChange={(e) => choosePaxSource(i, e.target.value as PaxSource)}>
                                                    <option value="self">Self</option>
                                                    <option value="family">Family</option>
                                                    <option value="other">Other</option>
                                                </select>
                                                {p.source === 'family' && (
                                                    <select className="form-select form-select-sm mt-1" style={tight} value={p.member}
                                                        onChange={(e) => set({ passengers: f.passengers.map((x, k) => (k === i ? fillFrom(x, 'family', e.target.value) : x)) })}>
                                                        <option value="">-- choose member --</option>
                                                        {family.map((m) => <option key={m.id} value={m.id}>{m.name}{m.relation ? ` (${m.relation})` : ''}</option>)}
                                                    </select>
                                                )}
                                            </fieldset></td>
                                            <td><select className="form-select form-select-sm" style={tight} value={p.pax_type} disabled={namesOnly} onChange={(e) => setPax(i, { pax_type: e.target.value })}>
                                                {PAX_TYPES.map((t) => <option key={t}>{t}</option>)}
                                            </select></td>
                                            <td><select className="form-select form-select-sm" style={tight} value={p.title} onChange={(e) => setPax(i, { title: e.target.value })}>
                                                <option value="">-</option>{TITLES.map((t) => <option key={t}>{t}</option>)}
                                            </select></td>
                                            <td><input className="form-control form-control-sm" style={small} value={p.first_name} onChange={(e) => setPax(i, { first_name: e.target.value })} /></td>
                                            <td><input className="form-control form-control-sm" style={small} value={p.last_name} onChange={(e) => setPax(i, { last_name: e.target.value })} /></td>
                                            <td><fieldset disabled={namesOnly} style={lockStyle}><DatePicker value={p.dob} onChange={(d) => setPax(i, { dob: d, pax_type: paxTypeFor(d) })} inputStyle={{ height: 31, fontSize: 13 }} /></fieldset></td>
                                            <td><input className="form-control form-control-sm" style={small} value={p.ticket_no} disabled={namesOnly} onChange={(e) => setPax(i, { ticket_no: e.target.value })} /></td>
                                            <td><input type="number" min={0} step="0.01" className="form-control form-control-sm" style={small} placeholder="0.00" value={p.fare_cost} disabled={namesOnly} onChange={(e) => setPax(i, { fare_cost: e.target.value })} /></td>
                                            <td><input type="number" min={0} step="0.01" className="form-control form-control-sm" style={small} placeholder="0.00" value={p.fare_sell} disabled={namesOnly} onChange={(e) => setPax(i, { fare_sell: e.target.value })} /></td>
                                            <td className="text-center">
                                                {f.passengers.length > 1 && !namesOnly && (
                                                    <button type="button" className="btn btn-link btn-sm text-danger p-0" title="Remove passenger"
                                                        onClick={() => set({ passengers: f.passengers.filter((_, k) => k !== i) })}><i className="fa fa-times" /></button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot>
                                    <tr className="fw-bold">
                                        <td colSpan={7} className="text-end">Total ({f.passengers.length} pax)</td>
                                        <td>{currency}{totals.cost.toFixed(2)}</td>
                                        <td>{currency}{totals.sell.toFixed(2)}</td>
                                        <td />
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </div>
                </>
            )}
        </>
    );
}

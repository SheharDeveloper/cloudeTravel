import { useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { ProtectedRoute } from '@/lib/ProtectedRoute';

interface BookingRow {
    uid: string;
    invoice_number: string;
    service: string;
    service_date: string | null;
    passengers: number;
    currency_symbol: string;
    total_amount: number;
    status: string;
    created_at: string;
    details: Record<string, any> | null;
    client: { uid: string; name: string; email: string } | null;
}

interface Paginated<T> {
    data: T[];
    current_page: number;
    last_page: number;
    total: number;
    links: { url: string | null; label: string; active: boolean }[];
}

/** A booking request sent from the agency's home page search form */
interface RequestRow {
    uid: string;
    type: string;
    first_name: string | null;
    email: string;
    country_code: string | null;
    phone: string | null;
    status: string;
    created_at: string;
    flight_data: Record<string, any> | null;
    hotel_data: Record<string, any> | null;
    visa_data: Record<string, any> | null;
    package_data: Record<string, any> | null;
    airport_transport_data: Record<string, any> | null;
    owner: { agency_name?: string } | null;
}

interface Props {
    tab: 'bookings' | 'requests';
    bookings?: Paginated<BookingRow>;
    requests?: Paginated<RequestRow>;
    homeRequestCount: number;
    showAgency?: boolean;
    filters: { service: string; status: string; search: string };
}

const REQUEST_SERVICES = [
    { id: '', label: 'All services' },
    { id: 'flight', label: 'Flight' },
    { id: 'hotel', label: 'Hotel' },
    { id: 'package', label: 'Package' },
    { id: 'visa', label: 'Visa' },
    { id: 'transport', label: 'Airport Transport' },
];

const REQUEST_STATUSES = [
    { id: '', label: 'All statuses' },
    { id: 'pending', label: 'Pending' },
    { id: 'confirmed', label: 'Confirmed' },
    { id: 'cancelled', label: 'Cancelled' },
    { id: 'completed', label: 'Completed' },
];

const REQUEST_TYPE_LABEL: Record<string, string> = { transport: 'Airport Transport' };

/** What was asked for, in one line, from the search form's data */
const requestSummary = (r: RequestRow) => {
    const pick = (d: Record<string, any> | null, keys: string[]) =>
        keys.map((k) => d?.[k]).filter((v) => v !== undefined && v !== null && v !== '').join(' → ');
    switch (r.type) {
        case 'flight': return pick(r.flight_data, ['fromCity', 'toCity']) || '—';
        case 'hotel': return pick(r.hotel_data, ['hotelCity', 'hotelCountry']) || '—';
        case 'visa': return pick(r.visa_data, ['destinationCountry', 'visaType']) || '—';
        case 'package': return pick(r.package_data, ['selectedCountry', 'selectedCity']) || '—';
        case 'transport': return pick(r.airport_transport_data, ['pickupAirport', 'destinationLocation']) || '—';
        default: return '—';
    }
};

const requestDate = (r: RequestRow) =>
    r.flight_data?.departureDate ?? r.hotel_data?.checkInDate ?? r.visa_data?.travelDate
    ?? r.package_data?.checkInDate ?? r.airport_transport_data?.pickupDate ?? null;

const SERVICES = [
    { id: '', label: 'All services' },
    { id: 'visa', label: 'Visa' },
    { id: 'flight', label: 'Flight' },
    { id: 'hotel', label: 'Hotel' },
];

const STATUSES = [
    { id: '', label: 'All statuses' },
    { id: 'pending', label: 'Pending' },
    { id: 'not_pending', label: 'Not pending' },
    { id: 'signed', label: 'Signed' },
    { id: 'confirmed', label: 'Confirmed' },
    { id: 'cancelled', label: 'Cancelled' },
];

/**
 * "Pending Visa Applications" for ?service=visa&status=pending, "Visa
 * Applications" for the not-pending list, "Service Bookings" with no filters.
 */
const pageTitle = (filters: Props['filters']) => {
    const status = STATUSES.find((s) => s.id === filters.status && !['', 'not_pending'].includes(s.id))?.label;
    const service = SERVICES.find((s) => s.id === filters.service && s.id !== '')?.label;
    const base = service ? `${service} Applications` : 'Service Bookings';
    return status ? `${status} ${base}` : base;
};

export const statusBadge = (status: string) =>
    ({
        pending: 'bg-warning',
        signed: 'bg-success',
        confirmed: 'bg-success',
        cancelled: 'bg-danger',
        // Visa application statuses (Processing)
        submitted: 'bg-info',
        in_process: 'bg-primary',
        update_done: 'bg-secondary',
        approved: 'bg-success',
        final_document: 'bg-success',
        rejected: 'bg-danger',
    } as Record<string, string>)[status] ?? 'bg-secondary';

/** "update_done" → "update done" (shown capitalised by the badge) */
export const statusLabel = (status: string) => status.replace(/_/g, ' ');

export const formatDate = (date: string | null) =>
    date ? new Date(date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

/** What was booked, in one line: "Transit Visa · United Kingdom" for a visa. */
const summary = (booking: BookingRow) => {
    const d = booking.details ?? {};
    if (booking.service === 'visa') return [d.visa_name, d.visa_type, d.destination].filter(Boolean).join(' · ');
    return d.title ?? '—';
};

export default function ServiceBookingsIndex() {
    const { tab, bookings, requests, homeRequestCount, showAgency, filters } = usePage().props as unknown as Props;
    const [search, setSearch] = useState(filters.search);
    const onRequests = tab === 'requests';

    // Empty filters are left out of the URL, so the sidebar links match it
    const apply = (changes: Partial<Props['filters']>) => {
        const next: Record<string, string> = { ...filters, search, ...changes, ...(onRequests ? { tab: 'requests' } : {}) };
        const query = Object.fromEntries(Object.entries(next).filter(([, value]) => value !== ''));
        router.get('/admin/service-bookings', query, { preserveState: true, replace: true });
    };
    const switchTab = (next: 'bookings' | 'requests') => {
        setSearch('');
        router.get('/admin/service-bookings', next === 'requests' ? { tab: 'requests' } : {}, { replace: true });
    };
    const title = onRequests ? 'Home Booking Requests' : pageTitle(filters);
    const serviceOptions = onRequests ? REQUEST_SERVICES : SERVICES;
    const statusOptions = onRequests ? REQUEST_STATUSES : STATUSES;
    const list = (onRequests ? requests : bookings) as Paginated<any>;
    // The tabs show on the plain Service Bookings page (not the Visa Applications views)
    const showTabs = onRequests || (!filters.service && !filters.status);
    // The visa lists (Visa / Pending Applications) show fewer columns and the actions
    const visaList = filters.service === 'visa';

    return (
        <ProtectedRoute>
            <Head title={title} />

            <div className="page-title mb-4">
                <nav aria-label="breadcrumb">
                    <ol className="breadcrumb">
                        <li><h1>{title}</h1></li>
                        <li className="breadcrumb-item"><a href="/dashboard"><i className="fa fa-home me-2"></i>Dashboard</a></li>
                        {title !== 'Service Bookings' && (
                            <li className="breadcrumb-item"><a href="/admin/service-bookings">Service Bookings</a></li>
                        )}
                        <li className="breadcrumb-item active">{title}</li>
                    </ol>
                </nav>
            </div>

            <div className="card" style={{ height: 'auto' }}>
                <div className="card-body">
                    {showTabs && (
                        <ul className="nav nav-tabs mb-3">
                            <li className="nav-item">
                                <button type="button" className={`nav-link ${!onRequests ? 'active' : ''}`} onClick={() => switchTab('bookings')}>
                                    <i className="fa-solid fa-file-invoice me-2"></i>Service Bookings
                                </button>
                            </li>
                            <li className="nav-item">
                                <button type="button" className={`nav-link ${onRequests ? 'active' : ''}`} onClick={() => switchTab('requests')}>
                                    <i className="fa-solid fa-house me-2"></i>Home Booking Requests
                                    <span className="badge bg-primary ms-2">{homeRequestCount}</span>
                                </button>
                            </li>
                        </ul>
                    )}

                    <form
                        className="row g-2 mb-3"
                        onSubmit={(e) => { e.preventDefault(); apply({}); }}
                    >
                        <div className="col-md-4">
                            <input
                                type="text"
                                className="form-control"
                                placeholder={onRequests ? 'Search name, email or phone...' : 'Search invoice number, client or passenger...'}
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                        <div className="col-md-3">
                            <select className="form-select" value={filters.service} onChange={(e) => apply({ service: e.target.value })}>
                                {serviceOptions.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                            </select>
                        </div>
                        <div className="col-md-3">
                            <select className="form-select" value={filters.status} onChange={(e) => apply({ status: e.target.value })}>
                                {statusOptions.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                            </select>
                        </div>
                        <div className="col-md-2">
                            <button type="submit" className="btn btn-primary w-100">Search</button>
                        </div>
                    </form>

                    {onRequests ? (
                        requests!.data.length === 0 ? (
                            <p className="text-muted text-center py-5 mb-0">
                                {filters.service || filters.status || filters.search
                                    ? 'No booking requests found.'
                                    : 'No booking requests yet. Requests sent from the home page search form show up here.'}
                            </p>
                        ) : (
                            <div className="table-responsive">
                                <table className="table table-hover align-middle">
                                    <thead className="table-light">
                                        <tr>
                                            <th>Service</th>
                                            {showAgency && <th>Agency</th>}
                                            <th>Name</th>
                                            <th>Contact</th>
                                            <th>Request</th>
                                            <th>Travel Date</th>
                                            <th>Status</th>
                                            <th>Received</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {requests!.data.map((r) => (
                                            <tr key={r.uid} style={{ cursor: 'pointer' }} onClick={() => router.visit(`/admin/bookings/${r.uid}`)}>
                                                <td className="text-capitalize fw-semibold">
                                                    <a href={`/admin/bookings/${r.uid}`}>{REQUEST_TYPE_LABEL[r.type] ?? r.type}</a>
                                                </td>
                                                {showAgency && <td>{r.owner?.agency_name ?? <span className="text-muted">Main site</span>}</td>}
                                                <td>{r.first_name || '—'}</td>
                                                <td>
                                                    <div>{r.email}</div>
                                                    {r.phone && <small className="text-muted">+{r.country_code} {r.phone}</small>}
                                                </td>
                                                <td>{requestSummary(r)}</td>
                                                <td>{formatDate(requestDate(r))}</td>
                                                <td><span className={`badge ${statusBadge(r.status)} text-capitalize`}>{r.status}</span></td>
                                                <td>{formatDate(r.created_at)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )
                    ) : bookings!.data.length === 0 ? (
                        <p className="text-muted text-center py-5 mb-0">
                            {filters.service || filters.status || filters.search
                                ? `No ${title.toLowerCase()} found.`
                                : 'No bookings yet. Book a visa from Services → Visa, and it will show up here.'}
                        </p>
                    ) : (
                        <div className="table-responsive">
                            <table className="table table-hover align-middle">
                                <thead className="table-light">
                                    <tr>
                                        <th>Invoice No.</th>
                                        {!visaList && <th>Service</th>}
                                        {!visaList && <th>Booked For</th>}
                                        {!visaList && <th>Client</th>}
                                        <th>{visaList ? 'Date of Entry' : 'Date'}</th>
                                        <th className="text-center">Applications</th>
                                        <th className="text-end">Total</th>
                                        {!visaList && <th>Status</th>}
                                        <th>Booked On</th>
                                        {visaList && <th className="text-end">Action</th>}
                                    </tr>
                                </thead>
                                <tbody>
                                    {bookings!.data.map((b) => (
                                        <tr key={b.uid} style={{ cursor: 'pointer' }} onClick={() => router.visit(`/admin/service-bookings/${b.uid}`)}>
                                            <td className="fw-semibold">
                                                <a href={`/admin/service-bookings/${b.uid}`}>{b.invoice_number}</a>
                                            </td>
                                            {!visaList && <td className="text-capitalize">{b.service}</td>}
                                            {!visaList && <td>{summary(b)}</td>}
                                            {!visaList && <td>{b.client?.name ?? '—'}</td>}
                                            <td>{formatDate(b.service_date)}</td>
                                            <td className="text-center">{b.passengers}</td>
                                            <td className="text-end fw-semibold">{b.currency_symbol}{b.total_amount.toFixed(2)}</td>
                                            {!visaList && <td><span className={`badge ${statusBadge(b.status)} text-capitalize`}>{b.status}</span></td>}
                                            <td>{formatDate(b.created_at)}</td>
                                            {visaList && (
                                                <td className="text-end text-nowrap" onClick={(e) => e.stopPropagation()}>
                                                    {/* Edit: the Apply steps again; Continue: the booking's last screen */}
                                                    <a href={`/admin/service-bookings/${b.uid}/edit`} className="btn btn-sm btn-outline-primary me-2">
                                                        <i className="fa-regular fa-pen-to-square me-1"></i>Edit
                                                    </a>
                                                    <a href={`/admin/service-bookings/${b.uid}`} className="btn btn-sm btn-primary">
                                                        Continue<i className="fa-solid fa-arrow-right ms-1"></i>
                                                    </a>
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {list.last_page > 1 && (
                        <nav>
                            <ul className="pagination justify-content-center mb-0">
                                {list.links.map((link, i) => (
                                    <li key={i} className={`page-item ${link.active ? 'active' : ''} ${link.url ? '' : 'disabled'}`}>
                                        <button
                                            type="button"
                                            className="page-link"
                                            onClick={() => link.url && router.visit(link.url, { preserveState: true })}
                                            dangerouslySetInnerHTML={{ __html: link.label }}
                                        />
                                    </li>
                                ))}
                            </ul>
                        </nav>
                    )}
                </div>
            </div>
        </ProtectedRoute>
    );
}

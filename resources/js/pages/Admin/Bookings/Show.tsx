import { useState, useEffect } from 'react';
import { ProtectedRoute } from '@/lib/ProtectedRoute';
import { usePage } from '@inertiajs/react';
import { apiFetch } from '@/lib/api';

interface Booking {
    id: number;
    uid: string;
    type?: string;
    service?: string;
    first_name?: string;
    name?: string;
    email: string;
    country_code?: string;
    phone?: string;
    country?: string;
    total_members?: number;
    travel_date?: string;
    from_city?: string;
    to_city?: string;
    trip_type?: string;
    return_date?: string;
    travel_class?: string;
    destination?: string;
    passport_country?: string;
    visa_type?: string;
    hotel_city?: string;
    check_in_date?: string;
    check_out_date?: string;
    rooms?: number;
    guests?: number;
    notes?: string;
    status: string;
    flight_data?: any;
    hotel_data?: any;
    visa_data?: any;
    package_data?: any;
    airport_transport_data?: any;
    created_at: string;
}

interface BookingNote {
    id: number;
    booking_id: number;
    note: string;
    user_name?: string;
    user_email?: string;
    created_at: string;
    updated_at: string;
}

/** A flight's From / To: the airport, then its country (older bookings: what was saved) */
function FlightSide({ data, side, fallback }: { data: any; side: 'from' | 'to'; fallback?: string }) {
    const code = data?.[`${side}AirportCode`];
    if (!code) return <>{data?.[side] || data?.[`${side}City`] || fallback || 'N/A'}</>;
    const place = data?.[`${side}Country`] || '';

    return (
        <>
            {data?.[`${side}Airport`]} ({code})
            {place && <span className="d-block small text-muted fw-normal">{place}</span>}
        </>
    );
}

/** The phone with its country code: "+91 98765 43210" */
const phoneWithCode = (code?: string, phone?: string) => {
    const number = (phone || '').trim();
    const digits = (code || '').replace(/\D/g, '');

    if (!number || !digits || number.startsWith('+')) {
        return number;
    }

    return `+${digits} ${digits === '91' && /^\d{10}$/.test(number) ? `${number.slice(0, 5)} ${number.slice(5)}` : number}`;
};

/** The number WhatsApp needs: country code and phone, digits only, without the phone's leading 0 */
const whatsAppNumber = (code?: string, phone?: string) => {
    const number = (phone || '').trim();

    return number.startsWith('+')
        ? number.replace(/\D/g, '')
        : `${(code || '').replace(/\D/g, '') || '91'}${number.replace(/\D/g, '').replace(/^0+/, '')}`;
};

/** A window over the page */
function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
    return (
        <div role="dialog" aria-modal="true" aria-label={title} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 1055, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
            <div className="card mb-0 text-start h-auto" style={{ width: '100%', maxWidth: 560, maxHeight: '92vh', overflowY: 'auto' }}>
                <div className="card-header d-flex justify-content-between align-items-center">
                    <h5 className="card-title mb-0">{title}</h5>
                    <button type="button" className="btn-close" aria-label="Close" onClick={onClose}></button>
                </div>
                <div className="card-body">{children}</div>
            </div>
        </div>
    );
}

const firstError = (data: any, fallback: string): string => (Object.values(data?.errors ?? {})[0] as string[] | undefined)?.[0] || data?.message || fallback;

const MAX_FILES = 5;
const MAX_FILE_MB = 10;

/** Reply by Email (with attachments) and Forward to staff who are present now, with what was sent before */
function BookingContact({ booking, formatDateTime }: { booking: Booking; formatDateTime: (d: string | undefined) => string }) {
    const [info, setInfo] = useState<{ mail_live: boolean; replies: any[]; forwards: any[]; staff: { id: number; name: string }[] } | null>(null);
    const [dialog, setDialog] = useState<'reply' | 'forward' | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [done, setDone] = useState('');
    const [subject, setSubject] = useState('');
    const [message, setMessage] = useState('');
    const [files, setFiles] = useState<File[]>([]);
    const [chosen, setChosen] = useState<number[]>([]);
    const [note, setNote] = useState('');

    const load = async () => {
        try {
            const response = await apiFetch(`/api/bookings/${booking.uid}/contact`);

            if (response.ok) {
                setInfo(await response.json());
            }
        } catch (e) {
            console.error('Error loading replies and forwards:', e);
        }
    };

    useEffect(() => {
        load();
    }, [booking.uid]);

    const openDialog = (which: 'reply' | 'forward') => {
        setError('');
        setDone('');

        if (which === 'reply' && !subject) {
            setSubject(`Your ${booking.type || booking.service || 'booking'} enquiry`);
        }

        if (which === 'forward') {
            setChosen([]);
            load(); // who is present may have changed
        }

        setDialog(which);
    };

    const addFiles = (list: FileList | null) => {
        const all = [...files, ...Array.from(list ?? [])];

        if (all.length > MAX_FILES) {
            setError(`You can attach up to ${MAX_FILES} files.`);
        } else if (all.some((f) => f.size > MAX_FILE_MB * 1024 * 1024)) {
            setError(`Each file can be up to ${MAX_FILE_MB} MB.`);
        } else {
            setError('');
            setFiles(all);
        }
    };

    const send = async (url: string, body: BodyInit, success: (data: any) => void) => {
        setBusy(true);
        setError('');

        try {
            const response = await apiFetch(url, { method: 'POST', body });
            const data = await response.json().catch(() => ({}));

            if (response.ok) {
                success(data);
                setDialog(null);
            } else {
                setError(firstError(data, 'Something went wrong. Please try again.'));
            }

            load();
        } catch {
            setError('Something went wrong. Please try again.');
        } finally {
            setBusy(false);
        }
    };

    const sendReply = () => {
        const form = new FormData();
        form.append('subject', subject);
        form.append('message', message);
        files.forEach((file) => form.append('attachments[]', file));
        send(`/api/bookings/${booking.uid}/replies`, form, (data) => {
            setDone(data.mail_live ? `Email sent to ${booking.email}` : 'Saved, but not delivered: email is not set up on this server yet');
            setSubject('');
            setMessage('');
            setFiles([]);
        });
    };

    const sendForward = () =>
        send(`/api/bookings/${booking.uid}/forwards`, JSON.stringify({ staff: chosen, note }), (data) => {
            setDone(`Forwarded to ${data.forwards.map((f: any) => f.staff_name).join(', ')}`);
            setNote('');
        });

    return (
        <div className="mt-3 pt-3 border-top">
            <div className="d-flex flex-wrap gap-2 align-items-center">
                {booking.email && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => openDialog('reply')}>
                        <i className="fa-solid fa-envelope me-1"></i> Reply by Email
                    </button>
                )}
                <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => openDialog('forward')}>
                    <i className="fa-solid fa-share me-1"></i> Forward
                </button>
                {done && <small className={done.startsWith('Saved') ? 'text-warning' : 'text-success'} role="status">{done}</small>}
            </div>

            {info && info.forwards.length > 0 && (
                <div className="mt-3">
                    <small className="text-muted d-block mb-1">Forwarded to</small>
                    {info.forwards.map((f) => (
                        <div key={f.id} className="small">
                            <strong>{f.staff_name}</strong> · {formatDateTime(f.created_at)}
                            {f.forwarded_by_name && <> · by {f.forwarded_by_name}</>}
                            {f.note && <span className="text-muted"> — {f.note}</span>}
                        </div>
                    ))}
                </div>
            )}

            {info && info.replies.length > 0 && (
                <div className="mt-3">
                    <small className="text-muted d-block mb-1">Emails to the customer</small>
                    {info.replies.map((r) => (
                        <details key={r.id} className="small mb-1">
                            <summary>
                                <strong>{r.subject}</strong> · {formatDateTime(r.created_at)}
                                {r.sent_by_name && <> · by {r.sent_by_name}</>}
                            </summary>
                            <div className="p-2 bg-light rounded mt-1" style={{ whiteSpace: 'pre-wrap' }}>{r.message}</div>
                            {r.attachments.map((name: string, i: number) => (
                                <a key={i} className="me-3" href={`/api/bookings/${booking.uid}/replies/${r.id}/attachments/${i}`}>
                                    <i className="fa-solid fa-paperclip me-1"></i>{name}
                                </a>
                            ))}
                        </details>
                    ))}
                </div>
            )}

            {dialog === 'reply' && (
                <Dialog title="Reply by Email" onClose={() => setDialog(null)}>
                    {info && !info.mail_live && (
                        <div className="alert alert-warning py-2 small">Email is not set up on this server yet, so the customer will not receive this.</div>
                    )}
                    <div className="mb-3">
                        <label className="form-label" htmlFor="reply-to">To</label>
                        <input id="reply-to" className="form-control" value={booking.email} readOnly />
                    </div>
                    <div className="mb-3">
                        <label className="form-label" htmlFor="reply-subject">Subject</label>
                        <input id="reply-subject" className="form-control" maxLength={200} value={subject} onChange={(e) => setSubject(e.target.value)} />
                    </div>
                    <div className="mb-3">
                        <label className="form-label" htmlFor="reply-message">Message</label>
                        <textarea id="reply-message" className="form-control" style={{ height: 'auto' }} rows={7} maxLength={10000} value={message} onChange={(e) => setMessage(e.target.value)} />
                        <small className="text-muted">"Dear {booking.first_name || booking.name || 'Customer'}," is added at the top.</small>
                    </div>
                    <div className="mb-3">
                        <label className="form-label" htmlFor="reply-files">Attachments</label>
                        <input
                            id="reply-files"
                            type="file"
                            multiple
                            className="form-control"
                            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                            onChange={(e) => {
                                addFiles(e.target.files);
                                e.target.value = '';
                            }}
                        />
                        <small className="text-muted">PDF, Word or images. Up to {MAX_FILES} files, {MAX_FILE_MB} MB each.</small>
                        {files.map((file, i) => (
                            <div key={i} className="d-flex justify-content-between align-items-center small mt-1">
                                <span className="text-break"><i className="fa-solid fa-paperclip me-1"></i>{file.name}</span>
                                <button type="button" className="btn btn-link btn-sm text-danger p-0 ms-2" onClick={() => setFiles(files.filter((_, n) => n !== i))}>Remove</button>
                            </div>
                        ))}
                    </div>
                    {error && <div className="text-danger small mb-2" role="alert">{error}</div>}
                    <div className="d-flex justify-content-end gap-2">
                        <button type="button" className="btn btn-light btn-sm" onClick={() => setDialog(null)}>Cancel</button>
                        <button type="button" className="btn btn-primary btn-sm" disabled={busy || !subject.trim() || !message.trim()} onClick={sendReply}>{busy ? 'Sending…' : 'Send Email'}</button>
                    </div>
                </Dialog>
            )}

            {dialog === 'forward' && (
                <Dialog title="Forward to staff" onClose={() => setDialog(null)}>
                    <small className="text-muted d-block mb-2">Staff who are checked in now</small>
                    {!info && <p className="small text-muted">Loading…</p>}
                    {info && info.staff.length === 0 && <div className="alert alert-light small">No staff member is checked in right now.</div>}
                    {info?.staff.map((s) => (
                        <div key={s.id} className="form-check mb-2">
                            <input
                                id={`staff-${s.id}`}
                                type="checkbox"
                                className="form-check-input"
                                checked={chosen.includes(s.id)}
                                onChange={(e) => setChosen(e.target.checked ? [...chosen, s.id] : chosen.filter((id) => id !== s.id))}
                            />
                            <label className="form-check-label" htmlFor={`staff-${s.id}`}>{s.name}</label>
                        </div>
                    ))}
                    <div className="my-3">
                        <label className="form-label" htmlFor="forward-note">Note (optional)</label>
                        <textarea id="forward-note" className="form-control" style={{ height: 'auto' }} rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
                    </div>
                    {error && <div className="text-danger small mb-2" role="alert">{error}</div>}
                    <div className="d-flex justify-content-end gap-2">
                        <button type="button" className="btn btn-light btn-sm" onClick={() => setDialog(null)}>Cancel</button>
                        <button type="button" className="btn btn-primary btn-sm" disabled={busy || chosen.length === 0} onClick={sendForward}>{busy ? 'Forwarding…' : 'Forward'}</button>
                    </div>
                </Dialog>
            )}
        </div>
    );
}

/** Multi city: each flight's From → To and date */
function FlightLegs({ legs, formatDate }: { legs: any[]; formatDate: (d: any) => string }) {
    return (
        <div className="table-responsive">
            <table className="table table-sm table-bordered align-middle mb-0">
                <thead className="table-light">
                    <tr><th style={{ width: 80 }}>Flight</th><th>From</th><th>To</th><th style={{ width: 130 }}>Date</th></tr>
                </thead>
                <tbody>
                    {legs.map((leg, i) => (
                        <tr key={i}>
                            <td className="fw-semibold">Flight {i + 1}</td>
                            <td><FlightSide data={leg} side="from" /></td>
                            <td><FlightSide data={leg} side="to" /></td>
                            <td>{formatDate(leg.departureDate)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export default function BookingShow() {
    const page = usePage();
    const bookingUid = (page.url.match(/\/admin\/bookings\/([a-f0-9-]+)/) || [])[1];
    const [booking, setBooking] = useState<Booking | null>(null);
    const [loading, setLoading] = useState(true);
    const [notes, setNotes] = useState<BookingNote[]>([]);
    const [newNoteText, setNewNoteText] = useState('');
    const [activeTab, setActiveTab] = useState('overview');
    const [addingNote, setAddingNote] = useState(false);
    const [showNoteModal, setShowNoteModal] = useState(false);
    // Quotes made from this enquiry, and whether this user can make one (agency staff)
    const [quotes, setQuotes] = useState<any[]>([]);
    const [canQuote, setCanQuote] = useState(false);
    const [savingStatus, setSavingStatus] = useState(false);
    const [statusMessage, setStatusMessage] = useState<{ ok: boolean; text: string } | null>(null);

    const updateStatus = async (status: string) => {
        if (!booking || status === booking.status) return;
        setSavingStatus(true);
        setStatusMessage(null);
        try {
            const response = await apiFetch(`/api/bookings/${booking.uid}`, {
                method: 'PATCH',
                body: JSON.stringify({ status }),
            });
            const data = await response.json().catch(() => ({}));
            if (response.ok && data.success) {
                setBooking({ ...booking, status });
                setStatusMessage({ ok: true, text: 'Status updated' });
            } else {
                setStatusMessage({ ok: false, text: data.message || 'The status could not be updated' });
            }
        } catch {
            setStatusMessage({ ok: false, text: 'The status could not be updated' });
        } finally {
            setSavingStatus(false);
        }
    };

    useEffect(() => {
        if (bookingUid) {
            fetchBooking();
            fetchNotes();
        }
    }, [bookingUid]);

    const fetchBooking = async () => {
        setLoading(true);
        try {
            const response = await fetch(`/api/bookings/${bookingUid}`, {
                headers: {
                    'Content-Type': 'application/json',
                },
            });

            if (response.ok) {
                const data = await response.json();
                setBooking(data.booking);
                setQuotes(data.travel_quotes || []);
                setCanQuote(!!data.can_quote);
            }
        } catch (error) {
            console.error('Error fetching booking:', error);
        } finally {
            setLoading(false);
        }
    };

    const fetchNotes = async () => {
        try {
            const response = await fetch(`/api/bookings/${bookingUid}/notes`, {
                headers: {
                    'Content-Type': 'application/json',
                },
            });

            if (response.ok) {
                const data = await response.json();
                setNotes(data.notes || []);
            }
        } catch (error) {
            console.error('Error fetching notes:', error);
        }
    };

    const handleAddNote = async () => {
        if (!newNoteText.trim() || !booking) return;

        setAddingNote(true);
        try {
            const response = await fetch(`/api/bookings/${booking.id}/notes`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify({
                    note: newNoteText,
                    user_name: 'Admin',
                    user_email: 'admin@example.com',
                }),
            });

            if (response.ok) {
                setNewNoteText('');
                setShowNoteModal(false);
                fetchNotes();
            }
        } catch (error) {
            console.error('Error adding note:', error);
        } finally {
            setAddingNote(false);
        }
    };

    const handleDeleteNote = async (noteId: number) => {
        if (!booking) return;

        try {
            const response = await fetch(`/api/bookings/${booking.id}/notes/${noteId}`, {
                method: 'DELETE',
                headers: {
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
            });

            if (response.ok) {
                fetchNotes();
            }
        } catch (error) {
            console.error('Error deleting note:', error);
        }
    };

    // "31 Dec 2026, 8:44 pm"
    const formatDateTime = (date: string | undefined) => {
        if (!date) {
            return 'N/A';
        }

        return new Date(date).toLocaleString('en-IN', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            hour12: true,
        });
    };

    const formatDate = (date: string | undefined) => {
        if (!date) return 'N/A';
        return new Date(date).toLocaleDateString('en-IN', {
            year: 'numeric',
            month: 'short',
            day: '2-digit',
        });
    };

    const generateWhatsAppMessage = () => {
        if (!booking) return '';

        const serviceType = booking.type || booking.service || 'unknown';
        const serviceEmoji = {
            flight: '✈️',
            hotel: '🏨',
            visa: '🛂',
            package: '📦',
            transport: '🚗',
        }[serviceType] || '📅';

        const serviceLabel = serviceType.charAt(0).toUpperCase() + serviceType.slice(1);

        let details = `${serviceEmoji} *${serviceLabel} Booking Details*\n\n`;
        details += `*Booking Reference:* ${booking.uid.substring(0, 8).toUpperCase()}\n`;
        details += `*Customer Name:* ${booking.name}\n`;
        details += `*Email:* ${booking.email}\n`;

        if (booking.phone) {
            details += `*Phone:* ${phoneWithCode(booking.country_code, booking.phone)}\n`;
        }

        details += `*Status:* ${booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}\n`;
        details += `*Travelers:* ${booking.total_members}\n\n`;

        // Service-specific details
        if (booking.service === 'flight') {
            details += `*From:* ${booking.from_city || 'N/A'}\n`;
            details += `*To:* ${booking.to_city || 'N/A'}\n`;
            details += `*Departure Date:* ${formatDate(booking.travel_date)}\n`;
            if (booking.trip_type === 'roundtrip') {
                details += `*Return Date:* ${formatDate(booking.return_date)}\n`;
            }
            details += `*Class:* ${booking.travel_class || 'N/A'}\n`;
        } else if (booking.service === 'hotel') {
            details += `*City:* ${booking.hotel_city || 'N/A'}\n`;
            details += `*Check-in:* ${formatDate(booking.check_in_date)}\n`;
            details += `*Check-out:* ${formatDate(booking.check_out_date)}\n`;
            details += `*Rooms:* ${booking.rooms || 1}\n`;
            details += `*Guests:* ${booking.guests || booking.total_members}\n`;
        } else if (booking.service === 'visa') {
            details += `*Destination:* ${booking.destination || 'N/A'}\n`;
            details += `*Passport Country:* ${booking.passport_country || 'N/A'}\n`;
            details += `*Visa Type:* ${booking.visa_type || 'N/A'}\n`;
            details += `*Travel Date:* ${formatDate(booking.travel_date)}\n`;
        }

        details += '\n✨ *Thank you for choosing CloudTravel!*\n';
        details += '📞 Our team will contact you shortly with more details.\n';
        details += '🌍 Visit: https://cloudtravel.com';

        return details;
    };

    const handleWhatsAppShare = () => {
        if (!booking || !booking.phone) {
            alert('Phone number not available for this booking');
            return;
        }

        const message = generateWhatsAppMessage();
        const encodedMessage = encodeURIComponent(message);

        // WhatsApp Web link
        const whatsappURL = `https://web.whatsapp.com/send?phone=${whatsAppNumber(booking.country_code, booking.phone)}&text=${encodedMessage}`;

        // Open in new window
        window.open(whatsappURL, 'whatsapp', 'width=800,height=600');
    };

    const getServiceBadgeColor = (service: string | undefined) => {
        switch (service) {
            case 'flight':
                return 'bg-primary';
            case 'hotel':
                return 'bg-success';
            case 'visa':
                return 'bg-warning';
            case 'package':
                return 'bg-info';
            case 'transport':
                return 'bg-danger';
            default:
                return 'bg-secondary';
        }
    };

    const getStatusBadgeColor = (status: string) => {
        switch (status) {
            case 'pending':
                return 'bg-warning';
            case 'confirmed':
                return 'bg-success';
            case 'completed':
                return 'bg-info';
            case 'cancelled':
                return 'bg-danger';
            default:
                return 'bg-secondary';
        }
    };

    if (loading) {
        return (
            <ProtectedRoute>
                <div className="d-flex justify-content-center align-items-center" style={{ height: '400px' }}>
                    <div className="spinner-border" role="status">
                        <span className="visually-hidden">Loading...</span>
                    </div>
                </div>
            </ProtectedRoute>
        );
    }

    if (!booking) {
        return (
            <ProtectedRoute>
                <div className="page-title">
                    <nav aria-label="breadcrumb">
                        <ol className="breadcrumb">
                            <li><h1>Booking Details</h1></li>
                            <li className="breadcrumb-item"><a href="/admin/bookings">Bookings</a></li>
                            <li className="breadcrumb-item active">Not Found</li>
                        </ol>
                    </nav>
                </div>
                <div className="row">
                    <div className="col-md-12">
                        <div className="card">
                            <div className="card-body text-center py-5">
                                <div style={{ fontSize: '48px', marginBottom: '20px', color: '#ccc' }}>
                                    <i className="fa fa-inbox"></i>
                                </div>
                                <h3 style={{ color: '#666', marginBottom: '10px' }}>Booking Not Found</h3>
                                <p style={{ color: '#999', marginBottom: '20px' }}>
                                    The booking you're looking for doesn't exist or has been deleted.
                                </p>
                                <a href="/admin/bookings" className="btn btn-primary">
                                    <i className="fa fa-arrow-left me-2"></i> Back to Bookings
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            </ProtectedRoute>
        );
    }

    const getFieldLabel = (key: string) => {
        const labels: Record<string, string> = {
            from_city: 'From City',
            to_city: 'To City',
            trip_type: 'Trip Type',
            travel_date: 'Travel Date',
            return_date: 'Return Date',
            travel_class: 'Travel Class',
            hotel_city: 'Hotel City',
            check_in_date: 'Check-in Date',
            check_out_date: 'Check-out Date',
            destination: 'Destination',
            passport_country: 'Passport Country',
            total_members: 'Total Members',
            rooms: 'Rooms',
            guests: 'Guests',
        };
        return labels[key] || key.replace(/_/g, ' ').toUpperCase();
    };

    return (
        <ProtectedRoute>
            <div className="page-title">
                <nav aria-label="breadcrumb">
                    <ol className="breadcrumb">
                        <li><h1>Booking Details</h1></li>
                        <li className="breadcrumb-item"><a href="/admin/bookings">Bookings</a></li>
                        <li className="breadcrumb-item active">#{booking.id}</li>
                    </ol>
                </nav>
            </div>

            {/* Header Card */}
            <div className="card border-top-0 border-start-0 border-end-0 rounded-0 h-auto mb-4">
                <div className="card-body py-4">
                    <div className="d-flex justify-content-between align-items-start">
                        <div>
                            <h3 className="fw-semibold mb-1">{booking.first_name || booking.name || 'N/A'}</h3>
                            <ul className="d-flex flex-wrap align-items-center">
                                <li className="me-3 d-inline-flex align-items-center">
                                    <i className="las la-envelope me-1"></i>
                                    <a href={`mailto:${booking.email}`}>{booking.email}</a>
                                </li>
                                {booking.phone && (
                                    <li className="me-3 d-inline-flex align-items-center">
                                        <i className="las la-phone me-1"></i>
                                        {phoneWithCode(booking.country_code, booking.phone)}
                                        <button
                                            onClick={handleWhatsAppShare}
                                            title="Send WhatsApp Message"
                                            style={{
                                                background: '#25D366',
                                                border: 'none',
                                                color: '#fff',
                                                borderRadius: '50%',
                                                width: '36px',
                                                height: '36px',
                                                marginLeft: '8px',
                                                cursor: 'pointer',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                transition: 'transform 0.2s',
                                                fontSize: '18px',
                                            }}
                                            onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.1)')}
                                            onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
                                        >
                                            <i className="fab fa-whatsapp"></i>
                                        </button>
                                    </li>
                                )}
                                <li className="me-3 d-inline-flex align-items-center">
                                    <span className={`badge ${getServiceBadgeColor(booking.type || booking.service)} me-2`}>
                                        {(booking.type || booking.service || 'unknown').charAt(0).toUpperCase() + (booking.type || booking.service || 'unknown').slice(1)}
                                    </span>
                                    <span className={`badge ${getStatusBadgeColor(booking.status)}`}>
                                        {(booking.status || 'pending').charAt(0).toUpperCase() + (booking.status || 'pending').slice(1)}
                                    </span>
                                </li>
                            </ul>
                        </div>
                        <div className="text-end">
                            <small className="text-muted d-block">Booking received</small>
                            <strong>{formatDateTime(booking.created_at)}</strong>
                            {/* Status of the enquiry, and a travel quote made from it */}
                            <div className="d-flex flex-wrap gap-2 justify-content-end align-items-center mt-3">
                                <label htmlFor="booking-status" className="small text-muted mb-0">Status</label>
                                <select
                                    id="booking-status"
                                    className="form-select form-select-sm"
                                    style={{ width: 140 }}
                                    value={booking.status || 'pending'}
                                    disabled={savingStatus}
                                    onChange={(e) => updateStatus(e.target.value)}
                                >
                                    <option value="pending">Pending</option>
                                    <option value="confirmed">Confirmed</option>
                                    <option value="completed">Completed</option>
                                    <option value="cancelled">Cancelled</option>
                                </select>
                                {/* One quotation per booking: once made, it is listed below */}
                                {canQuote && quotes.length === 0 && (
                                    <a href={`/admin/travel-quote?booking=${booking.uid}`} className="btn btn-primary btn-sm">
                                        <i className="fa-solid fa-file-invoice me-1"></i> Create Quotation
                                    </a>
                                )}
                            </div>
                            {statusMessage && (
                                <small className={`d-block mt-1 ${statusMessage.ok ? 'text-success' : 'text-danger'}`}>{statusMessage.text}</small>
                            )}
                        </div>
                    </div>

                    <BookingContact booking={booking} formatDateTime={formatDateTime} />

                    {/* Travel quotes made from this enquiry */}
                    {quotes.length > 0 && (
                        <div className="mt-3 pt-3 border-top">
                            <small className="text-muted d-block mb-2">Quotations for this booking</small>
                            <div className="d-flex flex-wrap gap-2">
                                {quotes.map((q) => (
                                    <a key={q.id} href={`/admin/travel-quote/${q.uid}`} className="btn btn-outline-primary btn-sm">
                                        <i className="fa-solid fa-file-lines me-1"></i>
                                        {q.display_name}
                                        <span className="text-muted ms-2 small">{formatDate(q.created_at)}</span>
                                    </a>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Tabs Navigation */}
                <div className="card-footer py-0 d-flex flex-wrap justify-content-between align-items-center">
                    <ul className="nav nav-underline gap-3 nav-scroll px-3 px-sm-0" role="tablist">
                        <li className="nav-item" role="presentation">
                            <button
                                className={`nav-link py-3 px-1 border-3 ${activeTab === 'overview' ? 'active' : ''}`}
                                onClick={() => setActiveTab('overview')}
                                role="tab"
                            >
                                Overview
                            </button>
                        </li>
                        <li className="nav-item" role="presentation">
                            <button
                                className={`nav-link py-3 px-1 border-3 ${activeTab === 'notes' ? 'active' : ''}`}
                                onClick={() => setActiveTab('notes')}
                                role="tab"
                            >
                                Notes
                            </button>
                        </li>
                        <li className="nav-item" role="presentation">
                            <button
                                className={`nav-link py-3 px-1 border-3 ${activeTab === 'form' ? 'active' : ''}`}
                                onClick={() => setActiveTab('form')}
                                role="tab"
                            >
                                Form
                            </button>
                        </li>
                    </ul>
                </div>
            </div>

            {/* Tab Content */}
            <div className="container-fluid">
                {/* Overview Tab */}
                {activeTab === 'overview' && (
                    <div className="row">
                        <div className="col-lg-12">
                            <div className="card">
                                <div className="card-header">
                                    <h5 className="card-title mb-0">
                                        {(booking.type === 'flight' || booking.service === 'flight') && '✈️ Flight Details'}
                                        {(booking.type === 'hotel' || booking.service === 'hotel') && '🏨 Hotel Details'}
                                        {(booking.type === 'visa' || booking.service === 'visa') && '🛂 Visa Details'}
                                        {booking.type === 'package' && '📦 Package Details'}
                                        {booking.type === 'transport' && '🚗 Transport Details'}
                                    </h5>
                                </div>
                                <div className="card-body">
                                    {(booking.type === 'flight' || booking.service === 'flight') && (
                                        <div className="row">
                                            {Array.isArray(booking.flight_data?.legs) ? (
                                                <div className="col-12 mb-3">
                                                    <label className="text-muted small d-block mb-1">Flights (Multi City)</label>
                                                    <FlightLegs legs={booking.flight_data.legs} formatDate={formatDate} />
                                                </div>
                                            ) : (
                                            <>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">From</label>
                                                <p className="fw-semibold"><FlightSide data={booking.flight_data} side="from" fallback={booking.from_city} /></p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">To</label>
                                                <p className="fw-semibold"><FlightSide data={booking.flight_data} side="to" fallback={booking.to_city} /></p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Departure Date</label>
                                                <p className="fw-semibold">{formatDate(booking.flight_data?.departureDate || booking.travel_date)}</p>
                                            </div>
                                            </>
                                            )}
                                            {(booking.flight_data?.tripType || booking.trip_type) === 'roundtrip' && (
                                                <div className="col-md-6 mb-3">
                                                    <label className="text-muted small">Return Date</label>
                                                    <p className="fw-semibold">{formatDate(booking.flight_data?.returnDate || booking.return_date)}</p>
                                                </div>
                                            )}
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Trip Type</label>
                                                <p className="fw-semibold">{(booking.flight_data?.tripType || booking.trip_type) ? (booking.flight_data?.tripType || booking.trip_type).charAt(0).toUpperCase() + (booking.flight_data?.tripType || booking.trip_type).slice(1) : 'N/A'}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Travel Class</label>
                                                <p className="fw-semibold">{booking.flight_data?.selectedClass || booking.flight_data?.class || booking.travel_class || 'N/A'}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Adults</label>
                                                <p className="fw-semibold">{booking.flight_data?.adults || 'N/A'}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Children</label>
                                                <p className="fw-semibold">{booking.flight_data?.children || 0}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Infants</label>
                                                <p className="fw-semibold">{booking.flight_data?.infants || 0}</p>
                                            </div>
                                            {booking.flight_data?.isFlexibleDates && (
                                                <div className="col-md-6 mb-3">
                                                    <label className="text-muted small">Flexibility</label>
                                                    <p className="fw-semibold">±3 days</p>
                                                </div>
                                            )}
                                            {booking.flight_data?.directOnly && (
                                                <div className="col-md-6 mb-3">
                                                    <label className="text-muted small">Stops</label>
                                                    <p className="fw-semibold">Direct flights only</p>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {(booking.type === 'hotel' || booking.service === 'hotel') && (
                                        <div className="row">
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Country</label>
                                                <p className="fw-semibold">{booking.hotel_data?.hotelCountry || booking.country || 'N/A'}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">City</label>
                                                <p className="fw-semibold">{booking.hotel_data?.hotelCity || booking.hotel_city || 'N/A'}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Check-in Date</label>
                                                <p className="fw-semibold">{formatDate(booking.hotel_data?.checkInDate || booking.check_in_date)}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Check-out Date</label>
                                                <p className="fw-semibold">{formatDate(booking.hotel_data?.checkOutDate || booking.check_out_date)}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Rooms</label>
                                                <p className="fw-semibold">{booking.hotel_data?.rooms || booking.rooms || 1}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Adults</label>
                                                <p className="fw-semibold">{booking.hotel_data?.adults || booking.guests || booking.total_members || 'N/A'}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Children</label>
                                                <p className="fw-semibold">{booking.hotel_data?.children || 0}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Infants</label>
                                                <p className="fw-semibold">{booking.hotel_data?.infants || 0}</p>
                                            </div>
                                        </div>
                                    )}

                                    {(booking.type === 'visa' || booking.service === 'visa') && (
                                        <div className="row">
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Destination</label>
                                                <p className="fw-semibold">{booking.visa_data?.destinationCountry || booking.destination || 'N/A'}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Passport Country</label>
                                                <p className="fw-semibold">{booking.visa_data?.passportCountry || booking.passport_country || 'N/A'}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Visa Type</label>
                                                <p className="fw-semibold">{booking.visa_data?.visaType || booking.visa_type || 'N/A'}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Number of Travelers</label>
                                                <p className="fw-semibold">{booking.visa_data?.numberOfTravelers || booking.total_members || 'N/A'}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Travel Date</label>
                                                <p className="fw-semibold">{formatDate(booking.visa_data?.travelDate || booking.travel_date)}</p>
                                            </div>
                                        </div>
                                    )}

                                    {(booking.type === 'package') && (
                                        <div className="row">
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Country</label>
                                                <p className="fw-semibold">{booking.package_data?.selectedCountry || 'N/A'}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">City</label>
                                                <p className="fw-semibold">{booking.package_data?.selectedCity || 'N/A'}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Airport</label>
                                                <p className="fw-semibold">{booking.package_data?.selectedAirport || 'N/A'}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Check-in Date</label>
                                                <p className="fw-semibold">{formatDate(booking.package_data?.checkInDate)}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Check-out Date</label>
                                                <p className="fw-semibold">{formatDate(booking.package_data?.checkOutDate)}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Duration</label>
                                                <p className="fw-semibold">{booking.package_data?.nights || 'N/A'} nights</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Rooms</label>
                                                <p className="fw-semibold">{booking.package_data?.rooms || 'N/A'}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Adults</label>
                                                <p className="fw-semibold">{booking.package_data?.adults || 'N/A'}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Children</label>
                                                <p className="fw-semibold">{booking.package_data?.children || 0}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Infants</label>
                                                <p className="fw-semibold">{booking.package_data?.infants || 0}</p>
                                            </div>
                                            {Number(booking.package_data?.flexibleDays) > 0 && (
                                                <div className="col-md-6 mb-3">
                                                    <label className="text-muted small">Flexibility</label>
                                                    <p className="fw-semibold">±{booking.package_data.flexibleDays} days</p>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {(booking.type === 'transport') && (
                                        <div className="row">
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Pickup Airport</label>
                                                <p className="fw-semibold">{booking.airport_transport_data?.pickupAirport || 'N/A'}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Destination</label>
                                                <p className="fw-semibold">{booking.airport_transport_data?.destinationLocation || 'N/A'}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Pickup Date</label>
                                                <p className="fw-semibold">{formatDate(booking.airport_transport_data?.pickupDate)}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Pickup Time</label>
                                                <p className="fw-semibold">{booking.airport_transport_data?.pickupTime || 'N/A'}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Trip Type</label>
                                                <p className="fw-semibold">{booking.airport_transport_data?.tripType ? booking.airport_transport_data.tripType.charAt(0).toUpperCase() + booking.airport_transport_data.tripType.slice(1) : 'N/A'}</p>
                                            </div>
                                            <div className="col-md-6 mb-3">
                                                <label className="text-muted small">Passengers</label>
                                                <p className="fw-semibold">{booking.airport_transport_data?.passengers || booking.total_members || 'N/A'}</p>
                                            </div>
                                            {booking.airport_transport_data?.tripType === 'return' && (
                                                <>
                                                    <div className="col-md-6 mb-3">
                                                        <label className="text-muted small">Return Pickup</label>
                                                        <p className="fw-semibold">{booking.airport_transport_data?.returnPickupLocation || 'N/A'}</p>
                                                    </div>
                                                    <div className="col-md-6 mb-3">
                                                        <label className="text-muted small">Return Drop-off</label>
                                                        <p className="fw-semibold">{booking.airport_transport_data?.returnDestinationLocation || 'N/A'}</p>
                                                    </div>
                                                    <div className="col-md-6 mb-3">
                                                        <label className="text-muted small">Return Date</label>
                                                        <p className="fw-semibold">{formatDate(booking.airport_transport_data?.returnDate)}</p>
                                                    </div>
                                                    <div className="col-md-6 mb-3">
                                                        <label className="text-muted small">Return Time</label>
                                                        <p className="fw-semibold">{booking.airport_transport_data?.returnTime || 'N/A'}</p>
                                                    </div>
                                                </>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Notes Tab */}
                {activeTab === 'notes' && (
                    <div className="row">
                        <div className="col-lg-12">
                            {/* Notes Table */}
                            <div className="card">
                                <div className="card-header d-flex justify-content-between align-items-center">
                                    <h5 className="card-title mb-0">📝 Notes History ({notes.length})</h5>
                                    <button
                                        className="btn btn-primary btn-sm"
                                        onClick={() => setShowNoteModal(true)}
                                    >
                                        <i className="fa fa-plus me-1"></i> Add Note
                                    </button>
                                </div>
                                <div className="card-body">
                                    {notes.length > 0 ? (
                                        <div className="table-responsive">
                                            <table className="table table-hover table-bordered">
                                                <thead className="table-light">
                                                    <tr>
                                                        <th>User</th>
                                                        <th>Note</th>
                                                        <th>Date</th>
                                                        <th style={{ width: '80px' }}>Action</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {notes.map((note) => (
                                                        <tr key={note.id}>
                                                            <td>
                                                                <div>
                                                                    <strong>{note.user_name || 'Admin'}</strong>
                                                                    {note.user_email && (
                                                                        <div><small className="text-muted">{note.user_email}</small></div>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td style={{ maxWidth: '300px' }}>
                                                                <p className="mb-0" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                                                                    {note.note}
                                                                </p>
                                                            </td>
                                                            <td>
                                                                <small className="text-muted">{formatDate(note.created_at)}</small>
                                                            </td>
                                                            <td>
                                                                <button
                                                                    className="btn btn-sm btn-danger"
                                                                    onClick={() => handleDeleteNote(note.id)}
                                                                    title="Delete Note"
                                                                >
                                                                    <i className="fa fa-trash"></i>
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    ) : (
                                        <div className="alert alert-info mb-0">
                                            <i className="fa fa-info-circle me-2"></i>
                                            No notes yet. Click "Add Note" button to create your first note.
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Add Note Modal */}
                {showNoteModal && (
                    <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
                        <div className="modal-dialog modal-dialog-centered">
                            <div className="modal-content">
                                <div className="modal-header">
                                    <h5 className="modal-title">Add New Note</h5>
                                    <button
                                        type="button"
                                        className="btn-close"
                                        onClick={() => {
                                            setShowNoteModal(false);
                                            setNewNoteText('');
                                        }}
                                    ></button>
                                </div>
                                <div className="modal-body">
                                    <textarea
                                        className="form-control"
                                        rows={5}
                                        value={newNoteText}
                                        onChange={(e) => setNewNoteText(e.target.value)}
                                        placeholder="Enter your note here..."
                                    />
                                </div>
                                <div className="modal-footer">
                                    <button
                                        type="button"
                                        className="btn btn-secondary"
                                        onClick={() => {
                                            setShowNoteModal(false);
                                            setNewNoteText('');
                                        }}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-primary"
                                        onClick={handleAddNote}
                                        disabled={addingNote || !newNoteText.trim()}
                                    >
                                        {addingNote ? (
                                            <>
                                                <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                                                Adding...
                                            </>
                                        ) : (
                                            <>
                                                <i className="fa fa-save me-1"></i> Add Note
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Form Tab */}
                {activeTab === 'form' && (
                    <div className="row">
                        <div className="col-lg-12">
                            <div className="card">
                                <div className="card-header">
                                    <h5 className="card-title mb-0">📋 Form Fields</h5>
                                </div>
                                <div className="card-body">
                                    <div className="table-responsive">
                                        <table className="table table-borderless">
                                            <tbody>
                                                <tr>
                                                    <td style={{ width: '35%' }} className="fw-semibold text-muted">Name</td>
                                                    <td>{booking.first_name || booking.name || 'N/A'}</td>
                                                </tr>
                                                <tr>
                                                    <td className="fw-semibold text-muted">Email</td>
                                                    <td>{booking.email}</td>
                                                </tr>
                                                {booking.country_code && (
                                                    <tr>
                                                        <td className="fw-semibold text-muted">Country Code</td>
                                                        <td>+{booking.country_code.replace(/^\+/, '')}</td>
                                                    </tr>
                                                )}
                                                {booking.phone && (
                                                    <tr>
                                                        <td className="fw-semibold text-muted">Phone</td>
                                                        <td>{phoneWithCode(booking.country_code, booking.phone)}</td>
                                                    </tr>
                                                )}
                                                <tr>
                                                    <td className="fw-semibold text-muted">Service</td>
                                                    <td><span className={`badge ${getServiceBadgeColor(booking.type || booking.service)}`}>{(booking.type || booking.service || 'unknown').charAt(0).toUpperCase() + (booking.type || booking.service || 'unknown').slice(1)}</span></td>
                                                </tr>
                                                <tr>
                                                    <td className="fw-semibold text-muted">Status</td>
                                                    <td><span className={`badge ${getStatusBadgeColor(booking.status)}`}>{booking.status}</span></td>
                                                </tr>
                                                {!(booking.type === 'flight' || booking.service === 'flight') && (
                                                    <tr>
                                                        <td className="fw-semibold text-muted">Total Members</td>
                                                        <td>{booking.total_members || booking.hotel_data?.adults || booking.visa_data?.numberOfTravelers || booking.package_data?.adults || booking.airport_transport_data?.passengers || 'N/A'}</td>
                                                    </tr>
                                                )}
                                                {(booking.type === 'flight' || booking.service === 'flight') && (
                                                    <>
                                                        {Array.isArray(booking.flight_data?.legs) && (
                                                            <tr>
                                                                <td className="fw-semibold text-muted">Flights (Multi City)</td>
                                                                <td><FlightLegs legs={booking.flight_data.legs} formatDate={formatDate} /></td>
                                                            </tr>
                                                        )}
                                                        <tr>
                                                            <td className="fw-semibold text-muted">From City</td>
                                                            <td><FlightSide data={booking.flight_data} side="from" fallback={booking.from_city} /></td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">To City</td>
                                                            <td><FlightSide data={booking.flight_data} side="to" fallback={booking.to_city} /></td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Departure Date</td>
                                                            <td>{formatDate(booking.flight_data?.departureDate || booking.travel_date)}</td>
                                                        </tr>
                                                        {(booking.flight_data?.tripType || booking.trip_type) === 'roundtrip' && (
                                                            <tr>
                                                                <td className="fw-semibold text-muted">Return Date</td>
                                                                <td>{formatDate(booking.flight_data?.returnDate || booking.return_date)}</td>
                                                            </tr>
                                                        )}
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Trip Type</td>
                                                            <td>{booking.flight_data?.tripType || booking.trip_type || 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Travel Class</td>
                                                            <td>{booking.flight_data?.selectedClass || booking.flight_data?.class || booking.travel_class || 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Adults</td>
                                                            <td>{booking.flight_data?.adults || 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Children</td>
                                                            <td>{booking.flight_data?.children || 0}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Infants</td>
                                                            <td>{booking.flight_data?.infants || 0}</td>
                                                        </tr>
                                                        {booking.flight_data?.isFlexibleDates && (
                                                            <tr>
                                                                <td className="fw-semibold text-muted">Flexibility</td>
                                                                <td>±3 days</td>
                                                            </tr>
                                                        )}
                                                        {booking.flight_data?.directOnly && (
                                                            <tr>
                                                                <td className="fw-semibold text-muted">Stops</td>
                                                                <td>Direct flights only</td>
                                                            </tr>
                                                        )}
                                                    </>
                                                )}
                                                {(booking.type === 'hotel' || booking.service === 'hotel') && (
                                                    <>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Country</td>
                                                            <td>{booking.hotel_data?.hotelCountry || booking.country || 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Hotel City</td>
                                                            <td>{booking.hotel_data?.hotelCity || booking.hotel_city || 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Check-in Date</td>
                                                            <td>{formatDate(booking.hotel_data?.checkInDate || booking.check_in_date)}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Check-out Date</td>
                                                            <td>{formatDate(booking.hotel_data?.checkOutDate || booking.check_out_date)}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Rooms</td>
                                                            <td>{booking.hotel_data?.rooms || booking.rooms || 1}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Adults</td>
                                                            <td>{booking.hotel_data?.adults || booking.guests || booking.total_members || 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Children</td>
                                                            <td>{booking.hotel_data?.children || 0}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Infants</td>
                                                            <td>{booking.hotel_data?.infants || 0}</td>
                                                        </tr>
                                                    </>
                                                )}
                                                {(booking.type === 'visa' || booking.service === 'visa') && (
                                                    <>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Destination</td>
                                                            <td>{booking.visa_data?.destinationCountry || booking.destination || 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Passport Country</td>
                                                            <td>{booking.visa_data?.passportCountry || booking.passport_country || 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Visa Type</td>
                                                            <td>{booking.visa_data?.visaType || booking.visa_type || 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Number of Travelers</td>
                                                            <td>{booking.visa_data?.numberOfTravelers || booking.total_members || 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Travel Date</td>
                                                            <td>{formatDate(booking.visa_data?.travelDate || booking.travel_date)}</td>
                                                        </tr>
                                                    </>
                                                )}
                                                {(booking.type === 'package') && (
                                                    <>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Country</td>
                                                            <td>{booking.package_data?.selectedCountry || 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">City</td>
                                                            <td>{booking.package_data?.selectedCity || 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Airport</td>
                                                            <td>{booking.package_data?.selectedAirport || 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Check-in Date</td>
                                                            <td>{formatDate(booking.package_data?.checkInDate)}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Check-out Date</td>
                                                            <td>{formatDate(booking.package_data?.checkOutDate)}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Duration</td>
                                                            <td>{booking.package_data?.nights || 'N/A'} nights</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Rooms</td>
                                                            <td>{booking.package_data?.rooms || 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Adults</td>
                                                            <td>{booking.package_data?.adults || 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Children</td>
                                                            <td>{booking.package_data?.children || 0}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Infants</td>
                                                            <td>{booking.package_data?.infants || 0}</td>
                                                        </tr>
                                                        {Number(booking.package_data?.flexibleDays) > 0 && (
                                                            <tr>
                                                                <td className="fw-semibold text-muted">Flexibility</td>
                                                                <td>±{booking.package_data.flexibleDays} days</td>
                                                            </tr>
                                                        )}
                                                    </>
                                                )}
                                                {(booking.type === 'transport') && (
                                                    <>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Pickup Airport</td>
                                                            <td>{booking.airport_transport_data?.pickupAirport || 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Destination</td>
                                                            <td>{booking.airport_transport_data?.destinationLocation || 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Pickup Date</td>
                                                            <td>{formatDate(booking.airport_transport_data?.pickupDate)}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Pickup Time</td>
                                                            <td>{booking.airport_transport_data?.pickupTime || 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Trip Type</td>
                                                            <td>{booking.airport_transport_data?.tripType ? booking.airport_transport_data.tripType.charAt(0).toUpperCase() + booking.airport_transport_data.tripType.slice(1) : 'N/A'}</td>
                                                        </tr>
                                                        <tr>
                                                            <td className="fw-semibold text-muted">Passengers</td>
                                                            <td>{booking.airport_transport_data?.passengers || booking.total_members || 'N/A'}</td>
                                                        </tr>
                                                        {booking.airport_transport_data?.tripType === 'return' && (
                                                            <>
                                                                <tr>
                                                                    <td className="fw-semibold text-muted">Return Pickup</td>
                                                                    <td>{booking.airport_transport_data?.returnPickupLocation || 'N/A'}</td>
                                                                </tr>
                                                                <tr>
                                                                    <td className="fw-semibold text-muted">Return Drop-off</td>
                                                                    <td>{booking.airport_transport_data?.returnDestinationLocation || 'N/A'}</td>
                                                                </tr>
                                                                <tr>
                                                                    <td className="fw-semibold text-muted">Return Date</td>
                                                                    <td>{formatDate(booking.airport_transport_data?.returnDate)}</td>
                                                                </tr>
                                                                <tr>
                                                                    <td className="fw-semibold text-muted">Return Time</td>
                                                                    <td>{booking.airport_transport_data?.returnTime || 'N/A'}</td>
                                                                </tr>
                                                            </>
                                                        )}
                                                    </>
                                                )}
                                                <tr>
                                                    <td className="fw-semibold text-muted">Booking Received</td>
                                                    <td>{formatDateTime(booking.created_at)}</td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </ProtectedRoute>
    );
}

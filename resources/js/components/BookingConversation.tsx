import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import ConfirmDialog from '@/components/ConfirmDialog';
import { getEcho } from '@/lib/echo';

export interface BookingMessageItem {
    id: number;
    name: string;
    // Self / Agency / Superadmin / Client
    tag: string;
    role: 'admin' | 'agency' | 'client';
    mine: boolean;
    body: string | null;
    file: { name: string; mime_type: string | null; size: number | null } | null;
    created_at: string | null;
    edited_at: string | null;
}

const TAG_CLASS: Record<string, string> = {
    Self: 'bg-success',
    Agency: 'bg-info',
    Superadmin: 'bg-primary',
    Client: 'bg-secondary',
};

const sizeLabel = (bytes: number | null) => (bytes == null ? '' : bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const fileIcon = (name: string) => {
    const n = name.toLowerCase();
    if (n.endsWith('.pdf')) return 'fa-file-pdf text-danger';
    if (/\.(jpe?g|png|webp|gif)$/.test(n)) return 'fa-file-image text-primary';
    if (/\.(xlsx?)$/.test(n)) return 'fa-file-excel text-success';
    if (/\.(docx?)$/.test(n)) return 'fa-file-word text-primary';
    return 'fa-file-alt text-muted';
};
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const errorText = (e: unknown) => {
    const data = (e as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } }).response?.data;
    return (data?.errors && Object.values(data.errors)[0]?.[0]) || data?.message || 'Something went wrong.';
};

/**
 * Conversation on a booking (any service): the superadmin, the agency and the
 * client. The client sees every message not its own under the agency's name;
 * each sender edits / deletes its own messages and can attach a file.
 * `baseUrl` is the booking's messages URL (/admin/service-bookings/{uid}/messages
 * or /client/bookings/{uid}/messages).
 */
export default function BookingConversation({ baseUrl, bookingUid, title = 'Conversation' }: { baseUrl: string; bookingUid: string; title?: string }) {
    const [messages, setMessages] = useState<BookingMessageItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [body, setBody] = useState('');
    const [file, setFile] = useState<File | null>(null);
    const [sending, setSending] = useState(false);
    // Editing one of one's own messages
    const [editing, setEditing] = useState<BookingMessageItem | null>(null);
    const [editBody, setEditBody] = useState('');
    const [editFile, setEditFile] = useState<File | null>(null);
    const [removeFile, setRemoveFile] = useState(false);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState<BookingMessageItem | null>(null);
    const [busyDelete, setBusyDelete] = useState(false);
    const fileRef = useRef<HTMLInputElement>(null);
    const editFileRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const lastCount = useRef(0);

    const load = useCallback(async (quiet = false) => {
        try {
            const res = await axios.get(baseUrl);
            setMessages(res.data.messages ?? []);
        } catch (e) {
            if (!quiet) toast.error(errorText(e));
        } finally {
            setLoading(false);
        }
    }, [baseUrl]);

    // Load, then live updates (Pusher) on the booking's channel — with a slow
    // check as a fallback; every 15 seconds when real time isn't set up
    const [live, setLive] = useState(false);
    useEffect(() => {
        load();
        const echo = getEcho();
        const channelName = `booking.${bookingUid}`;
        if (echo) {
            echo.private(channelName)
                .listen('.messages.changed', () => load(true))
                .subscribed(() => setLive(true))
                .error(() => setLive(false));
        }
        const timer = window.setInterval(() => load(true), echo ? 60000 : 15000);
        return () => {
            window.clearInterval(timer);
            if (echo) echo.leave(channelName);
            setLive(false);
        };
    }, [load, bookingUid]);

    // Scroll to the newest message when one arrives
    useEffect(() => {
        if (messages.length !== lastCount.current && listRef.current) {
            listRef.current.scrollTop = listRef.current.scrollHeight;
        }
        lastCount.current = messages.length;
    }, [messages]);

    const send = async () => {
        if (!body.trim() && !file) return;
        setSending(true);
        const data = new FormData();
        data.append('body', body);
        if (file) data.append('file', file);
        try {
            const res = await axios.post(baseUrl, data);
            setMessages(res.data.messages ?? []);
            setBody('');
            setFile(null);
            if (fileRef.current) fileRef.current.value = '';
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setSending(false);
        }
    };

    const startEdit = (m: BookingMessageItem) => {
        setEditing(m);
        setEditBody(m.body ?? '');
        setEditFile(null);
        setRemoveFile(false);
    };

    const saveEdit = async () => {
        if (!editing) return;
        setSaving(true);
        const data = new FormData();
        data.append('body', editBody);
        if (editFile) data.append('file', editFile);
        if (removeFile) data.append('remove_file', '1');
        try {
            const res = await axios.post(`${baseUrl}/${editing.id}`, data);
            setMessages(res.data.messages ?? []);
            setEditing(null);
            toast.success('Message updated.');
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setSaving(false);
        }
    };

    const remove = async () => {
        if (!deleting) return;
        setBusyDelete(true);
        try {
            const res = await axios.delete(`${baseUrl}/${deleting.id}`);
            setMessages(res.data.messages ?? []);
            toast.success('Message deleted.');
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusyDelete(false);
            setDeleting(null);
        }
    };

    return (
        <div className="card booking-chat" style={{ height: 'auto' }}>
            <div className="card-header d-flex justify-content-between align-items-center">
                <h6 className="card-title mb-0">
                    <i className="fas fa-comments me-2 text-primary"></i>{title}
                    {live && <span className="badge bg-success ms-2" style={{ fontSize: 10 }} title="New messages appear instantly"><i className="fa fa-circle me-1" style={{ fontSize: 7 }}></i>Live</span>}
                </h6>
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => load()} title="Refresh">
                    <i className="fa fa-sync-alt"></i>
                </button>
            </div>

            <div ref={listRef} className="card-body chat-list" style={{ maxHeight: 520, overflowY: 'auto', background: '#f7f8fa' }}>
                {loading ? (
                    <div className="text-center text-muted py-5"><span className="spinner-border spinner-border-sm me-2"></span>Loading…</div>
                ) : messages.length === 0 ? (
                    <div className="text-center text-muted py-5">
                        <i className="fas fa-comments d-block mb-2" style={{ fontSize: 42, color: '#ccc' }}></i>
                        No messages yet. Start the conversation below.
                    </div>
                ) : messages.map((m) => (
                    <div key={m.id} className={`d-flex mb-3 ${m.mine ? 'justify-content-end' : 'justify-content-start'}`}>
                        <div
                            className={`chat-bubble p-3 rounded-3 shadow-sm ${m.mine ? 'bg-primary bg-opacity-10' : 'bg-white'}`}
                            style={{ maxWidth: '75%', minWidth: 220 }}
                        >
                            <div className="d-flex align-items-center gap-2 mb-1 flex-wrap">
                                <strong className="small">{m.name}</strong>
                                <span className={`badge ${TAG_CLASS[m.tag] ?? 'bg-secondary'}`} style={{ fontSize: 10 }}>{m.tag}</span>
                                <small className="text-muted ms-auto">{when(m.created_at)}{m.edited_at && ' · edited'}</small>
                            </div>

                            {editing?.id === m.id ? (
                                <div>
                                    <textarea className="form-control form-control-sm mb-2" rows={3} value={editBody} onChange={(e) => setEditBody(e.target.value)} />
                                    {m.file && !removeFile && !editFile && (
                                        <div className="small mb-2">
                                            <i className={`fa ${fileIcon(m.file.name)} me-1`}></i>{m.file.name}
                                            <button type="button" className="btn btn-link btn-sm text-danger p-0 ms-2" onClick={() => setRemoveFile(true)}>Remove file</button>
                                        </div>
                                    )}
                                    <input ref={editFileRef} type="file" className="form-control form-control-sm mb-2" onChange={(e) => setEditFile(e.target.files?.[0] ?? null)} />
                                    <div className="d-flex gap-2 justify-content-end">
                                        <button type="button" className="btn btn-sm btn-light" onClick={() => setEditing(null)} disabled={saving}>Cancel</button>
                                        <button type="button" className="btn btn-sm btn-primary" onClick={saveEdit} disabled={saving}>
                                            {saving ? <span className="spinner-border spinner-border-sm"></span> : 'Save'}
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <>
                                    {m.body && <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{m.body}</div>}
                                    {m.file && (
                                        <a
                                            href={`${baseUrl}/${m.id}/file`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="d-inline-flex flex-wrap align-items-center gap-2 mt-2 px-2 py-1 border rounded bg-white text-decoration-none small mw-100"
                                        >
                                            <i className={`fa ${fileIcon(m.file.name)}`}></i>
                                            <span className="text-dark" style={{ wordBreak: 'break-all', minWidth: 0 }}>{m.file.name}</span>
                                            <span className="text-muted">{sizeLabel(m.file.size)}</span>
                                        </a>
                                    )}
                                    {m.mine && (
                                        <div className="d-flex gap-3 justify-content-end mt-2">
                                            <button type="button" className="btn btn-link btn-sm p-0 text-primary" onClick={() => startEdit(m)}>
                                                <i className="fa fa-pen me-1"></i>Edit
                                            </button>
                                            <button type="button" className="btn btn-link btn-sm p-0 text-danger" onClick={() => setDeleting(m)}>
                                                <i className="fa fa-trash me-1"></i>Delete
                                            </button>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                ))}
            </div>

            <div className="card-footer bg-white">
                <textarea
                    className="form-control mb-2"
                    rows={3}
                    placeholder="Write a message…"
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send();
                    }}
                />
                <div className="chat-actions d-flex flex-wrap gap-2 align-items-center justify-content-between">
                    <div className="d-flex align-items-center gap-2" style={{ minWidth: 0 }}>
                        <input ref={fileRef} type="file" className="d-none" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => fileRef.current?.click()}>
                            <i className="fa fa-paperclip me-1"></i>Attach file
                        </button>
                        {file && (
                            <span className="small text-truncate">
                                <i className={`fa ${fileIcon(file.name)} me-1`}></i>{file.name}
                                <button
                                    type="button"
                                    className="btn btn-link btn-sm text-danger p-0 ms-2"
                                    onClick={() => {
                                        setFile(null);
                                        if (fileRef.current) fileRef.current.value = '';
                                    }}
                                >
                                    <i className="fa fa-times"></i>
                                </button>
                            </span>
                        )}
                    </div>
                    <button type="button" className="btn btn-primary btn-sm" onClick={send} disabled={sending || (!body.trim() && !file)}>
                        {sending ? <span className="spinner-border spinner-border-sm me-1"></span> : <i className="fa fa-paper-plane me-1"></i>}
                        Send
                    </button>
                </div>
            </div>

            <ConfirmDialog
                isOpen={!!deleting}
                title="Delete message"
                message="Delete this message (and its file)? Everyone in the conversation stops seeing it."
                onConfirm={remove}
                onCancel={() => setDeleting(null)}
                confirmText="Delete"
                confirmVariant="danger"
                isLoading={busyDelete}
            />
        </div>
    );
}

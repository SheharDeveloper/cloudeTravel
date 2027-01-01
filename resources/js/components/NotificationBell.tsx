import { useCallback, useEffect, useState } from 'react';
import { router } from '@inertiajs/react';
import { apiFetch } from '@/lib/api';

interface StaffNotification {
    id: number;
    title: string;
    body?: string | null;
    url?: string | null;
    read_at?: string | null;
    created_at: string;
}

const REFRESH_MS = 30000;

/** The bell of the admin top bar: the signed-in person's notifications, checked every 30 seconds */
export default function NotificationBell() {
    const [items, setItems] = useState<StaffNotification[]>([]);
    const [unread, setUnread] = useState(0);

    const load = useCallback(async () => {
        try {
            // Plain fetch: a background check must not send the user to the login page
            const response = await fetch('/api/notifications', { headers: { Accept: 'application/json' }, credentials: 'same-origin' });

            if (response.ok) {
                const data = await response.json();
                setItems(data.notifications ?? []);
                setUnread(data.unread ?? 0);
            }
        } catch {
            // Offline: tried again at the next check
        }
    }, []);

    useEffect(() => {
        load();
        const check = () => {
            if (document.visibilityState === 'visible') {
                load();
            }
        };
        const timer = window.setInterval(check, REFRESH_MS);
        document.addEventListener('visibilitychange', check);

        return () => {
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', check);
        };
    }, [load]);

    const markRead = async (id?: number) => {
        try {
            const response = await apiFetch('/api/notifications/read', { method: 'POST', body: JSON.stringify(id ? { id } : {}) });

            if (response.ok) {
                const data = await response.json();
                setItems(data.notifications ?? []);
                setUnread(data.unread ?? 0);
            }
        } catch {
            // Stays unread
        }
    };

    const open = async (item: StaffNotification) => {
        if (!item.read_at) {
            await markRead(item.id);
        }

        if (item.url) {
            router.visit(item.url);
        }
    };

    return (
        <li className="nav-item dropdown notification_dropdown">
            <div className="dropdown">
                <button
                    className="nav-link bg-white rounded-3 mx-1 position-relative"
                    type="button"
                    data-bs-toggle="dropdown"
                    aria-expanded="false"
                    aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
                >
                    <svg width="25" height="24" viewBox="0 0 25 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path fillRule="evenodd" clipRule="evenodd" d="M17.5 12H19C19.8284 12 20.5 12.6716 20.5 13.5C20.5 14.3284 19.8284 15 19 15H6C5.17157 15 4.5 14.3284 4.5 13.5C4.5 12.6716 5.17157 12 6 12H7.5L8.05827 6.97553C8.30975 4.71226 10.2228 3 12.5 3C14.7772 3 16.6903 4.71226 16.9417 6.97553L17.5 12Z" fill="#222B40" />
                        <path opacity="0.3" d="M14.5 18C14.5 16.8954 13.6046 16 12.5 16C11.3954 16 10.5 16.8954 10.5 18C10.5 19.1046 11.3954 20 12.5 20C13.6046 20 14.5 19.1046 14.5 18Z" fill="#222B40" />
                    </svg>
                    {unread > 0 && (
                        <span className="badge bg-danger rounded-pill position-absolute" style={{ top: 2, right: 0, fontSize: 10, padding: '3px 6px' }}>
                            {unread > 9 ? '9+' : unread}
                        </span>
                    )}
                </button>
                <div className="dropdown-menu dropdown-menu-end py-0" style={{ width: 320, maxWidth: '92vw' }}>
                    <div className="p-2" style={{ maxHeight: 380, overflowY: 'auto' }}>
                        {items.length === 0 && <p className="text-muted text-center small my-4">No notifications yet</p>}
                        {items.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => open(item)}
                                className={`d-block w-100 text-start border-0 rounded p-2 mb-1 ${item.read_at ? 'bg-transparent' : 'bg-action-light'}`}
                            >
                                <span className={`d-block fs-13 ${item.read_at ? '' : 'fw-semibold'}`}>{item.title}</span>
                                {item.body && <span className="d-block small text-muted text-break">{item.body}</span>}
                                <small className="text-muted">{new Date(item.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })}</small>
                            </button>
                        ))}
                    </div>
                    {unread > 0 && (
                        <button type="button" className="d-block w-100 text-center p-3 border-0 border-top bg-transparent text-primary" onClick={() => markRead()}>
                            Mark all as read
                        </button>
                    )}
                </div>
            </div>
        </li>
    );
}

import axios from 'axios';
import Echo from 'laravel-echo';
import Pusher from 'pusher-js';

/**
 * Real time (Pusher) through Laravel Echo — made once, on first use. Null
 * when no Pusher key is set (VITE_PUSHER_APP_KEY): callers then fall back to
 * checking now and then. Private channels are authorised by
 * /broadcasting/auth with the signed-in session (agency, superadmin or client).
 */
let echo: Echo<'pusher'> | null | undefined;

export function getEcho(): Echo<'pusher'> | null {
    if (echo !== undefined) return echo;
    const key = import.meta.env.VITE_PUSHER_APP_KEY as string | undefined;
    if (!key || typeof window === 'undefined') {
        echo = null;
        return echo;
    }

    (window as unknown as { Pusher: typeof Pusher }).Pusher = Pusher;
    echo = new Echo({
        broadcaster: 'pusher',
        key,
        cluster: (import.meta.env.VITE_PUSHER_APP_CLUSTER as string | undefined) || 'mt1',
        forceTLS: true,
        // Authorise with axios, so the session cookie and CSRF token go along
        authorizer: (channel: { name: string }) => ({
            authorize: (socketId: string, callback: (error: Error | null, data: unknown) => void) => {
                axios
                    .post('/broadcasting/auth', { socket_id: socketId, channel_name: channel.name })
                    .then((res) => callback(null, res.data))
                    .catch((error) => callback(error, null));
            },
        }),
    });

    return echo;
}

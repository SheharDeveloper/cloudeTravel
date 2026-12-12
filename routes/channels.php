<?php

use App\Models\Client;
use App\Services\BookingMessageService;
use Illuminate\Support\Facades\Broadcast;

/*
 * Conversation (real time): a booking's private channel. Open to whoever may
 * read its conversation — the agency that owns it, the superadmin side, or
 * the booking's client (on the agency's domain).
 */
Broadcast::channel('booking.{uid}', function ($user, string $uid) {
    return app(BookingMessageService::class)->canListen($user, $uid);
}, ['guards' => ['agency', 'client', 'web']]);

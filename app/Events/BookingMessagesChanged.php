<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Conversation: a booking's messages changed (sent, edited or deleted).
 * Broadcast at once (no queue worker needed) on the booking's private
 * channel; each open conversation then reloads its messages — so every
 * viewer still gets them named as they should see them (the client: the
 * agency's name only). The event carries no message content.
 */
class BookingMessagesChanged implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets;

    public function __construct(public string $bookingUid)
    {
    }

    public function broadcastOn(): array
    {
        return [new PrivateChannel("booking.{$this->bookingUid}")];
    }

    public function broadcastAs(): string
    {
        return 'messages.changed';
    }

    public function broadcastWith(): array
    {
        return [];
    }
}

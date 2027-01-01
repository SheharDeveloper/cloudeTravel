<?php

namespace App\Mail;

use App\Models\BookingReply;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/** "Reply by Email" on a booking: the staff member's message, to the customer. */
class BookingReplyMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public BookingReply $reply,
        public array $brand,
        public ?string $customerName = null,
    ) {
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            from: new Address(config('mail.from.address'), $this->brand['name'] ?: config('mail.from.name')),
            // The customer's answer goes to the agency
            replyTo: $this->brand['email'] ? [new Address($this->brand['email'], $this->brand['name'])] : [],
            subject: $this->reply->subject,
        );
    }

    public function content(): Content
    {
        return new Content(view: 'emails.booking-reply');
    }

    public function attachments(): array
    {
        return array_map(
            fn ($file) => Attachment::fromStorageDisk('local', $file['path'])->as($file['name']),
            $this->reply->attachments ?? []
        );
    }
}

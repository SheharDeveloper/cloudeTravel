<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** An email sent to the customer from the booking page. */
class BookingReply extends Model
{
    protected $fillable = ['booking_id', 'to_email', 'subject', 'message', 'attachments', 'sent_by_name'];

    protected $casts = ['attachments' => 'array'];

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }
}

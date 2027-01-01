<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;

/** A booking forwarded to a staff member (User or AgencyUser). */
class BookingForward extends Model
{
    protected $fillable = ['booking_id', 'staff_type', 'staff_id', 'staff_name', 'forwarded_by_name', 'note'];

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function staff(): MorphTo
    {
        return $this->morphTo();
    }
}

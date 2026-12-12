<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A Conversation message on a service booking (from the superadmin, the agency or the client). */
class BookingMessage extends Model
{
    public const ROLE_ADMIN = 'admin';
    public const ROLE_AGENCY = 'agency';
    public const ROLE_CLIENT = 'client';

    protected $fillable = [
        'service_booking_id', 'sender_role', 'sender_type', 'sender_id', 'sender_name',
        'body', 'file_path', 'file_name', 'mime_type', 'file_size', 'edited_at',
    ];

    protected $casts = [
        'edited_at' => 'datetime',
    ];

    public function booking()
    {
        return $this->belongsTo(ServiceBooking::class, 'service_booking_id');
    }
}

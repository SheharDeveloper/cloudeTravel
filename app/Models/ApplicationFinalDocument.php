<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A final document of a visa application (e.g. the issued visa), uploaded by the superadmin. */
class ApplicationFinalDocument extends Model
{
    protected $fillable = [
        'booking_application_id', 'document_name', 'file_path', 'file_name', 'mime_type', 'file_size',
        'uploaded_by_type', 'uploaded_by_id', 'client_document_id',
    ];

    public function application()
    {
        return $this->belongsTo(BookingApplication::class, 'booking_application_id');
    }
}

<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** What was typed on one application's copy of a PDF form (box id => text). */
class PdfFormApplicationValue extends Model
{
    protected $fillable = ['booking_application_id', 'pdf_form_id', 'values', 'updated_by_type', 'updated_by_id'];

    protected $casts = ['values' => 'array'];
}

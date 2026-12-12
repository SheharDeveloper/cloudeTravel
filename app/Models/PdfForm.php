<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/** A PDF form uploaded on the superadmin side (Forms), assigned to visas. */
class PdfForm extends Model
{
    protected $fillable = ['uid', 'name', 'description', 'file_path', 'file_name', 'file_size', 'fields', 'fields_saved_at', 'status', 'uploaded_by_type', 'uploaded_by_id'];

    protected $casts = ['status' => 'boolean', 'fields' => 'array', 'fields_saved_at' => 'datetime'];

    public function getRouteKeyName()
    {
        return 'uid';
    }

    protected static function boot()
    {
        parent::boot();
        static::creating(function ($model) {
            if (empty($model->uid)) {
                $model->uid = (string) Str::uuid();
            }
        });
    }

    public function visas()
    {
        return $this->belongsToMany(Visa::class, 'visa_pdf_forms')->withPivot('sort_order')->withTimestamps();
    }
}

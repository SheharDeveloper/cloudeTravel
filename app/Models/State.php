<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/** A state / region of a country (e.g. Himachal Pradesh, England). */
class State extends Model
{
    protected $table = 'states';

    protected $fillable = ['uid', 'country_id', 'country_code', 'code', 'local_code', 'name'];

    protected static function boot()
    {
        parent::boot();

        static::creating(function ($model) {
            if (empty($model->uid)) {
                $model->uid = (string) Str::uuid();
            }
        });
    }

    public function country()
    {
        return $this->belongsTo(Country::class);
    }
}

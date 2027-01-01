<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/** A notification in the bell of the admin pages (for a User or an AgencyUser). */
class StaffNotification extends Model
{
    protected $fillable = ['recipient_type', 'recipient_id', 'title', 'body', 'url', 'read_at'];

    protected $casts = ['read_at' => 'datetime'];

    public function scopeFor(Builder $query, User|AgencyUser $person): Builder
    {
        return $query->where('recipient_type', get_class($person))->where('recipient_id', $person->id);
    }
}

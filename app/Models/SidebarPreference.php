<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SidebarPreference extends Model
{
    protected $fillable = ['owner_type', 'owner_id', 'menu', 'hidden', 'order'];

    protected $casts = [
        'hidden' => 'array',
        'order' => 'array',
    ];

    public function owner()
    {
        return $this->morphTo();
    }
}

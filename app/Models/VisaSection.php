<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VisaSection extends Model
{
    // is_custom: added by hand (Assign Field → Add Section); step: 1 Personal Info, 2 Travel Details (null = from the name)
    protected $fillable = ['section_name', 'slug', 'status', 'is_custom', 'step'];

    protected $casts = ['status' => 'boolean', 'is_custom' => 'boolean', 'step' => 'integer'];

    public function fields()
    {
        return $this->hasMany(VisaField::class);
    }

    public function sectionAssignments()
    {
        return $this->hasMany(VisaSectionAssignment::class);
    }
}

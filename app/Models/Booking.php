<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Support\Facades\Auth;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Booking extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'uid',
        'owner_type',
        'owner_id',
        'type',
        'service',
        'first_name',
        'email',
        'country_code',
        'phone',
        'flight_data',
        'hotel_data',
        'visa_data',
        'package_data',
        'airport_transport_data',
        'visa_type_id',
        'special_offer_id',
        'status',
        'notes',
        // Legacy columns
        'name',
        'country',
        'total_members',
        'travel_date',
        'from_city',
        'to_city',
        'trip_type',
        'return_date',
        'travel_class',
        'destination',
        'passport_country',
        'visa_type',
        'hotel_city',
        'check_in_date',
        'check_out_date',
        'rooms',
        'guests',
    ];

    protected $casts = [
        // JSON columns
        'flight_data' => 'array',
        'hotel_data' => 'array',
        'visa_data' => 'array',
        'package_data' => 'array',
        'airport_transport_data' => 'array',
        // Date columns
        'travel_date' => 'date',
        'return_date' => 'date',
        'check_in_date' => 'date',
        'check_out_date' => 'date',
        // Integer columns
        'total_members' => 'integer',
        'rooms' => 'integer',
        'guests' => 'integer',
        'visa_type_id' => 'integer',
        'special_offer_id' => 'integer',
    ];

    public function notes(): HasMany
    {
        return $this->hasMany(BookingNote::class);
    }

    /** The website the enquiry was sent from: an Agency, or the superadmin User */
    public function owner(): MorphTo
    {
        return $this->morphTo();
    }

    /**
     * Only what the signed-in user may see: agency staff see their own agency's
     * enquiries; the superadmin sees all of them.
     */
    public function scopeVisibleToViewer(Builder $query): Builder
    {
        $agencyUser = Auth::guard('agency')->user();

        return $agencyUser
            ? $query->where('owner_type', Agency::class)->where('owner_id', $agencyUser->agency_id)
            : $query;
    }

    public function getRouteKeyName()
    {
        return 'uid';
    }

    protected static function boot()
    {
        parent::boot();

        static::creating(function ($model) {
            if (empty($model->uid)) {
                $model->uid = Str::uuid();
            }
        });
    }
}

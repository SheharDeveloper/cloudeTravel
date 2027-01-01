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

    /** Emails sent to the customer from the booking page */
    public function replies(): HasMany
    {
        return $this->hasMany(BookingReply::class);
    }

    /** Staff this booking was forwarded to */
    public function forwards(): HasMany
    {
        return $this->hasMany(BookingForward::class);
    }

    /** Travel quotes made from this enquiry (Bookings → Create Quotation) */
    public function travelQuotes(): HasMany
    {
        return $this->hasMany(TravelQuote::class);
    }

    /** The website the enquiry was sent from: an Agency, or the superadmin User */
    public function owner(): MorphTo
    {
        return $this->morphTo();
    }

    /**
     * Only what the signed-in user may see: agency staff see their own agency's
     * enquiries; the superadmin sees all of them. Staff without the permission to
     * view bookings see only the ones forwarded to them.
     */
    public function scopeVisibleToViewer(Builder $query): Builder
    {
        $agencyUser = Auth::guard('agency')->user();

        $viewer = $agencyUser ?? Auth::guard('web')->user();
        $isStaff = $agencyUser ? ! $agencyUser->is_owner : $viewer?->type === 'staff';

        if ($agencyUser) {
            $query->where('owner_type', Agency::class)->where('owner_id', $agencyUser->agency_id);
        }
        if ($isStaff && ! $viewer->hasRole('superadmin') && ! $viewer->checkPermissionTo('booking.view')) {
            $query->whereHas('forwards', fn (Builder $forward) => $forward
                ->where('staff_type', get_class($viewer))
                ->where('staff_id', $viewer->id));
        }

        return $query;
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

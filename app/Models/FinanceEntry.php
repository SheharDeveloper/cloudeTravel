<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/** A passbook entry added by hand: an expense (out) or other income (in). */
class FinanceEntry extends Model
{
    public const OUT = 'out';
    public const IN = 'in';

    /** Money out. "embassy_fee" is already in profit (as the invoice's cost), so it only moves the passbook. */
    public const EXPENSE_CATEGORIES = [
        'embassy_fee' => 'Embassy / Visa fee paid',
        'supplier' => 'Vendor / supplier paid (airline, hotel…)',
        'salary' => 'Salaries & wages',
        'rent' => 'Rent',
        'utilities' => 'Utilities & phone',
        'software' => 'Software & subscriptions',
        'marketing' => 'Marketing & advertising',
        'office' => 'Office expenses',
        'travel' => 'Travel & conveyance',
        'bank_charges' => 'Bank & card charges',
        'tax' => 'Taxes paid',
        'other_expense' => 'Other expense',
    ];

    /**
     * Paid for an invoice (embassy fee, vendor / supplier): already the
     * invoice's cost in profit, so not counted again as an expense.
     */
    public const COST_CATEGORIES = ['embassy_fee', 'supplier'];

    public const INCOME_CATEGORIES = [
        'commission' => 'Commission received',
        'interest' => 'Interest',
        'capital' => 'Capital / owner money in',
        'other_income' => 'Other income',
    ];

    protected $fillable = [
        'uid', 'owner_type', 'owner_id', 'direction', 'category', 'payee', 'amount', 'currency_code', 'currency_symbol',
        'entry_date', 'payment_mode', 'reference', 'note', 'service_booking_id', 'created_by_type', 'created_by_id',
    ];

    protected $casts = [
        'amount' => 'float',
        'entry_date' => 'date:Y-m-d',
    ];

    protected static function booted(): void
    {
        static::creating(function (self $entry) {
            $entry->uid ??= (string) Str::uuid();
        });
    }

    public function booking()
    {
        return $this->belongsTo(ServiceBooking::class, 'service_booking_id');
    }

    public static function categoryLabel(string $category): string
    {
        return self::EXPENSE_CATEGORIES[$category] ?? self::INCOME_CATEGORIES[$category] ?? ucfirst(str_replace('_', ' ', $category));
    }
}

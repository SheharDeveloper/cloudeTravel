<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A travel quote made from a booking enquiry (Bookings → Create Quotation)
 * remembers that booking, so each side can link to the other.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('travel_quotes', function (Blueprint $table) {
            $table->unsignedBigInteger('booking_id')->nullable()->after('owner_id');
            $table->index('booking_id');
        });
    }

    public function down(): void
    {
        Schema::table('travel_quotes', function (Blueprint $table) {
            $table->dropIndex(['booking_id']);
            $table->dropColumn('booking_id');
        });
    }
};

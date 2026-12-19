<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Home page search enquiries (bookings) belong to the website they were sent
 * from: an Agency (its domain) or the superadmin User (the main site), so each
 * agency sees only its own.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('bookings', 'owner_type')) {
            Schema::table('bookings', function (Blueprint $table) {
                $table->nullableMorphs('owner');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('bookings', 'owner_type')) {
            Schema::table('bookings', function (Blueprint $table) {
                $table->dropMorphs('owner');
            });
        }
    }
};

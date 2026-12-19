<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Travel quotes belong to the agency that created them (each agency sees only its own) */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('travel_quotes', 'owner_type')) {
            Schema::table('travel_quotes', function (Blueprint $table) {
                $table->nullableMorphs('owner');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('travel_quotes', 'owner_type')) {
            Schema::table('travel_quotes', function (Blueprint $table) {
                $table->dropMorphs('owner');
            });
        }
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('states', function (Blueprint $table) {
            // The country's ISO code (e.g. IN, GB), alongside country_id
            $table->string('country_code', 10)->nullable()->after('country_id')->index();
        });

        // States already imported: take it from their country
        DB::statement('UPDATE states s JOIN countries c ON c.id = s.country_id SET s.country_code = c.countryCode');
    }

    public function down(): void
    {
        Schema::table('states', function (Blueprint $table) {
            $table->dropIndex(['country_code']);
            $table->dropColumn('country_code');
        });
    }
};

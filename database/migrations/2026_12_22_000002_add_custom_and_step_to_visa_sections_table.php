<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Visa → Assign Field → "+ Add Section": sections created by hand (can be
 * renamed / deleted) and the application form step they show in
 * (1 Personal Info, 2 Travel Details; null = worked out from the name).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('visa_sections', function (Blueprint $table) {
            $table->boolean('is_custom')->default(false)->after('status');
            $table->unsignedTinyInteger('step')->nullable()->after('is_custom');
        });
    }

    public function down(): void
    {
        Schema::table('visa_sections', function (Blueprint $table) {
            $table->dropColumn(['is_custom', 'step']);
        });
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pdf_forms', function (Blueprint $table) {
            // Forms → Set up fields: each filled-in value found on the PDF (page,
            // position, size, its text) and what replaces it for a client
            // (a CloudTravel field, fixed text, left as it is, or blanked)
            $table->json('fields')->nullable()->after('file_size');
            $table->timestamp('fields_saved_at')->nullable()->after('fields');
        });
    }

    public function down(): void
    {
        Schema::table('pdf_forms', function (Blueprint $table) {
            $table->dropColumn(['fields', 'fields_saved_at']);
        });
    }
};

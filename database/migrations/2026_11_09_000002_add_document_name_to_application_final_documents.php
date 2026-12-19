<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('application_final_documents', function (Blueprint $table) {
            // The name the superadmin gives the document (e.g. "Issued Visa")
            $table->string('document_name', 150)->nullable()->after('booking_application_id');
        });
    }

    public function down(): void
    {
        Schema::table('application_final_documents', function (Blueprint $table) {
            $table->dropColumn('document_name');
        });
    }
};

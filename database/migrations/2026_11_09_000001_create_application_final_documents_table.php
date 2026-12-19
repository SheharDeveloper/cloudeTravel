<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Final Document: what the superadmin uploads once an application reaches
 * the "Final Document" status (e.g. the issued visa). The agency and the
 * client can view and download them; a copy goes in the client's Documents.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('application_final_documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_application_id')->constrained()->cascadeOnDelete();
            $table->string('file_path');
            $table->string('file_name');
            $table->string('mime_type')->nullable();
            $table->unsignedBigInteger('file_size')->nullable();
            $table->string('uploaded_by_type')->nullable();
            $table->unsignedBigInteger('uploaded_by_id')->nullable();
            // Its copy in the client's Documents
            $table->unsignedBigInteger('client_document_id')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('application_final_documents');
    }
};

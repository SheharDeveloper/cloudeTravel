<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Form tab → Edit: what was typed on one application's copy of a PDF form,
        // by the form's box id. Only that application's PDF; its answers stay as they are.
        Schema::create('pdf_form_application_values', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_application_id')->constrained()->cascadeOnDelete();
            $table->foreignId('pdf_form_id')->constrained()->cascadeOnDelete();
            $table->json('values');
            $table->nullableMorphs('updated_by');
            $table->timestamps();
            $table->unique(['booking_application_id', 'pdf_form_id'], 'pdf_form_app_values_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pdf_form_application_values');
    }
};

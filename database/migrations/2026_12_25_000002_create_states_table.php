<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // States / regions of each country (global reference data, like countries).
        // Filled from database/data/*.xlsx by StateSeeder.
        Schema::create('states', function (Blueprint $table) {
            $table->id();
            $table->uuid('uid')->unique();
            $table->foreignId('country_id')->constrained('countries')->cascadeOnDelete();
            // ISO 3166-2 style code, e.g. IN-HP, GB-ENG
            $table->string('code', 20)->unique();
            // The part after the country, e.g. HP
            $table->string('local_code', 20)->nullable();
            $table->string('name', 255);
            $table->timestamps();

            $table->index(['country_id', 'name']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('states');
    }
};

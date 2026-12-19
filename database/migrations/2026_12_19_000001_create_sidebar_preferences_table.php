<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Each signed-in person's own sidebar: which items are hidden (shown in the topbar instead) and their order */
    public function up(): void
    {
        Schema::create('sidebar_preferences', function (Blueprint $table) {
            $table->id();
            $table->morphs('owner'); // User (superadmin / staff), AgencyUser (agency owner / staff) or Client
            $table->string('menu', 20); // backend | client
            $table->json('hidden')->nullable();
            $table->json('order')->nullable();
            $table->timestamps();
            $table->unique(['owner_type', 'owner_id', 'menu']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sidebar_preferences');
    }
};

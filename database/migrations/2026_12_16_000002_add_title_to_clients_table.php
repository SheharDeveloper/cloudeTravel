<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** A client's title (Mr, Mrs, Ms, Miss, Master, Dr), shown before the name */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('clients', 'title')) {
            Schema::table('clients', function (Blueprint $table) {
                $table->string('title', 20)->nullable()->after('name');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('clients', 'title')) {
            Schema::table('clients', function (Blueprint $table) {
                $table->dropColumn('title');
            });
        }
    }
};

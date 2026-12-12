<?php

use Database\Seeders\VisaSectionSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('visa_fields', function (Blueprint $table) {
            // Created by hand (Assign Field → Add Field): these can be deleted; the standard ones can't
            $table->boolean('is_custom')->default(false)->after('status');
        });

        // Fields already created by hand: every field that isn't one of the standard (seeded) ones
        $standard = array_flip(VisaSectionSeeder::standardKeys());
        DB::table('visa_fields')
            ->join('visa_sections', 'visa_sections.id', '=', 'visa_fields.visa_section_id')
            ->select('visa_fields.id', 'visa_fields.slug', 'visa_sections.slug as section_slug')
            ->orderBy('visa_fields.id')
            ->get()
            ->reject(fn ($f) => isset($standard["{$f->section_slug}|{$f->slug}"]))
            ->pluck('id')
            ->chunk(500)
            ->each(fn ($ids) => DB::table('visa_fields')->whereIn('id', $ids->all())->update(['is_custom' => true]));
    }

    public function down(): void
    {
        Schema::table('visa_fields', function (Blueprint $table) {
            $table->dropColumn('is_custom');
        });
    }
};

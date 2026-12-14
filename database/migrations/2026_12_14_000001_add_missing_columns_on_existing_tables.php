<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Catch-up: some create-table migrations were changed after they had already
 * run on the live server, so live is missing those columns (e.g. agencies
 * zip_code_id, the owner of special offers / hero images / testimonials /
 * contact info / documents). Adds every such column that isn't there yet —
 * a column that already exists is left alone, so it is safe everywhere.
 */
return new class extends Migration
{
    /** Tables whose rows belong to an owner (the superadmin or an agency). */
    private const OWNED = ['special_offers', 'hero_images', 'testimonials', 'contact_info', 'documents'];

    public function up(): void
    {
        foreach (self::OWNED as $table) {
            if (Schema::hasTable($table) && ! Schema::hasColumn($table, 'owner_type')) {
                Schema::table($table, fn (Blueprint $t) => $t->nullableMorphs('owner'));
            }
        }

        if (! Schema::hasTable('agencies')) {
            return;
        }
        // The agencies columns of 2026_05_23_000001_create_agencies_table, added if missing
        $columns = [
            'legal_name' => fn (Blueprint $t) => $t->string('legal_name')->nullable(),
            'alternate_phone' => fn (Blueprint $t) => $t->string('alternate_phone', 20)->nullable(),
            'website' => fn (Blueprint $t) => $t->string('website', 255)->nullable(),
            'country' => fn (Blueprint $t) => $t->string('country', 100)->nullable(),
            'state' => fn (Blueprint $t) => $t->string('state', 100)->nullable(),
            'city' => fn (Blueprint $t) => $t->string('city', 100)->nullable(),
            'postal_code' => fn (Blueprint $t) => $t->string('postal_code', 20)->nullable(),
            'address' => fn (Blueprint $t) => $t->text('address')->nullable(),
            'registration_number' => fn (Blueprint $t) => $t->string('registration_number', 255)->nullable(),
            'gst_number' => fn (Blueprint $t) => $t->string('gst_number', 255)->nullable(),
            'pan_number' => fn (Blueprint $t) => $t->string('pan_number', 255)->nullable(),
            'account_number' => fn (Blueprint $t) => $t->string('account_number', 255)->nullable(),
            'ifsc_code' => fn (Blueprint $t) => $t->string('ifsc_code', 50)->nullable(),
            'note' => fn (Blueprint $t) => $t->text('note')->nullable(),
            'services' => fn (Blueprint $t) => $t->json('services')->nullable(),
            'logo' => fn (Blueprint $t) => $t->string('logo')->nullable(),
            'zip_code_id' => fn (Blueprint $t) => $t->string('zip_code_id')->nullable(),
            'address_id' => fn (Blueprint $t) => $t->string('address_id')->nullable(),
            'street_id' => fn (Blueprint $t) => $t->string('street_id')->nullable(),
            'has_domain' => fn (Blueprint $t) => $t->boolean('has_domain')->default(false),
            'tenant_id' => fn (Blueprint $t) => $t->uuid('tenant_id')->nullable(),
            'documents' => fn (Blueprint $t) => $t->json('documents')->nullable(),
            'tax_status' => fn (Blueprint $t) => $t->tinyInteger('tax_status')->default(0),
            'status' => fn (Blueprint $t) => $t->boolean('status')->default(true),
        ];
        foreach ($columns as $name => $add) {
            if (! Schema::hasColumn('agencies', $name)) {
                Schema::table('agencies', $add);
            }
        }
    }

    public function down(): void
    {
        // Nothing to undo: these columns belong to the original create-table migrations
    }
};

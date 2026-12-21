<?php

use App\Models\Agency;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\PermissionRegistrar;

/**
 * Passbook entries added by hand (Finance & Accounting): expenses (money out,
 * e.g. rent, salaries, an embassy fee paid for a visa invoice) and other
 * income (money in). Client payments and refunds come from the invoices.
 *
 * Each side keeps its own (owner: the superadmin User, or the Agency).
 * "finance.manage" (web + agency) adds / deletes them: the superadmin role and
 * every agency get it.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('finance_entries', function (Blueprint $table) {
            $table->id();
            $table->uuid('uid')->unique();
            $table->morphs('owner');
            // out: an expense; in: other income
            $table->string('direction', 3);
            $table->string('category', 40);
            $table->decimal('amount', 12, 2);
            $table->string('currency_code', 3);
            $table->string('currency_symbol', 5);
            $table->date('entry_date');
            $table->string('payment_mode', 30)->nullable();
            $table->string('reference', 120)->nullable();
            $table->string('note', 500)->nullable();
            // An embassy fee paid for this invoice ("Deduct embassy fee")
            $table->foreignId('service_booking_id')->nullable()->constrained('service_bookings')->nullOnDelete();
            $table->nullableMorphs('created_by');
            $table->timestamps();
            $table->index(['owner_type', 'owner_id', 'currency_code', 'entry_date'], 'finance_entries_owner_currency_date_idx');
        });

        $now = now();
        foreach (['web', 'agency'] as $guard) {
            DB::table('permissions')->insertOrIgnore(['name' => 'finance.manage', 'guard_name' => $guard, 'created_at' => $now, 'updated_at' => $now]);
        }
        $webId = DB::table('permissions')->where('name', 'finance.manage')->where('guard_name', 'web')->value('id');
        $agencyId = DB::table('permissions')->where('name', 'finance.manage')->where('guard_name', 'agency')->value('id');

        if ($superadmin = DB::table('roles')->where('name', 'superadmin')->where('guard_name', 'web')->value('id')) {
            DB::table('role_has_permissions')->insertOrIgnore(['permission_id' => $webId, 'role_id' => $superadmin]);
        }
        foreach (DB::table('agencies')->pluck('id') as $id) {
            DB::table('model_has_permissions')->insertOrIgnore(['permission_id' => $agencyId, 'model_type' => Agency::class, 'model_id' => $id]);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        Schema::dropIfExists('finance_entries');
        DB::table('permissions')->where('name', 'finance.manage')->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};

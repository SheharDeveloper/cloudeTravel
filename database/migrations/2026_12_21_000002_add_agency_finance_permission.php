<?php

use App\Models\Agency;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

/**
 * Finance & Accounting for agencies too: each agency sees only its own
 * invoices. "finance.view" (agency guard), given to every existing agency
 * (new agencies get it through Agency::DEFAULT_PERMISSIONS); agency staff get
 * it through their role.
 */
return new class extends Migration
{
    public function up(): void
    {
        $now = now();
        DB::table('permissions')->insertOrIgnore(['name' => 'finance.view', 'guard_name' => 'agency', 'created_at' => $now, 'updated_at' => $now]);
        $permissionId = DB::table('permissions')->where('name', 'finance.view')->where('guard_name', 'agency')->value('id');

        foreach (DB::table('agencies')->pluck('id') as $agencyId) {
            DB::table('model_has_permissions')->insertOrIgnore(['permission_id' => $permissionId, 'model_type' => Agency::class, 'model_id' => $agencyId]);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        DB::table('permissions')->where('name', 'finance.view')->where('guard_name', 'agency')->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};

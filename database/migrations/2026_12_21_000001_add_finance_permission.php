<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

/**
 * Finance & Accounting (superadmin side): every invoice across CloudTravel and
 * the agencies, with totals and agency-wise figures. "finance.view" (web),
 * given to the superadmin role; staff get it through their role.
 */
return new class extends Migration
{
    public function up(): void
    {
        $now = now();
        DB::table('permissions')->insertOrIgnore(['name' => 'finance.view', 'guard_name' => 'web', 'created_at' => $now, 'updated_at' => $now]);
        $permissionId = DB::table('permissions')->where('name', 'finance.view')->where('guard_name', 'web')->value('id');

        if ($superadmin = DB::table('roles')->where('name', 'superadmin')->where('guard_name', 'web')->value('id')) {
            DB::table('role_has_permissions')->insertOrIgnore(['permission_id' => $permissionId, 'role_id' => $superadmin]);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        DB::table('permissions')->where('name', 'finance.view')->where('guard_name', 'web')->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};

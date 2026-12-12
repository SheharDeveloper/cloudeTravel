<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * "website.manage": an agency may manage its public website (Hero Images,
 * Special Offer, Testimonials, Contact Info). New agencies get it
 * automatically (Agency::DEFAULT_PERMISSIONS); existing ones through
 * AgencyWebsitePermissionSeeder. The superadmin can remove it on the
 * agency's page (Permissions → website).
 */
return new class extends Migration
{
    private const NAME = 'website.manage';

    public function up(): void
    {
        $now = now();
        foreach (['web', 'agency'] as $guard) {
            DB::table('permissions')->insertOrIgnore(['name' => self::NAME, 'guard_name' => $guard, 'created_at' => $now, 'updated_at' => $now]);
        }
        // The superadmin role has every web permission
        $superadmin = DB::table('roles')->where('name', 'superadmin')->where('guard_name', 'web')->value('id');
        $permission = DB::table('permissions')->where('name', self::NAME)->where('guard_name', 'web')->value('id');
        if ($superadmin && $permission) {
            DB::table('role_has_permissions')->insertOrIgnore(['permission_id' => $permission, 'role_id' => $superadmin]);
        }
        app(\Spatie\Permission\PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        DB::table('permissions')->where('name', self::NAME)->delete();
        app(\Spatie\Permission\PermissionRegistrar::class)->forgetCachedPermissions();
    }
};

<?php

use App\Models\Agency;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

/**
 * Every sidebar page now needs a permission (before, these showed for everyone):
 *   task.view, attendance.view, salary-slip.view, leave.view, service-booking.view  (web + agency)
 *   tax-setup.view, country.view                                                     (web: superadmin side)
 *
 * So nobody loses a page today:
 *  - the superadmin role gets them all,
 *  - every agency gets the agency ones (new agencies too: Agency::DEFAULT_PERMISSIONS),
 *  - existing staff roles keep their own pages: attendance, leave, salary slips.
 * Task Board and Service Bookings are given to staff only through their role from now on.
 */
return new class extends Migration
{
    private const BOTH = ['task.view', 'attendance.view', 'salary-slip.view', 'leave.view', 'service-booking.view'];
    private const WEB_ONLY = ['tax-setup.view', 'country.view'];
    private const STAFF_OWN = ['attendance.view', 'leave.view', 'salary-slip.view'];

    public function up(): void
    {
        $now = now();
        foreach (self::BOTH as $name) {
            foreach (['web', 'agency'] as $guard) {
                DB::table('permissions')->insertOrIgnore(['name' => $name, 'guard_name' => $guard, 'created_at' => $now, 'updated_at' => $now]);
            }
        }
        foreach (self::WEB_ONLY as $name) {
            DB::table('permissions')->insertOrIgnore(['name' => $name, 'guard_name' => 'web', 'created_at' => $now, 'updated_at' => $now]);
        }
        $ids = fn (array $names, string $guard) => DB::table('permissions')->whereIn('name', $names)->where('guard_name', $guard)->pluck('id');
        $grantRole = function (int $roleId, $permissionIds) {
            foreach ($permissionIds as $pid) {
                DB::table('role_has_permissions')->insertOrIgnore(['permission_id' => $pid, 'role_id' => $roleId]);
            }
        };

        // Superadmin: everything
        if ($superadmin = DB::table('roles')->where('name', 'superadmin')->where('guard_name', 'web')->value('id')) {
            $grantRole($superadmin, $ids([...self::BOTH, ...self::WEB_ONLY], 'web'));
        }

        // Existing staff roles (superadmin's and the agencies'): their own attendance, leave and salary slips
        foreach (DB::table('roles')->where('name', '!=', 'superadmin')->get(['id', 'guard_name']) as $role) {
            $grantRole($role->id, $ids(self::STAFF_OWN, $role->guard_name));
        }

        // Every agency (the owner login sees what the agency has)
        $agencyIds = $ids(self::BOTH, 'agency');
        foreach (DB::table('agencies')->pluck('id') as $agencyId) {
            foreach ($agencyIds as $pid) {
                DB::table('model_has_permissions')->insertOrIgnore(['permission_id' => $pid, 'model_type' => Agency::class, 'model_id' => $agencyId]);
            }
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        DB::table('permissions')->whereIn('name', [...self::BOTH, ...self::WEB_ONLY])->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};

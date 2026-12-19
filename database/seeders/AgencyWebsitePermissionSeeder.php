<?php

namespace Database\Seeders;

use App\Models\Agency;
use Illuminate\Database\Seeder;

/**
 * Gives every existing agency the website settings permission
 * ("website.manage") — new agencies get it when they are created.
 * Safe to run again: an agency that already has it is skipped.
 *
 *   php artisan db:seed --class=AgencyWebsitePermissionSeeder
 */
class AgencyWebsitePermissionSeeder extends Seeder
{
    public function run(): void
    {
        $count = 0;
        Agency::query()->orderBy('id')->each(function (Agency $agency) use (&$count) {
            $before = $agency->permissions()->count();
            $agency->grantDefaultPermissions();
            if ($agency->permissions()->count() > $before) {
                $count++;
            }
        });

        $this->command?->info("Website permission given to {$count} agenc" . ($count === 1 ? 'y' : 'ies') . '.');
    }
}

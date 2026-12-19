<?php

namespace App\Services;

use App\Models\SidebarPreference;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Auth;

/**
 * Each signed-in person arranges their own sidebar (superadmin and its staff,
 * an agency owner and its staff, a client): the items they hide are listed in
 * the topbar instead, and the rest keep the order they chose.
 */
class SidebarPreferenceService
{
    public const MENUS = ['backend', 'client'];

    /** Who the menu belongs to: the client on the client portal, else the agency login or the admin user */
    public function principal(string $menu): ?Model
    {
        return $menu === 'client'
            ? Auth::guard('client')->user()
            : (Auth::guard('agency')->user() ?? Auth::guard('web')->user());
    }

    /** @return array{hidden: string[], order: string[]} */
    public function get(string $menu): array
    {
        $owner = $this->principal($menu);
        $pref = $owner
            ? SidebarPreference::where('owner_type', $owner->getMorphClass())->where('owner_id', $owner->getKey())->where('menu', $menu)->first()
            : null;

        return ['hidden' => array_values($pref->hidden ?? []), 'order' => array_values($pref->order ?? [])];
    }

    public function save(string $menu, array $hidden, array $order): void
    {
        $owner = $this->principal($menu);
        abort_unless($owner, 403);

        $clean = fn (array $keys) => collect($keys)->filter(fn ($k) => is_string($k) && $k !== '')
            ->map(fn ($k) => mb_substr($k, 0, 255))->unique()->take(300)->values()->all();

        SidebarPreference::updateOrCreate(
            ['owner_type' => $owner->getMorphClass(), 'owner_id' => $owner->getKey(), 'menu' => $menu],
            ['hidden' => $clean($hidden), 'order' => $clean($order)],
        );
    }
}

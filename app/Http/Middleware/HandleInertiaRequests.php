<?php

namespace App\Http\Middleware;

use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'auth' => [
                'user' => $request->user(),
            ],
            // Set only for agency sessions, so the layout can swap branding
            // and menu items without every controller passing them.
            // Permission names held by the current session, used to filter
            // the sidebar. Superadmin gets null, meaning "no restriction".
            'authPermissions' => function () {
                $agencyUser = \Illuminate\Support\Facades\Auth::guard('agency')->user();

                if ($agencyUser) {
                    // The owner login inherits everything the superadmin
                    // granted the agency as a whole. An individual staff
                    // member only sees what their own assigned role grants
                    // them, not the agency's full permission set.
                    return $agencyUser->is_owner
                        ? $agencyUser->agency->permissions->pluck('name')->all()
                        : $agencyUser->getAllPermissions()->pluck('name')->all();
                }

                // Admin side: permissions come from the user's roles.
                $user = \Illuminate\Support\Facades\Auth::guard('web')->user();

                return $user ? $user->getAllPermissions()->pluck('name')->all() : null;
            },

            // Named 'authAgency' so it cannot collide with an 'agency' page
            // prop (e.g. the agency being viewed on the admin detail page).
            'authAgency' => fn () => \Illuminate\Support\Facades\Auth::guard('agency')->check()
                ? \Illuminate\Support\Facades\Auth::guard('agency')->user()->agency
                : null,

            // Active services ({id, name}, e.g. visa, hotel) the superadmin added
            // to the signed-in agency. Null outside agency sessions, where
            // no service restriction applies.
            'agencyServices' => function () {
                $agencyUser = \Illuminate\Support\Facades\Auth::guard('agency')->user();

                if (!$agencyUser) {
                    return null;
                }

                $names = collect(config('services.types'))->pluck('name', 'id');

                return $agencyUser->agency->agencyServices()->where('status', 1)->pluck('service_name')
                    ->map(fn ($id) => ['id' => $id, 'name' => $names[$id] ?? \Illuminate\Support\Str::headline($id)])
                    ->values()
                    ->all();
            },

            // The agency's own path slug, when the current URL is under
            // /{slug}/... (RewriteTenantPathPrefix) — null everywhere else.
            'tenantPath' => fn () => $request->attributes->get('tenant_path'),

            // Create Invoice is waiting for a visa to be booked (the visa pages show a banner)
            'invoiceDraftOpen' => fn () => app(\App\Services\ManualInvoiceService::class)->draftOpen(),
            // …or the Edit of a saved invoice is waiting for one of its visas to be edited
            'invoiceDraftVisaEdit' => fn () => app(\App\Services\ManualInvoiceService::class)->draftVisaEdit(),

            // Set while an impersonation session is active, so the layout
            // can show a persistent "return to my account" banner.
            'impersonating' => fn () => $request->session()->has('impersonator_id')
                ? [
                    'name' => $request->session()->get('impersonator_name'),
                    'currentName' => \Illuminate\Support\Facades\Auth::guard($request->session()->get('impersonator_guard'))->user()?->name,
                ]
                : null,
            // The signed-in person's own sidebar arrangement (hidden items go to the topbar)
            'sidebarPrefs' => fn () => app(\App\Services\SidebarPreferenceService::class)
                ->get($request->is('client', 'client/*') ? 'client' : 'backend'),
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',

            // True when the signed-in staff member (not superadmin, not an
            // agency owner) hasn't marked today's attendance yet. Drives a
            // blocking modal over the current page rather than a redirect.
            'attendancePending' => function () {
                $service = app(\App\Services\AttendanceService::class);
                $principal = $service->currentPrincipal();

                return $principal
                    && $service->isStaff($principal)
                    && !$service->hasMarkedToday($principal);
            },

            // The signed-in staff member's time limit today (shift length from
            // check-in, plus any extension): drives the 2-minute warning and the
            // "checked out automatically" popup. Checks them out if it's passed.
            'attendanceTimer' => function () {
                $service = app(\App\Services\AttendanceService::class);
                $principal = $service->currentPrincipal();

                return $principal && $service->isStaff($principal) ? $service->timeLimitState($principal) : null;
            },

            // The signed-in staff member's lunch: the warning before the lunch allowed
            // runs out, and the block (until an administrator approves) once it has
            'lunchTimer' => function () {
                $service = app(\App\Services\AttendanceService::class);
                $principal = $service->currentPrincipal();

                return $principal && $service->isStaff($principal) ? $service->lunchTimerState($principal) : null;
            },

            // True for an individual staff login (not superadmin, not an
            // agency owner) — used to hide admin-only sidebar links like
            // Leave Requests that a staff member can't act on for themselves.
            // One-off messages set with ->with('success', ...) on a redirect
            'flash' => fn () => ['success' => $request->session()->get('success')],

            'isStaffSession' => function () {
                $service = app(\App\Services\AttendanceService::class);
                $principal = $service->currentPrincipal();

                return $principal ? $service->isStaff($principal) : false;
            },
        ];
    }
}

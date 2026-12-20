<?php

use Illuminate\Support\Facades\Route;

// Agency auth routes first: 'agency/login' must beat the 'agency/{agency}' wildcard
require __DIR__.'/frontend/agency-auth.php';

// Frontend Routes
require __DIR__.'/frontend/web.php';

// Admin Routes (requires authentication via session - Breeze/Inertia)
// Shared with agencies: an agency manages its own staff and roles.
Route::middleware('auth:web,agency')->prefix('admin')->group(function () {
    // Topbar "Arrange sidebar": the signed-in person's own sidebar
    Route::post('sidebar-preferences', [\App\Http\Controllers\Common\SidebarPreferenceController::class, 'update'])->name('admin.sidebar-preferences');
    // "Find address" on address forms: UK addresses at a postcode
    Route::get('address-lookup', \App\Http\Controllers\Common\AddressLookupController::class)->middleware('throttle:60,1')->name('admin.address-lookup');
    require __DIR__.'/backend/staff.php';
    require __DIR__.'/backend/role.php';
    require __DIR__.'/backend/attendance.php';
    require __DIR__.'/backend/task.php';
    require __DIR__.'/backend/client.php';

    // Website content agencies manage for their own public site (falls
    // back to the superadmin's global set when an agency has none of its
    // own — see the owner-scoping in each of these features' services).
    require __DIR__.'/backend/document.php';
    require __DIR__.'/backend/special-offer.php';
    require __DIR__.'/backend/hero-image.php';
    require __DIR__.'/backend/testimonial.php';
    require __DIR__.'/backend/contact-info.php';
    require __DIR__.'/backend/visa-service.php';
    require __DIR__.'/backend/agency-settings.php';
    require __DIR__.'/backend/service-booking.php';
    // Home page booking requests: each agency sees its own (Booking::visibleToViewer)
    require __DIR__.'/backend/booking.php';
    // Travel quotes: agency only (each agency its own) — see TravelQuoteController::middleware
    require __DIR__.'/backend/travel-quote.php';
});

Route::middleware('auth')->prefix('admin')->group(function () {
    // Backend Routes
    require __DIR__.'/backend/agency.php';
    // Travel quotes moved to the shared group above: they are agency-only now
    require __DIR__.'/backend/tour.php';
    require __DIR__.'/backend/contact-request.php';
    require __DIR__.'/backend/service.php';
    require __DIR__.'/backend/package.php';
    require __DIR__.'/backend/country.php';
    require __DIR__.'/backend/tax-setup.php';
    require __DIR__.'/backend/pdf-form.php';

    // Settings Management
    Route::inertia('settings', 'Admin/Settings/Index')->name('admin.settings.index');
});

// Settings Routes (authenticated users)
require __DIR__.'/settings.php';

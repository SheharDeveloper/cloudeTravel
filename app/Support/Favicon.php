<?php

namespace App\Support;

use App\Models\Agency;
use App\Models\AgencyUser;
use Illuminate\Support\Facades\Auth;

/**
 * The browser tab icon: an agency's own logo on its domain (and for its signed-in
 * staff); the superadmin and the main site keep the CloudTravel favicon.
 */
class Favicon
{
    /** The agency logo URL to use as the favicon, or null for the CloudTravel default */
    public static function agencyIcon(): ?string
    {
        try {
            $agency = self::agency();
        } catch (\Throwable $e) {
            return null; // never break the page over an icon
        }

        return $agency && $agency->logo ? $agency->logo : null;
    }

    /**
     * Link preview (WhatsApp, Facebook, LinkedIn…): the agency's name and logo on
     * its domain, CloudTravel's otherwise. Image URLs are absolute, as those apps need.
     */
    public static function shareMeta(): array
    {
        try {
            $agency = self::agency();
        } catch (\Throwable $e) {
            $agency = null;
        }

        if ($agency) {
            return [
                'title' => $agency->agency_name,
                'description' => 'Flights, hotels, holidays and visa services by ' . $agency->agency_name . '.',
                'image' => self::absolute($agency->logo ?: '/images/og-cloudtravel.png'),
                'site' => $agency->agency_name,
            ];
        }

        return [
            'title' => 'CloudTravel Partner',
            'description' => 'CloudTravel B2B: flights, accommodation, airport transfers, passport assistance and visa services for travel agencies.',
            'image' => self::absolute('/images/og-cloudtravel.png'),
            'site' => 'CloudTravel',
        ];
    }

    /**
     * A full URL on the address the page was actually opened on (the agency's
     * domain, the main domain, or a tunnel link), so a link preview can fetch it
     */
    private static function absolute(string $path): string
    {
        if (preg_match('#^https?://#i', $path)) {
            return $path;
        }

        $request = request();
        $forwardedProto = strtolower((string) $request->header('X-Forwarded-Proto'));
        $scheme = $forwardedProto === 'https' || $request->isSecure() ? 'https' : 'http';

        return $scheme . '://' . $request->getHttpHost() . '/' . ltrim($path, '/');
    }

    private static function agency(): ?Agency
    {
        // The agency whose domain this is (its website, client portal, admin panel)
        $tenant = request()->attributes->get('tenant');
        if ($tenant) {
            return Agency::where('tenant_id', $tenant->id)->first();
        }

        // Agency staff signed in (e.g. reached from the main domain)
        $agencyUser = Auth::guard('agency')->user();

        return $agencyUser instanceof AgencyUser ? $agencyUser->agency : null;
    }
}

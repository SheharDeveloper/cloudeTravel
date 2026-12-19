<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" @class(['dark' => ($appearance ?? 'system') == 'dark'])>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">

        {{-- Inline script to detect system dark mode preference and apply it immediately --}}
        <script>
            (function() {
                const appearance = '{{ $appearance ?? "system" }}';

                if (appearance === 'system') {
                    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

                    if (prefersDark) {
                        document.documentElement.classList.add('dark');
                    }
                }
            })();
        </script>

        {{-- Inline style to set the HTML background color based on our theme in app.css --}}
        <style>
            html {
                background-color: oklch(1 0 0);
            }

            html.dark {
                background-color: oklch(0.145 0 0);
            }
        </style>

        @include('partials.share-meta')

        {{-- Favicon: the agency's logo on its domain / for its staff; CloudTravel's otherwise --}}
        @php($agencyIcon = \App\Support\Favicon::agencyIcon())
        @if ($agencyIcon)
            <link rel="icon" href="{{ $agencyIcon }}">
            <link rel="apple-touch-icon" href="{{ $agencyIcon }}">
        @else
            <link rel="icon" type="image/png" href="/images/cloudtravel-favicon.png">
            <link rel="apple-touch-icon" href="/images/cloudtravel-favicon.png">
        @endif

        <link rel="preconnect" href="https://fonts.bunny.net">
        <link href="https://fonts.bunny.net/css?family=instrument-sans:400,500,600" rel="stylesheet" />

        {{-- Bootstrap 5 --}}
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css">
        <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js" defer></script>

        {{-- Font Awesome Icons --}}
        <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css">

        {{-- Admin pages (MasterLayout) and the client portal (ClientLayout): the theme's stylesheets
             load with the page, before it's drawn — added only by the layout's <Head> they arrive
             late and the page flashes unstyled --}}
        @php($component = $page['component'] ?? '')
        @if (str_starts_with($component, 'Admin/') || in_array($component, ['admin/bookings', 'dashboard', 'ProfileSettings', 'ProfileOverview', 'ProfileEditDetails'], true))
            <link rel="stylesheet" href="/backend/assets/vendor/bootstrap-select/dist/css/bootstrap-select.min_4.css">
            <link rel="stylesheet" href="/backend/assets/css/switcher_4.css">
            <link rel="stylesheet" href="/backend/assets/css/plugins_4.css">
            <link rel="stylesheet" href="/backend/assets/css/style_4.css">
        @elseif (str_starts_with($component, 'Client/'))
            <link rel="stylesheet" href="/backend/assets/css/plugins_4.css">
            <link rel="stylesheet" href="/backend/assets/css/style_4.css">
        @endif

        @if (in_array($component, ['auth/login', 'auth/agency-login'], true))
            {{-- 3D login: paint its sky/floor before the JS arrives, so the first frame is never a blank white page --}}
            <style>
                html, body { margin: 0; min-height: 100%; background: linear-gradient(180deg, #8fc4ec 0%, #c4e1f6 32%, #eaf5fd 64%, #dfe9f3 64%, #bccddd 100%) fixed; }
            </style>
        @endif

        @viteReactRefresh
       @vite('resources/js/app.tsx')

        <x-inertia::head>
            <title>{{ config('app.name', 'Laravel') }}</title>
        </x-inertia::head>
    </head>
    <body class="font-sans antialiased">
        <x-inertia::app />
    </body>
</html>

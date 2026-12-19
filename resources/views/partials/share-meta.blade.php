{{-- Link preview when the URL is shared (WhatsApp, Facebook, LinkedIn, Telegram, X):
     the agency's name and logo on its domain, CloudTravel's otherwise --}}
@php($share = \App\Support\Favicon::shareMeta())
<meta name="description" content="{{ $share['description'] }}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{{ $share['site'] }}">
<meta property="og:title" content="{{ $share['title'] }}">
<meta property="og:description" content="{{ $share['description'] }}">
<meta property="og:url" content="{{ url()->current() }}">
<meta property="og:image" content="{{ $share['image'] }}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{{ $share['title'] }}">
<meta name="twitter:description" content="{{ $share['description'] }}">
<meta name="twitter:image" content="{{ $share['image'] }}">

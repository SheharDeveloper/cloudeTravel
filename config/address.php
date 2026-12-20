<?php

return [
    // UK address lookup by postcode (AddressLookupService)
    'ideal_postcodes' => [
        'url' => env('IDEAL_POSTCODES_URL', 'https://api.ideal-postcodes.co.uk/v1'),
        'key' => env('IDEAL_POSTCODES_KEY'),
        'timeout' => 8,
        // the same postcode is looked up once a day at most
        'cache_minutes' => 1440,
    ],
];

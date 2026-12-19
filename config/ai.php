<?php

/*
 * Claude AI: reads an uploaded PDF form once (Forms) to name its fields.
 * Set ANTHROPIC_API_KEY in .env (https://console.anthropic.com → API Keys),
 * then run: php artisan config:clear
 */
return [
    'anthropic' => [
        'key' => env('ANTHROPIC_API_KEY'),
        'model' => env('ANTHROPIC_MODEL', 'claude-opus-5-5'),
        'url' => 'https://api.anthropic.com/v1/messages',
        'version' => '2023-06-01',
        // Seconds to wait for the AI to read a form
        'timeout' => 120,
    ],
];

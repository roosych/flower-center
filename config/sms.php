<?php

use App\Sms\Senders\ArraySmsSender;
use App\Sms\Senders\LogSmsSender;

return [
    /*
     * Who sends SMS: `log` writes them to the log (development), `array` keeps them in memory (tests).
     * A real provider is a class implementing App\Sms\Contracts\SmsSender, added to `drivers` with its keys in .env.
     */
    'driver' => env('SMS_DRIVER', 'log'),

    'drivers' => [
        'log' => LogSmsSender::class,
        'array' => ArraySmsSender::class,
    ],

    // Sign-in codes. Six digits: four could be guessed within days (25 tries an hour to one phone).
    'code_length' => 6,
    'code_minutes' => 5,
    'code_attempts' => 5,
    'resend_seconds' => 60,
    'codes_per_hour' => 5,
    // Past that a number waits for tomorrow: guessing has a ceiling, and nobody burns our SMS on one phone.
    'codes_per_day' => 10,

    // Outside production a fixed code may be used instead of a random one (e.g. 111111), so no SMS is needed.
    'test_code' => env('APP_ENV') === 'production' ? null : env('SMS_TEST_CODE'),
];

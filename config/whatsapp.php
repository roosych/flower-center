<?php

use App\Messaging\WhatsApp\ArrayWhatsAppSender;
use App\Messaging\WhatsApp\LogWhatsAppSender;

return [
    /*
     * Who sends WhatsApp messages: `log` writes them to the log (development), `array` keeps them in memory (tests).
     * A real provider is a class implementing App\Messaging\Contracts\WhatsAppSender, added to `drivers`.
     */
    'driver' => env('WHATSAPP_DRIVER', 'log'),

    'drivers' => [
        'log' => LogWhatsAppSender::class,
        'array' => ArrayWhatsAppSender::class,
    ],
];

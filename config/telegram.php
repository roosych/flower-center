<?php

use App\Messaging\Telegram\ArrayTelegramSender;
use App\Messaging\Telegram\BotTelegramSender;
use App\Messaging\Telegram\LogTelegramSender;

return [
    /*
     * The shop's group in Telegram: new orders are posted there for the staff. `bot` sends through the bot
     * (as soon as there is a token), `log` writes the messages to the log, `array` keeps them in memory (tests).
     */
    'driver' => env('TELEGRAM_DRIVER', env('TELEGRAM_BOT_TOKEN') ? 'bot' : 'log'),

    'drivers' => [
        'bot' => BotTelegramSender::class,
        'log' => LogTelegramSender::class,
        'array' => ArrayTelegramSender::class,
    ],

    'token' => env('TELEGRAM_BOT_TOKEN'),

    /** The group's id, "-100…"; `php artisan telegram:chats` shows it once the bot is in the group. */
    'chat_id' => env('TELEGRAM_CHAT_ID'),

    /**
     * Telegram sends it back with every webhook call (`php artisan telegram:webhook`): anyone else posting to the
     * webhook is refused. Any random string of letters, digits, "_" and "-", up to 256.
     */
    'webhook_secret' => env('TELEGRAM_WEBHOOK_SECRET'),

    /** The language of the posts (the owner reads them in Azerbaijani). */
    'locale' => env('TELEGRAM_LOCALE', 'az'),
];

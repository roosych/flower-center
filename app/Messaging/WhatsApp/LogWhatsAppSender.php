<?php

namespace App\Messaging\WhatsApp;

use App\Messaging\Contracts\WhatsAppSender;
use Illuminate\Support\Facades\Log;

/** Development: the message goes to the log. */
class LogWhatsAppSender implements WhatsAppSender
{
    public function send(string $phone, string $text): void
    {
        Log::info("WhatsApp to {$phone}: {$text}");
    }
}

<?php

namespace App\Sms\Senders;

use App\Sms\Contracts\SmsSender;
use Illuminate\Support\Facades\Log;

/** Development: the message goes to the log instead of a phone. */
class LogSmsSender implements SmsSender
{
    public function send(string $phone, string $text): void
    {
        Log::info("SMS to {$phone}: {$text}");
    }
}

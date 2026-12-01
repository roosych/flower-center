<?php

namespace App\Sms\Contracts;

/** Sends one SMS. A provider (local operator, Twilio…) is a class implementing this, chosen in config/sms.php. */
interface SmsSender
{
    /** @param  string  $phone  E.164, "+994501234567" */
    public function send(string $phone, string $text): void;
}

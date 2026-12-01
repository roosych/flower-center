<?php

namespace App\Messaging\Contracts;

/**
 * Sends one WhatsApp message. A provider (Meta Cloud API, Twilio, 360dialog…) is a class implementing this, chosen
 * in config/whatsapp.php. Business-initiated messages need a template approved by Meta: the provider maps ours to it.
 */
interface WhatsAppSender
{
    /** @param  string  $phone  E.164, "+994501234567" */
    public function send(string $phone, string $text): void;
}

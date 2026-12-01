<?php

namespace App\Messaging\WhatsApp;

use App\Messaging\Contracts\WhatsAppSender;

/** Tests: messages are kept in memory to be read back. */
class ArrayWhatsAppSender implements WhatsAppSender
{
    /** @var list<array{phone: string, text: string}> */
    public array $sent = [];

    /** @var list<string> numbers that fail, as one not on WhatsApp would */
    public array $failing = [];

    public function send(string $phone, string $text): void
    {
        if (in_array($phone, $this->failing, true)) {
            throw new \RuntimeException("{$phone} is not on WhatsApp");
        }
        $this->sent[] = ['phone' => $phone, 'text' => $text];
    }
}

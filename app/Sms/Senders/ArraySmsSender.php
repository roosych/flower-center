<?php

namespace App\Sms\Senders;

use App\Sms\Contracts\SmsSender;

/** Tests: messages are kept in memory to be read back. */
class ArraySmsSender implements SmsSender
{
    /** @var list<array{phone: string, text: string}> */
    public array $sent = [];

    public function send(string $phone, string $text): void
    {
        $this->sent[] = ['phone' => $phone, 'text' => $text];
    }

    /** The last message to this phone. */
    public function last(string $phone): ?string
    {
        return collect($this->sent)->where('phone', $phone)->last()['text'] ?? null;
    }
}

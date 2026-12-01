<?php

namespace App\Messaging\Telegram;

use App\Messaging\Contracts\TelegramSender;

/** Tests: keeps what was posted. */
class ArrayTelegramSender implements TelegramSender
{
    /** @var list<array{html: string, button: array{text: string, url: string}|null, id: int}> */
    public array $sent = [];

    /** @var list<array{to: int, html: string}> */
    public array $replies = [];

    public function send(string $html, ?array $button = null): ?int
    {
        // Ids as Telegram gives them: one after another in the group.
        $id = 500 + count($this->sent);
        $this->sent[] = ['html' => $html, 'button' => $button, 'id' => $id];

        return $id;
    }

    public function reply(int $messageId, string $html): void
    {
        $this->replies[] = ['to' => $messageId, 'html' => $html];
    }
}

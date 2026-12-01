<?php

namespace App\Messaging\Telegram;

use App\Messaging\Contracts\TelegramSender;
use Illuminate\Support\Facades\Log;

/** Development, or no bot yet: the post goes to the log. */
class LogTelegramSender implements TelegramSender
{
    public function send(string $html, ?array $button = null): ?int
    {
        Log::info("Telegram: {$html}".($button ? "\n[{$button['text']}] {$button['url']}" : ''));

        return null;
    }

    public function reply(int $messageId, string $html): void
    {
        Log::info("Telegram (reply to {$messageId}): {$html}");
    }
}

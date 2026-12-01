<?php

namespace App\Messaging\Telegram;

use App\Messaging\Contracts\TelegramSender;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/** Through the shop's bot (Telegram Bot API) to the group in TELEGRAM_CHAT_ID. */
class BotTelegramSender implements TelegramSender
{
    public function send(string $html, ?array $button = null): ?int
    {
        $markup = $button ? ['inline_keyboard' => [[['text' => $button['text'], 'url' => $button['url']]]]] : null;

        $sent = self::call('sendMessage', array_filter([
            'chat_id' => self::chat(),
            'text' => $html,
            'parse_mode' => 'HTML',
            'link_preview_options' => ['is_disabled' => true],
            'reply_markup' => $markup,
        ]));

        return isset($sent['message_id']) ? (int) $sent['message_id'] : null;
    }

    public function reply(int $messageId, string $html): void
    {
        self::call('sendMessage', [
            'chat_id' => self::chat(),
            'text' => $html,
            'parse_mode' => 'HTML',
            // The message may be gone meanwhile: the answer goes anyway.
            'reply_parameters' => ['message_id' => $messageId, 'allow_sending_without_reply' => true],
        ]);
    }

    private static function chat(): string
    {
        $chat = (string) config('telegram.chat_id');
        if ($chat === '') {
            throw new RuntimeException('TELEGRAM_CHAT_ID is empty: run `php artisan telegram:chats` to find the group.');
        }

        return $chat;
    }

    /**
     * A file someone sent to the group (the florist's photo), by its id: its bytes. The Bot API gives bots files up
     * to 20 MB; a photo is far smaller.
     */
    public static function download(string $fileId): string
    {
        $file = self::call('getFile', ['file_id' => $fileId]);
        if (empty($file['file_path'])) {
            throw new RuntimeException('Telegram: no file_path for '.$fileId);
        }
        $response = Http::timeout(30)->get('https://api.telegram.org/file/bot'.config('telegram.token').'/'.$file['file_path']);
        if (! $response->successful()) {
            throw new RuntimeException("Telegram: file download HTTP {$response->status()}");
        }

        return $response->body();
    }

    /** One Bot API method; Telegram's own description of a refusal ("chat not found", "bot was kicked") on failure. */
    public static function call(string $method, array $data = []): array
    {
        $token = config('telegram.token');
        if (! $token) {
            throw new RuntimeException('TELEGRAM_BOT_TOKEN is empty.');
        }
        $response = Http::timeout(10)->post("https://api.telegram.org/bot{$token}/{$method}", $data);
        if (! $response->json('ok')) {
            throw new RuntimeException('Telegram: '.($response->json('description') ?? "HTTP {$response->status()}"));
        }

        return (array) $response->json('result');
    }
}

<?php

namespace App\Console\Commands;

use App\Messaging\Telegram\BotTelegramSender;
use Illuminate\Console\Command;
use Throwable;

/**
 * Finds the staff group's id for TELEGRAM_CHAT_ID: the chats the bot has heard from lately (add it to the group,
 * write anything there, then run this). Telegram keeps these updates about a day.
 */
class TelegramChatsCommand extends Command
{
    protected $signature = 'telegram:chats';

    protected $description = 'List the chats the shop bot is in, to find TELEGRAM_CHAT_ID';

    public function handle(): int
    {
        try {
            $bot = BotTelegramSender::call('getMe');
            $updates = BotTelegramSender::call('getUpdates');
        } catch (Throwable $e) {
            $this->components->error($e->getMessage());

            return self::FAILURE;
        }

        $chats = collect($updates)
            ->map(fn (array $u) => ($u['message'] ?? $u['my_chat_member'] ?? $u['channel_post'] ?? $u['edited_message'] ?? [])['chat'] ?? null)
            ->filter()->unique('id')->values();

        $this->components->info("Bot @{$bot['username']}");
        if ($chats->isEmpty()) {
            $this->components->warn('No chats yet: add the bot to the group, write any message there and run this again.');

            return self::SUCCESS;
        }
        $this->table(['TELEGRAM_CHAT_ID', 'Type', 'Name'], $chats->map(fn (array $c) => [$c['id'], $c['type'], $c['title'] ?? trim(($c['first_name'] ?? '').' '.($c['last_name'] ?? ''))])->all());

        return self::SUCCESS;
    }
}

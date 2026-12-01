<?php

namespace App\Console\Commands;

use App\Messaging\Contracts\TelegramSender;
use Illuminate\Console\Command;
use Throwable;

/** Posts a test line to the staff group straight away (not from the queue), to see the bot and the id work. */
class TelegramTestCommand extends Command
{
    protected $signature = 'telegram:test';

    protected $description = 'Post a test message to the staff Telegram group';

    public function handle(TelegramSender $telegram): int
    {
        try {
            $telegram->send(__('telegram.test', [], (string) config('telegram.locale')));
        } catch (Throwable $e) {
            $this->components->error($e->getMessage());

            return self::FAILURE;
        }
        $this->components->info(config('telegram.driver') === 'bot' ? 'Sent to the group.' : 'Written to the log (driver "'.config('telegram.driver').'": no TELEGRAM_BOT_TOKEN).');

        return self::SUCCESS;
    }
}

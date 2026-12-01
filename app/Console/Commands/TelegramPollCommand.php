<?php

namespace App\Console\Commands;

use App\Messaging\Telegram\BotTelegramSender;
use App\Messaging\Telegram\TelegramInbox;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Throwable;

/**
 * Development: Telegram cannot reach this machine, so the bot asks for the group's messages itself (long polling)
 * and handles them as the webhook would. Not with a webhook set: Telegram gives updates one way only.
 */
class TelegramPollCommand extends Command
{
    protected $signature = 'telegram:poll {--once : Ask once and stop}';

    protected $description = 'Take the staff group\'s messages to the bot (bouquet photos) without a webhook';

    private const OFFSET = 'telegram:poll:offset';

    public function handle(TelegramInbox $inbox): int
    {
        $this->components->info('Waiting for the group\'s messages (Ctrl+C to stop)…');
        do {
            try {
                $updates = BotTelegramSender::call('getUpdates', [
                    'offset' => Cache::get(self::OFFSET),
                    'timeout' => $this->option('once') ? 0 : 25,
                    'allowed_updates' => ['message'],
                ]);
            } catch (Throwable $e) {
                $this->components->error($e->getMessage());
                if ($this->option('once')) {
                    return self::FAILURE;
                }
                sleep(5);

                continue;
            }
            foreach ($updates as $update) {
                Cache::forever(self::OFFSET, $update['update_id'] + 1);
                $inbox->handle($update);
                if (isset($update['message'])) {
                    $this->line('  update '.$update['update_id']);
                }
            }
        } while (! $this->option('once'));

        return self::SUCCESS;
    }
}

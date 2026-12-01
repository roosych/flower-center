<?php

namespace App\Console\Commands;

use App\Messaging\Telegram\BotTelegramSender;
use Illuminate\Console\Command;
use Throwable;

/**
 * Production: tells Telegram where to deliver the group's messages (APP_URL/api/telegram/webhook, HTTPS) with the
 * secret it must send back (TELEGRAM_WEBHOOK_SECRET). `--remove` stops it (then `telegram:poll` works again).
 */
class TelegramWebhookCommand extends Command
{
    protected $signature = 'telegram:webhook {--remove : Stop delivering to the webhook}';

    protected $description = 'Point the shop bot\'s webhook at this site (or remove it)';

    public function handle(): int
    {
        try {
            if ($this->option('remove')) {
                BotTelegramSender::call('deleteWebhook');
                $this->components->info('Webhook removed.');

                return self::SUCCESS;
            }
            $secret = (string) config('telegram.webhook_secret');
            $url = rtrim((string) config('app.url'), '/').'/api/telegram/webhook';
            if ($secret === '' || ! str_starts_with($url, 'https://')) {
                $this->components->error('Needs TELEGRAM_WEBHOOK_SECRET and an https APP_URL.');

                return self::FAILURE;
            }
            BotTelegramSender::call('setWebhook', ['url' => $url, 'secret_token' => $secret, 'allowed_updates' => ['message']]);
            $this->components->info("Webhook: {$url}");
        } catch (Throwable $e) {
            $this->components->error($e->getMessage());

            return self::FAILURE;
        }

        return self::SUCCESS;
    }
}

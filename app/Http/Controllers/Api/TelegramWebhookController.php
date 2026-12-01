<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Jobs\HandleTelegramUpdate;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Where Telegram delivers what the staff's group says to the bot (set by `php artisan telegram:webhook`). Only
 * Telegram knows the secret it sends back in its header; anything else is refused. The work goes to the queue.
 */
class TelegramWebhookController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $secret = (string) config('telegram.webhook_secret');
        abort_if($secret === '' || ! hash_equals($secret, (string) $request->header('X-Telegram-Bot-Api-Secret-Token')), 403);

        $update = $request->json()->all();
        if (isset($update['message'])) {
            HandleTelegramUpdate::dispatch($update);
        }

        return response()->json(['ok' => true]);
    }
}

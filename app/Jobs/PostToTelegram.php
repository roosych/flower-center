<?php

namespace App\Jobs;

use App\Messaging\Contracts\TelegramSender;
use App\Models\Order;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/** One post to the staff group, from the queue: placing an order does not wait for Telegram, a hiccup is retried. */
class PostToTelegram implements ShouldQueue
{
    use Queueable;

    public int $tries = 5;

    /** @var list<int> */
    public array $backoff = [10, 30, 60, 300];

    /**
     * @param  array{text: string, url: string}|null  $button
     * @param  int|null  $orderId  the order the post is about: its id in the group is kept, so a reply (the florist's photo) finds the order
     */
    public function __construct(public string $html, public ?array $button = null, public ?int $orderId = null) {}

    public function handle(TelegramSender $telegram): void
    {
        $id = $telegram->send($this->html, $this->button);
        if ($id !== null && $this->orderId !== null) {
            // Not through the model: no edit of the order to log.
            Order::query()->whereKey($this->orderId)->update(['telegram_message_id' => $id]);
        }
    }
}

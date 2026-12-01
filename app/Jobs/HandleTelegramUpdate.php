<?php

namespace App\Jobs;

use App\Messaging\Telegram\TelegramInbox;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/** One message from the staff's group, taken off the webhook at once (Telegram does not wait for the photo's download). */
class HandleTelegramUpdate implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [10, 60];

    /** @param  array<string, mixed>  $update */
    public function __construct(public array $update) {}

    public function handle(TelegramInbox $inbox): void
    {
        $inbox->handle($this->update);
    }
}

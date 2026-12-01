<?php

namespace App\Messaging\Telegram;

use App\Actions\Orders\SaveBouquetPhoto;
use App\Enums\OrderStatus;
use App\Enums\Permission;
use App\Messaging\Contracts\TelegramSender;
use App\Models\Order;
use App\Models\User;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * What the staff's group says to the bot. For now one thing: the florist's photo of a made bouquet, sent as a reply
 * to the bot's post about the order (or, when the bot sees every message of the group, with the order's number in
 * the caption). Only from a staff member whose card holds their Telegram id and who may work the orders in the panel
 * (move them or edit them), as an upload there: being in the group is not enough. The bot answers in the group
 * whether it took it — to a stranger with their Telegram id, to put in their card. Anything else, and anything from another chat, is
 * left alone: the bot is not a chat partner.
 */
class TelegramInbox
{
    /** Images sent "as a file" (no compression) are taken too. */
    private const IMAGE_TYPES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];

    public function __construct(private TelegramSender $telegram, private SaveBouquetPhoto $save) {}

    /** @param  array<string, mixed>  $update  one Update of the Bot API */
    public function handle(array $update): void
    {
        $message = $update['message'] ?? null;
        if (! is_array($message) || (string) ($message['chat']['id'] ?? '') !== (string) config('telegram.chat_id')) {
            return;
        }
        $photo = $this->photo($message);
        if ($photo === null) {
            return;
        }
        $id = (int) $message['message_id'];
        // Sent "as the group" (an anonymous admin): no person to check.
        if (isset($message['sender_chat'])) {
            $this->say($id, 'photo_anonymous');

            return;
        }
        $sender = (int) ($message['from']['id'] ?? 0);
        $staff = $this->staff($sender);
        if ($staff === null) {
            $this->say($id, 'photo_forbidden', ['id' => $sender]);

            return;
        }
        $order = $this->order($message);
        if ($order === null) {
            $this->say($id, 'photo_unknown');

            return;
        }
        if ($order->status === OrderStatus::Cancelled) {
            $this->say($id, 'photo_cancelled', ['number' => $order->number]);

            return;
        }

        $replaced = $order->getFirstMedia('bouquet') !== null;
        $file = tempnam(sys_get_temp_dir(), 'tg');
        try {
            file_put_contents($file, BotTelegramSender::download($photo['file_id']));
            $this->save->handle($order, $file, $photo['extension'], $staff);
        } catch (Throwable $e) {
            Log::warning("Telegram bouquet photo for order {$order->number}: {$e->getMessage()}");
            $this->say($id, 'photo_failed');

            return;
        } finally {
            @unlink($file);
        }

        $this->say($id, $replaced ? 'photo_replaced' : 'photo_saved', ['number' => $order->number]);
    }

    /**
     * The biggest size Telegram made of a photo, or an image sent as a file.
     *
     * @return array{file_id: string, extension: string}|null
     */
    private function photo(array $message): ?array
    {
        if (! empty($message['photo']) && is_array($message['photo'])) {
            $biggest = collect($message['photo'])->sortBy(fn (array $size) => ($size['width'] ?? 0) * ($size['height'] ?? 0))->last();

            return isset($biggest['file_id']) ? ['file_id' => (string) $biggest['file_id'], 'extension' => 'jpg'] : null;
        }
        $document = $message['document'] ?? null;
        $extension = self::IMAGE_TYPES[$document['mime_type'] ?? ''] ?? null;

        return $extension && isset($document['file_id']) ? ['file_id' => (string) $document['file_id'], 'extension' => $extension] : null;
    }

    /** The active staff member with this Telegram account who may work the orders, or null. */
    private function staff(int $telegramId): ?User
    {
        $user = $telegramId > 0 ? User::query()->where('telegram_id', $telegramId)->where('is_active', true)->first() : null;

        return $user && ($user->can(Permission::OrdersStatus->value) || $user->can(Permission::OrdersUpdate->value)) ? $user : null;
    }

    /** By the post it answers, else by a number in the caption ("1024", "№1024"). */
    private function order(array $message): ?Order
    {
        $repliedTo = $message['reply_to_message']['message_id'] ?? null;
        if ($repliedTo !== null) {
            // Ids count per chat: after a move to another group (or its upgrade to a supergroup) they start again,
            // and an old order may hold the same one. The post just answered is the newest order's.
            $order = Order::query()->where('telegram_message_id', (int) $repliedTo)->latest('id')->first();
            if ($order) {
                return $order;
            }
        }
        if (preg_match('/(?<!\d)(\d{4,9})(?!\d)/', (string) ($message['caption'] ?? ''), $m)) {
            return Order::query()->where('number', (int) $m[1])->first();
        }

        return null;
    }

    private function say(int $messageId, string $key, array $replace = []): void
    {
        try {
            $this->telegram->reply($messageId, e(__("telegram.{$key}", $replace, (string) config('telegram.locale'))));
        } catch (Throwable $e) {
            // The photo is kept (or not) whatever happens to the answer.
            Log::warning("Telegram reply failed: {$e->getMessage()}");
        }
    }
}

<?php

namespace App\Messaging;

use App\Enums\Fulfilment;
use App\Enums\OrderSource;
use App\Jobs\PostToTelegram;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\User;
use App\Support\Translations;

/**
 * Tells the staff's Telegram group about a new order — from the site above all, nobody watches the board at night:
 * the number, sum, when and where, who, what, the comment and a button into the
 * panel. In the staff's language (config telegram.locale), sent from the queue once the order is saved.
 */
class StaffAlerts
{
    public function newOrder(Order $order): void
    {
        PostToTelegram::dispatch($this->newOrderText($order), $this->button($order), $order->id)->afterCommit();
    }

    /** "Open the order" under the post. Telegram takes no button to a local address: there it is a link in the text. */
    public function button(Order $order): ?array
    {
        return self::local() ? null : ['text' => __('telegram.open', [], (string) config('telegram.locale')), 'url' => self::orderUrl($order)];
    }

    private static function orderUrl(Order $order): string
    {
        return rtrim((string) config('app.admin_url'), '/')."/orders/{$order->id}";
    }

    private static function local(): bool
    {
        $host = (string) parse_url((string) config('app.admin_url'), PHP_URL_HOST);

        return $host === 'localhost' || filter_var($host, FILTER_VALIDATE_IP) !== false || ! str_contains($host, '.');
    }

    public function newOrderText(Order $order): string
    {
        $l = (string) config('telegram.locale');
        $t = fn (string $key, array $replace = []) => __("telegram.{$key}", $replace, $l);
        $e = fn (?string $text) => htmlspecialchars((string) $text, ENT_QUOTES | ENT_HTML5);
        $money = fn (int $q) => number_format($q / 100, 2, ',', ' ').' ₼';
        $order->loadMissing(['items', 'paymentMethod', 'partner']);

        $by = $t('source.'.$order->source->value);
        $staff = auth()->user();
        if ($order->source !== OrderSource::Site && $staff instanceof User) {
            $by .= ' · '.$e($staff->name);
        }

        $lines = ["<b>{$t('new_order', ['number' => $order->number])}</b> · {$by}"];
        $payment = $order->paymentMethod ? Translations::pick($order->paymentMethod->getTranslations('name'), $l) : null;
        $lines[] = '<b>'.$money($order->total).'</b>'.($payment ? ' · '.$e(mb_strtolower($payment)) : '');

        $when = $order->delivery_date?->format('d.m.Y');
        if ($order->slotFrom()) {
            $when .= ', '.$order->slotFrom().($order->slotTo() ? '–'.$order->slotTo() : '');
        }
        $lines[] = $t('when').': '.$when;

        if ($order->fulfilment === Fulfilment::Pickup) {
            $lines[] = $t('pickup');
        } else {
            $zone = Translations::pick($order->getTranslations('zone_name') ?: null, $l);
            $where = $order->address_from_recipient ? $t('ask_recipient') : trim($order->address.($order->address_note ? ", {$order->address_note}" : ''));
            $lines[] = $t('address').': '.$e(implode(' — ', array_filter([$zone, $where])));
        }

        $lines[] = ($order->partner ? $t('partner') : $t('customer')).': '.$e($order->customer_name).", {$e($order->customer_phone)}";
        if ($order->recipient_name || $order->recipient_phone) {
            $lines[] = $t('recipient').': '.$e(implode(', ', array_filter([$order->recipient_name, $order->recipient_phone])));
        }

        $lines[] = '';
        foreach ($order->items as $item) {
            /** @var OrderItem $item */
            $details = $item->describe($l);
            $lines[] = '• '.$e(Translations::pick($item->getTranslations('name'), $l)).($item->quantity > 1 ? " × {$item->quantity}" : '')
                .($details ? ' — '.$e($details) : '');
        }

        if ($order->comment) {
            $lines[] = '';
            $lines[] = $t('comment').': '.$e($order->comment);
        }

        // The bouquet's photo comes back as a reply to this post (App\Messaging\Telegram\TelegramInbox).
        $lines[] = '';
        $lines[] = '<i>'.$t('photo_hint').'</i>';

        if (self::local()) {
            $lines[] = '';
            $lines[] = '<a href="'.$e(self::orderUrl($order)).'">'.$t('open').'</a>';
        }

        return implode("\n", $lines);
    }
}

<?php

namespace App\Messaging;

use App\Enums\Fulfilment;
use App\Enums\Locale;
use App\Enums\MessageEvent;
use App\Enums\MessageStatus;
use App\Enums\OrderStatus;
use App\Models\MessageLog;
use App\Models\Order;
use App\Support\SiteSettings;

/**
 * Tells the customer what became of their order: when it is placed and when it reaches a status. To a retail customer
 * in their language (their card's, else the one they ordered in), for a partner's order to its owner. An event the
 * shop switched off is not sent, nor anything for an order marked not to notify, and none goes twice for the same order (moved back and forth on the board).
 */
class OrderMessages
{
    public function __construct(private Messenger $messenger, private SiteSettings $settings) {}

    public static function eventFor(OrderStatus $status): ?MessageEvent
    {
        return match ($status) {
            OrderStatus::Confirmed => MessageEvent::OrderConfirmed,
            OrderStatus::Ready => MessageEvent::OrderReady,
            OrderStatus::Delivered => MessageEvent::OrderDelivered,
            OrderStatus::Cancelled => MessageEvent::OrderCancelled,
            default => null,
        };
    }

    public function enabled(MessageEvent $event): bool
    {
        return ! in_array($event->value, $this->settings->group('messages')['events_off'] ?? [], true);
    }

    public function send(Order $order, MessageEvent $event): void
    {
        if (! $order->notify || ! $this->enabled($event) || $this->sentBefore($order, $event)) {
            return;
        }
        $recipient = $this->recipient($order);
        if ($recipient === null) {
            return;
        }

        $this->messenger->send($event, $recipient, $this->values($order, $recipient), $order);
    }

    private function sentBefore(Order $order, MessageEvent $event): bool
    {
        return MessageLog::query()->where('about_type', $order->getMorphClass())->where('about_id', $order->id)
            ->where('event', $event->value)->where('status', '!=', MessageStatus::Failed->value)->exists();
    }

    private function recipient(Order $order): ?Recipient
    {
        if ($order->partner_id) {
            $owner = $order->partner?->owner;

            return $owner ? new Recipient($order->customer_phone ?: $owner->phone, null, $owner->locale instanceof \BackedEnum ? $owner->locale->value : ($owner->locale ?: 'az')) : null;
        }
        $customer = $order->customer;

        return new Recipient($order->customer_phone, $customer?->email, $customer?->locale ?: ($order->locale ?: 'az'));
    }

    /** @return array<string, string|null> */
    private function values(Order $order, Recipient $recipient): array
    {
        return [
            'name' => $order->partner_id ? ($order->partner?->owner?->name ?? $order->customer_name) : $order->customer_name,
            'number' => (string) $order->number,
            'date' => $order->delivery_date?->format('d.m.Y'),
            'interval' => $order->slotFrom() ? $order->slotFrom().($order->slotTo() ? '–'.$order->slotTo() : '') : null,
            'total' => number_format($order->total / 100, 2, ',', ' ').' ₼',
            'address' => $order->fulfilment === Fulfilment::Delivery ? $order->address : null,
            // In the language the message is written in. A partner's order has no page on the site.
            'link' => $order->partner_id || ! $order->public_token ? null : $order->statusUrl(Locale::tryFrom($recipient->locale) ?? Locale::CONTENT_DEFAULT),
            'reason' => $order->cancel_reason,
        ];
    }
}

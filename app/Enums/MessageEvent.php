<?php

namespace App\Enums;

use App\Support\SiteSettings;

/**
 * What a message is about. Each event says which {variables} its templates may use and gives sample values for the
 * preview and a test send. Messages are tied to order statuses in a later step.
 */
enum MessageEvent: string
{
    case OrderPlaced = 'order_placed';
    case OrderConfirmed = 'order_confirmed';
    case OrderReady = 'order_ready';
    case OrderDelivered = 'order_delivered';
    case OrderCancelled = 'order_cancelled';

    /** What every order message can say. `link`: the customer's page of the order (what it is now). */
    private const ORDER = ['name', 'number', 'date', 'interval', 'total', 'address', 'link', 'shop_name', 'shop_phone'];

    /** @return list<string> */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }

    /** @return list<string> */
    public function variables(): array
    {
        return match ($this) {
            self::OrderCancelled => [...self::ORDER, 'reason'],
            default => self::ORDER,
        };
    }

    /** @return array<string, string> */
    public function sample(string $locale): array
    {
        $ru = $locale === 'ru';
        $all = [
            'name' => $ru ? 'Айсель' : 'Aysel',
            'number' => '1024',
            'date' => '08.03.2027',
            'interval' => '14:00–16:00',
            'total' => '115,00 ₼',
            'address' => $ru ? 'ул. Низами 10, кв. 5' : 'Nizami küç. 10, mən. 5',
            'link' => rtrim((string) config('app.storefront_url'), '/').'/'.($ru ? 'ru' : 'az').'/o/K7fQ2mXa9p',
            'shop_name' => app(SiteSettings::class)->shopName(),
            'shop_phone' => '+994 (50) 123-45-67',
            'reason' => $ru ? 'нет нужных цветов' : 'lazım olan güllər yoxdur',
        ];

        return array_intersect_key($all, array_flip($this->variables()));
    }
}

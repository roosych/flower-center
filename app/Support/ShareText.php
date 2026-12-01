<?php

namespace App\Support;

use App\Enums\Locale;

/**
 * Descriptions for pages the owner has not described (search results and shared links show them): what it is, the
 * price, delivery in Baku and the shop's name, in the page's language.
 */
class ShareText
{
    /** 8900 → "89 ₼", 4990 → "49,90 ₼". */
    public static function manat(int $qepik): string
    {
        return ($qepik % 100 === 0 ? number_format($qepik / 100, 0, ',', ' ') : number_format($qepik / 100, 2, ',', ' ')).' ₼';
    }

    /**
     * A product: its own description after the price, else a sentence about it. `$from`: the price is the least
     * one can pay (a flower by the stem: the price of the default choice).
     */
    public static function product(Locale $locale, string $name, int $price, bool $from, ?string $description, string $shop): string
    {
        $price = self::manat($price);
        if ($description !== null) {
            $lead = $locale === Locale::Ru ? ($from ? "от {$price}" : $price) : ($from ? "{$price}-dan" : $price);

            return mb_strimwidth($lead.' · '.preg_replace('/\s+/u', ' ', trim($description)), 0, 160, '…');
        }

        return $locale === Locale::Ru
            ? "{$name} — ".($from ? "от {$price}" : $price).". Закажите с доставкой по Баку в {$shop}: свежие цветы, доставка к нужному времени."
            : "{$name} — ".($from ? "başlanğıc qiymət {$price}" : $price).". Bakı üzrə çatdırılma ilə sifariş edin — {$shop}: təzə güllər, seçdiyiniz vaxta çatdırılma.";
    }

    /** The home page, when the owner has not described it in this language. */
    public static function home(Locale $locale, string $shop): string
    {
        return $locale === Locale::Ru
            ? "Доставка цветов по Баку — {$shop}: свежие букеты, розы, цветы в коробке. Закажите онлайн, доставим к нужному времени."
            : "Bakı üzrə gül çatdırılması — {$shop}: təzə buketlər, qızılgüllər, qutuda güllər. Onlayn sifariş edin, seçdiyiniz vaxta çatdıraq.";
    }

    /** A category or a collection. */
    public static function page(Locale $locale, string $name, string $shop): string
    {
        return $locale === Locale::Ru
            ? "{$name} — купить с доставкой по Баку в {$shop}. Свежие цветы, доставка к нужному времени."
            : "{$name} — Bakı üzrə çatdırılma ilə sifariş edin — {$shop}. Təzə güllər, seçdiyiniz vaxta çatdırılma.";
    }
}

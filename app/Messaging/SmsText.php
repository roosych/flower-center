<?php

namespace App\Messaging;

/**
 * What an SMS really carries. Any letter outside the GSM alphabet (Cyrillic, ə ş ğ ı, emoji) makes the whole message
 * Unicode: 70 characters a part instead of 160. So the text goes out in Latin letters: Russian by transliteration
 * ("Заказ" → "Zakaz"), Azerbaijani letters by their nearest ("Çiçək" → "Cicek"), "₼" as "AZN"; what is left
 * outside the alphabet (emoji) is dropped.
 */
class SmsText
{
    private const GSM = "@£\$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";

    /** Count as two characters. */
    private const GSM_EXTENDED = '^{}\\[~]|€';

    private const MAP = [
        // Russian.
        'а' => 'a', 'б' => 'b', 'в' => 'v', 'г' => 'g', 'д' => 'd', 'е' => 'e', 'ё' => 'yo', 'ж' => 'zh', 'з' => 'z', 'и' => 'i',
        'й' => 'y', 'к' => 'k', 'л' => 'l', 'м' => 'm', 'н' => 'n', 'о' => 'o', 'п' => 'p', 'р' => 'r', 'с' => 's', 'т' => 't',
        'у' => 'u', 'ф' => 'f', 'х' => 'kh', 'ц' => 'ts', 'ч' => 'ch', 'ш' => 'sh', 'щ' => 'sch', 'ъ' => '', 'ы' => 'y', 'ь' => '',
        'э' => 'e', 'ю' => 'yu', 'я' => 'ya',
        'А' => 'A', 'Б' => 'B', 'В' => 'V', 'Г' => 'G', 'Д' => 'D', 'Е' => 'E', 'Ё' => 'Yo', 'Ж' => 'Zh', 'З' => 'Z', 'И' => 'I',
        'Й' => 'Y', 'К' => 'K', 'Л' => 'L', 'М' => 'M', 'Н' => 'N', 'О' => 'O', 'П' => 'P', 'Р' => 'R', 'С' => 'S', 'Т' => 'T',
        'У' => 'U', 'Ф' => 'F', 'Х' => 'Kh', 'Ц' => 'Ts', 'Ч' => 'Ch', 'Ш' => 'Sh', 'Щ' => 'Sch', 'Ъ' => '', 'Ы' => 'Y', 'Ь' => '',
        'Э' => 'E', 'Ю' => 'Yu', 'Я' => 'Ya',
        // Azerbaijani (ö ü are in the alphabet, but phones show them unevenly).
        'ə' => 'e', 'Ə' => 'E', 'ı' => 'i', 'İ' => 'I', 'ş' => 's', 'Ş' => 'S', 'ç' => 'c', 'Ç' => 'C', 'ğ' => 'g', 'Ğ' => 'G',
        'ö' => 'o', 'Ö' => 'O', 'ü' => 'u', 'Ü' => 'U',
        // Typography.
        '₼' => 'AZN', '«' => '"', '»' => '"', '„' => '"', '“' => '"', '”' => '"', '‘' => "'", '’' => "'", '—' => '-', '–' => '-',
        '…' => '...', '№' => 'N', "\u{00A0}" => ' ',
    ];

    /** The text as it will be sent. */
    public static function latin(string $text): string
    {
        $out = '';
        foreach (mb_str_split(strtr($text, self::MAP)) as $char) {
            if (mb_strpos(self::GSM, $char) !== false || mb_strpos(self::GSM_EXTENDED, $char) !== false) {
                $out .= $char;
            }
        }

        // Dropped emoji leave double spaces and empty line ends behind.
        return trim(preg_replace(['/[ \t]{2,}/', '/[ \t]+\n/'], [' ', "\n"], $out));
    }

    /** @return array{length: int, parts: int} characters (extended ones count twice) and SMS parts */
    public static function measure(string $latin): array
    {
        $length = 0;
        foreach (mb_str_split($latin) as $char) {
            $length += mb_strpos(self::GSM_EXTENDED, $char) !== false ? 2 : 1;
        }

        return ['length' => $length, 'parts' => $length === 0 ? 0 : ($length <= 160 ? 1 : (int) ceil($length / 153))];
    }
}

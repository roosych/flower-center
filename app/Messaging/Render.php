<?php

namespace App\Messaging;

use App\Enums\MessageChannel;

/** Fills a template's {variables}; how a channel shapes the result (an SMS in Latin letters) is here too. */
final class Render
{
    /**
     * A line whose {variable} comes out empty is left out ("Адрес: {address}" on pickup) — unless the text is that one
     * line (an SMS): then only the value is missing and the punctuation around it is tidied. Unknown {words} stay.
     *
     * @param  array<string, string|null>  $values
     */
    public static function text(string $template, array $values): string
    {
        $source = preg_split('/\r\n|\n/', $template);
        $several = count(array_filter($source, fn (string $l) => trim($l) !== '')) > 1;
        $lines = [];
        foreach ($source as $line) {
            $empty = false;
            $line = preg_replace_callback('/\{([a-z_]+)\}/', function ($m) use ($values, &$empty) {
                if (! array_key_exists($m[1], $values)) {
                    return $m[0];
                }
                $value = trim((string) $values[$m[1]]);
                $empty = $empty || $value === '';

                // Marked, so a label before it ("Тел: ") goes too.
                return $value === '' ? "\0" : $value;
            }, $line);
            if ($empty && $several) {
                continue;
            }
            $lines[] = $empty ? self::tidy($line) : $line;
        }

        return trim(preg_replace("/\n{3,}/", "\n\n", implode("\n", $lines)));
    }

    /** "02.12.2026, . Сумма" → "02.12.2026. Сумма"; "Тел: " with no phone is dropped. */
    private static function tidy(string $line): string
    {
        $line = preg_replace('/[\p{L}\p{M}][\p{L}\p{M} ]*:\s*\x00/u', '', $line);
        $line = str_replace("\0", '', $line);
        $line = preg_replace('/[ \t]{2,}/', ' ', $line);
        $line = preg_replace('/\s+([,.;:!?])/u', '$1', $line);
        $line = preg_replace('/[,;:]+([.,;:!?])/u', '$1', $line);

        return trim(preg_replace('/^[,.;:]\s*/', '', $line));
    }

    /** The body as the channel sends it. */
    public static function body(MessageChannel $channel, string $template, array $values): string
    {
        $text = self::text($template, $values);

        return $channel === MessageChannel::Sms ? SmsText::latin($text) : $text;
    }
}

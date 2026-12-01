<?php

namespace App\Support;

/** Colours the owner picks (#RRGGBB) and what goes with them. */
class Colors
{
    /**
     * Black or white text for this background: white while it keeps 3:1 contrast (WCAG, enough for the bold
     * text of a bar), as designers keep white on saturated colours; black on light ones. Raspberry and green
     * get white, gold and pale pink black. The panel's preview uses the same rule (web/src/lib/colors.ts).
     */
    public static function textOn(string $hex): string
    {
        [$r, $g, $b] = array_map(function (string $pair) {
            $c = hexdec($pair) / 255;

            return $c <= 0.03928 ? $c / 12.92 : (($c + 0.055) / 1.055) ** 2.4;
        }, str_split(ltrim($hex, '#'), 2));
        $luminance = 0.2126 * $r + 0.7152 * $g + 0.0722 * $b;

        return 1.05 / ($luminance + 0.05) >= 3 ? '#FFFFFF' : '#1F1F1F';
    }
}

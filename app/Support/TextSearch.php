<?php

namespace App\Support;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Arr;

/**
 * Search by words in the shop's languages, forgiving how people type on a phone: no case, and Azerbaijani letters
 * the same as their plain look (ə e, ı i, ş s, ç c, ğ g, ö o, ü u — "qizilgul" finds "Qızılgül"), ё the same as е.
 * The text and the query are folded alike: in PHP here and in SQL by {@see self::column()}.
 */
final class TextSearch
{
    private const FROM = 'əışçğöüё';

    private const TO = 'eiscgoue';

    /** Endings cut off a word so its other forms match ("красная" finds "Красный", "розы" "Роза"), longest first. */
    private const ENDINGS = [
        'ыми', 'ими', 'ями', 'ами', 'ого', 'его', 'ому', 'ему', 'ая', 'яя', 'ый', 'ий', 'ой', 'ое', 'ее', 'ые', 'ие', 'ых', 'их', 'ую', 'юю', 'ом', 'ем', 'ов', 'ев', 'ах', 'ях', 'ам', 'ям', 'ей',
        'а', 'я', 'ы', 'и', 'у', 'ю', 'о', 'е', 'ь',
        // Azerbaijani plural (folded: lər → ler).
        'ler', 'lar',
    ];

    /** The words of a query, folded and without endings; at most five, the rest ignored. */
    public static function words(string $query): array
    {
        return array_column(self::terms($query), 'word');
    }

    /**
     * The words of a query, each with whether it was typed whole: a word that lost an ending ("розы" → "роз") is
     * looked for only in its own forms (роза, розы, розами — not "розовые"); one without (still being typed: "роз",
     * "qızılg") is looked for as the start of a word.
     *
     * @return list<array{word: string, whole: bool}>
     */
    public static function terms(string $query): array
    {
        $folded = strtr(mb_strtolower(trim($query)), [...array_combine(mb_str_split(self::FROM), mb_str_split(self::TO)), "\u{0307}" => '']);

        $words = array_filter(preg_split('/[\s,.;:!?«»"()]+/u', $folded) ?: [], fn (string $w) => $w !== '');

        return array_slice(array_values(array_map(function (string $word) {
            $stem = self::stem($word);

            return ['word' => $stem, 'whole' => $stem !== $word];
        }, $words)), 0, 5);
    }

    /** The word without its ending, if at least three letters are left. */
    private static function stem(string $word): string
    {
        foreach (self::ENDINGS as $ending) {
            if (str_ends_with($word, $ending) && mb_strlen($word) - mb_strlen($ending) >= 3) {
                return mb_substr($word, 0, -mb_strlen($ending));
            }
        }

        return $word;
    }

    /** A column (or a JSON path such as name->>'az') folded in SQL the same way; the dot over a lowercased İ is dropped. */
    public static function column(string $sql): string
    {
        return "translate(lower({$sql}), '".self::FROM."\u{0307}', '".self::TO."')";
    }

    /**
     * What was typed into a search box, as one string: a query parameter may come as a list (`?q[]=`) or anything else,
     * and a comma in it is text, not a list of values.
     */
    public static function typed(mixed $value): string
    {
        if (is_array($value)) {
            $value = implode(',', array_filter(Arr::flatten($value), 'is_scalar'));
        }

        return is_scalar($value) ? trim((string) $value) : '';
    }

    /** A word as a LIKE pattern: anywhere in the text, % and _ taken literally. */
    public static function like(string $word): string
    {
        return '%'.addcslashes($word, '%_\\').'%';
    }

    /**
     * The condition a word puts on a folded column, as [SQL operator, value]. A whole word — the stem with one of its
     * endings and then the end of a word (PostgreSQL's \M): "розы" finds "роза", "из роз", but not "розовые"; it may
     * end a longer word, so "güllər" still finds "qızılgül". One being typed — anywhere, as it is so far.
     *
     * @param  array{word: string, whole: bool}  $term
     * @return array{0: string, 1: string}
     */
    public static function match(array $term): array
    {
        if (! $term['whole']) {
            return ['like', self::like($term['word'])];
        }
        $endings = implode('|', array_map(fn (string $e) => preg_quote($e), self::ENDINGS));

        return ['~', preg_quote($term['word']).'('.$endings.')?\\M'];
    }

    /**
     * Each word must be found in one of the columns (or in a related model's, through `$also`).
     *
     * @param  list<string>  $columns  SQL expressions of the model's own table
     * @param  null|callable(Builder, string, string): void  $also  adds an or-condition: `column {operator} ?` with the value
     */
    public static function apply(Builder $query, string $text, array $columns, ?callable $also = null): Builder
    {
        foreach (self::terms($text) as $term) {
            [$operator, $value] = self::match($term);
            $query->where(function (Builder $q) use ($columns, $operator, $value, $also) {
                foreach ($columns as $column) {
                    $q->orWhereRaw(self::column($column)." {$operator} ?", [$value]);
                }
                if ($also) {
                    $also($q, $operator, $value);
                }
            });
        }

        return $query;
    }
}

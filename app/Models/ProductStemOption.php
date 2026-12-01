<?php

namespace App\Models;

use App\Enums\Locale;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/**
 * A stem height of a flower sold by the stem, in centimetres (shown "50 sm / 50 см"): its price per stem in qəpik, the
 * stock item it is taken from (null: not counted) and whether it is sold now.
 */
#[Fillable(['height', 'stem_price', 'stock_item_id', 'is_default', 'is_active', 'position'])]
class ProductStemOption extends Model
{
    /** How centimetres are written in each language. */
    public const UNIT = ['az' => 'sm', 'ru' => 'см'];

    public $timestamps = false;

    protected function casts(): array
    {
        return ['height' => 'integer', 'stem_price' => 'integer', 'stock_item_id' => 'integer', 'is_default' => 'boolean', 'is_active' => 'boolean', 'position' => 'integer'];
    }

    /** The label in every language: {"az": "50 sm", "ru": "50 см"}. */
    public function names(): array
    {
        return collect(Locale::values())->mapWithKeys(fn (string $l) => [$l => $this->nameIn($l)])->all();
    }

    public function nameIn(string $locale): string
    {
        return $this->height.' '.(self::UNIT[$locale] ?? self::UNIT['az']);
    }
}

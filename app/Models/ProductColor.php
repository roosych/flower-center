<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A colour a product comes in: one of the shop's colours (name and swatch come from there). A flower sold by the stem
 * has one, a bouquet any. Loaded with its `flowerColor` (see Product::colors()).
 */
#[Fillable(['flower_color_id', 'is_active', 'position'])]
class ProductColor extends Model
{
    public $timestamps = false;

    protected function casts(): array
    {
        return ['flower_color_id' => 'integer', 'is_active' => 'boolean', 'position' => 'integer'];
    }

    public function flowerColor(): BelongsTo
    {
        return $this->belongsTo(FlowerColor::class);
    }

    /** {"az": "Qırmızı", "ru": "Красный"} */
    public function names(): array
    {
        return $this->flowerColor->getTranslations('name');
    }

    /** In this language, falling back to Azerbaijani. */
    public function nameIn(string $locale): string
    {
        return (string) $this->flowerColor->getTranslation('name', $locale);
    }

    /** The swatch ("#C8102E"); null for a mix. */
    public function hex(): ?string
    {
        return $this->flowerColor->hex;
    }
}

<?php

namespace App\Models;

use App\Enums\DiscountSource;
use App\Enums\ProductType;
use App\Support\Translations;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Spatie\Translatable\HasTranslations;

/**
 * A line of an order, copied as it was ordered: the name, the constructor's choice and its labels
 * (`details`: stems, height, colour, wrapping), the price before and after the sale, the photo.
 */
class OrderItem extends Model
{
    use HasTranslations;

    public $timestamps = false;

    protected $guarded = ['id'];

    public array $translatable = ['name'];

    protected function casts(): array
    {
        return [
            'type' => ProductType::class,
            'choice' => 'array',
            'details' => 'array',
            'quantity' => 'integer',
            'base_price' => 'integer',
            'sale_percent' => 'integer',
            'discount_source' => DiscountSource::class,
            'unit_price' => 'integer',
            'total' => 'integer',
            'position' => 'integer',
        ];
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class)->withTrashed();
    }

    /** "25 pcs · 60 cm · Red · Kraft" — the constructor's (or the mixed bouquet's) choice in the given language. */
    public function describe(string $locale): ?string
    {
        $d = $this->details;
        if (! $d) {
            return null;
        }
        // The mixed bouquet: "Red rose 60 cm × 7, White chrysanthemum × 4 · Kraft".
        if (isset($d['flowers'])) {
            $flowers = collect($d['flowers'])->map(fn (array $f) => trim(Translations::pick($f['name'] ?? null, $locale).' '.Translations::pick($f['stem_option'] ?? null, $locale)).' × '.$f['stems'])->implode(', ');

            return implode(' · ', array_filter([$flowers, Translations::pick($d['packaging'] ?? null, $locale)]));
        }
        $parts = array_filter([
            isset($d['stems']) ? __('invoice.stems', ['count' => $d['stems']], $locale) : null,
            Translations::pick($d['stem_option'] ?? null, $locale),
            Translations::pick($d['color']['name'] ?? null, $locale),
            Translations::pick($d['packaging'] ?? null, $locale),
        ]);

        return $parts ? implode(' · ', $parts) : null;
    }
}

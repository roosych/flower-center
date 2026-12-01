<?php

namespace App\Models;

use App\Enums\AttributeType;
use App\Support\CatalogCache;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Translatable\HasTranslations;

/**
 * A product characteristic the owner defines: "Üslub / Стиль" with its values, "Hündürlük / Высота" in cm.
 * Filterable ones become storefront filters (`?uslub=klassik,rustik`), visible ones are listed on the product page.
 */
#[Fillable(['name', 'code', 'type', 'unit', 'is_filterable', 'is_visible', 'position'])]
class Attribute extends Model
{
    /**
     * Height and diameter of a bouquet, by code: on the product page they are one line, "Ölçü / Размер: 45 × 40 sm".
     * Renaming one of these codes splits the line back into two.
     */
    public const SIZE = ['hundurluk', 'diametr'];

    use HasTranslations, LogsActivity;

    public array $translatable = ['name', 'unit'];

    protected function casts(): array
    {
        return ['type' => AttributeType::class, 'is_filterable' => 'boolean', 'is_visible' => 'boolean', 'position' => 'integer'];
    }

    protected static function booted(): void
    {
        static::creating(function (self $attribute) {
            if (! $attribute->position) {
                $attribute->position = (int) static::query()->max('position') + 1;
            }
        });
        static::saved(fn () => CatalogCache::forget());
        static::deleted(fn () => CatalogCache::forget());
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logOnly(['name', 'code', 'type', 'unit', 'is_filterable', 'is_visible'])
            ->logOnlyDirty()
            ->dontLogEmptyChanges();
    }

    public function values(): HasMany
    {
        return $this->hasMany(AttributeValue::class)->orderBy('position')->orderBy('id');
    }
}

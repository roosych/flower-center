<?php

namespace App\Models;

use App\Support\CatalogCache;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Translatable\HasTranslations;

/**
 * A colour of flowers from the shop's list ("Qırmızı / Красный", swatch), chosen by constructors instead of a name
 * typed on each product. `hex` null: a mix (drawn as several colours). One in use is hidden, not removed.
 */
#[Fillable(['code', 'name', 'hex', 'is_active', 'position'])]
class FlowerColor extends Model
{
    use HasTranslations, LogsActivity;

    public array $translatable = ['name'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean', 'position' => 'integer'];
    }

    protected static function booted(): void
    {
        static::creating(function (self $color) {
            $color->position = $color->position ?: (int) static::query()->max('position') + 1;
        });
        static::saved(fn () => CatalogCache::forget());
        static::deleted(fn () => CatalogCache::forget());
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logOnly(['code', 'name', 'hex', 'is_active'])->logOnlyDirty()->dontLogEmptyChanges();
    }

    /** The constructors' colours that are this one. */
    public function productColors(): HasMany
    {
        return $this->hasMany(ProductColor::class);
    }

    /** The id of a colour by its code ("qirmizi"). */
    public static function idOf(string $code): int
    {
        return (int) static::query()->where('code', $code)->value('id');
    }
}

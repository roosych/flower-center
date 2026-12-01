<?php

namespace App\Models;

use App\Support\CatalogCache;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Image\Enums\Fit;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\Translatable\HasTranslations;

/** A wrapping a customer may choose for a constructor bouquet ("Lent / Лента" free, "Koreya kağızı / Корейка" +12 ₼). */
#[Fillable(['name', 'price', 'stock_item_id', 'is_active', 'position'])]
class Packaging extends Model implements HasMedia
{
    use HasTranslations, InteractsWithMedia, LogsActivity;

    public array $translatable = ['name'];

    protected function casts(): array
    {
        return ['price' => 'integer', 'stock_item_id' => 'integer', 'is_active' => 'boolean', 'position' => 'integer'];
    }

    protected static function booted(): void
    {
        static::creating(function (self $packaging) {
            $packaging->position = $packaging->position ?: (int) static::query()->max('position') + 1;
        });
        static::saved(fn () => CatalogCache::forget());
        static::deleted(fn () => CatalogCache::forget());
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logOnly(['name', 'price', 'stock_item_id', 'is_active'])->logOnlyDirty()->dontLogEmptyChanges();
    }

    public function products(): BelongsToMany
    {
        return $this->belongsToMany(Product::class);
    }

    public function registerMediaCollections(): void
    {
        $this->addMediaCollection('image')
            ->singleFile()
            ->acceptsMimeTypes(['image/jpeg', 'image/png', 'image/webp'])
            ->registerMediaConversions(function (?Media $media = null) {
                $this->addMediaConversion('thumb')->fit(Fit::Crop, 240, 240)->format('webp')->nonQueued();
            });
    }
}

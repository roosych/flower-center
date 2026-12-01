<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Image\Enums\Fit;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\Translatable\HasTranslations;

/**
 * A story on the storefront's home page: a tile (its title over its own picture, else the first slide's photo) that
 * opens its slides.
 * Shown while switched on, within its days (the shop's days) and with at least one slide.
 */
#[Fillable(['title', 'is_active', 'starts_on', 'ends_on', 'position'])]
class Story extends Model implements HasMedia
{
    use HasTranslations, InteractsWithMedia, LogsActivity;

    public array $translatable = ['title'];

    /** A new story is on by default (as the column): its slides show on the site as soon as they are added. */
    protected $attributes = ['is_active' => true];

    protected function casts(): array
    {
        return ['is_active' => 'boolean', 'starts_on' => 'date', 'ends_on' => 'date', 'position' => 'integer'];
    }

    protected static function booted(): void
    {
        static::creating(function (self $story) {
            $story->position = $story->position ?: (int) static::query()->max('position') + 1;
        });
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logOnly(['title', 'is_active', 'starts_on', 'ends_on'])->logOnlyDirty()->dontLogEmptyChanges();
    }

    /** The tile's own picture (any photo, cut to fill the tile). */
    public function registerMediaCollections(): void
    {
        $this->addMediaCollection('cover')
            ->singleFile()
            ->acceptsMimeTypes(['image/jpeg', 'image/png', 'image/webp'])
            ->registerMediaConversions(function (?Media $media = null) {
                $this->addMediaConversion('tile')->fit(Fit::Crop, 320, 400)->format('webp')->nonQueued();
            });
    }

    /** The tile's picture: its own, else the first slide's photo (slides loaded with their media). */
    public function coverUrl(): ?string
    {
        return $this->getFirstMediaUrl('cover', 'tile') ?: ($this->slides->first()?->getFirstMediaUrl('photo', 'tile') ?: null);
    }

    public function slides(): HasMany
    {
        return $this->hasMany(StorySlide::class)->orderBy('position');
    }

    /** On the site today: switched on, within its days, with slides. */
    public function scopeShown(Builder $query): void
    {
        $today = now(config('app.shop_timezone'))->toDateString();
        $query->where('is_active', true)
            ->where(fn (Builder $q) => $q->whereNull('starts_on')->orWhereDate('starts_on', '<=', $today))
            ->where(fn (Builder $q) => $q->whereNull('ends_on')->orWhereDate('ends_on', '>=', $today))
            ->whereHas('slides');
    }
}

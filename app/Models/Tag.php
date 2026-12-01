<?php

namespace App\Models;

use App\Enums\TagType;
use App\Models\Concerns\HasSeo;
use App\Models\Concerns\HasSlugHistory;
use App\Models\Concerns\IsShowcase;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;
use Spatie\Sluggable\HasTranslatableSlug;
use Spatie\Translatable\HasTranslations;

/**
 * A collection of products across categories: an occasion ("Ad günü" → /az/occasion/ad-gunu) or
 * a recipient ("Для мамы" → /ru/for/dlya-mamy). A product will have any number of them.
 */
#[Fillable(['type', 'name', 'slug', 'description', 'seo_text', 'icon', 'position', 'is_active', 'show_on_home'])]
class Tag extends Model implements HasMedia
{
    use HasSeo, HasSlugHistory, HasTranslatableSlug, HasTranslations, InteractsWithMedia, IsShowcase, LogsActivity {
        IsShowcase::registerMediaCollections insteadof InteractsWithMedia;
    }

    public array $translatable = ['name', 'slug', 'description', 'seo_text'];

    protected function casts(): array
    {
        return ['type' => TagType::class, 'is_active' => 'boolean', 'show_on_home' => 'boolean', 'position' => 'integer'];
    }

    protected static function booted(): void
    {
        static::creating(function (self $tag) {
            if (! $tag->position) {
                $tag->position = (int) static::query()->where('type', $tag->type)->max('position') + 1;
            }
        });
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logOnly(['name', 'slug', 'description', 'seo_text', 'icon', 'is_active', 'show_on_home'])
            ->logOnlyDirty()
            ->dontLogEmptyChanges();
    }

    public function scopeVisible(Builder $query): void
    {
        $query->where('is_active', true);
    }

    public function isVisible(): bool
    {
        return $this->is_active;
    }

    public function storefrontSection(): string
    {
        return $this->type->section();
    }
}

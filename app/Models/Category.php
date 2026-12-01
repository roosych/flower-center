<?php

namespace App\Models;

use App\Models\Concerns\HasSeo;
use App\Models\Concerns\HasSlugHistory;
use App\Models\Concerns\IsShowcase;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;
use Spatie\Sluggable\HasTranslatableSlug;
use Spatie\Translatable\HasTranslations;

/**
 * A catalog section, two levels deep: "Букеты" → "Букеты из роз". Its address is a slug per language
 * (/az/catalog/guller, /ru/catalog/rozy) that stays the same when the name changes, unless it is edited;
 * an old slug keeps leading here with a 301.
 *
 * Pictures: `image` is the square photo of the home page and menu tiles, `banner` the wide picture at the top
 * of the category page; `icon` is a line icon (App\Enums\CategoryIcon) for compact places.
 */
#[Fillable(['parent_id', 'name', 'slug', 'description', 'seo_text', 'icon', 'position', 'is_active', 'show_on_home'])]
class Category extends Model implements HasMedia
{
    use HasSeo, HasSlugHistory, HasTranslatableSlug, HasTranslations, InteractsWithMedia, IsShowcase, LogsActivity {
        IsShowcase::registerMediaCollections insteadof InteractsWithMedia;
    }

    public array $translatable = ['name', 'slug', 'description', 'seo_text'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean', 'show_on_home' => 'boolean', 'position' => 'integer'];
    }

    protected static function booted(): void
    {
        // A new category, or one moved to another level, goes last there.
        static::saving(function (self $category) {
            if (($category->exists ? $category->isDirty('parent_id') : ! $category->position)) {
                $category->position = (int) static::query()->where('parent_id', $category->parent_id)->max('position') + 1;
            }
        });
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logOnly(['name', 'slug', 'description', 'seo_text', 'icon', 'parent_id', 'is_active', 'show_on_home'])
            ->logOnlyDirty()
            ->dontLogEmptyChanges();
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(self::class, 'parent_id')->orderBy('position')->orderBy('id');
    }

    /** Shown on the storefront: on itself and, for a subcategory, its parent too. */
    public function scopeVisible(Builder $query): void
    {
        $query->where('is_active', true)
            ->where(fn (Builder $q) => $q->whereNull('parent_id')->orWhereHas('parent', fn (Builder $p) => $p->where('is_active', true)));
    }

    public function isVisible(): bool
    {
        return $this->is_active && ($this->parent_id === null || $this->parent?->is_active);
    }

    public function storefrontSection(): string
    {
        return 'catalog';
    }
}

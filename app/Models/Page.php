<?php

namespace App\Models;

use App\Models\Concerns\HasSeo;
use App\Models\Concerns\HasSlugHistory;
use App\Models\Concerns\HasStorefrontPage;
use App\Support\Sitemap\SitemapBuilder;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Sluggable\HasTranslatableSlug;
use Spatie\Translatable\HasTranslations;

/**
 * A text page of the site ("Delivery and payment", "About us", the privacy policy…): a title and a Markdown text per
 * language, at /{locale}/info/{slug}, linked in the footer in its order while switched on. `show_delivery` puts the
 * delivery zones and the payment methods, as they are today, under the text: the owner does not copy prices by hand.
 */
#[Fillable(['name', 'slug', 'body', 'show_delivery', 'is_active', 'position'])]
class Page extends Model
{
    use HasSeo, HasSlugHistory, HasStorefrontPage, HasTranslatableSlug, HasTranslations, LogsActivity;

    public const SECTION = 'info';

    /** The footer's links, per language. */
    public const FOOTER_CACHE = 'store.pages';

    public array $translatable = ['name', 'slug', 'body'];

    protected function casts(): array
    {
        return ['show_delivery' => 'boolean', 'is_active' => 'boolean', 'position' => 'integer'];
    }

    protected static function booted(): void
    {
        static::creating(function (self $page) {
            $page->position = $page->position ?: (int) static::query()->max('position') + 1;
        });
        $forget = function () {
            Cache::forget(self::FOOTER_CACHE);
            SitemapBuilder::forget();
        };
        static::saved($forget);
        static::deleted($forget);
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logOnly(['name', 'slug', 'body', 'show_delivery', 'is_active'])->logOnlyDirty()->dontLogEmptyChanges();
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
        return self::SECTION;
    }

    /** The text without Markdown, for a search description: "## Доставка\n\nДоставляем…" → "Доставка Доставляем…". */
    public static function plain(?string $markdown): string
    {
        $text = preg_replace(
            ['/\[([^\]]*)\]\([^)]*\)/u', '/^\s{0,3}(#{1,6}|[-*+]|\d+\.|>)\s+/mu', '/[*_`~]+/u', '/\s+/u'],
            ['$1', '', '', ' '],
            (string) $markdown,
        );

        return trim((string) $text);
    }
}

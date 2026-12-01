<?php

namespace App\Models;

use App\Enums\ProductAudience;
use App\Enums\ProductType;
use App\Models\Concerns\HasSeo;
use App\Models\Concerns\HasSlugHistory;
use App\Models\Concerns\HasStorefrontPage;
use App\Support\CatalogCache;
use App\Support\Pricing;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Carbon;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Image\Enums\Fit;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\Sluggable\HasTranslatableSlug;
use Spatie\Translatable\HasTranslations;

/**
 * Something the shop sells: a ready bouquet, a constructor (one flower the customer puts together), the mixed
 * bouquet (put together from several constructors) or an add-on.
 * Prices are in qəpik. A sale is a percent, optionally for a period; `base_price` keeps the pre-sale price of the
 * default choice for sorting and filtering. Deleted products go to the trash: orders will keep pointing at them.
 */
#[Fillable([
    'type', 'category_id', 'name', 'slug', 'description', 'seo_text', 'sku', 'price',
    'sale_percent', 'sale_starts_on', 'sale_ends_on',
    'stems_min', 'stems_max', 'stems_step', 'stems_default', 'stems_presets', 'mix_kinds_max',
    'is_active', 'is_new', 'is_bestseller', 'position', 'audience', 'partner_min_qty', 'partner_qty_step',
])]
class Product extends Model implements HasMedia
{
    use HasSeo, HasSlugHistory, HasStorefrontPage, HasTranslatableSlug, HasTranslations, InteractsWithMedia, LogsActivity, SoftDeletes;

    public array $translatable = ['name', 'slug', 'description', 'seo_text'];

    protected $attributes = ['audience' => 'all'];

    protected function casts(): array
    {
        return [
            'type' => ProductType::class,
            'price' => 'integer',
            'base_price' => 'integer',
            'sale_percent' => 'integer',
            'sale_starts_on' => 'date:Y-m-d',
            'sale_ends_on' => 'date:Y-m-d',
            'stems_presets' => 'array',
            'mix_kinds_max' => 'integer',
            'is_active' => 'boolean',
            'audience' => ProductAudience::class,
            'partner_min_qty' => 'integer',
            'partner_qty_step' => 'integer',
            'is_new' => 'boolean',
            'is_bestseller' => 'boolean',
            'position' => 'integer',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (self $product) {
            $product->sku = trim((string) $product->sku) ?: static::nextSku($product->type);
            $product->position = $product->position ?: (int) static::query()->where('type', $product->type)->max('position') + 1;
        });
        static::saved(fn () => CatalogCache::forget());
        static::deleted(function (self $product) {
            CatalogCache::forget();
            $product->isConstructor() && static::refreshMixPrices();
        });
        static::restored(function (self $product) {
            CatalogCache::forget();
            $product->isConstructor() && static::refreshMixPrices();
        });
    }

    public function storefrontSection(): string
    {
        return 'product';
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logOnly(['name', 'slug', 'sku', 'category_id', 'price', 'sale_percent', 'sale_starts_on', 'sale_ends_on', 'is_active', 'audience', 'partner_min_qty', 'partner_qty_step', 'is_new', 'is_bestseller'])
            ->logOnlyDirty()
            ->dontLogEmptyChanges();
    }

    /** Photos in order; the first is the main one. Portrait 4:5, as bouquets are shot. */
    public function registerMediaCollections(): void
    {
        $this->addMediaCollection('photos')
            ->acceptsMimeTypes(['image/jpeg', 'image/png', 'image/webp'])
            ->registerMediaConversions(function (?Media $media = null) {
                $this->addMediaConversion('thumb')->fit(Fit::Crop, 200, 250)->format('webp')->nonQueued();
                $this->addMediaConversion('card')->fit(Fit::Crop, 640, 800)->format('webp')->nonQueued();
                $this->addMediaConversion('large')->fit(Fit::Crop, 1200, 1500)->format('webp')->nonQueued();
            });
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    /** Further categories besides the main one. */
    public function categories(): BelongsToMany
    {
        return $this->belongsToMany(Category::class);
    }

    public function tags(): BelongsToMany
    {
        return $this->belongsToMany(Tag::class);
    }

    public function attributeValues(): HasMany
    {
        return $this->hasMany(ProductAttribute::class);
    }

    public function stemOptions(): HasMany
    {
        return $this->hasMany(ProductStemOption::class)->orderBy('position');
    }

    public function colors(): HasMany
    {
        // Its name and swatch are the shop colour's: always needed with it.
        return $this->hasMany(ProductColor::class)->with('flowerColor')->orderBy('position');
    }

    /** What one piece takes from the stock (a constructor: its extras, beside the stems). */
    public function components(): HasMany
    {
        return $this->hasMany(ProductComponent::class)->orderBy('position');
    }

    public function packagings(): BelongsToMany
    {
        return $this->belongsToMany(Packaging::class)->withPivot(['is_default', 'position'])->orderByPivot('position');
    }

    /** The mixed bouquet: the categories whose flowers by the stem it is put together from (with their subcategories). */
    public function mixCategories(): BelongsToMany
    {
        return $this->belongsToMany(Category::class, 'product_mix_categories');
    }

    /**
     * The flowers by the stem the mixed bouquet offers: on the site, in one of its categories or their
     * subcategories (as the main category or a further one), in the catalogue's order.
     */
    public function mixFlowers(): Builder
    {
        return static::flowersIn($this->mixCategories()->pluck('categories.id')->all());
    }

    /** The flowers by the stem on the site in these categories or their subcategories (main or further category). */
    public static function flowersIn(array $roots): Builder
    {
        $categories = Category::query()->whereIn('id', $roots)->orWhereIn('parent_id', $roots)->pluck('id');

        return static::query()->visible()->where('type', ProductType::Constructor->value)
            ->where(fn (Builder $q) => $q->whereIn('category_id', $categories)
                ->orWhereHas('categories', fn (Builder $c) => $c->whereIn('categories.id', $categories)))
            ->orderBy('position');
    }

    /** On the site: active and not for partners only. */
    public function scopeVisible(Builder $query): void
    {
        $query->where('is_active', true)->where('audience', '!=', ProductAudience::Partners->value);
    }

    /** Offered to partners: active and not for the site only. */
    public function scopeForPartners(Builder $query): void
    {
        $query->where('is_active', true)->where('audience', '!=', ProductAudience::Retail->value);
    }

    public function isVisible(): bool
    {
        return $this->is_active && ! $this->trashed() && $this->audience->forRetail();
    }

    /**
     * The price a customer pays today for the default choice, as SQL: lists sort and filter by it.
     * Mirrors App\Support\Pricing (sale rounded to whole manats).
     */
    public static function effectivePriceSql(): string
    {
        // Today in the shop, not the database's UTC date (as saleIsOn()); a Y-m-d date, safe to put in the SQL.
        $today = "'".now(config('app.shop_timezone'))->toDateString()."'::date";

        return '(case when sale_percent is not null'
            ." and (sale_starts_on is null or sale_starts_on <= {$today})"
            ." and (sale_ends_on is null or sale_ends_on >= {$today})"
            .' then round(base_price * (100 - sale_percent) / 10000.0) * 100 else base_price end)';
    }

    public function isConstructor(): bool
    {
        return $this->type === ProductType::Constructor;
    }

    public function isMix(): bool
    {
        return $this->type === ProductType::Mix;
    }

    /**
     * Is the sale on today in the shop (or on `$day`, a day of the shop)? Compared as calendar dates: the shop's
     * midnight is 20:00 UTC the day before, so comparing moments would lose the sale's first day.
     */
    public function saleIsOn(?\DateTimeInterface $day = null): bool
    {
        $date = $day ? Carbon::instance($day)->toDateString() : now(config('app.shop_timezone'))->toDateString();

        return (bool) $this->sale_percent
            && ($this->sale_starts_on === null || $this->sale_starts_on->toDateString() <= $date)
            && ($this->sale_ends_on === null || $this->sale_ends_on->toDateString() >= $date);
    }

    /** The next free article of a type: BQ-0013 after BQ-0012. */
    public static function nextSku(ProductType $type): string
    {
        $prefix = $type->skuPrefix();
        $last = static::withTrashed()->where('sku', '~', '^'.$prefix.'-[0-9]+$')
            ->selectRaw('max(substring(sku from '.(strlen($prefix) + 2).')::int) as n')->value('n');
        $n = (int) $last;
        do {
            $sku = sprintf('%s-%04d', $prefix, ++$n);
        } while (static::withTrashed()->where('sku', $sku)->exists());

        return $sku;
    }

    /**
     * Recomputes `base_price` from the price or the default choice of a constructor (the mixed bouquet: its
     * cheapest). A flower by the stem changed may change what the mixed bouquet starts from.
     */
    public function refreshBasePrice(): void
    {
        $this->base_price = app(Pricing::class)->quote($this->loadMissing(Pricing::RELATIONS))['base'];
        $this->saveQuietly();
        if ($this->isConstructor()) {
            static::refreshMixPrices();
        }
    }

    public static function refreshMixPrices(): void
    {
        static::query()->where('type', ProductType::Mix->value)->get()->each->refreshBasePrice();
    }
}

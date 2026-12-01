<?php

namespace App\Http\Controllers\Api\V1\Store;

use App\Enums\AttributeType;
use App\Enums\Locale;
use App\Enums\ProductType;
use App\Http\Controllers\Api\V1\Store\Concerns\RedirectsOldSlugs;
use App\Http\Controllers\Controller;
use App\Models\Attribute;
use App\Models\Category;
use App\Models\FlowerColor;
use App\Models\Product;
use App\Models\ProductAttribute;
use App\Models\ProductColor;
use App\Models\ProductStemOption;
use App\Models\Tag;
use App\Support\Pricing;
use App\Support\ShareImage;
use App\Support\ShareText;
use App\Support\SiteSettings;
use App\Support\Storefront;
use App\Support\TextSearch;
use App\Support\Translations;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Validation\Rule;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

/**
 * Products on the storefront. Prices in qəpik; `price` is what the customer pays today, `old_price` the price
 * before a sale (null without one). A constructor's prices are for its default choice; its page has what
 * the customer can change, and the order recomputes the price from the choice (App\Support\Pricing).
 */
class ProductController extends Controller
{
    use RedirectsOldSlugs;

    public function __construct(private Pricing $pricing) {}

    /**
     * The catalog list. `?category=` / `?tag=` (slug in the asked language), `?sale=1`, `?price_min=&price_max=`
     * (qəpik, today's price), colours of the palette a product comes in: `?color=qirmizi,ag` (any of),
     * attribute filters by code: `?uslub=klassik` (any of), `?hundurluk=40-60` (range);
     * `?sort=popular|price|-price|new`, `?page=`, `?per_page=` (up to 60).
     * `meta.colors`: the palette colours the listed products (bouquets and constructors) come in (all other filters applied, not the colour
     * one), for the colour filter — a category of white and red chrysanthemums offers just these two.
     */
    public function index(Request $request): JsonResponse
    {
        $locale = Storefront::locale($request->query('locale'));
        $request->validate([
            'sort' => ['sometimes', Rule::in(['popular', 'price', '-price', 'new'])],
            'price_min' => ['sometimes', 'integer', 'min:0'],
            'price_max' => ['sometimes', 'integer', 'min:0'],
            'per_page' => ['sometimes', 'integer', 'between:1,60'],
            'q' => ['sometimes', 'nullable', 'string', 'max:100'],
            'category' => ['sometimes', 'nullable', 'string', 'max:200'],
            'tag' => ['sometimes', 'nullable', 'string', 'max:200'],
            'color' => ['sometimes', 'nullable', 'string', 'max:500'],
        ]);
        $price = Product::effectivePriceSql();

        $query = Product::query()->visible()->where('type', '!=', ProductType::Addon->value)->with('media');

        if ($slug = $request->query('category')) {
            $category = Category::query()->visible()->where("slug->{$locale->value}", $slug)->firstOrFail();
            $ids = [$category->id, ...$category->children()->pluck('id')];
            $query->where(fn (Builder $q) => $q->whereIn('category_id', $ids)->orWhereHas('categories', fn (Builder $c) => $c->whereIn('categories.id', $ids)));
        }
        if ($slug = $request->query('tag')) {
            $tag = Tag::query()->visible()->where("slug->{$locale->value}", $slug)->firstOrFail();
            $query->whereHas('tags', fn (Builder $t) => $t->whereKey($tag->id));
        }
        // Search: every word in the name (either language), the SKU or a palette colour (a flower by the stem
        // is named without its colour: "Роза" + red is shown as "Роза красная").
        if (filled($text = $request->query('q'))) {
            TextSearch::apply($query, (string) $text, ["name->>'az'", "name->>'ru'", 'sku'], fn (Builder $q, string $operator, string $value) => $q->orWhereHas(
                'colors',
                fn (Builder $c) => $c->whereHas('flowerColor', fn (Builder $f) => $f->whereRaw('('.TextSearch::column("flower_colors.name->>'az'")." {$operator} ? or ".TextSearch::column("flower_colors.name->>'ru'")." {$operator} ?)", [$value, $value])),
            ));
        }
        if ($request->boolean('sale')) {
            $query->whereRaw("{$price} < base_price");
        }
        if ($request->filled('price_min')) {
            $query->whereRaw("{$price} >= ?", [$request->integer('price_min')]);
        }
        if ($request->filled('price_max')) {
            $query->whereRaw("{$price} <= ?", [$request->integer('price_max')]);
        }
        $this->filterByAttributes($query, $request);
        $colors = $this->colorsIn(clone $query, $locale);
        if ($request->filled('color')) {
            $codes = explode(',', (string) $request->query('color'));
            $query->whereHas('colors', fn (Builder $c) => $c->where('is_active', true)->whereHas('flowerColor', fn (Builder $f) => $f->whereIn('code', $codes)));
        }

        match ($request->query('sort', 'popular')) {
            'price' => $query->orderByRaw("{$price} asc"),
            '-price' => $query->orderByRaw("{$price} desc"),
            'new' => $query->latest(),
            // Until orders count sales: bestsellers first, then the panel's order.
            default => $query->orderByDesc('is_bestseller')->orderBy('position'),
        };

        $page = $query->orderBy('id')->paginate($request->integer('per_page', 24))->withQueryString();

        return response()->json([
            'data' => collect($page->items())->map(fn (Product $p) => $this->card($p, $locale)),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total(), 'colors' => $colors],
        ]);
    }

    /** The palette colours on sale among these products, in the palette's order. */
    private function colorsIn(Builder $products, Locale $locale): array
    {
        $ids = $products->reorder()->select('products.id');

        return FlowerColor::query()
            ->whereHas('productColors', fn (Builder $c) => $c->where('is_active', true)->whereIn('product_id', $ids))
            ->orderBy('position')->orderBy('id')->get()
            ->map(fn (FlowerColor $c) => ['code' => $c->code, 'name' => $c->getTranslation('name', $locale->value), 'hex' => $c->hex])
            ->all();
    }

    /** A product page: photos, texts, characteristics, the constructor's choices, SEO and structured data. */
    public function show(Request $request, string $slug): JsonResponse
    {
        $locale = Storefront::locale($request->query('locale'));
        // An add-on opens too (a window over "Anything else?"), but its page is not for search engines: noindex.
        $product = Product::query()->where("slug->{$locale->value}", $slug)
            ->with(['media', 'seo', 'category.parent', 'categories' => fn ($q) => $q->visible(), 'tags' => fn ($q) => $q->visible(), 'attributeValues.attribute', 'attributeValues.value', 'stemOptions', 'colors', 'packagings' => fn ($q) => $q->where('is_active', true)->with('media')])
            ->first();
        if ($product === null) {
            return $this->redirectFor(Product::class, $slug, $locale);
        }
        abort_unless($product->isVisible(), 404);

        $l = $locale->value;
        $name = $product->getTranslation('name', $l);
        $heights = $product->stemOptions->where('is_active', true);
        $colors = $product->colors->where('is_active', true);
        $description = $product->getTranslation('description', $l) ?: null;
        $photos = $product->getMedia('photos');
        $card = $this->card($product, $locale);

        $crumbs = collect([['name' => $locale === Locale::Ru ? 'Главная' : 'Ana səhifə', 'url' => Storefront::url($locale)]]);
        foreach (array_filter([$product->category?->parent, $product->category]) as $category) {
            $crumbs->push(['name' => $category->getTranslation('name', $l), 'url' => $category->storefrontUrl($locale)]);
        }
        $crumbs->push(['name' => $name, 'url' => $product->storefrontUrl($locale)]);

        return response()->json(['data' => [
            'sku' => $product->sku,
            ...$card,
            'description' => $description,
            'seo_text' => $product->getTranslation('seo_text', $l) ?: null,
            'photos' => $photos->map(fn (Media $m) => $this->sizes($m, ['thumb', 'card', 'large']))->values(),
            'category' => $product->category ? ['name' => $product->category->getTranslation('name', $l), 'path' => '/'.$l.'/'.$product->category->storefrontPath($locale)] : null,
            // "Often searched": the product's pages on the site (its categories, occasions and picks), as chips on its
            // page; links that also tie the product to these pages for search engines.
            'links' => collect([$product->category?->isVisible() ? $product->category : null, ...$product->categories, ...$product->tags])
                ->filter()->unique(fn ($page) => $page::class.$page->id)
                ->map(fn ($page) => ['name' => $page->getTranslation('name', $l), 'path' => '/'.$l.'/'.$page->storefrontPath($locale)])
                ->values(),
            'attributes' => $this->characteristics($product->attributeValues, $locale),
            // The colours it comes in (a flower by the stem: its one colour).
            'colors' => $colors->map(fn (ProductColor $c) => ['code' => $c->flowerColor->code, 'name' => $c->nameIn($l), 'color' => $c->hex()])->values(),
            'constructor' => $product->isConstructor() ? [
                'stems' => ['min' => $product->stems_min, 'max' => $product->stems_max, 'step' => $product->stems_step ?? 1, 'default' => $product->stems_default, 'presets' => $product->stems_presets ?? []],
                // The heights on sale now, each with its price per stem.
                'stem_options' => $heights->map(fn (ProductStemOption $o) => ['id' => $o->id, 'height' => $o->height, 'name' => $o->nameIn($l), 'stem_price' => $o->stem_price, 'is_default' => $o->is_default])->values(),
                'packagings' => $product->packagings->map(fn ($p) => [
                    'id' => $p->id, 'name' => $p->getTranslation('name', $l), 'price' => $p->price, 'is_default' => (bool) $p->pivot->is_default,
                    'image' => $p->getFirstMediaUrl('image', 'thumb') ?: null,
                ]),
                // The sale applies to the whole chosen bouquet.
                'sale_percent' => $product->saleIsOn() ? $product->sale_percent : null,
                // "Different flowers? Build a bouquet": the mixed bouquet's page, when this flower is in it.
                'mix_path' => $this->mixWith($product, $locale),
            ] : null,
            'mix' => $product->isMix() ? $this->mix($product, $locale) : null,
            'seo' => [
                'title' => $product->seoTitle($l, $name),
                // Not described for search: the price and the product's own text, else a sentence with the price.
                'description' => $product->seoDescription($l, ShareText::product(
                    $locale, $name, $card['price'], in_array($product->type, [ProductType::Constructor, ProductType::Mix], true), $description,
                    (string) Translations::pick(app(SiteSettings::class)->group('shop')['name'], $l),
                )),
                'noindex' => $product->type === ProductType::Addon || (bool) $product->seo?->noindex,
                'canonical_url' => $product->seo?->canonical_url ?: $product->storefrontUrl($locale),
                // 1200×630 JPEG made from the first photo (the whole bouquet; WebP is not shown everywhere).
                'og_image' => ShareImage::url($photos->first(), 'large'),
                'og_image_alt' => Translations::pick($photos->first()?->getCustomProperty('alt'), $l) ?? $name,
                'alternates' => collect(Locale::cases())->mapWithKeys(fn (Locale $x) => [$x->value => $product->storefrontUrl($x)]),
            ],
            'breadcrumbs' => $crumbs->values(),
            'json_ld' => [
                [
                    '@context' => 'https://schema.org',
                    '@type' => 'Product',
                    'name' => $name,
                    'description' => $description,
                    'image' => $photos->map(fn (Media $m) => $m->getUrl('large'))->values(),
                    'sku' => $product->sku,
                    'offers' => [
                        '@type' => 'Offer',
                        'priceCurrency' => 'AZN',
                        'price' => number_format($card['price'] / 100, 2, '.', ''),
                        'availability' => 'https://schema.org/InStock',
                        'url' => $product->storefrontUrl($locale),
                    ],
                ],
                [
                    '@context' => 'https://schema.org',
                    '@type' => 'BreadcrumbList',
                    'itemListElement' => $crumbs->values()->map(fn (array $c, int $i) => ['@type' => 'ListItem', 'position' => $i + 1, 'name' => $c['name'], 'item' => $c['url']]),
                ],
            ],
        ]]);
    }

    /**
     * "Similar": scored by the same category, shared occasions and characteristics and a price within ±30%.
     * Up to `?limit=` (8 by default, 24 at most).
     */
    public function similar(Request $request, string $slug): JsonResponse
    {
        $locale = Storefront::locale($request->query('locale'));
        $product = Product::query()->visible()->where("slug->{$locale->value}", $slug)->with(['tags:id', 'attributeValues'])->firstOrFail();
        $tags = $product->tags->pluck('id');
        $values = $product->attributeValues->pluck('attribute_value_id')->filter();
        $price = Product::effectivePriceSql();
        $own = (int) Product::query()->whereKey($product->id)->selectRaw("{$price} as p")->value('p');

        $candidates = Product::query()->visible()->where('type', '!=', ProductType::Addon->value)->whereKeyNot($product->id)
            ->where(fn (Builder $q) => $q->where('category_id', $product->category_id)
                ->orWhereHas('tags', fn (Builder $t) => $t->whereIn('tags.id', $tags))
                ->orWhereRaw("{$price} between ? and ?", [(int) ($own * 0.7), (int) ($own * 1.3)]))
            ->with(['media', 'tags:id', 'attributeValues'])
            ->selectRaw("products.*, {$price} as effective_price")
            ->limit(200)->get();

        $scored = $candidates->map(function (Product $p) use ($product, $tags, $values, $own) {
            $score = ($p->category_id === $product->category_id ? 3 : 0)
                + 2 * $p->tags->pluck('id')->intersect($tags)->count()
                + $p->attributeValues->pluck('attribute_value_id')->filter()->intersect($values)->count()
                + ($own > 0 && abs($p->effective_price - $own) <= $own * 0.3 ? 2 : 0);

            return [$score, abs($p->effective_price - $own), $p];
        })->sortBy([[0, 'desc'], [1, 'asc']])->take(min(24, max(1, $request->integer('limit', 8))));

        return response()->json(['data' => $scored->map(fn ($row) => $this->card($row[2], $locale))->values()]);
    }

    /** Add-ons to offer with a bouquet ("Add to the order": chocolate, toys, cards), in the panel's order. */
    public function addons(Request $request): JsonResponse
    {
        $locale = Storefront::locale($request->query('locale'));
        $addons = Product::query()->visible()->where('type', ProductType::Addon->value)->with('media')->orderBy('position')->get();

        return response()->json(['data' => $addons->map(fn (Product $p) => $this->card($p, $locale))->values()]);
    }

    /**
     * Today's thumbnails of the products in a cart (`?ids=1,2,3`, up to 50): the cart lives in the browser with the
     * photo it was given, which is gone once the photo is replaced. Hidden products are left out (the cart keeps its own).
     */
    /**
     * What the visitor's cart (`?ids=1,2,3&locale=`) shows of its products today, in the page's language: the name,
     * the address, the thumbnail and the names of the choices (heights, wrapping) — a cart filled on /ru shows on /az
     * in Azerbaijani, and a renamed product or a replaced photo is picked up. Hidden and deleted products are left out.
     */
    public function cart(Request $request): JsonResponse
    {
        $data = $request->validate(['ids' => ['required', 'string', 'max:600', 'regex:/^\d+(,\d+)*$/']]);
        $locale = Storefront::locale($request->query('locale'));
        $l = $locale->value;
        $ids = array_slice(array_unique(array_map('intval', explode(',', $data['ids']))), 0, 50);
        $products = Product::query()->visible()->whereKey($ids)->with(['media', 'stemOptions', 'packagings'])->get();

        return response()->json(['data' => $products->map(fn (Product $p) => [
            ...$this->cartMix($p, $l),
            'id' => $p->id,
            'name' => $p->getTranslation('name', $l),
            'path' => '/'.$l.'/'.$p->storefrontPath($locale),
            'photo' => ($media = $p->getFirstMedia('photos')) ? $this->sizes($media, ['thumb'])['thumb'] : null,
            // A flower by the stem: the height is shown only when the site offers more than one.
            'heights' => $p->stemOptions->mapWithKeys(fn (ProductStemOption $o) => [$o->id => $o->nameIn($l)]),
            'several_heights' => $p->stemOptions->where('is_active', true)->count() > 1,
            'packagings' => $p->packagings->mapWithKeys(fn ($pack) => [$pack->id => $pack->getTranslation('name', $l)]),
        ])->values()]);
    }

    /** The address of the mixed bouquet on the site that offers this flower by the stem, or null. */
    private function mixWith(Product $flower, Locale $locale): ?string
    {
        $mix = Product::query()->visible()->where('type', ProductType::Mix->value)->first();

        return $mix && $mix->mixFlowers()->whereKey($flower->id)->exists() ? '/'.$locale->value.'/'.$mix->storefrontPath($locale) : null;
    }

    /**
     * The mixed bouquet for the cart: the names of the flowers it may hold and of their heights, so a line
     * "Red rose 60 cm × 7, …" reads in the page's language, and their thumbnails for its collage. Others: nothing more.
     */
    private function cartMix(Product $product, string $l): array
    {
        if (! $product->isMix()) {
            return [];
        }
        $flowers = $product->mixFlowers()->with(['stemOptions', 'media'])->get();
        // Keyed by the height's id (not flatMap: it renumbers the keys).
        $heights = [];
        foreach ($flowers as $flower) {
            foreach ($flower->stemOptions as $option) {
                $heights[$option->id] = $option->nameIn($l);
            }
        }

        return [
            'flowers' => $flowers->mapWithKeys(fn (Product $f) => [$f->id => $f->getTranslation('name', $l)]),
            'flower_heights' => $heights ?: (object) [],
            // For the line's picture: a collage of its flowers.
            'flower_photos' => $flowers->mapWithKeys(fn (Product $f) => [$f->id => ($m = $f->getFirstMedia('photos')) ? $this->sizes($m, ['thumb'])['thumb'] : null]),
        ];
    }

    /**
     * The mixed bouquet's page: how many stems in all and how many different flowers, the flowers it is put
     * together from (each with its photo, colour, own sale and the heights on sale), the wrappings. A flower
     * with no height on sale is left out.
     */
    private function mix(Product $product, Locale $locale): array
    {
        $l = $locale->value;
        $flowers = $product->mixFlowers()->with(['media', 'colors', 'stemOptions' => fn ($q) => $q->where('is_active', true)])->get()
            ->filter(fn (Product $f) => $f->stemOptions->isNotEmpty());

        return [
            'stems' => ['min' => $product->stems_min, 'max' => $product->stems_max],
            'kinds_max' => $product->mix_kinds_max,
            'flowers' => $flowers->map(fn (Product $f) => [
                'id' => $f->id,
                'name' => $f->getTranslation('name', $l),
                'photo' => ($media = $f->getFirstMedia('photos')) ? $this->sizes($media, ['thumb', 'card']) : null,
                'colors' => $f->colors->where('is_active', true)->map(fn (ProductColor $c) => ['code' => $c->flowerColor->code, 'name' => $c->nameIn($l), 'color' => $c->hex()])->values(),
                'sale_percent' => $f->saleIsOn() ? $f->sale_percent : null,
                'stem_options' => $f->stemOptions->map(fn (ProductStemOption $o) => ['id' => $o->id, 'height' => $o->height, 'name' => $o->nameIn($l), 'stem_price' => $o->stem_price, 'is_default' => $o->is_default])->values(),
            ])->values(),
            'packagings' => $product->packagings->where('is_active', true)->map(fn ($p) => [
                'id' => $p->id, 'name' => $p->getTranslation('name', $l), 'price' => $p->price, 'is_default' => (bool) $p->pivot->is_default,
                'image' => $p->getFirstMediaUrl('image', 'thumb') ?: null,
            ])->values(),
        ];
    }

    /** What a product tile needs: two photos (the second on hover), today's price, the badges. */
    private function card(Product $product, Locale $locale): array
    {
        $quote = $this->pricing->quote($product->loadMissing(Pricing::RELATIONS));
        $photos = $product->getMedia('photos');
        $l = $locale->value;
        // The mixed bouquet's tile shows only "from N": a flower's own sale on the cheapest start is no sale of the bouquet.
        $sale = $product->isMix() ? null : $quote['sale_percent'];

        return [
            'id' => $product->id,
            'type' => $product->type,
            'name' => $product->getTranslation('name', $l),
            'slug' => $product->getTranslation('slug', $l),
            'path' => '/'.$l.'/'.$product->storefrontPath($locale),
            'photo' => $photos->first() ? [...$this->sizes($photos->first(), ['thumb', 'card']), 'alt' => Translations::pick($photos->first()->getCustomProperty('alt'), $l) ?? $product->getTranslation('name', $l)] : null,
            'photo_hover' => $photos->get(1) ? $this->sizes($photos->get(1), ['card']) : null,
            'price' => $quote['price'],
            'old_price' => $sale ? $quote['base'] : null,
            'sale_percent' => $sale,
            // A tile's "+" adds a flower by the stem at this count; the mixed bouquet is put together on its page.
            'stems' => $product->isMix() ? null : $quote['stems'],
            // …at the height and in the wrapping its page starts with: the same line in the cart either way.
            'stem_option_id' => $product->isConstructor() ? $this->pricing->option($product->stemOptions, null, 'stem_option_id')?->id : null,
            'packaging_id' => $product->isConstructor() ? $this->pricing->packaging($product->packagings, null)?->id : null,
            'badges' => array_values(array_filter([
                $sale ? 'sale' : null,
                $product->is_new ? 'new' : null,
                $product->is_bestseller ? 'bestseller' : null,
            ])),
        ];
    }

    /** Visible characteristics: "Rəng: Qırmızı, Ağ", "Hündürlük: 60 sm"; height and diameter as one "Ölçü: 45 × 40 sm". */
    private function characteristics(Collection $rows, Locale $locale): array
    {
        $list = $rows->filter(fn (ProductAttribute $r) => $r->attribute->is_visible)
            ->groupBy('attribute_id')
            ->sortBy(fn ($group) => $group->first()->attribute->position)
            ->map(function ($group) use ($locale) {
                /** @var Attribute $attribute */
                $attribute = $group->first()->attribute;
                $l = $locale->value;
                $number = $group->firstWhere('number', '!==', null)?->number;

                return [
                    'code' => $attribute->code,
                    'name' => $attribute->getTranslation('name', $l),
                    'type' => $attribute->type,
                    'values' => $attribute->type === AttributeType::Number
                        ? [['name' => rtrim(rtrim(number_format((float) $number, 2, '.', ''), '0'), '.').($attribute->getTranslation('unit', $l) ? ' '.$attribute->getTranslation('unit', $l) : '')]]
                        : $group->filter(fn ($r) => $r->value)->sortBy(fn ($r) => $r->value->position)
                            ->map(fn ($r) => ['code' => $r->value->code, 'name' => $r->value->getTranslation('name', $l)])->values()->all(),
                    'number' => $number,
                    'unit' => $attribute->getTranslation('unit', $l),
                ];
            })->values();

        return $this->joinSize($list, $locale)->map(fn (array $a) => Arr::except($a, ['number', 'unit']))->all();
    }

    /** Both height and diameter: one line in the place of the first of them, "45 × 40 sm" (a unit once when they share it). */
    private function joinSize(Collection $list, Locale $locale): Collection
    {
        [$height, $diameter] = array_map(fn (string $code) => $list->firstWhere('code', $code), Attribute::SIZE);
        if (! $height || ! $diameter || $height['number'] === null || $diameter['number'] === null) {
            return $list;
        }

        $num = fn (float $n) => rtrim(rtrim(number_format($n, 2, '.', ''), '0'), '.');
        $unit = fn (?string $u) => $u ? ' '.$u : '';
        $text = $height['unit'] === $diameter['unit']
            ? $num($height['number']).' × '.$num($diameter['number']).$unit($height['unit'])
            : $num($height['number']).$unit($height['unit']).' × '.$num($diameter['number']).$unit($diameter['unit']);
        $size = ['code' => 'size', 'name' => __('admin.attributes.size', [], $locale->value), 'type' => AttributeType::Number, 'values' => [['name' => $text]], 'number' => null, 'unit' => null];

        $first = $list->search(fn ($a) => in_array($a['code'], Attribute::SIZE, true));

        return $list->map(fn ($a, $i) => $i === $first ? $size : $a)
            ->reject(fn ($a) => in_array($a['code'], Attribute::SIZE, true))->values();
    }

    /** Attribute filters from the query string by attribute code. */
    private function filterByAttributes(Builder $query, Request $request): void
    {
        $codes = array_diff(array_keys($request->query()), ['locale', 'category', 'tag', 'sale', 'price_min', 'price_max', 'color', 'sort', 'page', 'per_page']);
        if ($codes === []) {
            return;
        }
        $attributes = Attribute::query()->where('is_filterable', true)->whereIn('code', $codes)->with('values')->get();

        foreach ($attributes as $attribute) {
            $raw = (string) $request->query($attribute->code);
            if ($attribute->type === AttributeType::Number) {
                [$from, $to] = array_pad(explode('-', $raw, 2), 2, null);
                $query->whereHas('attributeValues', fn (Builder $q) => $q->where('attribute_id', $attribute->id)
                    ->when(is_numeric($from), fn ($w) => $w->where('number', '>=', (float) $from))
                    ->when(is_numeric($to), fn ($w) => $w->where('number', '<=', (float) $to)));
            } else {
                $ids = $attribute->values->whereIn('code', explode(',', $raw))->pluck('id');
                $query->whereHas('attributeValues', fn (Builder $q) => $q->where('attribute_id', $attribute->id)->whereIn('attribute_value_id', $ids));
            }
        }
    }

    /** @param list<string> $conversions */
    private function sizes(Media $media, array $conversions): array
    {
        return collect($conversions)->mapWithKeys(fn (string $c) => [$c => $media->hasGeneratedConversion($c) ? $media->getUrl($c) : $media->getUrl()])->all();
    }
}

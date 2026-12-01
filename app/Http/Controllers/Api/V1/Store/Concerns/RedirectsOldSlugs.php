<?php

namespace App\Http\Controllers\Api\V1\Store\Concerns;

use App\Enums\Locale;
use App\Models\SlugRedirect;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;

/**
 * A storefront page asked by an old slug, or by the other language's slug, answers 301 with `redirect`
 * (where to send the visitor) instead of the page, so links and search results never break.
 */
trait RedirectsOldSlugs
{
    /** @param class-string<Model> $model */
    protected function redirectFor(string $model, string $slug, Locale $locale): JsonResponse
    {
        // The other language's slug under this language's prefix: /ru/catalog/guller → /ru/catalog/rozy.
        $page = $model::query()->where(function ($q) use ($slug) {
            foreach (Locale::values() as $code) {
                $q->orWhere("slug->{$code}", $slug);
            }
        })->first();

        if ($page === null) {
            $old = SlugRedirect::query()->where('model_type', (new $model)->getMorphClass())
                ->where('slug', $slug)->orderByRaw('locale = ? desc', [$locale->value])->first();
            $page = $old ? $model::find($old->model_id) : null;
        }
        abort_unless($page?->isVisible(), 404);
        // Never back to the same address: the page was not served under it for a reason of its own (an add-on before
        // 2026-11-27), and a redirect to itself sends the storefront round in circles.
        abort_if($page->getTranslation('slug', $locale->value) === $slug, 404);

        return response()->json(['redirect' => [
            'slug' => $page->getTranslation('slug', $locale->value),
            'path' => '/'.$locale->value.'/'.$page->storefrontPath($locale),
            'url' => $page->storefrontUrl($locale),
        ]], 301);
    }
}

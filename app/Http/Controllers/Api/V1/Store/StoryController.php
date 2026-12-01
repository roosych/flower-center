<?php

namespace App\Http\Controllers\Api\V1\Store;

use App\Http\Controllers\Controller;
use App\Models\Story;
use App\Models\StorySlide;
use App\Support\Colors;
use App\Support\Storefront;
use App\Support\Translations;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The stories on the home page, shown today, in order; texts missing in Russian come in Azerbaijani. */
class StoryController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $locale = Storefront::locale($request->query('locale'));
        $l = $locale->value;
        $stories = Story::query()->shown()->with(['media', 'slides.media'])->orderBy('position')->get();

        return response()->json(['data' => $stories->map(fn (Story $story) => [
            'id' => $story->id,
            'title' => $story->getTranslation('title', $l),
            'cover' => $story->coverUrl(),
            'background' => $story->slides->first()?->background,
            // Changes with any slide: a visitor who has seen the story sees it as new again.
            'version' => $story->updated_at?->getTimestamp(),
            'slides' => $story->slides->map(fn (StorySlide $slide) => [
                'id' => $slide->id,
                'title' => Translations::pick($slide->getTranslations('title'), $l),
                'text' => Translations::pick($slide->getTranslations('text'), $l),
                'photo' => $slide->getFirstMediaUrl('photo', 'story') ?: null,
                'background' => $slide->background,
                'text_color' => Colors::textOn($slide->background),
                'button' => $slide->button_url && ($text = Translations::pick($slide->getTranslations('button_text'), $l))
                    ? ['text' => $text, 'url' => self::localised($slide->button_url, $l)]
                    : null,
            ])->values(),
        ])->values()]);
    }

    /** "/ru/catalog/…" for an Azerbaijani visitor becomes "/az/catalog/…" (the slug redirects to its own language). */
    private static function localised(string $url, string $locale): string
    {
        return preg_replace('~^/(az|ru)(?=/|$)~', '/'.$locale, $url);
    }
}

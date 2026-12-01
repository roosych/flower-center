<?php

namespace App\Http\Resources\V1;

use App\Enums\Locale;
use App\Models\Page;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** A text page as the admin panel edits it, every language at once. @mixin Page */
class PageResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->getTranslations('name'),
            'slug' => $this->getTranslations('slug'),
            'body' => $this->getTranslations('body') ?: null,
            'show_delivery' => $this->show_delivery,
            'is_active' => $this->is_active,
            'position' => $this->position,
            'seo' => $this->whenLoaded('seo', fn () => [
                'title' => $this->seo?->title,
                'description' => $this->seo?->description,
                'noindex' => (bool) $this->seo?->noindex,
                'canonical_url' => $this->seo?->canonical_url,
            ]),
            'urls' => collect(Locale::cases())->mapWithKeys(fn (Locale $locale) => [$locale->value => $this->storefrontUrl($locale)]),
            'updated_at' => $this->updated_at,
        ];
    }
}

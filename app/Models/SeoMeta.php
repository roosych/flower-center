<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphTo;

/** The search-engine side of a page: title and description per language, noindex, canonical address. */
#[Table('seo_meta')]
#[Fillable(['title', 'description', 'noindex', 'canonical_url'])]
class SeoMeta extends Model
{
    protected function casts(): array
    {
        return ['title' => 'array', 'description' => 'array', 'noindex' => 'boolean'];
    }

    public function model(): MorphTo
    {
        return $this->morphTo();
    }
}

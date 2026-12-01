<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphTo;

/** An old slug of a page in one language; the storefront answers it with a 301 to the page's current address. */
#[Fillable(['model_type', 'model_id', 'locale', 'slug'])]
class SlugRedirect extends Model
{
    public function model(): MorphTo
    {
        return $this->morphTo();
    }
}

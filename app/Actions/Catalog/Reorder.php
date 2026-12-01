<?php

namespace App\Actions\Catalog;

use App\Support\CatalogCache;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * The order of one list (a level of categories, the occasions, the attributes, the values of one attribute)
 * as dragged in the panel; the storefront follows it. The whole list is sent, so a list changed meanwhile
 * by someone else is refused rather than shuffled.
 */
class Reorder
{
    /** @param list<int> $ids every row of that list, in the new order */
    public function handle(Builder $list, array $ids): void
    {
        $current = (clone $list)->pluck('id')->sort()->values()->all();
        if ($current !== collect($ids)->sort()->values()->all()) {
            throw ValidationException::withMessages(['ids' => __('admin.reorder_mismatch')]);
        }

        DB::transaction(function () use ($list, $ids) {
            foreach ($ids as $index => $id) {
                (clone $list)->whereKey($id)->update(['position' => $index + 1]);
            }
        });
        CatalogCache::forget();
    }
}

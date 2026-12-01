<?php

namespace App\Actions\Catalog;

use App\Models\Category;
use Illuminate\Validation\ValidationException;

/** A category with subcategories is not deleted: they would be left without a place in the catalog. */
class DeleteCategoryAction
{
    public function handle(Category $category): void
    {
        $count = $category->children()->count();
        if ($count > 0) {
            throw ValidationException::withMessages(['category' => __('admin.categories.has_children', ['count' => $count])]);
        }

        $category->delete();
    }
}

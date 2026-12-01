<?php

namespace App\Http\Requests\Api\V1\Admin\Catalog;

use App\Enums\Permission;
use App\Http\Requests\Concerns\ShowcaseRules;
use App\Models\Category;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveCategoryRequest extends FormRequest
{
    use ShowcaseRules;

    public function authorize(): bool
    {
        $permission = $this->category() === null ? Permission::CategoriesCreate : Permission::CategoriesUpdate;

        return $this->user()->can($permission->value);
    }

    public function rules(): array
    {
        $category = $this->category();

        return [
            'parent_id' => ['sometimes', 'nullable', 'integer', Rule::exists('categories', 'id')->whereNull('parent_id'), Rule::notIn(array_filter([$category?->id]))],
            ...$this->showcaseRules('categories', $category),
        ];
    }

    /** Two levels only: a category with subcategories cannot become one. */
    public function after(): array
    {
        return [function (Validator $validator) {
            $category = $this->category();
            if ($category && $this->filled('parent_id') && $category->children()->exists()) {
                $validator->errors()->add('parent_id', __('admin.categories.has_children_cannot_nest'));
            }
        }];
    }

    private function category(): ?Category
    {
        return $this->route('category');
    }
}

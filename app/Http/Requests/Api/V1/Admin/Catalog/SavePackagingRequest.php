<?php

namespace App\Http\Requests\Api\V1\Admin\Catalog;

use App\Enums\Permission;
use App\Support\Translations;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Packagings belong to products' settings: whoever edits products edits them. Price in qəpik. */
class SavePackagingRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can(Permission::ProductsUpdate->value);
    }

    public function rules(): array
    {
        $partial = $this->route('packaging') !== null;

        return [
            ...Translations::rules('name', required: true, max: 60, sometimes: $partial),
            'price' => [$partial ? 'sometimes' : 'required', 'integer', 'min:0', 'max:10000000'],
            'stock_item_id' => ['sometimes', 'nullable', 'integer', Rule::exists('stock_items', 'id')],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}

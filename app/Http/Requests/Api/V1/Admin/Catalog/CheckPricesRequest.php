<?php

namespace App\Http\Requests\Api\V1\Admin\Catalog;

use App\Enums\Permission;
use Illuminate\Foundation\Http\FormRequest;

/** The daily price check: the prices as they should be (in qəpik); an empty list means "all are right". */
class CheckPricesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can(Permission::ProductsUpdate->value);
    }

    public function rules(): array
    {
        return [
            'prices' => ['present', 'array', 'max:2000'],
            'prices.*.kind' => ['required', 'string', 'in:product,stem,packaging'],
            'prices.*.id' => ['required', 'integer'],
            'prices.*.price' => ['required', 'integer', 'min:0', 'max:10000000'],
        ];
    }
}

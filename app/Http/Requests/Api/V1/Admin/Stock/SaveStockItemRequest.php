<?php

namespace App\Http\Requests\Api\V1\Admin\Stock;

use App\Enums\Permission;
use App\Enums\StockKind;
use App\Enums\StockUnit;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** A stock item: name, kind, unit, code, the warning level and the cost of one (qəpik). */
class SaveStockItemRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can(Permission::StockManage->value);
    }

    public function rules(): array
    {
        $item = $this->route('item');
        $on = fn (string $rule) => $item ? 'sometimes' : $rule;

        return [
            'name' => [$on('required'), 'string', 'max:120'],
            'kind' => [$on('required'), Rule::enum(StockKind::class)],
            'unit' => [$on('required'), Rule::enum(StockUnit::class)],
            'sku' => ['sometimes', 'nullable', 'string', 'max:40', Rule::unique('stock_items', 'sku')->ignore($item)],
            'min_quantity' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:1000000'],
            'cost' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:10000000'],
            'is_active' => ['sometimes', 'boolean'],
            'note' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ];
    }

    public function attributes(): array
    {
        return ['name' => __('admin.stock.fields.name')];
    }
}

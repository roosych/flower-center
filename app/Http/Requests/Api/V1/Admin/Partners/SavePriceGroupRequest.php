<?php

namespace App\Http\Requests\Api\V1\Admin\Partners;

use App\Enums\Permission;
use App\Models\PriceGroup;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** A price group: its name and the percent off retail its partners get. */
class SavePriceGroupRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can(Permission::PartnersManage->value);
    }

    public function rules(): array
    {
        /** @var PriceGroup|null $group */
        $group = $this->route('price_group');
        $on = fn (string $rule) => $group ? 'sometimes' : $rule;

        return [
            'name' => [$on('required'), 'string', 'max:100', Rule::unique('price_groups', 'name')->ignore($group)],
            'discount_percent' => [$on('required'), 'integer', 'between:0,90'],
            'is_default' => ['sometimes', 'boolean'],
            'note' => ['sometimes', 'nullable', 'string', 'max:255'],
        ];
    }

    public function attributes(): array
    {
        return ['name' => __('partners.fields.name'), 'discount_percent' => __('partners.fields.discount_percent')];
    }
}

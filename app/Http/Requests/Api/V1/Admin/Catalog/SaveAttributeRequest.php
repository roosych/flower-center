<?php

namespace App\Http\Requests\Api\V1\Admin\Catalog;

use App\Enums\AttributeType;
use App\Enums\Permission;
use App\Models\Attribute;
use App\Support\Translations;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveAttributeRequest extends FormRequest
{
    public function authorize(): bool
    {
        $permission = $this->attributeModel() === null ? Permission::AttributesCreate : Permission::AttributesUpdate;

        return $this->user()->can($permission->value);
    }

    protected function prepareForValidation(): void
    {
        // Codes go into filter addresses: lower case, whatever was typed.
        if (is_string($this->input('code'))) {
            $this->merge(['code' => strtolower(trim($this->input('code')))]);
        }
        if (is_array($this->input('values'))) {
            $this->merge(['values' => collect($this->input('values'))->map(fn ($value) => is_array($value) && is_string($value['code'] ?? null)
                ? [...$value, 'code' => strtolower(trim($value['code']))] : $value)->all()]);
        }
    }

    public function rules(): array
    {
        $attribute = $this->attributeModel();
        $type = $attribute?->type ?? AttributeType::tryFrom((string) $this->input('type'));
        $partial = $attribute !== null;

        return [
            ...Translations::rules('name', required: true, max: 60, sometimes: $partial),
            'code' => ['sometimes', 'nullable', 'string', 'max:40', 'regex:/^[a-z][a-z0-9_]*$/', Rule::unique('attributes', 'code')->ignore($attribute),
                // Taken by the catalog's own filters (`?color=` — the palette).
                Rule::notIn(['locale', 'category', 'tag', 'sale', 'price_min', 'price_max', 'color', 'sort', 'page', 'per_page'])],
            // A list kind may become another list kind; a number stays a number (its products hold numbers, not values).
            'type' => [$partial ? 'sometimes' : 'required', Rule::enum(AttributeType::class),
                ...($attribute ? [$attribute->type === AttributeType::Number ? Rule::in([AttributeType::Number->value]) : Rule::notIn([AttributeType::Number->value])] : [])],
            ...Translations::rules('unit', max: 20, sometimes: true),
            'is_filterable' => ['sometimes', 'boolean'],
            'is_visible' => ['sometimes', 'boolean'],
            'values' => [$type?->hasValues() ? 'sometimes' : 'prohibited', 'array', 'max:200'],
            'values.*' => ['array:id,name,code'],
            'values.*.id' => ['sometimes', 'nullable', 'integer', Rule::exists('attribute_values', 'id')->where('attribute_id', $attribute?->id ?? 0)],
            ...Translations::rules('values.*.name', required: true, max: 60),
            'values.*.code' => ['sometimes', 'nullable', 'string', 'max:60', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/', 'distinct'],
        ];
    }

    public function attributes(): array
    {
        return [
            'name.az' => __('admin.attributes.fields.name'),
            'code' => __('admin.attributes.fields.code'),
            'values.*.name.az' => __('admin.attributes.fields.value'),
            'values.*.code' => __('admin.attributes.fields.code'),
        ];
    }

    public function messages(): array
    {
        return [
            'code.regex' => __('admin.attributes.code_format'),
            'values.*.code.regex' => __('admin.attributes.value_code_format'),
        ];
    }

    /** Not `attribute()`: FormRequest has its own. */
    private function attributeModel(): ?Attribute
    {
        return $this->route('attribute');
    }
}

<?php

namespace App\Http\Requests\Api\V1\Admin\Catalog;

use App\Enums\Permission;
use App\Support\Translations;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** The shop's colours of flowers belong to products' settings: whoever edits products edits them. */
class SaveFlowerColorRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can(Permission::ProductsUpdate->value);
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('code'))) {
            $this->merge(['code' => strtolower(trim($this->input('code'))) ?: null]);
        }
        if (is_string($this->input('hex'))) {
            $this->merge(['hex' => strtoupper($this->input('hex'))]);
        }
    }

    public function rules(): array
    {
        $color = $this->route('flower_color');
        $partial = $color !== null;

        return [
            ...Translations::rules('name', required: true, max: 40, sometimes: $partial),
            'code' => ['sometimes', 'nullable', 'string', 'max:40', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/', Rule::unique('flower_colors', 'code')->ignore($color)],
            'hex' => ['sometimes', 'nullable', 'regex:/^#[0-9A-F]{6}$/'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    public function attributes(): array
    {
        return [
            'name.az' => __('admin.flower_colors.fields.name'),
            'code' => __('admin.flower_colors.fields.code'),
            'hex' => __('admin.flower_colors.fields.hex'),
        ];
    }

    public function messages(): array
    {
        return ['code.regex' => __('admin.flower_colors.code_format')];
    }
}

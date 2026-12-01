<?php

namespace App\Http\Requests\Api\V1\Admin\Delivery;

use App\Enums\Permission;
use Illuminate\Foundation\Http\FormRequest;

/** A time window within one day ("10:00"–"12:00"), on ISO weekdays (1 = Monday). Price in qəpik. */
class SaveSlotRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can(Permission::DeliveryManage->value);
    }

    public function rules(): array
    {
        $on = $this->route('slot') ? 'sometimes' : 'required';

        return [
            'starts_at' => [$on, 'date_format:H:i'],
            'ends_at' => [$on, 'date_format:H:i', 'after:starts_at'],
            'weekdays' => [$on, 'array', 'min:1', 'max:7'],
            'weekdays.*' => ['integer', 'distinct', 'between:1,7'],
            'price' => ['sometimes', 'integer', 'min:0', 'max:10000000'],
            'capacity' => ['sometimes', 'nullable', 'integer', 'between:1,1000'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    public function attributes(): array
    {
        return [
            'starts_at' => __('admin.delivery.fields.starts_at'),
            'ends_at' => __('admin.delivery.fields.ends_at'),
            'weekdays' => __('admin.delivery.fields.weekdays'),
        ];
    }
}

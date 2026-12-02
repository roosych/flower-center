<?php

namespace App\Http\Requests\Api\V1\Admin\Delivery;

use App\Enums\Permission;
use App\Models\DeliverySlot;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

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
            'ends_at' => [$on, 'date_format:H:i'],
            'weekdays' => [$on, 'array', 'min:1', 'max:7'],
            'weekdays.*' => ['integer', 'distinct', 'between:1,7'],
            'price' => ['sometimes', 'integer', 'min:0', 'max:10000000'],
            'capacity' => ['sometimes', 'nullable', 'integer', 'between:1,1000'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * The window ends after it starts — also when only one end is changed: the other is the saved one (a rule on the
     * fields alone would let "from 14:00" through on a window that ends at 13:00).
     *
     * @return list<\Closure>
     */
    public function after(): array
    {
        return [function (Validator $validator) {
            if ($validator->errors()->hasAny(['starts_at', 'ends_at'])) {
                return;
            }
            /** @var DeliverySlot|null $slot */
            $slot = $this->route('slot');
            $from = $this->input('starts_at', $slot?->from());
            $to = $this->input('ends_at', $slot?->to());
            if ($from !== null && $to !== null && strcmp($to, $from) <= 0) {
                $validator->errors()->add('ends_at', __('validation.after', ['attribute' => $validator->getDisplayableAttribute('ends_at'), 'date' => $from]));
            }
        }];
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

<?php

namespace App\Http\Requests\Api\V1\Admin\Payments;

use App\Enums\Permission;
use App\Models\PaymentMethod;
use App\Payments\PaymentGateways;
use App\Support\Translations;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * A payment method: its name and line under it at checkout, the gateway and that gateway's settings.
 * A required secret already stored may be left empty: the stored one is kept.
 */
class SavePaymentMethodRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can(Permission::PaymentsManage->value);
    }

    public function rules(): array
    {
        $partial = $this->route('payment_method') !== null;

        return [
            ...Translations::rules('name', required: true, max: 60, sometimes: $partial),
            ...Translations::rules('description', max: 160),
            'gateway' => [$partial ? 'sometimes' : 'required', 'string', Rule::in(app(PaymentGateways::class)->codes())],
            'is_active' => ['sometimes', 'boolean'],
            'settings' => ['sometimes', 'nullable', 'array'],
        ];
    }

    /** The gateway's own fields: required ones filled (or a secret already stored), selects within their options. */
    public function after(): array
    {
        return [function (Validator $validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }
            /** @var PaymentMethod|null $method */
            $method = $this->route('payment_method');
            $code = $this->input('gateway', $method?->gateway);
            $sameGateway = $method !== null && $method->gateway === $code;
            $stored = $sameGateway ? ($method->settings ?? []) : [];
            $sent = (array) $this->input('settings', []);

            foreach (app(PaymentGateways::class)->get($code)->fields() as $field) {
                $value = $sent[$field->key] ?? null;
                $empty = $value === null || $value === '';
                if ($field->required && $empty && ! ($field->isSecret() && filled($stored[$field->key] ?? null))
                    && ($this->has('settings') || ! $sameGateway)) {
                    $validator->errors()->add("settings.{$field->key}", __('validation.required', ['attribute' => mb_strtolower($field->label)]));
                }
                if (! $empty && $field->options !== [] && ! array_key_exists((string) $value, $field->options)) {
                    $validator->errors()->add("settings.{$field->key}", __('validation.in', ['attribute' => mb_strtolower($field->label)]));
                }
            }
        }];
    }

    public function attributes(): array
    {
        return [
            'name.az' => __('admin.payments.fields.name'),
            'description.az' => __('admin.payments.fields.description'),
            'gateway' => __('admin.payments.fields.gateway'),
        ];
    }
}

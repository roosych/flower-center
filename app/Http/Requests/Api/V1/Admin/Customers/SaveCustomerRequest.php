<?php

namespace App\Http\Requests\Api\V1\Admin\Customers;

use App\Enums\Locale;
use App\Enums\Permission;
use App\Models\Customer;
use App\Rules\AzPhone;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * A customer as staff keep them: name, phone (one customer per phone), email, the language messages go in, a note and
 * a warning shown when their order is taken.
 */
class SaveCustomerRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can(Permission::CustomersManage->value);
    }

    public function rules(): array
    {
        /** @var Customer|null $customer */
        $customer = $this->route('customer');
        $on = fn (string $rule) => $customer ? 'sometimes' : $rule;

        return [
            'name' => [$on('required'), 'string', 'max:100'],
            'phone' => [$on('required'), 'string', new AzPhone, Rule::unique('customers', 'phone')->ignore($customer)],
            'email' => ['sometimes', 'nullable', 'email', 'max:255'],
            'locale' => ['sometimes', 'nullable', Rule::enum(Locale::class)],
            'note' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'alert' => ['sometimes', 'nullable', 'string', 'max:255'],
        ];
    }

    public function messages(): array
    {
        return ['phone.unique' => __('admin.customers.phone_taken')];
    }
}

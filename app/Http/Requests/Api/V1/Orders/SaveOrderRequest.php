<?php

namespace App\Http\Requests\Api\V1\Orders;

use App\Enums\Permission;
use Illuminate\Foundation\Http\FormRequest;

/** An order taken or changed in the panel. */
class SaveOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can($this->route('order') ? Permission::OrdersUpdate->value : Permission::OrdersCreate->value);
    }

    public function rules(): array
    {
        return OrderRules::rules(staff: true, editing: $this->route('order') !== null);
    }

    public function attributes(): array
    {
        return OrderRules::attributes();
    }
}

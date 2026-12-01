<?php

namespace App\Http\Requests\Api\V1\Orders;

use Illuminate\Foundation\Http\FormRequest;

/** An order placed by a customer on the storefront. */
class CheckoutRequest extends FormRequest
{
    public function rules(): array
    {
        return OrderRules::rules(staff: false);
    }

    public function attributes(): array
    {
        return OrderRules::attributes();
    }
}

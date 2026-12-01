<?php

namespace App\Http\Resources\V1;

use App\Models\Customer;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Customer */
class CustomerResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'phone' => $this->phone,
            'email' => $this->email,
            'locale' => $this->locale,
            'note' => $this->note,
            'alert' => $this->alert,
            // With `withStats()`.
            'stats' => $this->hasAttribute('orders_count') ? [
                'orders_count' => (int) $this->orders_count,
                'spent' => (int) $this->spent,
                'first_order_on' => $this->first_order_on,
                'last_order_on' => $this->last_order_on,
            ] : null,
            'created_at' => $this->created_at,
        ];
    }
}

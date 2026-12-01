<?php

namespace App\Http\Resources\V1;

use App\Models\Partner;
use App\Models\PartnerUser;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Partner */
class PartnerResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $person = fn (?PartnerUser $u) => $u ? [
            'id' => $u->id, 'name' => $u->name, 'phone' => $u->phone, 'role' => $u->role, 'locale' => $u->locale,
            'is_active' => $u->is_active, 'last_login_at' => $u->last_login_at,
        ] : null;

        return [
            'id' => $this->id,
            'name' => $this->name,
            'voen' => $this->voen,
            'type' => $this->type,
            'status' => $this->status,
            'address' => $this->address,
            'note' => $this->note,
            'owner' => $person($this->owner),
            'users_count' => $this->whenCounted('users'),
            'price_group' => $this->priceGroup ? ['id' => $this->priceGroup->id, 'name' => $this->priceGroup->name, 'discount_percent' => $this->priceGroup->discount_percent] : null,
            'credit_limit' => $this->credit_limit,
            'payment_days' => $this->payment_days,
            // With the list and the card (Partner::withBalance): what is owed, overdue, awaited for orders to come.
            'balance' => $this->when(array_key_exists('owed', $this->resource->getAttributes()), fn () => [
                'owed' => (int) $this->owed,
                'overdue' => (int) $this->overdue,
                'open' => (int) $this->open,
                'available' => $this->credit_limit === null ? null : $this->credit_limit - (int) $this->owed - (int) $this->open,
            ]),
            // With the card (Partner::withStats).
            'stats' => $this->when(array_key_exists('month_total', $this->resource->getAttributes()), fn () => [
                'month_total' => (int) $this->month_total,
                'orders_count' => (int) $this->orders_count,
                'last_order_on' => $this->last_order_on ? substr((string) $this->last_order_on, 0, 10) : null,
            ]),
            'manager' => $this->manager ? ['id' => $this->manager->id, 'name' => $this->manager->name] : null,
            'approved_at' => $this->approved_at,
            'approved_by' => $this->whenLoaded('approver', fn () => $this->approver ? ['id' => $this->approver->id, 'name' => $this->approver->name] : null),
            'blocked_reason' => $this->blocked_reason,
            'created_at' => $this->created_at,
        ];
    }
}

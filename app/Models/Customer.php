<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;

/**
 * Someone who ordered on the site or by phone, known by phone (E.164): their orders hang together. Has a language
 * for messages to them (null: Azerbaijani), a note for staff and a warning shown when their order is taken.
 * Partners are not customers: their orders name the partner.
 */
#[Fillable(['name', 'phone', 'email', 'locale', 'note', 'alert'])]
class Customer extends Model
{
    use LogsActivity;

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logOnly(['name', 'phone', 'email', 'locale', 'note', 'alert'])->logOnlyDirty()->dontLogEmptyChanges();
    }

    public function orders(): HasMany
    {
        return $this->hasMany(Order::class);
    }

    /**
     * Adds `orders_count` (not cancelled), `spent` (the delivered orders' total), `first_order_on` and `last_order_on`
     * (by delivery day, not cancelled).
     */
    public function scopeWithStats(Builder $query): void
    {
        $orders = fn (string $what, string $where = "orders.status <> 'cancelled'") => "(select {$what} from orders where orders.customer_id = customers.id and {$where})";

        if ($query->getQuery()->columns === null) {
            $query->select('customers.*');
        }
        $query->selectRaw($orders('count(*)').' as orders_count')
            ->selectRaw($orders('coalesce(sum(orders.total), 0)', "orders.status = 'delivered'").' as spent')
            ->selectRaw($orders('min(orders.delivery_date)').' as first_order_on')
            ->selectRaw($orders('max(orders.delivery_date)').' as last_order_on');
    }
}

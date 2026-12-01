<?php

namespace App\Models;

use App\Enums\PartnerRole;
use App\Enums\PartnerStatus;
use App\Enums\PartnerType;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;

/**
 * A wholesale client: a shop, a wholesaler, a florist, a hotel, an events agency. Added by staff (active at once)
 * or applied by themselves by phone (pending until approved; wholesale prices stay hidden till then).
 *
 * Terms: a price group (a percent off retail), a credit limit (null: no credit, paid on delivery) and the days
 * after delivery to pay. The account: `owed` — unpaid delivered orders, `overdue` — of them past their day,
 * `open` — unpaid orders not yet delivered.
 */
#[Fillable(['name', 'voen', 'type', 'status', 'address', 'note', 'manager_id', 'approved_at', 'approved_by', 'blocked_reason', 'price_group_id', 'credit_limit', 'payment_days'])]
class Partner extends Model
{
    use LogsActivity;

    protected function casts(): array
    {
        return [
            'type' => PartnerType::class,
            'status' => PartnerStatus::class,
            'approved_at' => 'datetime',
            'credit_limit' => 'integer',
            'payment_days' => 'integer',
        ];
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logOnly(['name', 'voen', 'type', 'status', 'address', 'note', 'manager_id', 'blocked_reason', 'price_group_id', 'credit_limit', 'payment_days'])
            ->logOnlyDirty()
            ->dontLogEmptyChanges();
    }

    public function users(): HasMany
    {
        return $this->hasMany(PartnerUser::class)->orderBy('id');
    }

    public function owner(): HasOne
    {
        return $this->hasOne(PartnerUser::class)->where('role', PartnerRole::Owner->value)->oldestOfMany();
    }

    public function manager(): BelongsTo
    {
        return $this->belongsTo(User::class, 'manager_id')->withTrashed();
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by')->withTrashed();
    }

    public function priceGroup(): BelongsTo
    {
        return $this->belongsTo(PriceGroup::class);
    }

    public function orders(): HasMany
    {
        return $this->hasMany(Order::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(PartnerPayment::class)->latest('paid_on')->latest('id');
    }

    /** The percent off retail its people pay; none until approved. */
    public function discountPercent(): int
    {
        return $this->status === PartnerStatus::Active ? (int) $this->priceGroup?->discount_percent : 0;
    }

    /** @param Builder<self> $query  adds `owed`, `overdue` and `open` (qəpik) */
    public function scopeWithBalance(Builder $query): void
    {
        $unpaid = fn (string $where) => '(select coalesce(sum('.Order::unpaidSql().'), 0) from orders'
            ." where orders.partner_id = partners.id and {$where})";
        $today = now(config('app.shop_timezone'))->toDateString();

        if ($query->getQuery()->columns === null) {
            $query->select('partners.*');
        }
        $query->selectSub($unpaid("orders.status = 'delivered'"), 'owed')
            ->selectSub($unpaid("orders.status = 'delivered' and orders.due_on < '{$today}'"), 'overdue')
            ->selectSub($unpaid("orders.status not in ('delivered', 'cancelled')"), 'open');
    }

    /**
     * With the card: how much it buys — orders this month (by delivery day, not cancelled), all orders, the last
     * delivery day.
     */
    public function scopeWithStats(Builder $query): void
    {
        $month = now(config('app.shop_timezone'))->startOfMonth()->toDateString();
        $orders = fn (string $what, string $where = 'true') => "(select {$what} from orders where orders.partner_id = partners.id and orders.status <> 'cancelled' and {$where})";

        if ($query->getQuery()->columns === null) {
            $query->select('partners.*');
        }
        $query->selectRaw($orders('coalesce(sum(orders.total), 0)', "orders.delivery_date >= '{$month}'").' as month_total')
            ->selectRaw($orders('count(*)').' as orders_count')
            ->selectRaw($orders('max(orders.delivery_date)').' as last_order_on');
    }

    /** @return array{owed: int, overdue: int, open: int} */
    public function balance(): array
    {
        $row = static::query()->select('partners.id')->withBalance()->whereKey($this->id)->first();

        return ['owed' => (int) $row->owed, 'overdue' => (int) $row->overdue, 'open' => (int) $row->open];
    }
}

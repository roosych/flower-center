<?php

namespace App\Models;

use App\Enums\Fulfilment;
use App\Enums\Locale;
use App\Enums\OrderSource;
use App\Enums\OrderStatus;
use App\Enums\PaymentStatus;
use App\Support\Storefront;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Image\Enums\Fit;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\Translatable\HasTranslations;

/**
 * An order: who, for whom, what, when and where, and how it is paid. Prices, names, the zone and the window are
 * copied in when it is placed, so it reads the same whatever later happens to the catalog. Money in qəpik.
 * Filled only by App\Actions\Orders\SaveOrder; the status changes by ChangeOrderStatus.
 */
class Order extends Model implements HasMedia
{
    use HasTranslations, InteractsWithMedia, LogsActivity;

    protected $guarded = ['id', 'number', 'public_token'];

    public array $translatable = ['zone_name'];

    protected static function booted(): void
    {
        // The key of the customer's page of the order: random, since the numbers run in a row.
        static::creating(function (self $order) {
            $order->public_token ??= Str::random(10);
        });
    }

    /**
     * The made bouquet, photographed before it leaves (from the florist in Telegram or uploaded in the panel): one,
     * a new one replaces it. Its whole frame kept (not cropped): the customer sees it on the order's page.
     */
    public function registerMediaCollections(): void
    {
        $this->addMediaCollection('bouquet')
            ->singleFile()
            ->acceptsMimeTypes(['image/jpeg', 'image/png', 'image/webp'])
            ->registerMediaConversions(function (?Media $media = null) {
                $this->addMediaConversion('thumb')->fit(Fit::Max, 400, 400)->format('webp')->nonQueued();
                $this->addMediaConversion('large')->fit(Fit::Max, 1600, 1600)->format('webp')->nonQueued();
            });
    }

    /** The customer's page of the order on the site: what it is now, without the prices (`/{locale}/o/{token}`). */
    public function statusUrl(Locale $locale): string
    {
        return Storefront::url($locale, 'o/'.$this->public_token);
    }

    protected function casts(): array
    {
        return [
            'number' => 'integer',
            'status' => OrderStatus::class,
            'source' => OrderSource::class,
            'fulfilment' => Fulfilment::class,
            'payment_status' => PaymentStatus::class,
            'send_photo' => 'boolean',
            'address_from_recipient' => 'boolean',
            'notify' => 'boolean',
            'telegram_message_id' => 'integer',
            'delivery_date' => 'date:Y-m-d',
            'lat' => 'float',
            'lng' => 'float',
            'items_total' => 'integer',
            'delivery_price' => 'integer',
            'slot_price' => 'integer',
            'discount' => 'integer',
            'total' => 'integer',
            'status_changed_at' => 'datetime',
            'delivered_at' => 'datetime',
            'due_on' => 'date:Y-m-d',
            'cancelled_at' => 'datetime',
        ];
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logOnly([
                'status', 'cancel_reason', 'customer_name', 'customer_phone', 'recipient_name', 'recipient_phone',
                'delivery_date', 'slot_from', 'address', 'address_from_recipient', 'card_text', 'staff_note', 'notify', 'total', 'payment_status', 'florist_id', 'courier_id', 'partner_id', 'due_on',
            ])
            ->logOnlyDirty()
            ->dontLogEmptyChanges();
    }

    /** "#1001": what the activity log and messages call it. */
    protected function name(): Attribute
    {
        return Attribute::get(fn () => '#'.$this->number);
    }

    /** A wholesale order: the partner it is for. */
    public function partner(): BelongsTo
    {
        return $this->belongsTo(Partner::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(OrderItem::class)->orderBy('position');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class)->orderBy('id');
    }

    /** What the order takes from the stock (see App\Actions\Stock\SyncOrderStock). */
    public function stockNeeds(): HasMany
    {
        return $this->hasMany(OrderStock::class);
    }

    public function paymentMethod(): BelongsTo
    {
        return $this->belongsTo(PaymentMethod::class);
    }

    public function zone(): BelongsTo
    {
        return $this->belongsTo(DeliveryZone::class, 'delivery_zone_id');
    }

    public function slot(): BelongsTo
    {
        return $this->belongsTo(DeliverySlot::class, 'delivery_slot_id');
    }

    public function florist(): BelongsTo
    {
        return $this->belongsTo(User::class, 'florist_id');
    }

    public function courier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'courier_id');
    }

    /** @param Builder<self> $query */
    public function scopeNotCancelled(Builder $query): void
    {
        $query->where('status', '!=', OrderStatus::Cancelled->value);
    }

    /** "10:00", whatever the database returns. */
    public function slotFrom(): ?string
    {
        return $this->slot_from ? substr((string) $this->slot_from, 0, 5) : null;
    }

    public function slotTo(): ?string
    {
        return $this->slot_to ? substr((string) $this->slot_to, 0, 5) : null;
    }

    /** What is still owed for an order, as SQL over `orders` (mirrors total − paidAmount()). */
    public static function unpaidSql(): string
    {
        return '(orders.total - coalesce((select sum(payments.amount) from payments where payments.order_id = orders.id'
            ." and payments.status in ('paid', 'partially_refunded')), 0))";
    }

    /** A partner's delivered order not paid by its day. */
    public function isOverdue(): bool
    {
        return $this->due_on !== null && $this->payment_status !== PaymentStatus::Paid
            && $this->due_on->toDateString() < now(config('app.shop_timezone'))->toDateString();
    }

    /** Paid so far, less refunds: what the shop holds for it. */
    /**
     * Inside a transaction: waits for whoever else is changing this order (a double click, two people on the board),
     * then reads it as they left it, so what is checked and written next is not decided on a stale copy.
     */
    public function lockForChange(): static
    {
        $fresh = static::query()->whereKey($this->getKey())->lockForUpdate()->firstOrFail();
        $this->setRawAttributes($fresh->getAttributes(), true);
        $this->setRelations([]);

        return $this;
    }

    public function paidAmount(): int
    {
        return (int) $this->payments->filter(fn (Payment $p) => $p->status->isPaid())->sum('amount');
    }

    /** The order's payment status from its payments: paid once they cover the total. */
    public function refreshPaymentStatus(): void
    {
        $this->load('payments');
        $statuses = $this->payments->pluck('status');
        $this->payment_status = match (true) {
            $this->total > 0 && $this->paidAmount() >= $this->total => PaymentStatus::Paid,
            $this->total === 0 => PaymentStatus::Paid,
            $this->status === OrderStatus::Cancelled && $this->paidAmount() === 0 => PaymentStatus::Cancelled,
            $statuses->contains(PaymentStatus::Refunded) && $this->paidAmount() === 0 => PaymentStatus::Refunded,
            default => PaymentStatus::Pending,
        };
        $this->save();
    }
}

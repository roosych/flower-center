<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Money a partner brought in at once (cash, a bank transfer), spread over its unpaid orders, oldest first:
 * each share is a paid `payments` row of that order. Made and undone only by App\Actions\Partners\ReceivePartnerPayment.
 */
class PartnerPayment extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['amount' => 'integer', 'paid_on' => 'date:Y-m-d'];
    }

    /** "№12": what the activity log calls it. */
    public function getNameAttribute(): string
    {
        return '№'.$this->id;
    }

    public function partner(): BelongsTo
    {
        return $this->belongsTo(Partner::class);
    }

    public function method(): BelongsTo
    {
        return $this->belongsTo(PaymentMethod::class, 'payment_method_id');
    }

    public function receiver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'received_by')->withTrashed();
    }

    /** Its shares, one per order it paid. */
    public function shares(): HasMany
    {
        return $this->hasMany(Payment::class);
    }
}

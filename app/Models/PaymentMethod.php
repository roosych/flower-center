<?php

namespace App\Models;

use App\Payments\Contracts\PaymentGateway;
use App\Payments\PaymentGateways;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Translatable\HasTranslations;

/**
 * A way to pay the customer chooses at checkout ("Nağd / Наличными", later "Kartla onlayn / Картой онлайн"),
 * taken by a gateway. The gateway's keys live in `settings`, encrypted, and are never logged.
 */
#[Fillable(['gateway', 'is_active', 'position'])]
class PaymentMethod extends Model
{
    use HasTranslations, LogsActivity;

    public array $translatable = ['name', 'description'];

    protected $hidden = ['settings'];

    protected function casts(): array
    {
        return ['settings' => 'encrypted:array', 'is_active' => 'boolean', 'position' => 'integer'];
    }

    protected static function booted(): void
    {
        static::creating(function (self $method) {
            $method->position = $method->position ?: (int) static::query()->max('position') + 1;
        });
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logOnly(['name', 'description', 'gateway', 'is_active'])->logOnlyDirty()->dontLogEmptyChanges();
    }

    /** @param Builder<self> $query */
    public function scopeOrdered(Builder $query): void
    {
        $query->orderBy('position')->orderBy('id');
    }

    /** The gateway, ready to take money with this method's keys. */
    public function paymentGateway(): PaymentGateway
    {
        return app(PaymentGateways::class)->for($this);
    }
}

<?php

namespace App\Models;

use App\Enums\Locale;
use App\Enums\PartnerRole;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;

/**
 * A person of a partner, who signs in to the partner app by phone and SMS code (no password).
 * Their tokens work only on /api/v1/partner/*, never in the admin panel.
 */
#[Fillable(['partner_id', 'name', 'phone', 'role', 'locale', 'is_active', 'last_login_at'])]
class PartnerUser extends Authenticatable
{
    use HasApiTokens, LogsActivity;

    /** Sign-in by SMS lasts this long on a device, extended while it is used. */
    public const TOKEN_DAYS = 90;

    protected function casts(): array
    {
        return [
            'role' => PartnerRole::class,
            'locale' => Locale::class,
            'is_active' => 'boolean',
            'last_login_at' => 'datetime',
        ];
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logOnly(['name', 'phone', 'role', 'is_active'])->logOnlyDirty()->dontLogEmptyChanges();
    }

    public function partner(): BelongsTo
    {
        return $this->belongsTo(Partner::class);
    }
}

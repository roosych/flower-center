<?php

namespace App\Models;

use App\Enums\Locale;
use App\Enums\Permission;
use App\Notifications\ResetPasswordNotification;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Permission\Traits\HasRoles;

/**
 * A member of the shop's staff who works in the admin panel. Storefront customers will be a separate model.
 */
#[Fillable(['name', 'email', 'phone', 'telegram_id', 'password', 'locale', 'is_super_admin', 'is_active'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, HasRoles, LogsActivity, Notifiable, SoftDeletes;

    /** Roles and permissions are checked against the one guard of the panel, whichever guard authenticated. */
    protected string $guard_name = 'web';

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'password' => 'hashed',
            'locale' => Locale::class,
            'is_super_admin' => 'boolean',
            'is_active' => 'boolean',
            'telegram_id' => 'integer',
        ];
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logOnly(['name', 'email', 'phone', 'telegram_id', 'locale', 'is_super_admin', 'is_active'])
            ->logOnlyDirty()
            ->dontLogEmptyChanges();
    }

    /** @param Builder<self> $query */
    public function scopeSearch(Builder $query, string $term): void
    {
        $like = '%'.str_replace(['%', '_'], ['\%', '\_'], $term).'%';

        $query->where(fn (Builder $q) => $q
            ->where('name', 'ilike', $like)
            ->orWhere('email', 'ilike', $like)
            ->orWhere('phone', 'ilike', $like));
    }

    /** Every permission this person has, through roles or full access. */
    public function permissionNames(): array
    {
        if ($this->is_super_admin) {
            return Permission::values();
        }

        return $this->getAllPermissions()->pluck('name')->values()->all();
    }

    /**
     * Of these permissions, the ones this person does not have (none for full access). Nobody without full access
     * hands out, or manages someone holding, what they do not have themselves.
     *
     * @param  iterable<string>  $names
     * @return list<string>
     */
    public function missingPermissions(iterable $names): array
    {
        if ($this->is_super_admin) {
            return [];
        }

        return array_values(array_diff(array_unique([...$names]), $this->permissionNames()));
    }

    /** Whether this person has every permission the other one has: only then may they change or remove them. */
    public function covers(User $other): bool
    {
        return $this->is_super_admin || ($this->missingPermissions($other->permissionNames()) === [] && ! $other->is_super_admin);
    }

    /** "Заказы — изменять, Склад — смотреть": permissions named for a message. */
    public static function permissionLabels(array $names): string
    {
        return collect($names)->map(fn (string $name) => Permission::tryFrom($name)?->label() ?? $name)->implode(', ');
    }

    /**
     * The reset link leads to the admin panel (the API has no pages of its own).
     */
    public function sendPasswordResetNotification(#[\SensitiveParameter] $token): void
    {
        $this->notify(new ResetPasswordNotification($token));
    }
}

<?php

namespace App\Models;

use App\Enums\Locale;
use App\Enums\Permission;
use App\Notifications\ResetPasswordNotification;
use App\Support\TextSearch;
use Carbon\CarbonInterface;
use Database\Factories\UserFactory;
use Illuminate\Contracts\Encryption\DecryptException;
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
#[Hidden(['password', 'remember_token', 'invite_token'])]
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
            'invited_at' => 'datetime',
            'invite_token' => 'encrypted',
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

    /** How long an invitation link works. */
    public const INVITE_DAYS = 7;

    /** Invited and not yet joined: no password of their own yet, so they cannot sign in. */
    public function isInvited(): bool
    {
        return $this->password === null;
    }

    /** When the current invitation link stops working (null: no link). */
    public function inviteExpiresAt(): ?CarbonInterface
    {
        return $this->getRawOriginal('invite_token') !== null && $this->invited_at !== null ? $this->invited_at->copy()->addDays(self::INVITE_DAYS) : null;
    }

    /**
     * The invitation link, while it still works. The token rides in the fragment (`#token=…`): browsers never send it
     * to a server, so it stays out of access logs, proxies and Referer headers.
     */
    public function inviteUrl(): ?string
    {
        $expires = $this->inviteExpiresAt();
        $token = $this->inviteToken();
        if ($expires === null || $expires->isPast() || $token === null) {
            return null;
        }

        return self::panelLink('invite', ['token' => $token, 'email' => $this->email]);
    }

    /** The invitation token in plain text; null if none or it can no longer be read (APP_KEY changed without the old one). */
    public function inviteToken(): ?string
    {
        try {
            return $this->invite_token;
        } catch (DecryptException) {
            return null;
        }
    }

    /** A page of the admin panel with secrets in the fragment, not the query (see inviteUrl()). */
    public static function panelLink(string $page, array $secrets): string
    {
        return rtrim((string) config('app.admin_url'), '/').'/'.$page.'#'.http_build_query($secrets);
    }

    /** @param Builder<self> $query */
    public function scopeSearch(Builder $query, mixed $term): void
    {
        $like = TextSearch::like(TextSearch::typed($term));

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

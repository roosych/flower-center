<?php

namespace App\Actions\Auth;

use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Checks an email and password. Five wrong tries per email and address lock that pair for a minute.
 * The same answer for an unknown email and a wrong password, so the form does not reveal who works here.
 */
class AuthenticateUserAction
{
    private const MAX_ATTEMPTS = 5;

    /**
     * A hash of nothing in particular, made once with the current settings (a change of BCRYPT_ROUNDS makes a new one),
     * so checking it costs as much as checking a real one.
     */
    private static function dummyHash(): string
    {
        return Cache::rememberForever('auth.dummy-hash.'.md5(serialize(config('hashing'))), fn () => Hash::make(Str::random(40)));
    }

    public function handle(string $email, #[\SensitiveParameter] string $password, string $ip): User
    {
        $key = 'login:'.Str::lower($email).'|'.$ip;

        if (RateLimiter::tooManyAttempts($key, self::MAX_ATTEMPTS)) {
            throw ValidationException::withMessages([
                'email' => __('auth.throttle', ['seconds' => RateLimiter::availableIn($key)]),
            ])->status(429);
        }

        $user = User::query()->where('email', Str::lower($email))->first();

        // Without a user (or a password) a hash is still checked: an unknown email must not answer faster.
        $hash = $user?->password ?? self::dummyHash();
        if (! Hash::check($password, $hash) || $user?->password === null) {
            RateLimiter::hit($key, 60);

            throw ValidationException::withMessages(['email' => __('auth.failed')]);
        }

        if (! $user->is_active) {
            throw ValidationException::withMessages(['email' => __('auth.inactive')]);
        }

        RateLimiter::clear($key);
        $user->forceFill(['last_login_at' => now()])->saveQuietly();

        return $user;
    }
}

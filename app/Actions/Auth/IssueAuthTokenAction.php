<?php

namespace App\Actions\Auth;

use App\Models\User;
use Laravel\Sanctum\NewAccessToken;

/** One token per sign-in (browser or device); it expires after the days in config/sanctum.php. */
class IssueAuthTokenAction
{
    public function handle(User $user, string $deviceName): NewAccessToken
    {
        $minutes = config('sanctum.expiration');

        return $user->createToken(
            mb_substr($deviceName, 0, 255),
            ['*'],
            $minutes ? now()->addMinutes((int) $minutes) : null,
        );
    }
}

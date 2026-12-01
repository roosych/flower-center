<?php

namespace App\Actions\Partners;

use App\Models\PartnerUser;
use Laravel\Sanctum\NewAccessToken;

/** A partner's person signed in on a device: a token for 90 days, extended while it is used. */
class SignInPartnerUser
{
    public function handle(PartnerUser $user, string $device): NewAccessToken
    {
        $user->forceFill(['last_login_at' => now()])->saveQuietly();

        return $user->createToken(mb_substr($device, 0, 255), ['partner'], now()->addDays(PartnerUser::TOKEN_DAYS));
    }
}

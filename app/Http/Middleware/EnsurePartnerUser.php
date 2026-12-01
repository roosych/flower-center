<?php

namespace App\Http\Middleware;

use App\Enums\PartnerStatus;
use App\Models\PartnerUser;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The partner app's routes: only a partner's person, active, of a partner that is not blocked. A sign-in that is
 * used keeps living: its end moves forward (at most once a day).
 */
class EnsurePartnerUser
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (! $user instanceof PartnerUser) {
            abort(401);
        }
        if (! $user->is_active || $user->partner->status === PartnerStatus::Blocked) {
            $user->currentAccessToken()?->delete();
            abort(401, __('partners.blocked'));
        }

        $token = $user->currentAccessToken();
        $until = now()->addDays(PartnerUser::TOKEN_DAYS);
        if ($token && method_exists($token, 'forceFill') && $token->expires_at?->lt($until->copy()->subDay())) {
            $token->forceFill(['expires_at' => $until])->save();
        }

        return $next($request);
    }
}

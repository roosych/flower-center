<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * A deactivated person's tokens are revoked at once; this is the second lock in case one slipped through.
 */
class EnsureUserIsActive
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        // The panel is for staff: a partner's token opens nothing here.
        if ($user !== null && ! $user instanceof User) {
            abort(401);
        }
        if ($user !== null && ! $user->is_active) {
            $user->currentAccessToken()?->delete();
            abort(401, __('auth.inactive'));
        }

        return $next($request);
    }
}

<?php

namespace App\Http\Middleware;

use App\Enums\Locale;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Answers in the person's language: the one chosen in their profile when signed in, otherwise the one
 * the client asks for in Accept-Language (the admin panel forwards its language cookie), Russian otherwise.
 */
class SetRequestLocale
{
    public function handle(Request $request, Closure $next): Response
    {
        $chosen = $request->user('sanctum')?->locale;
        // The first of the client's languages we have ("az-AZ" counts as "az"). Symfony's getPreferredLanguage()
        // would answer our first language for any other one ("en"), so it is not used here.
        $asked = collect($request->getLanguages())
            ->map(fn (string $language) => Locale::tryFrom(strtolower(strtok($language, '_-'))))
            ->first(fn (?Locale $locale) => $locale !== null);

        app()->setLocale(($chosen ?? $asked ?? Locale::INTERFACE_DEFAULT)->value);

        return $next($request);
    }
}

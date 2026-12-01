<?php

namespace App\Support;

use App\Enums\Locale;
use Illuminate\Http\Request;

/** Addresses on the storefront (Next.js): every page lives under its language, /az/… and /ru/…. */
class Storefront
{
    public static function url(Locale $locale, string $path = ''): string
    {
        return rtrim((string) config('app.storefront_url'), '/').'/'.$locale->value.($path !== '' ? '/'.ltrim($path, '/') : '');
    }

    /** The call comes from the storefront's own server (it holds the shared key). */
    public static function fromServer(Request $request): bool
    {
        $key = (string) config('app.storefront_key');

        return $key !== '' && hash_equals($key, (string) $request->header('X-Storefront-Key'));
    }

    /**
     * Who is placing the order: the visitor the storefront's server names, else the address the request came from.
     * Only the storefront's server is believed (anyone else could name any address).
     */
    public static function visitorIp(Request $request): ?string
    {
        $named = self::fromServer($request) ? $request->header('X-Visitor-Ip') : null;

        return filter_var($named, FILTER_VALIDATE_IP) ? $named : $request->ip();
    }

    /** The language a storefront request asks for (`?locale=`), Azerbaijani by default. */
    public static function locale(mixed $requested): Locale
    {
        // `?locale[]=` arrives as an array: not a language either.
        return (is_string($requested) ? Locale::tryFrom($requested) : null) ?? Locale::CONTENT_DEFAULT;
    }
}

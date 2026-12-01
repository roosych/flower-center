<?php

namespace App\Support;

/**
 * A link the owner puts on the site (a story's button, the bar on top): a path of the site ("/ru/catalog/…") or a
 * full http(s) address. A path must not start with "//" or "/\": browsers read those as another site's address
 * ("//evil.az"), so a link that looks like ours would lead away.
 */
class SiteLink
{
    public const RULE = 'regex:~^(/(?![/\\\\])[^\s]*|https?://[^\s]+)$~';
}

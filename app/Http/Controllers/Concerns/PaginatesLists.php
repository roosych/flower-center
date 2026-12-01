<?php

namespace App\Http\Controllers\Concerns;

use Illuminate\Http\Request;

/** Every list in the admin panel: ?per_page=1..100 (25 by default), ?page=N. */
trait PaginatesLists
{
    protected function perPage(Request $request, int $default = 25): int
    {
        return max(1, min(100, $request->integer('per_page', $default)));
    }
}

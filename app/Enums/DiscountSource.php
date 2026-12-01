<?php

namespace App\Enums;

/** Which discount a line got: the retail sale or the partner's group (never both: the better one). */
enum DiscountSource: string
{
    case Sale = 'sale';
    case Partner = 'partner';
}

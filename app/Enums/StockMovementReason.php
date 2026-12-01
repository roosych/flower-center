<?php

namespace App\Enums;

/** Why a quantity moved: a document (receipt, write-off, count) or an order taking or giving back what it uses. */
enum StockMovementReason: string
{
    case Receipt = 'receipt';
    case WriteOff = 'write_off';
    case Count = 'count';
    case Order = 'order';
}

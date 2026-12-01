<?php

namespace App\Enums;

/** How the bouquet reaches the customer: brought by a courier, or picked up at the shop. */
enum Fulfilment: string
{
    case Delivery = 'delivery';
    case Pickup = 'pickup';
}

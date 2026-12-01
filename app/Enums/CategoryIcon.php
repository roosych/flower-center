<?php

namespace App\Enums;

/**
 * Line icons of the storefront: next to a category's name (menu, mobile chips, small tiles) and on the promises.
 * The values are lucide icon names: the admin panel and the storefront draw them with lucide.
 * A photo (the category's image) is what the home page tiles show; the icon is the compact form.
 */
enum CategoryIcon: string
{
    case Flower = 'flower';
    case Flower2 = 'flower-2';
    case Rose = 'rose';
    case Leaf = 'leaf';
    case LeafyGreen = 'leafy-green';
    case Sprout = 'sprout';
    case Shrub = 'shrub';
    case Clover = 'clover';
    case TreeDeciduous = 'tree-deciduous';
    case TreePine = 'tree-pine';
    case Wheat = 'wheat';
    case Feather = 'feather';
    case Cherry = 'cherry';
    case Citrus = 'citrus';
    case Gift = 'gift';
    case Package = 'package-open';
    case Box = 'box';
    case Basket = 'shopping-basket';
    case Heart = 'heart';
    case HandHeart = 'hand-heart';
    case CalendarHeart = 'calendar-heart';
    case Cake = 'cake';
    case CakeSlice = 'cake-slice';
    case Baby = 'baby';
    case Balloon = 'balloon';
    case PartyPopper = 'party-popper';
    case Church = 'church';
    case Gem = 'gem';
    case Crown = 'crown';
    case Sparkles = 'sparkles';
    case Star = 'star';
    case Medal = 'medal';
    case Ribbon = 'ribbon';
    case Sun = 'sun';
    case MoonStar = 'moon-star';
    case Snowflake = 'snowflake';
    case Candy = 'candy';
    case Cookie = 'cookie';
    case Wine = 'wine';

    // Service: for the storefront's promises ("Delivery in 3 hours", "Photo before delivery").
    case Truck = 'truck';
    case Camera = 'camera';
    case Clock = 'clock';
    case Timer = 'timer';
    case ShieldCheck = 'shield-check';
    case BadgeCheck = 'badge-check';
    case ThumbsUp = 'thumbs-up';
    case Smile = 'smile';
    case Phone = 'phone';
    case MapPin = 'map-pin';
    case CreditCard = 'credit-card';
    case Wallet = 'wallet';

    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $icon) => $icon->value, self::cases());
    }
}

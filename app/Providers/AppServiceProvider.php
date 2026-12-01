<?php

namespace App\Providers;

use App\Messaging\Contracts\TelegramSender;
use App\Messaging\Contracts\WhatsAppSender;
use App\Models\Attribute;
use App\Models\Category;
use App\Models\Customer;
use App\Models\DeliverySlot;
use App\Models\DeliveryZone;
use App\Models\FlowerColor;
use App\Models\MessageTemplate;
use App\Models\Order;
use App\Models\Packaging;
use App\Models\Page;
use App\Models\Partner;
use App\Models\PartnerPayment;
use App\Models\PartnerUser;
use App\Models\PaymentMethod;
use App\Models\PriceGroup;
use App\Models\Product;
use App\Models\Role;
use App\Models\Setting;
use App\Models\StockDocument;
use App\Models\StockItem;
use App\Models\Story;
use App\Models\StorySlide;
use App\Models\Tag;
use App\Models\User;
use App\Sms\Contracts\SmsSender;
use App\Support\ShareImage;
use App\Support\Storefront;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\Middleware\TrustProxies;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\Sanctum;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // The SMS provider chosen in config/sms.php; one instance, so tests can read what was sent.
        $this->app->singleton(SmsSender::class, fn ($app) => $app->make(config('sms.drivers.'.config('sms.driver'))));
        // The same for WhatsApp (config/whatsapp.php).
        $this->app->singleton(WhatsAppSender::class, fn ($app) => $app->make(config('whatsapp.drivers.'.config('whatsapp.driver'))));
        // And the staff group in Telegram (config/telegram.php).
        $this->app->singleton(TelegramSender::class, fn ($app) => $app->make(config('telegram.drivers.'.config('telegram.driver'))));
    }

    public function boot(): void
    {
        Model::shouldBeStrict(! $this->app->isProduction());

        // Short names instead of class names in polymorphic columns (activity log, media, …): the API shows them.
        Relation::enforceMorphMap([
            'user' => User::class,
            'role' => Role::class,
            'setting' => Setting::class,
            'category' => Category::class,
            'tag' => Tag::class,
            'attribute' => Attribute::class,
            'product' => Product::class,
            'packaging' => Packaging::class,
            'flower_color' => FlowerColor::class,
            'delivery_zone' => DeliveryZone::class,
            'delivery_slot' => DeliverySlot::class,
            'payment_method' => PaymentMethod::class,
            'order' => Order::class,
            'stock_item' => StockItem::class,
            'stock_document' => StockDocument::class,
            'partner' => Partner::class,
            'partner_user' => PartnerUser::class,
            'price_group' => PriceGroup::class,
            'partner_payment' => PartnerPayment::class,
            'customer' => Customer::class,
            'message_template' => MessageTemplate::class,
            'story' => Story::class,
            'story_slide' => StorySlide::class,
            'page' => Page::class,
        ]);

        // A photo's share picture (made beside its files) goes with it: the media library removes only files it knows.
        Media::deleting(fn (Media $media) => ShareImage::forget($media));

        if (config('app.trusted_proxies') !== []) {
            TrustProxies::at(config('app.trusted_proxies'));
        }

        // The storefront's API. Its server's page reads are not limited: every visitor's page comes from that one
        // address, and a shared limit took the whole site down. What it does for one visitor (the checkout's sums,
        // days, windows) is limited per visitor; anyone else calling the API directly — per address.
        RateLimiter::for('store', function (Request $request) {
            if (! Storefront::fromServer($request)) {
                return Limit::perMinute(120)->by('store|'.$request->ip());
            }

            return $request->hasHeader('X-Visitor-Ip') ? Limit::perMinute(60)->by('store-visitor|'.Storefront::visitorIp($request)) : Limit::none();
        });
        // Placing orders on the storefront: its own counter per visitor, apart from the reading limit.
        RateLimiter::for('checkout', fn (Request $request) => Limit::perMinute(10)->by('checkout|'.Storefront::visitorIp($request)));

        // A partner signs in by SMS once in a long while: their token lives by its own date (extended while used),
        // not by the panel's fixed lifetime.
        Sanctum::authenticateAccessTokensUsing(fn ($token, bool $valid) => $token->tokenable_type === 'partner_user'
            ? $token->expires_at !== null && $token->expires_at->isFuture()
            : $valid);
        RateLimiter::for('partner-code', fn (Request $request) => [
            Limit::perMinute(10)->by('partner-code|'.$request->ip()),
            Limit::perHour(30)->by('partner-code-h|'.$request->ip()),
        ]);

        // Full access: every check passes, whatever the roles.
        Gate::before(fn (User $user) => $user->is_super_admin ? true : null);
    }
}

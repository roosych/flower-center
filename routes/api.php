<?php

use App\Enums\MessageChannel;
use App\Enums\MessageEvent;
use App\Http\Controllers\Api\TelegramWebhookController;
use App\Http\Controllers\Api\V1\Admin\ActivityController;
use App\Http\Controllers\Api\V1\Admin\AttributeController;
use App\Http\Controllers\Api\V1\Admin\CategoryController;
use App\Http\Controllers\Api\V1\Admin\CustomerController;
use App\Http\Controllers\Api\V1\Admin\DashboardController;
use App\Http\Controllers\Api\V1\Admin\DeliveryController;
use App\Http\Controllers\Api\V1\Admin\FlowerColorController;
use App\Http\Controllers\Api\V1\Admin\InvitationController;
use App\Http\Controllers\Api\V1\Admin\MessageController;
use App\Http\Controllers\Api\V1\Admin\OrderController;
use App\Http\Controllers\Api\V1\Admin\PackagingController;
use App\Http\Controllers\Api\V1\Admin\PageController;
use App\Http\Controllers\Api\V1\Admin\PartnerController;
use App\Http\Controllers\Api\V1\Admin\PasswordResetController;
use App\Http\Controllers\Api\V1\Admin\PaymentMethodController;
use App\Http\Controllers\Api\V1\Admin\PermissionController;
use App\Http\Controllers\Api\V1\Admin\PriceController;
use App\Http\Controllers\Api\V1\Admin\PriceGroupController;
use App\Http\Controllers\Api\V1\Admin\ProductController;
use App\Http\Controllers\Api\V1\Admin\ProfileController;
use App\Http\Controllers\Api\V1\Admin\ReportController;
use App\Http\Controllers\Api\V1\Admin\RoleController;
use App\Http\Controllers\Api\V1\Admin\SessionController;
use App\Http\Controllers\Api\V1\Admin\SettingsController;
use App\Http\Controllers\Api\V1\Admin\StockController;
use App\Http\Controllers\Api\V1\Admin\StoryController;
use App\Http\Controllers\Api\V1\Admin\TagController;
use App\Http\Controllers\Api\V1\Admin\UserController;
use App\Http\Controllers\Api\V1\Partner\AuthController as PartnerAuthController;
use App\Http\Controllers\Api\V1\Store\CatalogController;
use App\Http\Controllers\Api\V1\Store\DeliveryController as StoreDeliveryController;
use App\Http\Controllers\Api\V1\Store\OrderController as StoreOrderController;
use App\Http\Controllers\Api\V1\Store\PageController as StorePageController;
use App\Http\Controllers\Api\V1\Store\PaymentMethodController as StorePaymentMethodController;
use App\Http\Controllers\Api\V1\Store\ProductController as StoreProductController;
use App\Http\Controllers\Api\V1\Store\SiteController;
use App\Http\Controllers\Api\V1\Store\StoryController as StoreStoryController;
use Illuminate\Support\Facades\Route;

/*
 * The admin panel API. The storefront will get its own /api/v1/store/* routes over the same models.
 */
Route::prefix('v1/admin')->name('admin.')->group(function () {
    Route::middleware('throttle:10,1')->group(function () {
        Route::post('auth/login', [SessionController::class, 'store'])->name('auth.login');
        Route::post('auth/forgot-password', [PasswordResetController::class, 'store'])->name('auth.forgot-password');
        Route::post('auth/reset-password', [PasswordResetController::class, 'update'])->name('auth.reset-password');
        Route::post('auth/invitation/check', [InvitationController::class, 'show'])->name('auth.invitation.check');
        Route::post('auth/invitation', [InvitationController::class, 'accept'])->name('auth.invitation.accept');
    });
    // The logo on the sign-in page and in the panel's sidebar: public, as on the storefront.
    Route::get('brand', [SettingsController::class, 'brand'])->middleware('throttle:60,1')->name('brand');

    Route::middleware(['auth:sanctum', 'active'])->group(function () {
        Route::post('auth/logout', [SessionController::class, 'destroy'])->name('auth.logout');

        Route::get('me', [ProfileController::class, 'show'])->name('me.show');
        Route::patch('me', [ProfileController::class, 'update'])->name('me.update');
        Route::put('me/password', [ProfileController::class, 'updatePassword'])->name('me.password');
        Route::get('me/sessions', [ProfileController::class, 'sessions'])->name('me.sessions');
        Route::delete('me/sessions/{session}', [ProfileController::class, 'destroySession'])->whereNumber('session')->name('me.sessions.destroy');

        Route::post('users/{user}/restore', [UserController::class, 'restore'])->whereNumber('user')->name('users.restore');
        Route::middleware('throttle:10,1')->group(function () {
            Route::post('users/{user}/invitation', [InvitationController::class, 'resend'])->name('users.invitation');
            Route::post('users/{user}/invitation-link', [InvitationController::class, 'link'])->name('users.invitation-link');
            Route::post('users/{user}/password-reset', [InvitationController::class, 'passwordReset'])->name('users.password-reset');
        });
        Route::apiResource('users', UserController::class);

        Route::get('permissions', [PermissionController::class, 'index'])->name('permissions.index');
        Route::apiResource('roles', RoleController::class);

        Route::get('activity', [ActivityController::class, 'index'])->name('activity.index');

        Route::get('settings', [SettingsController::class, 'show'])->name('settings.show');
        Route::patch('settings', [SettingsController::class, 'update'])->name('settings.update');
        Route::post('settings/og-image', [SettingsController::class, 'uploadOgImage'])->name('settings.og-image.store');
        Route::delete('settings/og-image', [SettingsController::class, 'deleteOgImage'])->name('settings.og-image.destroy');
        Route::post('settings/logo', [SettingsController::class, 'uploadLogo'])->name('settings.logo.store');
        Route::delete('settings/logo', [SettingsController::class, 'deleteLogo'])->name('settings.logo.destroy');
        Route::post('settings/favicon', [SettingsController::class, 'uploadFavicon'])->name('settings.favicon.store');
        Route::delete('settings/favicon', [SettingsController::class, 'deleteFavicon'])->name('settings.favicon.destroy');

        Route::post('categories/reorder', [CategoryController::class, 'reorder'])->name('categories.reorder');
        Route::post('categories/{category}/media/{collection}', [CategoryController::class, 'uploadMedia'])->whereNumber('category')->whereIn('collection', ['image', 'banner'])->name('categories.media.store');
        Route::delete('categories/{category}/media/{collection}', [CategoryController::class, 'deleteMedia'])->whereNumber('category')->whereIn('collection', ['image', 'banner'])->name('categories.media.destroy');
        Route::apiResource('categories', CategoryController::class);

        Route::post('tags/reorder', [TagController::class, 'reorder'])->name('tags.reorder');
        Route::post('tags/{tag}/media/{collection}', [TagController::class, 'uploadMedia'])->whereNumber('tag')->whereIn('collection', ['image', 'banner'])->name('tags.media.store');
        Route::delete('tags/{tag}/media/{collection}', [TagController::class, 'deleteMedia'])->whereNumber('tag')->whereIn('collection', ['image', 'banner'])->name('tags.media.destroy');
        Route::apiResource('tags', TagController::class);

        Route::post('attributes/reorder', [AttributeController::class, 'reorder'])->name('attributes.reorder');
        Route::apiResource('attributes', AttributeController::class);

        Route::post('packagings/reorder', [PackagingController::class, 'reorder'])->name('packagings.reorder');
        Route::post('packagings/{packaging}/image', [PackagingController::class, 'uploadImage'])->whereNumber('packaging')->name('packagings.image.store');
        Route::delete('packagings/{packaging}/image', [PackagingController::class, 'deleteImage'])->whereNumber('packaging')->name('packagings.image.destroy');
        Route::apiResource('packagings', PackagingController::class)->except('show');

        Route::post('stories/reorder', [StoryController::class, 'reorder'])->name('stories.reorder');
        Route::post('stories/{story}/cover', [StoryController::class, 'uploadCover'])->whereNumber('story')->name('stories.cover.store');
        Route::delete('stories/{story}/cover', [StoryController::class, 'deleteCover'])->whereNumber('story')->name('stories.cover.destroy');
        Route::post('stories/{story}/slides', [StoryController::class, 'storeSlide'])->whereNumber('story')->name('stories.slides.store');
        Route::post('stories/{story}/slides/reorder', [StoryController::class, 'reorderSlides'])->whereNumber('story')->name('stories.slides.reorder');
        Route::patch('stories/{story}/slides/{slide}', [StoryController::class, 'updateSlide'])->whereNumber(['story', 'slide'])->name('stories.slides.update');
        Route::delete('stories/{story}/slides/{slide}', [StoryController::class, 'destroySlide'])->whereNumber(['story', 'slide'])->name('stories.slides.destroy');
        Route::post('stories/{story}/slides/{slide}/photo', [StoryController::class, 'uploadPhoto'])->whereNumber(['story', 'slide'])->name('stories.slides.photo.store');
        Route::delete('stories/{story}/slides/{slide}/photo', [StoryController::class, 'deletePhoto'])->whereNumber(['story', 'slide'])->name('stories.slides.photo.destroy');
        Route::apiResource('stories', StoryController::class);
        Route::post('pages/reorder', [PageController::class, 'reorder'])->name('pages.reorder');
        Route::apiResource('pages', PageController::class);
        Route::post('flower-colors/reorder', [FlowerColorController::class, 'reorder'])->name('flower-colors.reorder');
        Route::apiResource('flower-colors', FlowerColorController::class)->except('show');

        Route::get('products/mix-flowers', [ProductController::class, 'mixFlowers'])->name('products.mix-flowers');
        Route::post('products/reorder', [ProductController::class, 'reorder'])->name('products.reorder');
        Route::post('products/{product}/copy', [ProductController::class, 'copy'])->whereNumber('product')->name('products.copy');
        Route::post('products/{product}/restore', [ProductController::class, 'restore'])->whereNumber('product')->name('products.restore');
        Route::post('products/{product}/photos', [ProductController::class, 'uploadPhoto'])->whereNumber('product')->name('products.photos.store');
        Route::post('products/{product}/photos/reorder', [ProductController::class, 'reorderPhotos'])->whereNumber('product')->name('products.photos.reorder');
        Route::delete('products/{product}/photos/{media}', [ProductController::class, 'deletePhoto'])->whereNumber(['product', 'media'])->name('products.photos.destroy');
        Route::apiResource('products', ProductController::class);

        Route::prefix('delivery')->name('delivery.')->controller(DeliveryController::class)->group(function () {
            Route::get('zones', 'zones')->name('zones.index');
            Route::post('zones', 'storeZone')->name('zones.store');
            Route::post('zones/reorder', 'reorderZones')->name('zones.reorder');
            Route::get('zones/at', 'zoneAt')->name('zones.at');
            Route::get('zones/{zone}', 'showZone')->whereNumber('zone')->name('zones.show');
            Route::patch('zones/{zone}', 'updateZone')->whereNumber('zone')->name('zones.update');
            Route::delete('zones/{zone}', 'destroyZone')->whereNumber('zone')->name('zones.destroy');
            Route::get('slots', 'slots')->name('slots.index');
            Route::post('slots', 'storeSlot')->name('slots.store');
            Route::patch('slots/{slot}', 'updateSlot')->whereNumber('slot')->name('slots.update');
            Route::delete('slots/{slot}', 'destroySlot')->whereNumber('slot')->name('slots.destroy');
            Route::get('closures', 'closures')->name('closures.index');
            Route::post('closures', 'storeClosure')->name('closures.store');
            Route::delete('closures/{closure}', 'destroyClosure')->whereNumber('closure')->name('closures.destroy');
            Route::get('schedule', 'schedule')->name('schedule');
        });

        Route::prefix('stock')->name('stock.')->controller(StockController::class)->group(function () {
            Route::get('summary', 'summary')->name('summary');
            Route::get('options', 'options')->name('options');
            Route::get('items', 'items')->name('items.index');
            Route::post('items', 'storeItem')->name('items.store');
            Route::get('items/{item}', 'showItem')->whereNumber('item')->name('items.show');
            Route::patch('items/{item}', 'updateItem')->whereNumber('item')->name('items.update');
            Route::delete('items/{item}', 'destroyItem')->whereNumber('item')->name('items.destroy');
            Route::get('items/{item}/movements', 'movements')->whereNumber('item')->name('items.movements');
            Route::get('documents', 'documents')->name('documents.index');
            Route::post('documents', 'storeDocument')->name('documents.store');
            Route::get('documents/{document}', 'showDocument')->whereNumber('document')->name('documents.show');
            Route::delete('documents/{document}', 'destroyDocument')->whereNumber('document')->name('documents.destroy');
        });

        Route::controller(MessageController::class)->prefix('messages')->name('messages.')->group(function () {
            Route::get('templates', 'index')->name('templates');
            Route::put('templates/{event}/{channel}/{locale}', 'save')->whereIn('event', MessageEvent::values())
                ->whereIn('channel', MessageChannel::values())->whereIn('locale', ['az', 'ru'])->name('templates.save');
            Route::post('templates/{event}/{channel}/{locale}/test', 'test')->whereIn('event', MessageEvent::values())
                ->whereIn('channel', MessageChannel::values())->whereIn('locale', ['az', 'ru'])->name('templates.test');
            Route::post('preview', 'preview')->name('preview');
            Route::patch('channels', 'channels')->name('channels');
            Route::patch('events/{event}', 'event')->whereIn('event', MessageEvent::values())->name('events');
            Route::get('log', 'log')->name('log');
        });

        Route::get('customers/{customer}/history', [CustomerController::class, 'history'])->whereNumber('customer')->name('customers.history');
        Route::apiResource('customers', CustomerController::class);

        Route::get('partners/options', [PartnerController::class, 'options'])->name('partners.options');
        Route::post('partners/{partner}/approve', [PartnerController::class, 'approve'])->whereNumber('partner')->name('partners.approve');
        Route::post('partners/{partner}/block', [PartnerController::class, 'block'])->whereNumber('partner')->name('partners.block');
        Route::post('partners/{partner}/unblock', [PartnerController::class, 'unblock'])->whereNumber('partner')->name('partners.unblock');
        Route::get('partners/{partner}/account', [PartnerController::class, 'account'])->whereNumber('partner')->name('partners.account');
        Route::post('partners/{partner}/payments', [PartnerController::class, 'receivePayment'])->whereNumber('partner')->name('partners.payments.store');
        Route::delete('partners/{partner}/payments/{payment}', [PartnerController::class, 'destroyPayment'])->whereNumber(['partner', 'payment'])->name('partners.payments.destroy');
        Route::apiResource('price-groups', PriceGroupController::class)->except('show');
        Route::get('partners/{partner}/statement', [PartnerController::class, 'statement'])->whereNumber('partner')->name('partners.statement');
        Route::get('partners/{partner}/history', [PartnerController::class, 'history'])->whereNumber('partner')->name('partners.history');
        Route::get('partners/{partner}/devices', [PartnerController::class, 'devices'])->whereNumber('partner')->name('partners.devices');
        Route::delete('partners/{partner}/devices/{token}', [PartnerController::class, 'destroyDevice'])->whereNumber(['partner', 'token'])->name('partners.devices.destroy');
        Route::apiResource('partners', PartnerController::class);

        Route::get('dashboard', [DashboardController::class, 'index'])->name('dashboard');
        Route::get('reports/{report}', [ReportController::class, 'show'])->whereIn('report', ['sales', 'products', 'stock', 'money'])->name('reports.show');
        Route::get('prices', [PriceController::class, 'index'])->name('prices.index');
        Route::post('prices/check', [PriceController::class, 'check'])->name('prices.check');
        Route::get('prices/checks', [PriceController::class, 'checks'])->name('prices.checks');

        Route::get('orders/summary', [OrderController::class, 'summary'])->name('orders.summary');
        Route::get('orders/options', [OrderController::class, 'options'])->name('orders.options');
        Route::get('orders/partners', [OrderController::class, 'partners'])->name('orders.partners');
        Route::get('orders/customer', [OrderController::class, 'customer'])->name('orders.customer');
        Route::get('orders/{order}/messages', [MessageController::class, 'forOrder'])->whereNumber('order')->name('orders.messages');
        Route::get('orders/products', [OrderController::class, 'products'])->name('orders.products');
        Route::post('orders/quote', [OrderController::class, 'quote'])->name('orders.quote');
        Route::get('orders/{order}/invoice', [OrderController::class, 'invoice'])->whereNumber('order')->name('orders.invoice');
        Route::post('orders/{order}/status', [OrderController::class, 'status'])->whereNumber('order')->name('orders.status');
        Route::post('orders/{order}/bouquet-photo', [OrderController::class, 'uploadBouquetPhoto'])->whereNumber('order')->name('orders.bouquet-photo.store');
        Route::delete('orders/{order}/bouquet-photo', [OrderController::class, 'deleteBouquetPhoto'])->whereNumber('order')->name('orders.bouquet-photo.destroy');
        Route::post('orders/{order}/payments/{payment}/receive', [OrderController::class, 'receivePayment'])->whereNumber(['order', 'payment'])->name('orders.payments.receive');
        Route::apiResource('orders', OrderController::class)->except('destroy');

        Route::get('payment-methods/gateways', [PaymentMethodController::class, 'gateways'])->name('payment-methods.gateways');
        Route::post('payment-methods/reorder', [PaymentMethodController::class, 'reorder'])->name('payment-methods.reorder');
        Route::apiResource('payment-methods', PaymentMethodController::class)->except('show');
    });
});

// Telegram delivers the staff group's messages to the bot here (bouquet photos); checked by its secret header.
Route::post('telegram/webhook', TelegramWebhookController::class)->middleware('throttle:60,1')->name('telegram.webhook');

// The storefront (Next.js SSR): public, read-only, cached.
Route::prefix('v1/store')->name('store.')->middleware('throttle:store')->group(function () {
    Route::get('site', [SiteController::class, 'show'])->name('site');
    Route::get('sitemap.xml', [SiteController::class, 'sitemap'])->name('sitemap');
    Route::get('categories', [CatalogController::class, 'categories'])->name('categories.index');
    Route::get('categories/{slug}', [CatalogController::class, 'category'])->name('categories.show');
    Route::get('tags', [CatalogController::class, 'tags'])->name('tags.index');
    Route::get('tags/{slug}', [CatalogController::class, 'tag'])->name('tags.show');
    Route::get('attributes', [CatalogController::class, 'attributes'])->name('attributes.index');
    Route::get('products', [StoreProductController::class, 'index'])->name('products.index');
    Route::get('products/cart', [StoreProductController::class, 'cart'])->name('products.cart');
    Route::get('products/{slug}', [StoreProductController::class, 'show'])->name('products.show');
    Route::get('products/{slug}/similar', [StoreProductController::class, 'similar'])->name('products.similar');
    Route::get('addons', [StoreProductController::class, 'addons'])->name('addons.index');
    Route::get('delivery/zones', [StoreDeliveryController::class, 'zones'])->name('delivery.zones');
    Route::get('delivery/zone-at', [StoreDeliveryController::class, 'zoneAt'])->name('delivery.zone-at');
    Route::get('delivery/days', [StoreDeliveryController::class, 'days'])->name('delivery.days');
    Route::get('delivery/slots', [StoreDeliveryController::class, 'slots'])->name('delivery.slots');
    Route::get('payment-methods', [StorePaymentMethodController::class, 'index'])->name('payment-methods.index');
    Route::get('stories', [StoreStoryController::class, 'index'])->name('stories.index');
    Route::get('pages/{slug}', [StorePageController::class, 'show'])->name('pages.show');
    Route::post('orders/quote', [StoreOrderController::class, 'quote'])->name('orders.quote');
    Route::get('orders/{token}', [StoreOrderController::class, 'show'])->where('token', '[A-Za-z0-9]{10,16}')->name('orders.show');
    // Placing an order writes: held tighter than reading.
    Route::post('orders', [StoreOrderController::class, 'store'])->middleware('throttle:checkout')->name('orders.store');
});

/*
 * The partner app (wholesale clients): sign-in by phone and SMS code, then their own routes.
 * Tokens of staff do not open these, nor partners' tokens the panel.
 */
Route::prefix('v1/partner')->name('partner.')->group(function () {
    Route::middleware('throttle:partner-code')->group(function () {
        Route::post('auth/code', [PartnerAuthController::class, 'code'])->name('auth.code');
        Route::post('auth/verify', [PartnerAuthController::class, 'verify'])->name('auth.verify');
        Route::post('auth/register', [PartnerAuthController::class, 'register'])->name('auth.register');
    });

    Route::middleware(['auth:sanctum', 'partner'])->group(function () {
        Route::get('me', [PartnerAuthController::class, 'me'])->name('me');
        Route::post('auth/logout', [PartnerAuthController::class, 'logout'])->name('auth.logout');
    });
});

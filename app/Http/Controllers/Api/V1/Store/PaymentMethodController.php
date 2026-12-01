<?php

namespace App\Http\Controllers\Api\V1\Store;

use App\Http\Controllers\Controller;
use App\Models\PaymentMethod;
use App\Support\Storefront;
use App\Support\Translations;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The ways to pay the checkout offers, in the owner's order. */
class PaymentMethodController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $locale = Storefront::locale($request->query('locale'))->value;

        return response()->json(['data' => PaymentMethod::query()->where('is_active', true)->ordered()->get()
            ->map(fn (PaymentMethod $method) => [
                'id' => $method->id,
                'gateway' => $method->gateway,
                'is_online' => $method->paymentGateway()->isOnline(),
                'name' => Translations::pick($method->getTranslations('name'), $locale),
                'description' => Translations::pick($method->getTranslations('description'), $locale),
            ])]);
    }
}

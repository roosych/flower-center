<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Catalog\Reorder;
use App\Actions\Payments\SavePaymentMethod;
use App\Enums\Permission;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Payments\SavePaymentMethodRequest;
use App\Http\Resources\V1\PaymentMethodResource;
use App\Models\PaymentMethod;
use App\Payments\Contracts\PaymentGateway;
use App\Payments\Data\GatewayField;
use App\Payments\PaymentGateways;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/** The ways customers pay (cash now, banks later) and the gateways a method can use. */
class PaymentMethodController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        Gate::authorize(Permission::PaymentsView->value);

        return PaymentMethodResource::collection(PaymentMethod::query()->ordered()->get());
    }

    /** The gateways this shop has, with the settings each asks for. */
    public function gateways(PaymentGateways $gateways): JsonResponse
    {
        Gate::authorize(Permission::PaymentsView->value);

        return response()->json(['data' => collect($gateways->all())->values()->map(fn (PaymentGateway $gateway) => [
            'code' => $gateway->code(),
            'name' => $gateway->name(),
            'is_online' => $gateway->isOnline(),
            'fields' => array_map(fn (GatewayField $field) => $field->toArray(), $gateway->fields()),
        ])]);
    }

    public function store(SavePaymentMethodRequest $request, SavePaymentMethod $save): JsonResponse
    {
        return (new PaymentMethodResource($save->handle(new PaymentMethod, $request->validated())))->response()->setStatusCode(201);
    }

    public function update(SavePaymentMethodRequest $request, PaymentMethod $paymentMethod, SavePaymentMethod $save): PaymentMethodResource
    {
        return new PaymentMethodResource($save->handle($paymentMethod, $request->validated()));
    }

    public function destroy(PaymentMethod $paymentMethod, SavePaymentMethod $save): Response
    {
        Gate::authorize(Permission::PaymentsManage->value);
        $save->delete($paymentMethod);

        return response()->noContent();
    }

    public function reorder(Request $request, Reorder $reorder): Response
    {
        Gate::authorize(Permission::PaymentsManage->value);
        $data = $request->validate(['ids' => ['required', 'array', 'min:1'], 'ids.*' => ['integer', 'distinct']]);
        $reorder->handle(PaymentMethod::query(), $data['ids']);

        return response()->noContent();
    }
}

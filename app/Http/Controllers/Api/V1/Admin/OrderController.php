<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Orders\BuildInvoice;
use App\Actions\Orders\ChangeOrderStatus;
use App\Actions\Orders\PriceOrder;
use App\Actions\Orders\ReceivePayment;
use App\Actions\Orders\SaveBouquetPhoto;
use App\Actions\Orders\SaveOrder;
use App\Enums\OrderStatus;
use App\Enums\PartnerStatus;
use App\Enums\Permission;
use App\Enums\StockMovementReason;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Orders\OrderRules;
use App\Http\Requests\Api\V1\Orders\SaveOrderRequest;
use App\Http\Resources\V1\OrderResource;
use App\Models\Customer;
use App\Models\DeliveryZone;
use App\Models\Order;
use App\Models\Partner;
use App\Models\Payment;
use App\Models\PaymentMethod;
use App\Models\Product;
use App\Models\StockItem;
use App\Models\StockMovement;
use App\Models\User;
use App\Support\DeliverySchedule;
use App\Support\Pricing;
use App\Support\Stock\Recipe;
use App\Support\Stock\StockLedger;
use App\Support\TextSearch;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\AllowedSort;
use Spatie\QueryBuilder\QueryBuilder;

/** Orders in the panel: the board and the list, taking an order by phone, moving it along, the cash received. */
class OrderController extends Controller
{
    // The product's photo as it is now (`items.product.media`): see OrderResource.
    private const RELATIONS = ['items.product.media', 'paymentMethod', 'florist', 'courier', 'partner', 'media'];

    /**
     * Filters: `filter[status]` (one or several, comma-separated), `filter[date]` (delivery day), `filter[from]`/`[to]`,
     * `filter[search]` (number, name or phone of the customer or recipient), `filter[source]`, `filter[payment_status]`,
     * `filter[fulfilment]`, `filter[kind]` (retail|wholesale), `filter[partner_id]`, `filter[overdue]` (partners' orders
     * past their day to pay). Sort: `sort=-number|delivery_date|slot|total|created_at`. Up to 500 a page (the board).
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        Gate::authorize(Permission::OrdersView->value);

        $orders = QueryBuilder::for(Order::query()->with(self::RELATIONS)->withExists('stockNeeds as has_stock'))
            ->allowedFilters(
                AllowedFilter::callback('status', fn (Builder $q, $value) => $q->whereIn('status', (array) $value)),
                AllowedFilter::callback('date', fn (Builder $q, $value) => $q->whereDate('delivery_date', $value)),
                AllowedFilter::callback('from', fn (Builder $q, $value) => $q->whereDate('delivery_date', '>=', $value)),
                AllowedFilter::callback('to', fn (Builder $q, $value) => $q->whereDate('delivery_date', '<=', $value)),
                AllowedFilter::callback('search', function (Builder $q, $value) {
                    $text = TextSearch::typed($value);
                    $digits = preg_replace('/\D/', '', $text);
                    $q->where(function (Builder $w) use ($text, $digits) {
                        $w->where('customer_name', 'ilike', TextSearch::like($text))->orWhere('recipient_name', 'ilike', TextSearch::like($text));
                        if ($digits !== '') {
                            $w->orWhere('number', (int) substr($digits, 0, 9))
                                ->orWhere('customer_phone', 'like', "%{$digits}%")
                                ->orWhere('recipient_phone', 'like', "%{$digits}%");
                        }
                    });
                })->delimiter(''),
                AllowedFilter::exact('source'),
                AllowedFilter::exact('payment_status'),
                AllowedFilter::exact('fulfilment'),
                AllowedFilter::exact('customer_id'),
                AllowedFilter::exact('partner_id'),
                AllowedFilter::callback('kind', fn (Builder $q, $value) => $value === 'wholesale' ? $q->whereNotNull('partner_id') : $q->whereNull('partner_id')),
                AllowedFilter::callback('overdue', fn (Builder $q) => $q->where('status', OrderStatus::Delivered->value)
                    ->where('due_on', '<', CarbonImmutable::now(config('app.shop_timezone'))->toDateString())
                    ->whereRaw(Order::unpaidSql().' > 0')),
            )
            ->allowedSorts(
                'number', 'delivery_date', 'total', 'created_at',
                AllowedSort::callback('slot', fn (Builder $q, bool $descending) => $q
                    ->orderBy('delivery_date', $descending ? 'desc' : 'asc')
                    ->orderByRaw('slot_from '.($descending ? 'desc' : 'asc').' nulls last')
                    ->orderBy('number')),
            )
            ->defaultSort('-number')
            ->paginate(min(500, max(1, (int) $request->query('per_page', 25))))
            ->withQueryString();

        return OrderResource::collection($orders);
    }

    /** The delivery note to print, in `?locale=az|ru` (az by default; a partner's owner's language if not asked). */
    public function invoice(Request $request, Order $order, BuildInvoice $invoice): JsonResponse
    {
        Gate::authorize(Permission::OrdersView->value);
        $locale = $request->query('locale');
        if (! in_array($locale, ['az', 'ru'], true)) {
            $locale = $order->partner?->owner?->locale?->value ?? 'az';
        }

        return response()->json(['data' => $invoice->handle($order, $locale)]);
    }

    public function show(Order $order): OrderResource
    {
        Gate::authorize(Permission::OrdersView->value);

        return new OrderResource($order->load([...self::RELATIONS, 'payments.receiver']));
    }

    public function store(SaveOrderRequest $request, SaveOrder $save): JsonResponse
    {
        $order = $save->handle(new Order, $request->validated(), staff: true);

        return (new OrderResource($order->load([...self::RELATIONS, 'payments.receiver'])))->response()->setStatusCode(201);
    }

    public function update(SaveOrderRequest $request, Order $order, SaveOrder $save): OrderResource
    {
        $order = $save->handle($order->load('items'), $request->validated(), staff: true);

        return new OrderResource($order->load([...self::RELATIONS, 'payments.receiver']));
    }

    /**
     * The lines and the money of an order being filled in, worked out without saving it. For an order being changed
     * (`order_id`) leaving `items` out keeps its lines, and the same delivery keeps its prices, as saving would.
     */
    public function quote(Request $request, PriceOrder $price, Recipe $recipe, StockLedger $ledger): JsonResponse
    {
        Gate::authorize(Permission::OrdersView->value);
        $order = $request->integer('order_id') ? Order::query()->with('items')->find($request->integer('order_id')) : null;
        $rules = OrderRules::rules(staff: true, editing: $order !== null);
        $data = $request->validate([
            'order_id' => ['sometimes', 'nullable', 'integer'],
            ...collect($rules)->only(['partner_id', 'fulfilment', 'delivery_zone_id', 'lat', 'lng', 'delivery_date', 'delivery_slot_id', 'discount'])->all(),
            ...collect($rules)->filter(fn ($rule, $key) => str_starts_with($key, 'items'))->all(),
        ]);
        if ($order) {
            $data['partner_id'] = $order->partner_id;
        }
        $priced = $price->handle($data, staff: true, order: $order);

        return response()->json(['data' => [
            'lines' => $priced['lines'] === null ? null : collect($priced['lines'])->map(fn (array $line) => collect($line)->except(['type'])->put('type', $line['type']->value)->all()),
            'items_total' => $priced['items_total'],
            'delivery_price' => $priced['delivery_price'],
            'slot_price' => $priced['slot_price'],
            'discount' => $priced['discount'],
            'total' => $priced['total'],
            'zone' => $priced['zone'] ? ['id' => $priced['zone']->id, 'name' => $priced['zone']->getTranslations('name'), 'free_from' => $priced['zone']->free_from, 'min_order' => $priced['zone']->min_order] : null,
            'shortages' => $priced['lines'] === null ? [] : $this->shortages($priced['lines'], $order?->id, $recipe, $ledger),
            'partner' => $priced['partner'] ? $this->credit($priced['partner'], $priced['total'], $data['order_id'] ?? null) : null,
        ]]);
    }

    /**
     * A partner's standing as this order would leave it: its group's percent, what it owes (overdue of it) and awaits,
     * this order's total and whether the limit would be passed. For staff a warning, not an error.
     */
    private function credit(Partner $partner, int $total, ?int $orderId): array
    {
        $balance = $partner->balance();
        if ($orderId && ($order = Order::query()->where('partner_id', $partner->id)->find($orderId))) {
            // The order being changed is counted once: as it would be now, not as it was.
            $was = (int) Order::query()->whereKey($order->id)->where('status', '!=', OrderStatus::Cancelled->value)->selectRaw(Order::unpaidSql().' as unpaid')->value('unpaid');
            $balance[$order->status === OrderStatus::Delivered ? 'owed' : 'open'] -= $was;
            $total -= $order->paidAmount();
        }
        $after = $balance['owed'] + $balance['open'] + max(0, $total);

        return [
            'id' => $partner->id,
            'name' => $partner->name,
            'discount_percent' => $partner->discountPercent(),
            'credit_limit' => $partner->credit_limit,
            'payment_days' => $partner->payment_days,
            ...$balance,
            'after' => $after,
            'over_limit' => $partner->credit_limit !== null && $after > $partner->credit_limit,
        ];
    }

    /**
     * The customer with this phone (`?phone=+994…`), for the order form: who is calling, how often they ordered and
     * the warning staff keep for them; `data: null` for a new one. Needs only the right to see orders.
     */
    public function customer(Request $request): JsonResponse
    {
        Gate::authorize(Permission::OrdersView->value);
        $phone = TextSearch::typed($request->query('phone'));
        $customer = preg_match('/^\+994\d{9}$/', $phone) ? Customer::query()->withStats()->where('phone', $phone)->first() : null;

        return response()->json(['data' => $customer ? [
            'id' => $customer->id, 'name' => $customer->name, 'email' => $customer->email, 'alert' => $customer->alert, 'note' => $customer->note,
            'orders_count' => (int) $customer->orders_count, 'last_order_on' => $customer->last_order_on,
        ] : null]);
    }

    /** Active partners to take a wholesale order for (`?search=` name, VÖEN, phone), with their group's percent. */
    public function partners(Request $request): JsonResponse
    {
        Gate::authorize(Permission::OrdersView->value);
        $text = TextSearch::typed($request->query('search'));
        $digits = preg_replace('/\D/', '', $text);
        $ids = array_filter(array_map('intval', explode(',', TextSearch::typed($request->query('ids')))));

        $partners = Partner::query()->with(['owner', 'priceGroup'])
            ->when($ids !== [], fn (Builder $q) => $q->whereKey($ids), fn (Builder $q) => $q->where('status', PartnerStatus::Active->value))
            ->when($text !== '', fn (Builder $q) => $q->where(fn (Builder $w) => $w->where('name', 'ilike', TextSearch::like($text))
                ->when($digits !== '', fn ($w) => $w->orWhere('voen', 'like', "%{$digits}%")->orWhereHas('users', fn ($u) => $u->where('phone', 'like', "%{$digits}%")))))
            ->orderBy('name')->limit(20)->get();

        return response()->json(['data' => $partners->map(fn (Partner $p) => [
            'id' => $p->id, 'name' => $p->name, 'status' => $p->status, 'phone' => $p->owner?->phone, 'address' => $p->address,
            'discount_percent' => $p->discountPercent(), 'price_group' => $p->priceGroup?->name,
        ])]);
    }

    /**
     * Stock items these lines want more of than is left (on hand less what other waiting orders hold, plus what this
     * order already took). The order is taken anyway: a warning for whoever takes it, the flowers may come tomorrow.
     */
    private function shortages(array $lines, ?int $orderId, Recipe $recipe, StockLedger $ledger): array
    {
        $products = Product::withTrashed()->with(Recipe::RELATIONS)->findMany(collect($lines)->pluck('product_id'))->keyBy('id');
        $needs = [];
        foreach ($lines as $line) {
            foreach ($recipe->forLine($products[$line['product_id']], $line['choice'], $line['quantity']) as $item => $count) {
                $needs[$item] = ($needs[$item] ?? 0) + $count;
            }
        }
        if ($needs === []) {
            return [];
        }
        $balances = $ledger->balances(array_keys($needs), $orderId);
        $taken = $orderId ? StockMovement::query()->where('order_id', $orderId)->where('reason', StockMovementReason::Order->value)->groupBy('stock_item_id')
            ->selectRaw('stock_item_id, -sum(quantity) as taken')->pluck('taken', 'stock_item_id') : collect();
        $items = StockItem::query()->findMany(array_keys($needs))->keyBy('id');

        return collect($needs)->map(fn (int $need, int $id) => [
            'stock_item_id' => $id,
            'name' => $items[$id]->name,
            'unit' => $items[$id]->unit,
            'need' => $need,
            'available' => $balances[$id]['available'] + (int) ($taken[$id] ?? 0),
        ])->filter(fn (array $row) => $row['need'] > $row['available'])->values()->all();
    }

    /**
     * Moved on the board: `status`; when cancelled a `reason`, and for an order already made `stock`:
     * `return` (the flowers go back on the shelf) or `write_off` (they are spent).
     */
    public function status(Request $request, Order $order, ChangeOrderStatus $change): OrderResource
    {
        Gate::authorize(Permission::OrdersStatus->value);
        $data = $request->validate([
            'status' => ['required', Rule::enum(OrderStatus::class)],
            'reason' => ['nullable', 'string', 'max:255'],
            'stock' => ['nullable', Rule::in([ChangeOrderStatus::STOCK_RETURN, ChangeOrderStatus::STOCK_WRITE_OFF])],
        ]);
        $change->handle($order->load('payments'), OrderStatus::from($data['status']), $data['reason'] ?? null, $data['stock'] ?? null);

        return new OrderResource($order->load([...self::RELATIONS, 'payments.receiver']));
    }

    /**
     * The made bouquet's photo, uploaded in the panel (the florist usually sends it in Telegram): one, a new one
     * replaces it. Whoever moves orders on the board may do it, as may whoever edits them.
     */
    public function uploadBouquetPhoto(Request $request, Order $order, SaveBouquetPhoto $save): OrderResource
    {
        abort_unless(Gate::any([Permission::OrdersStatus->value, Permission::OrdersUpdate->value]), 403);
        $request->validate(['image' => ['required', 'image', 'mimes:jpeg,png,webp', 'max:15360']]);
        if ($order->status === OrderStatus::Cancelled) {
            throw ValidationException::withMessages(['image' => __('admin.orders.bouquet_photo_cancelled')]);
        }
        $file = $request->file('image');
        $save->handle($order, $file->getRealPath(), $file->extension());

        return new OrderResource($order->load([...self::RELATIONS, 'payments.receiver']));
    }

    public function deleteBouquetPhoto(Order $order): OrderResource
    {
        abort_unless(Gate::any([Permission::OrdersStatus->value, Permission::OrdersUpdate->value]), 403);
        if ($order->getFirstMedia('bouquet')) {
            $order->clearMediaCollection('bouquet');
            activity()->performedOn($order)->event('updated')->log('bouquet_photo_removed');
        }

        return new OrderResource($order->load([...self::RELATIONS, 'payments.receiver']));
    }

    /** The courier brought the cash (or the card terminal took it). */
    public function receivePayment(Request $request, Order $order, Payment $payment, ReceivePayment $receive): OrderResource
    {
        Gate::authorize(Permission::OrdersStatus->value);
        abort_unless($payment->order_id === $order->id, 404);
        $receive->handle($payment, $request->user());

        return new OrderResource($order->refresh()->load([...self::RELATIONS, 'payments.receiver']));
    }

    /**
     * What the order form chooses from, whatever else the person may open: the zones, the windows of `?date=`
     * for `?zone_id=` (open or why not), the payment methods and the team for the florist and courier pickers.
     */
    public function options(Request $request, DeliverySchedule $schedule): JsonResponse
    {
        Gate::authorize(Permission::OrdersView->value);
        $data = $request->validate(['date' => ['sometimes', 'date_format:Y-m-d'], 'zone_id' => ['sometimes', 'nullable', 'integer']]);
        $zone = isset($data['zone_id']) ? DeliveryZone::find($data['zone_id']) : null;
        $date = CarbonImmutable::parse($data['date'] ?? $schedule->now()->toDateString(), config('app.shop_timezone'));

        return response()->json(['data' => [
            'zones' => DeliveryZone::query()->ordered()->get()->map(fn (DeliveryZone $z) => [
                'id' => $z->id, 'name' => $z->getTranslations('name'), 'color' => $z->color, 'is_active' => $z->is_active,
                'price' => $z->price, 'free_from' => $z->free_from, 'min_order' => $z->min_order,
            ]),
            'day' => $schedule->day($date, $zone),
            'payment_methods' => PaymentMethod::query()->ordered()->get()->map(fn (PaymentMethod $m) => [
                'id' => $m->id, 'name' => $m->getTranslations('name'), 'gateway' => $m->gateway, 'is_active' => $m->is_active,
            ]),
            'staff' => User::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']),
        ]]);
    }

    /** Products to add to an order (`?search=`, `?type=`), or those of `?ids=1,2` (an order's lines), with a constructor's (or the mixed bouquet's) choices. */
    public function products(Request $request, Pricing $pricing): JsonResponse
    {
        Gate::authorize(Permission::OrdersView->value);
        // A partner's order: the products for partners, at its price.
        $partner = $request->query('partner_id') ? Partner::query()->with('priceGroup')->find((int) $request->query('partner_id')) : null;
        $search = TextSearch::typed($request->query('search'));
        $ids = array_filter(array_map('intval', explode(',', TextSearch::typed($request->query('ids')))));
        $products = Product::query()
            ->when($ids !== [], fn (Builder $q) => $q->whereKey($ids), fn (Builder $q) => $partner ? $q->forPartners() : $q->visible())
            ->when($search !== '', fn (Builder $q) => $q->where(fn (Builder $w) => $w
                ->whereRaw("name->>'az' ilike ?", [TextSearch::like($search)])->orWhereRaw("name->>'ru' ilike ?", [TextSearch::like($search)])->orWhere('sku', 'ilike', TextSearch::like($search))))
            ->when($request->query('type'), fn (Builder $q, $type) => $q->where('type', $type))
            ->with(['media', 'stemOptions', 'packagings' => fn ($q) => $q->where('is_active', true)])
            ->orderByRaw("case type when 'addon' then 1 else 0 end")->orderBy('position')
            ->limit(30)->get();

        return response()->json(['data' => $products->map(fn (Product $p) => [
            'id' => $p->id,
            'type' => $p->type,
            'name' => $p->getTranslations('name'),
            'sku' => $p->sku,
            'photo' => $p->getFirstMedia('photos')?->getUrl('thumb'),
            'price' => $pricing->quote($p, partnerPercent: $partner?->discountPercent())['price'],
            'audience' => $p->audience,
            'partner_min_qty' => $p->partner_min_qty,
            'partner_qty_step' => $p->partner_qty_step,
            'constructor' => $p->isConstructor() ? [
                'stems_min' => $p->stems_min, 'stems_max' => $p->stems_max, 'stems_default' => $p->stems_default, 'stems_presets' => $p->stems_presets ?? [],
                // Staff see the heights that are off too (marked).
                'stem_options' => $p->stemOptions->map(fn ($o) => ['id' => $o->id, 'name' => $o->names(), 'stem_price' => $o->stem_price, 'is_default' => $o->is_default, 'is_active' => $o->is_active]),
                'packagings' => $p->packagings->map(fn ($k) => ['id' => $k->id, 'name' => $k->getTranslations('name'), 'price' => $k->price, 'is_default' => (bool) $k->pivot->is_default]),
            ] : null,
            // The mixed bouquet: its flowers with all their heights (those off marked), the wrappings.
            'mix' => $p->isMix() ? [
                'stems_min' => $p->stems_min, 'stems_max' => $p->stems_max, 'kinds_max' => $p->mix_kinds_max,
                'flowers' => $p->mixFlowers()->with(['media', 'stemOptions'])->get()->map(fn (Product $f) => [
                    'id' => $f->id, 'name' => $f->getTranslations('name'), 'sku' => $f->sku, 'photo' => $f->getFirstMedia('photos')?->getUrl('thumb'),
                    'sale_percent' => $f->saleIsOn() ? $f->sale_percent : null,
                    'stem_options' => $f->stemOptions->map(fn ($o) => ['id' => $o->id, 'name' => $o->names(), 'stem_price' => $o->stem_price, 'is_default' => $o->is_default, 'is_active' => $o->is_active]),
                ]),
                'packagings' => $p->packagings->map(fn ($k) => ['id' => $k->id, 'name' => $k->getTranslations('name'), 'price' => $k->price, 'is_default' => (bool) $k->pivot->is_default]),
            ] : null,
        ])]);
    }

    /**
     * The day at a glance for the home page (`?date=`, today in Baku by default): orders by status, the money,
     * the late ones and the next to go; plus new orders waiting on any day.
     */
    public function summary(Request $request): JsonResponse
    {
        Gate::authorize(Permission::OrdersView->value);
        $data = $request->validate(['date' => ['sometimes', 'date_format:Y-m-d']]);
        $date = $data['date'] ?? CarbonImmutable::now(config('app.shop_timezone'))->toDateString();

        $day = Order::query()->whereDate('delivery_date', $date);
        $counts = (clone $day)->selectRaw('status, count(*) as aggregate')->groupBy('status')->pluck('aggregate', 'status');
        $open = (clone $day)->whereNotIn('status', [OrderStatus::Delivered->value, OrderStatus::Cancelled->value])
            ->with(self::RELATIONS)->withExists('stockNeeds as has_stock')->orderByRaw('slot_from nulls last')->orderBy('number')->get();
        $late = $open->filter(fn (Order $order) => (new OrderResource($order))->resolve()['late'])->values();

        return response()->json(['data' => [
            'date' => $date,
            'counts' => collect(OrderStatus::values())->mapWithKeys(fn ($status) => [$status => (int) ($counts[$status] ?? 0)]),
            'revenue' => (int) (clone $day)->notCancelled()->sum('total'),
            'paid' => (int) (clone $day)->notCancelled()->where('payment_status', 'paid')->sum('total'),
            'new_waiting' => Order::query()->where('status', OrderStatus::New->value)->count(),
            'late' => OrderResource::collection($late),
            'next' => OrderResource::collection($open->reject(fn (Order $o) => $late->contains('id', $o->id))->take(5)->values()),
        ]]);
    }
}

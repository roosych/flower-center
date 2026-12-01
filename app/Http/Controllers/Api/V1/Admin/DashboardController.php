<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\OrderStatus;
use App\Enums\PartnerStatus;
use App\Enums\Permission;
use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Order;
use App\Models\Partner;
use App\Models\PriceCheck;
use App\Models\Product;
use App\Models\StockItem;
use App\Support\Stock\StockLedger;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * The home page beyond today's orders (`/orders/summary`): each block only for those whose role opens that section —
 * the daily price check, sales of the last two weeks, the days ahead, what sells, the stock running low, partners.
 */
class DashboardController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $today = CarbonImmutable::now(config('app.shop_timezone'))->startOfDay();

        return response()->json(['data' => array_filter([
            'today' => $today->toDateString(),
            'prices' => $user->can(Permission::ProductsView->value) ? $this->prices() : null,
            'sales' => $user->can(Permission::OrdersView->value) ? $this->sales($today) : null,
            'ahead' => $user->can(Permission::OrdersView->value) ? $this->ahead($today) : null,
            'top' => $user->can(Permission::OrdersView->value) ? $this->top($today) : null,
            'stock' => $user->can(Permission::StockView->value) ? $this->stock() : null,
            'partners' => $user->can(Permission::PartnersView->value) ? $this->partners() : null,
            'customers' => $user->can(Permission::CustomersView->value) ? $this->customers($today) : null,
        ], fn ($block) => $block !== null)]);
    }

    private function prices(): array
    {
        $last = PriceCheck::last();

        return ['checked_today' => $last?->checked_on->toDateString() === PriceCheck::today(), 'last' => $last?->summary()];
    }

    /** The last 14 days by delivery day (not cancelled): money and orders; the page compares this week with the one before. */
    private function sales(CarbonImmutable $today): array
    {
        $from = $today->subDays(13);
        $rows = Order::query()->notCancelled()->whereBetween('delivery_date', [$from->toDateString(), $today->toDateString()])
            ->selectRaw('delivery_date::date as day, sum(total) as revenue, count(*) as orders')->groupBy('day')->get()->keyBy(fn ($r) => (string) $r->day);

        return ['days' => collect(range(0, 13))->map(function (int $i) use ($from, $rows) {
            $day = $from->addDays($i)->toDateString();

            return ['date' => $day, 'revenue' => (int) ($rows[$day]->revenue ?? 0), 'orders' => (int) ($rows[$day]->orders ?? 0)];
        })->all()];
    }

    /** The next 7 days after today: orders and money already booked, to plan flowers and couriers. */
    private function ahead(CarbonImmutable $today): array
    {
        $from = $today->addDay();
        $to = $today->addDays(7);
        $rows = Order::query()->notCancelled()->whereBetween('delivery_date', [$from->toDateString(), $to->toDateString()])
            ->selectRaw('delivery_date::date as day, sum(total) as revenue, count(*) as orders')->groupBy('day')->get()->keyBy(fn ($r) => (string) $r->day);

        return collect(range(0, 6))->map(function (int $i) use ($from, $rows) {
            $day = $from->addDays($i)->toDateString();

            return ['date' => $day, 'revenue' => (int) ($rows[$day]->revenue ?? 0), 'orders' => (int) ($rows[$day]->orders ?? 0)];
        })->all();
    }

    /** What sold most in the last 30 days (not cancelled, add-ons aside), by money. */
    private function top(CarbonImmutable $today): array
    {
        $rows = DB::table('order_items')->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->where('orders.status', '!=', OrderStatus::Cancelled->value)->where('order_items.type', '!=', 'addon')
            ->whereBetween('orders.delivery_date', [$today->subDays(29)->toDateString(), $today->toDateString()])
            ->whereNotNull('order_items.product_id')
            ->groupBy('order_items.product_id')
            ->selectRaw('order_items.product_id, sum(order_items.quantity) as quantity, sum(order_items.total) as revenue, max(order_items.id) as last_line')
            ->orderByDesc('revenue')->limit(5)->get();

        // The product's photo as it is now: the order line keeps the one of its day, gone once the photos are replaced.
        $products = Product::withTrashed()->with('media')->whereIn('id', $rows->pluck('product_id'))->get()->keyBy('id');

        return $rows->map(function ($row) use ($products) {
            $line = DB::table('order_items')->where('id', $row->last_line)->first(['name', 'photo_url']);
            $photo = $products->get($row->product_id)?->getFirstMedia('photos')?->getUrl('thumb');

            return ['product_id' => (int) $row->product_id, 'name' => json_decode($line->name, true), 'photo' => $photo ?? $line->photo_url, 'quantity' => (int) $row->quantity, 'revenue' => (int) $row->revenue];
        })->all();
    }

    private function stock(): array
    {
        $available = '('.StockLedger::onHandSql().' - '.StockLedger::reservedSql().')';
        $low = StockItem::query()->where('is_active', true)->whereNotNull('min_quantity')->whereRaw("{$available} <= min_quantity")
            ->select('stock_items.*')->selectRaw("{$available} as available")->orderByRaw("{$available} - min_quantity")->get();

        return [
            'low_count' => $low->count(),
            'low' => $low->take(6)->map(fn (StockItem $i) => ['id' => $i->id, 'name' => $i->name, 'unit' => $i->unit, 'available' => (int) $i->available, 'min_quantity' => (int) $i->min_quantity])->values(),
        ];
    }

    private function partners(): array
    {
        $balance = Partner::query()->withBalance()->get();

        return [
            'pending' => Partner::query()->where('status', PartnerStatus::Pending->value)->count(),
            'owed' => (int) $balance->sum('owed'),
            'overdue' => (int) $balance->sum('overdue'),
            'overdue_count' => $balance->filter(fn ($p) => (int) $p->overdue > 0)->count(),
        ];
    }

    private function customers(CarbonImmutable $today): array
    {
        $week = $today->subDays(6)->startOfDay()->setTimezone('UTC');

        return [
            'new_week' => Customer::query()->where('created_at', '>=', $week)->count(),
            'total' => Customer::query()->count(),
        ];
    }
}

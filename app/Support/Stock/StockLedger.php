<?php

namespace App\Support\Stock;

use App\Enums\OrderStatus;
use App\Enums\StockMovementReason;
use App\Models\StockLocation;
use App\Models\StockMovement;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * The one place quantities change: every change is a movement and the level moves with it in the same statement,
 * so the level always equals the sum of the movements. And the one place they are read: on hand, reserved by
 * orders that wait, and what is left to sell.
 */
class StockLedger
{
    private ?int $location = null;

    /** @param  array{stock_document_id?: int, order_id?: int, user_id?: ?int}  $refs */
    public function post(int $itemId, int $quantity, StockMovementReason $reason, array $refs = []): void
    {
        if ($quantity === 0) {
            return;
        }
        $location = $this->location();
        StockMovement::query()->create([
            'stock_item_id' => $itemId,
            'stock_location_id' => $location,
            'quantity' => $quantity,
            'reason' => $reason,
            'user_id' => auth()->id(),
            ...$refs,
        ]);
        DB::statement(
            'INSERT INTO stock_levels (stock_item_id, stock_location_id, quantity) VALUES (?, ?, ?)
             ON CONFLICT (stock_item_id, stock_location_id) DO UPDATE SET quantity = stock_levels.quantity + excluded.quantity',
            [$itemId, $location, $quantity],
        );
    }

    /** Takes back what a document's movements did, and the movements with it. */
    public function revertDocument(int $documentId): void
    {
        StockMovement::query()->where('stock_document_id', $documentId)->get()->each(function (StockMovement $movement) {
            DB::table('stock_levels')
                ->where(['stock_item_id' => $movement->stock_item_id, 'stock_location_id' => $movement->stock_location_id])
                ->decrement('quantity', $movement->quantity);
            $movement->delete();
        });
    }

    /**
     * On hand, reserved (by orders not yet taken by the florist) and available, for the given items or all.
     *
     * @param  list<int>|null  $itemIds
     * @return Collection<int, array{on_hand: int, reserved: int, available: int}>
     */
    public function balances(?array $itemIds = null, ?int $exceptOrder = null): Collection
    {
        $onHand = DB::table('stock_levels')
            ->when($itemIds !== null, fn ($q) => $q->whereIn('stock_item_id', $itemIds))
            ->groupBy('stock_item_id')
            ->selectRaw('stock_item_id, sum(quantity) as total')
            ->pluck('total', 'stock_item_id');
        $reserved = DB::table('order_stock')
            ->join('orders', 'orders.id', '=', 'order_stock.order_id')
            ->whereIn('orders.status', [OrderStatus::New->value, OrderStatus::Confirmed->value])
            ->when($exceptOrder !== null, fn ($q) => $q->where('orders.id', '!=', $exceptOrder))
            ->when($itemIds !== null, fn ($q) => $q->whereIn('order_stock.stock_item_id', $itemIds))
            ->groupBy('order_stock.stock_item_id')
            ->selectRaw('order_stock.stock_item_id, sum(order_stock.quantity) as total')
            ->pluck('total', 'stock_item_id');

        return collect($itemIds ?? $onHand->keys()->merge($reserved->keys())->unique()->values())
            ->mapWithKeys(function ($id) use ($onHand, $reserved) {
                $have = (int) ($onHand[$id] ?? 0);
                $held = (int) ($reserved[$id] ?? 0);

                return [(int) $id => ['on_hand' => $have, 'reserved' => $held, 'available' => $have - $held]];
            });
    }

    /** SQL for an item's quantity on hand, reserved, available: to sort and filter lists by them. */
    public static function onHandSql(string $item = 'stock_items.id'): string
    {
        return "coalesce((select sum(quantity) from stock_levels where stock_levels.stock_item_id = {$item}), 0)";
    }

    public static function reservedSql(string $item = 'stock_items.id'): string
    {
        return "coalesce((select sum(os.quantity) from order_stock os join orders o on o.id = os.order_id
            where os.stock_item_id = {$item} and o.status in ('new', 'confirmed')), 0)";
    }

    private function location(): int
    {
        return $this->location ??= StockLocation::main()->id;
    }
}

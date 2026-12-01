<?php

namespace App\Actions\Stock;

use App\Enums\StockMovementReason;
use App\Models\Order;
use App\Models\StockMovement;
use App\Support\Stock\Recipe;
use App\Support\Stock\StockLedger;

/**
 * Keeps the stock in step with an order. Its needs are worked out when its lines change; then whatever the order
 * has written off is brought to what it should have: nothing while it waits (only reserved) or is cancelled,
 * all of it once the florist has taken it. So a cancelled or edited order gives back or takes the difference.
 */
class SyncOrderStock
{
    public function __construct(private Recipe $recipe, private StockLedger $ledger) {}

    public function handle(Order $order, bool $linesChanged = false): void
    {
        if ($linesChanged) {
            $order->stockNeeds()->delete();
            $order->unsetRelation('items');
            foreach ($this->recipe->forOrder($order) as $item => $quantity) {
                $order->stockNeeds()->create(['stock_item_id' => $item, 'quantity' => $quantity]);
            }
        }

        $wanted = $order->status->takesStock() ? $order->stockNeeds()->pluck('quantity', 'stock_item_id')->all() : [];
        // Written off so far by this order, as a positive count (its own movements, not a write-off on cancelling).
        $taken = StockMovement::query()->where('order_id', $order->id)->where('reason', StockMovementReason::Order->value)->groupBy('stock_item_id')
            ->selectRaw('stock_item_id, -sum(quantity) as taken')->pluck('taken', 'stock_item_id')->map(fn ($n) => (int) $n)->all();

        foreach (array_unique([...array_keys($wanted), ...array_keys($taken)]) as $item) {
            $difference = ($wanted[$item] ?? 0) - ($taken[$item] ?? 0);
            $this->ledger->post($item, -$difference, StockMovementReason::Order, ['order_id' => $order->id]);
        }
    }
}

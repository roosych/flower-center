<?php

namespace App\Actions\Stock;

use App\Models\StockItem;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Adds or changes a stock item; one that ever moved or is used by a product is hidden, never deleted. */
class SaveStockItem
{
    public function handle(array $data, ?StockItem $item = null): StockItem
    {
        $item ??= new StockItem;
        $item->fill($data)->save();

        return $item;
    }

    public function delete(StockItem $item): void
    {
        $used = $item->movements()->exists()
            || DB::table('product_components')->where('stock_item_id', $item->id)->exists()
            || DB::table('product_stem_options')->where('stock_item_id', $item->id)->exists()
            || DB::table('packagings')->where('stock_item_id', $item->id)->exists()
            || DB::table('stock_document_lines')->where('stock_item_id', $item->id)->exists();
        if ($used) {
            throw ValidationException::withMessages(['item' => __('admin.stock.item_in_use')]);
        }
        $item->delete();
    }
}

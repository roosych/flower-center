<?php

namespace App\Actions\Stock;

use App\Enums\StockDocumentType;
use App\Enums\StockMovementReason;
use App\Models\StockDocument;
use App\Models\StockItem;
use App\Models\StockLocation;
use App\Support\Stock\StockLedger;
use Illuminate\Support\Facades\DB;

/**
 * Posts a receipt, a write-off or a count. Receipt: adds, remembers the price paid as the item's cost.
 * Write-off: takes away. Count: what was found becomes the quantity on hand, the difference is moved.
 * Lines of one item are added together (a count keeps the last).
 */
class PostStockDocument
{
    public function __construct(private StockLedger $ledger) {}

    /** @param  array{type: string, date: string, source?: ?string, supplier?: ?string, reason?: ?string, note?: ?string, lines: list<array{stock_item_id: int, quantity: int, cost?: ?int}>}  $data */
    public function handle(array $data): StockDocument
    {
        $type = StockDocumentType::from($data['type']);

        return DB::transaction(function () use ($data, $type) {
            $location = StockLocation::main();
            $lines = collect($data['lines'])->values();
            $items = collect($lines)->pluck('stock_item_id')->unique()->values()->all();
            // The rows are locked so two counts at once cannot both believe the same quantity.
            DB::table('stock_items')->whereIn('id', $items)->lockForUpdate()->get(['id']);
            $before = $this->ledger->balances($items);

            $document = StockDocument::query()->create([
                'type' => $type,
                'stock_location_id' => $location->id,
                'date' => $data['date'],
                'source' => $type === StockDocumentType::Receipt ? ($data['source'] ?? null) : null,
                'supplier' => $type === StockDocumentType::Receipt ? ($data['supplier'] ?? null) : null,
                'reason' => $type === StockDocumentType::WriteOff ? ($data['reason'] ?? null) : null,
                'note' => $data['note'] ?? null,
                'user_id' => auth()->id(),
                'total_cost' => $type === StockDocumentType::Receipt && $lines->contains(fn ($l) => isset($l['cost']))
                    ? (int) $lines->sum(fn ($l) => ($l['cost'] ?? 0) * $l['quantity'])
                    : null,
            ]);

            $counted = [];
            foreach ($lines as $i => $line) {
                $item = (int) $line['stock_item_id'];
                $expected = $type === StockDocumentType::Count ? $before[$item]['on_hand'] : null;
                $document->lines()->create([
                    'stock_item_id' => $item,
                    'quantity' => (int) $line['quantity'],
                    'expected' => $expected,
                    'cost' => $type === StockDocumentType::Receipt ? ($line['cost'] ?? null) : null,
                    'position' => $i,
                ]);

                match ($type) {
                    StockDocumentType::Receipt => $this->ledger->post($item, (int) $line['quantity'], StockMovementReason::Receipt, ['stock_document_id' => $document->id]),
                    StockDocumentType::WriteOff => $this->ledger->post($item, -(int) $line['quantity'], StockMovementReason::WriteOff, ['stock_document_id' => $document->id]),
                    StockDocumentType::Count => $counted[$item] = (int) $line['quantity'],
                };
                if ($type === StockDocumentType::Receipt && isset($line['cost'])) {
                    StockItem::query()->whereKey($item)->update(['cost' => $line['cost']]);
                }
            }
            foreach ($counted as $item => $found) {
                $this->ledger->post($item, $found - $before[$item]['on_hand'], StockMovementReason::Count, ['stock_document_id' => $document->id]);
            }

            activity()->performedOn($document)->event('created')
                ->withChanges(['attributes' => ['name' => $document->name, 'type' => $type->value, 'date' => $data['date']]])->log('created');

            return $document->load(['lines.item', 'user']);
        });
    }

    /** Takes the document back: its movements are undone and it is gone. */
    public function delete(StockDocument $document): void
    {
        DB::transaction(function () use ($document) {
            $this->ledger->revertDocument($document->id);
            activity()->performedOn($document)->event('deleted')
                ->withChanges(['old' => ['name' => $document->name, 'type' => $document->type->value, 'date' => $document->date->toDateString()]])->log('deleted');
            $document->delete();
        });
    }
}

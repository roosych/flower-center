<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
 * The stock, counted in pieces (stems, sheets of wrapping, toys). The quantity on hand lives in `stock_levels`
 * and is only ever changed together with a row in `stock_movements` (App\Support\Stock\StockLedger), so the two
 * always agree. Locations are here for the shops to come; for now there is one, the main one.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_locations', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100);
            $table->boolean('is_default')->default(false);
            $table->timestamps();
        });
        DB::table('stock_locations')->insert(['name' => 'Əsas anbar', 'is_default' => true, 'created_at' => now(), 'updated_at' => now()]);

        // What is counted: "Роза Freedom 60 см", "Эвкалипт", "Корейская бумага", "Мишка 30 см".
        Schema::create('stock_items', function (Blueprint $table) {
            $table->id();
            $table->string('name', 120);
            $table->string('kind', 20)->index();
            $table->string('unit', 10);
            $table->string('sku', 40)->nullable()->unique();
            // Warn when what is left (on hand less reserved) falls to this.
            $table->unsignedInteger('min_quantity')->nullable();
            // The last price paid for one, in qəpik; not required.
            $table->unsignedInteger('cost')->nullable();
            $table->boolean('is_active')->default(true);
            $table->text('note')->nullable();
            $table->timestamps();
        });

        Schema::create('stock_levels', function (Blueprint $table) {
            $table->foreignId('stock_item_id')->constrained()->cascadeOnDelete();
            $table->foreignId('stock_location_id')->constrained()->cascadeOnDelete();
            // May go below zero: an order is never refused for the count, the shortage shows in red.
            $table->integer('quantity')->default(0);
            $table->primary(['stock_item_id', 'stock_location_id']);
        });

        // A receipt (own harvest or a purchase), a write-off (wilted, broken) or a count (inventory).
        Schema::create('stock_documents', function (Blueprint $table) {
            $table->id();
            $table->string('type', 20)->index();
            $table->foreignId('stock_location_id')->constrained();
            $table->date('date')->index();
            $table->string('source', 20)->nullable();
            $table->string('supplier', 120)->nullable();
            $table->string('reason', 20)->nullable();
            $table->text('note')->nullable();
            $table->unsignedInteger('total_cost')->nullable();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('stock_document_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('stock_document_id')->constrained()->cascadeOnDelete();
            $table->foreignId('stock_item_id')->constrained();
            // Receipt, write-off: how many. Count: how many were found.
            $table->unsignedInteger('quantity');
            // Count: what the stock said before it; the difference is what moved.
            $table->integer('expected')->nullable();
            $table->unsignedInteger('cost')->nullable();
            $table->unsignedSmallInteger('position')->default(0);
        });

        Schema::create('stock_movements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('stock_item_id')->constrained()->cascadeOnDelete();
            $table->foreignId('stock_location_id')->constrained();
            $table->integer('quantity');
            $table->string('reason', 20);
            $table->foreignId('stock_document_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('order_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['stock_item_id', 'created_at']);
            $table->index('order_id');
        });

        // What one piece of a product takes from the stock: a bouquet's flowers and wrapping, an add-on itself.
        // A constructor's extras (greenery for every bouquet) are here too; its stems are in product_stem_stock.
        Schema::create('product_components', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('stock_item_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('quantity');
            $table->unsignedSmallInteger('position')->default(0);
        });

        // A constructor: which stock item a stem of this colour and height is (red 60 cm → "Роза Freedom 60").
        Schema::create('product_stem_stock', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_color_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('product_stem_option_id')->constrained()->cascadeOnDelete();
            $table->foreignId('stock_item_id')->constrained()->cascadeOnDelete();
            $table->unique(['product_id', 'product_color_id', 'product_stem_option_id']);
        });

        Schema::table('packagings', function (Blueprint $table) {
            $table->foreignId('stock_item_id')->nullable()->after('price')->constrained()->nullOnDelete();
        });

        // What an order takes from the stock, worked out when its lines are priced: reserved while the order
        // waits, written off when the florist takes it, given back when it is cancelled.
        Schema::create('order_stock', function (Blueprint $table) {
            $table->foreignId('order_id')->constrained()->cascadeOnDelete();
            $table->foreignId('stock_item_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('quantity');
            $table->primary(['order_id', 'stock_item_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('order_stock');
        Schema::table('packagings', fn (Blueprint $table) => $table->dropConstrainedForeignId('stock_item_id'));
        foreach (['product_stem_stock', 'product_components', 'stock_movements', 'stock_document_lines', 'stock_documents', 'stock_levels', 'stock_items', 'stock_locations'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * A flower sold by the stem is one flower in one colour ("Роза красная"): its other colours are products of their own.
 * So a height alone has the price per stem, the stock item and whether it is sold; the colour × height grid is gone.
 *
 * A constructor with several colours keeps the default one (else the first); that colour's stems give their price,
 * stock item and switch to the heights. The other colours are dropped here: make them as copies ("in another colour").
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('product_stem_options', fn (Blueprint $table) => $table->foreignId('stock_item_id')->nullable()->after('stem_price')->constrained()->restrictOnDelete());

        foreach (DB::table('products')->where('type', 'constructor')->pluck('id') as $productId) {
            $colors = DB::table('product_colors')->where('product_id', $productId)->orderBy('position')->orderBy('id')->get();
            $kept = $colors->first(fn ($c) => $c->is_default && $c->is_active) ?? $colors->firstWhere('is_active', true) ?? $colors->first();

            foreach (DB::table('product_stem_options')->where('product_id', $productId)->get() as $height) {
                $stem = DB::table('product_stems')->where('product_stem_option_id', $height->id)->where('product_color_id', $kept?->id)->first();
                if ($stem === null) {
                    continue;
                }
                DB::table('product_stem_options')->where('id', $height->id)->update([
                    'stem_price' => $stem->stem_price ?? $height->stem_price,
                    'stock_item_id' => $stem->stock_item_id,
                    // The default height stays on (something must be sold).
                    'is_active' => $height->is_active && ($stem->is_active || $height->is_default),
                ]);
            }

            DB::table('product_colors')->where('product_id', $productId)->where('id', '!=', $kept?->id ?? 0)->delete();
            if ($kept) {
                DB::table('product_colors')->where('id', $kept->id)->update(['is_active' => true, 'position' => 1]);
            }
        }

        Schema::drop('product_stems');
        // A colour is no longer a choice with its photo and default: it is what the product is.
        Schema::table('product_colors', fn (Blueprint $table) => $table->dropColumn(['media_id', 'is_default']));
    }

    public function down(): void
    {
        Schema::table('product_colors', function (Blueprint $table) {
            $table->unsignedBigInteger('media_id')->nullable()->after('flower_color_id');
            $table->boolean('is_default')->default(false)->after('media_id');
        });
        Schema::create('product_stems', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_color_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('product_stem_option_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('stem_price')->nullable();
            $table->foreignId('stock_item_id')->nullable()->constrained()->cascadeOnDelete();
            $table->boolean('is_active')->default(true);
            $table->unique(['product_id', 'product_color_id', 'product_stem_option_id']);
        });

        foreach (DB::table('product_stem_options')->whereNotNull('stock_item_id')->get() as $height) {
            DB::table('product_stems')->insert([
                'product_id' => $height->product_id,
                'product_color_id' => DB::table('product_colors')->where('product_id', $height->product_id)->value('id'),
                'product_stem_option_id' => $height->id,
                'stock_item_id' => $height->stock_item_id,
            ]);
        }

        Schema::table('product_stem_options', fn (Blueprint $table) => $table->dropConstrainedForeignId('stock_item_id'));
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Every product has an article (BQ-0012, KN-0003, AD-0041; made when none is given). A constructor's heights and
 * colours can be switched off without being removed, and each colour × height stem has its own price (none: the
 * height's), stock item and availability.
 */
return new class extends Migration
{
    public function up(): void
    {
        $prefixes = ['bouquet' => 'BQ', 'constructor' => 'KN', 'addon' => 'AD'];
        foreach ($prefixes as $type => $prefix) {
            $n = 0;
            foreach (DB::table('products')->where('type', $type)->whereNull('sku')->orderBy('id')->pluck('id') as $id) {
                do {
                    $sku = sprintf('%s-%04d', $prefix, ++$n);
                } while (DB::table('products')->where('sku', $sku)->exists());
                DB::table('products')->where('id', $id)->update(['sku' => $sku]);
            }
        }
        Schema::table('products', fn (Blueprint $table) => $table->string('sku', 40)->nullable(false)->change());

        foreach (['product_stem_options', 'product_colors'] as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->boolean('is_active')->default(true)->after('is_default'));
        }

        Schema::rename('product_stem_stock', 'product_stems');
        Schema::table('product_stems', function (Blueprint $table) {
            $table->unsignedBigInteger('stock_item_id')->nullable()->change();
            $table->unsignedInteger('stem_price')->nullable()->after('product_stem_option_id');
            $table->boolean('is_active')->default(true);
        });
    }

    public function down(): void
    {
        Schema::table('product_stems', function (Blueprint $table) {
            $table->dropColumn(['stem_price', 'is_active']);
        });
        DB::table('product_stems')->whereNull('stock_item_id')->delete();
        Schema::table('product_stems', fn (Blueprint $table) => $table->unsignedBigInteger('stock_item_id')->nullable(false)->change());
        Schema::rename('product_stems', 'product_stem_stock');
        foreach (['product_stem_options', 'product_colors'] as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->dropColumn('is_active'));
        }
        Schema::table('products', fn (Blueprint $table) => $table->string('sku', 40)->nullable()->change());
    }
};

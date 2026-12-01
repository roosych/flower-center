<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The mixed bouquet ("Сборный", type `mix`): the customer puts it together from flowers by the stem of the
 * categories it is given (`product_mix_categories`, their subcategories too), at most `mix_kinds_max` different
 * flowers; `stems_min`/`stems_max` bound the stems of the whole bouquet.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->unsignedSmallInteger('mix_kinds_max')->nullable()->after('stems_presets');
        });

        Schema::create('product_mix_categories', function (Blueprint $table) {
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('category_id')->constrained()->cascadeOnDelete();
            $table->primary(['product_id', 'category_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('product_mix_categories');
        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn('mix_kinds_max');
        });
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
 * Money is kept in qəpik (1 ₼ = 100 qəpik) as integers: no rounding drift between the panel, the storefront and orders.
 */
return new class extends Migration
{
    public function up(): void
    {
        // Gift wrapping a customer may choose for a "constructor" bouquet: ribbon, Korean paper, box.
        Schema::create('packagings', function (Blueprint $table) {
            $table->id();
            $table->jsonb('name');
            $table->unsignedInteger('price')->default(0);
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('position')->default(0);
            $table->timestamps();
        });

        Schema::create('products', function (Blueprint $table) {
            $table->id();
            // bouquet: ready, fixed price; constructor: one flower, the customer picks colour, height, count and wrapping;
            // addon: chocolate, a toy, a card, added to an order.
            $table->string('type', 20);
            // The main category: breadcrumbs and "similar". Add-ons may have none.
            $table->foreignId('category_id')->nullable()->constrained()->nullOnDelete();
            $table->jsonb('name');
            $table->jsonb('slug');
            $table->jsonb('description')->nullable();
            $table->jsonb('seo_text')->nullable();
            $table->string('sku', 40)->nullable()->unique();
            // Fixed price (bouquet, add-on); a constructor's price comes from its options.
            $table->unsignedInteger('price')->nullable();
            // The price before a sale for the default choice: lists sort and filter by it.
            $table->unsignedInteger('base_price')->default(0);
            $table->unsignedTinyInteger('sale_percent')->nullable();
            $table->date('sale_starts_on')->nullable();
            $table->date('sale_ends_on')->nullable();
            // Constructor: how many stems may be chosen.
            $table->unsignedSmallInteger('stems_min')->nullable();
            $table->unsignedSmallInteger('stems_max')->nullable();
            $table->unsignedSmallInteger('stems_step')->nullable();
            $table->unsignedSmallInteger('stems_default')->nullable();
            $table->jsonb('stems_presets')->nullable();
            $table->boolean('is_active')->default(true);
            $table->boolean('is_new')->default(false);
            $table->boolean('is_bestseller')->default(false);
            $table->unsignedInteger('position')->default(0);
            $table->timestamps();
            $table->softDeletes();

            $table->index(['type', 'is_active', 'position']);
        });
        foreach (['az', 'ru'] as $locale) {
            DB::statement("CREATE UNIQUE INDEX products_slug_{$locale}_unique ON products ((slug->>'{$locale}'))");
        }

        // Further categories the product also shows in (besides its main one).
        Schema::create('category_product', function (Blueprint $table) {
            $table->foreignId('category_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->primary(['category_id', 'product_id']);
        });

        Schema::create('product_tag', function (Blueprint $table) {
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('tag_id')->constrained()->cascadeOnDelete();
            $table->primary(['product_id', 'tag_id']);
        });

        // A list attribute's chosen values (one row each) or a number attribute's number.
        Schema::create('product_attribute', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('attribute_id')->constrained()->cascadeOnDelete();
            $table->foreignId('attribute_value_id')->nullable()->constrained()->cascadeOnDelete();
            $table->decimal('number', 10, 2)->nullable();

            $table->index(['attribute_id', 'attribute_value_id']);
            $table->index(['attribute_id', 'number']);
        });

        // Constructor: stem heights, each with its price per stem.
        Schema::create('product_stem_options', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->jsonb('name');
            $table->unsignedInteger('stem_price');
            $table->boolean('is_default')->default(false);
            $table->unsignedInteger('position')->default(0);
        });

        // Constructor: colours to choose from, each with the photo shown when chosen.
        Schema::create('product_colors', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->jsonb('name');
            $table->string('color', 7)->nullable();
            $table->unsignedBigInteger('media_id')->nullable();
            $table->boolean('is_default')->default(false);
            $table->unsignedInteger('position')->default(0);
        });

        Schema::create('packaging_product', function (Blueprint $table) {
            $table->foreignId('packaging_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->boolean('is_default')->default(false);
            $table->unsignedInteger('position')->default(0);
            $table->primary(['packaging_id', 'product_id']);
        });
    }

    public function down(): void
    {
        foreach (['packaging_product', 'product_colors', 'product_stem_options', 'product_attribute', 'product_tag', 'category_product', 'products', 'packagings'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Occasions ("Birthday") and recipients ("For mom"): product collections with their own pages.
        Schema::create('tags', function (Blueprint $table) {
            $table->id();
            $table->string('type', 20);
            $table->jsonb('name');
            $table->jsonb('slug');
            $table->jsonb('description')->nullable();
            $table->jsonb('seo_text')->nullable();
            $table->string('icon', 40)->nullable();
            $table->unsignedInteger('position')->default(0);
            $table->boolean('is_active')->default(true);
            $table->boolean('show_on_home')->default(false);
            $table->timestamps();

            $table->index(['type', 'position']);
        });
        foreach (['az', 'ru'] as $locale) {
            DB::statement("CREATE UNIQUE INDEX tags_slug_{$locale}_unique ON tags ((slug->>'{$locale}'))");
        }

        // Product characteristics for the storefront filters and the product card: colour, height, …
        Schema::create('attributes', function (Blueprint $table) {
            $table->id();
            $table->jsonb('name');
            // In filter addresses: ?color=red,white.
            $table->string('code', 40)->unique();
            $table->string('type', 20);
            $table->jsonb('unit')->nullable();
            $table->boolean('is_filterable')->default(true);
            $table->boolean('is_visible')->default(true);
            $table->unsignedInteger('position')->default(0);
            $table->timestamps();
        });

        Schema::create('attribute_values', function (Blueprint $table) {
            $table->id();
            $table->foreignId('attribute_id')->constrained()->cascadeOnDelete();
            $table->jsonb('name');
            $table->string('code', 60);
            $table->string('color', 7)->nullable();
            $table->unsignedInteger('position')->default(0);
            $table->timestamps();

            $table->unique(['attribute_id', 'code']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attribute_values');
        Schema::dropIfExists('attributes');
        Schema::dropIfExists('tags');
    }
};

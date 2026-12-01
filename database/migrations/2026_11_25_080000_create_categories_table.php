<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('categories', function (Blueprint $table) {
            $table->id();
            // Two levels: a top category and its subcategories. A category with children is not deleted.
            $table->foreignId('parent_id')->nullable()->constrained('categories')->restrictOnDelete();
            $table->jsonb('name');
            $table->jsonb('slug');
            $table->jsonb('description')->nullable();
            $table->jsonb('seo_text')->nullable();
            $table->string('icon', 40)->nullable();
            $table->unsignedInteger('position')->default(0);
            $table->boolean('is_active')->default(true);
            $table->boolean('show_on_home')->default(false);
            $table->timestamps();

            $table->index(['parent_id', 'position']);
        });

        // One address per language: the storefront finds a category by its slug.
        foreach (['az', 'ru'] as $locale) {
            DB::statement("CREATE UNIQUE INDEX categories_slug_{$locale}_unique ON categories ((slug->>'{$locale}'))");
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('categories');
    }
};

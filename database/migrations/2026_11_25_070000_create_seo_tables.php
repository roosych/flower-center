<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Old addresses of pages whose slug changed: the storefront answers them with a 301 to the current one.
        Schema::create('slug_redirects', function (Blueprint $table) {
            $table->id();
            $table->morphs('model');
            $table->string('locale', 5);
            $table->string('slug');
            $table->timestamps();
            // One old address leads to one page; reusing it for another page moves it there.
            $table->unique(['model_type', 'locale', 'slug']);
        });

        // Title, description and robots of a page, per language; empty values fall back to the page's own text.
        Schema::create('seo_meta', function (Blueprint $table) {
            $table->id();
            $table->morphs('model');
            $table->jsonb('title')->nullable();
            $table->jsonb('description')->nullable();
            $table->boolean('noindex')->default(false);
            $table->string('canonical_url')->nullable();
            $table->timestamps();
            $table->unique(['model_type', 'model_id']);
        });

        // Shop-wide settings by group ("shop", "seo"): one JSON value per group.
        Schema::create('settings', function (Blueprint $table) {
            $table->id();
            $table->string('key')->unique();
            $table->jsonb('value');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('settings');
        Schema::dropIfExists('seo_meta');
        Schema::dropIfExists('slug_redirects');
    }
};

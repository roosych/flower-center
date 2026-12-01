<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The "colour" kind of attribute is gone: a product's colours come from the palette (flower_colors). A colour
 * attribute left over becomes a plain several-of-a-list one, and values lose their swatch.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('attributes')->where('type', 'color')->update(['type' => 'multiselect']);

        Schema::table('attribute_values', function (Blueprint $table) {
            $table->dropColumn('color');
        });
    }

    public function down(): void
    {
        Schema::table('attribute_values', function (Blueprint $table) {
            $table->string('color', 7)->nullable();
        });
    }
};

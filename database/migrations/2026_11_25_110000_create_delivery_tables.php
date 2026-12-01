<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('CREATE EXTENSION IF NOT EXISTS postgis');

        /*
         * Where the shop delivers. A zone is drawn as a circle (centre + radius) or a polygon; either way its
         * area is kept as a PostGIS polygon, so "which zone is this point in" is one query. The shape as drawn
         * (centre, radius, polygon points) is kept too, for editing it again.
         */
        Schema::create('delivery_zones', function (Blueprint $table) {
            $table->id();
            $table->jsonb('name');
            $table->jsonb('description')->nullable();
            $table->string('color', 7)->default('#E8336B');
            $table->string('shape', 10);
            $table->decimal('center_lat', 9, 6)->nullable();
            $table->decimal('center_lng', 9, 6)->nullable();
            $table->unsignedInteger('radius_m')->nullable();
            // [[lng, lat], …] for a polygon, as GeoJSON orders them.
            $table->jsonb('polygon')->nullable();
            $table->geography('area', subtype: 'polygon', srid: 4326)->nullable();
            // Money in qəpik.
            $table->unsignedInteger('price')->default(0);
            $table->unsignedInteger('free_from')->nullable();
            $table->unsignedInteger('min_order')->nullable();
            // How long before a slot starts an order must be placed (bouquet, courier, road).
            $table->unsignedSmallInteger('lead_minutes')->default(120);
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('position')->default(0);
            $table->timestamps();

            $table->spatialIndex('area');
        });

        // Delivery time windows ("10:00–12:00"), the same every week on the chosen days.
        Schema::create('delivery_slots', function (Blueprint $table) {
            $table->id();
            $table->time('starts_at');
            $table->time('ends_at');
            // ISO weekdays: 1 = Monday … 7 = Sunday.
            $table->jsonb('weekdays');
            // Extra charge for this window (early morning, late evening), qəpik.
            $table->unsignedInteger('price')->default(0);
            // Orders a window takes per day; null: no limit. Counted once orders exist.
            $table->unsignedSmallInteger('capacity')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        // Days without delivery (holidays, inventory).
        Schema::create('delivery_closures', function (Blueprint $table) {
            $table->id();
            $table->date('date')->unique();
            $table->jsonb('reason')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('delivery_closures');
        Schema::dropIfExists('delivery_slots');
        Schema::dropIfExists('delivery_zones');
    }
};

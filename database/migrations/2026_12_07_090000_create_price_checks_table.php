<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** The daily price check: who looked the prices over, on which day, and what they changed then. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('price_checks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->date('checked_on')->index();
            // [{kind: product|stem|packaging, id, name: {az, ru}, old, new}] in qəpik.
            $table->jsonb('items');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('price_checks');
    }
};

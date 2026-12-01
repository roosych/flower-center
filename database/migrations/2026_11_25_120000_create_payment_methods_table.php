<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The ways a customer can pay, in the order the checkout shows them. `gateway` is the code of the class
        // that takes the money (config/payments.php); `settings` its keys, encrypted.
        Schema::create('payment_methods', function (Blueprint $table) {
            $table->id();
            $table->string('gateway', 40);
            $table->jsonb('name');
            $table->jsonb('description')->nullable();
            $table->text('settings')->nullable();
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('position')->default(0);
            $table->timestamps();
        });

        // At launch the shop takes cash only.
        DB::table('payment_methods')->insert([
            'gateway' => 'cash',
            'name' => json_encode(['az' => 'Nağd', 'ru' => 'Наличными'], JSON_UNESCAPED_UNICODE),
            'description' => json_encode(['az' => 'Kuryerə, çatdırılma zamanı', 'ru' => 'Курьеру при получении'], JSON_UNESCAPED_UNICODE),
            'is_active' => true,
            'position' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_methods');
    }
};

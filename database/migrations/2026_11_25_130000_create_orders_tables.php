<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // People who ordered, found again by phone: a repeat customer's orders hang together.
        Schema::create('customers', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100);
            $table->string('phone', 20)->unique();
            $table->string('email')->nullable();
            $table->text('note')->nullable();
            $table->timestamps();
        });

        // The number customers and staff say aloud: 1001, 1002…
        DB::statement('CREATE SEQUENCE order_number_seq START 1001');

        Schema::create('orders', function (Blueprint $table) {
            $table->id();
            $table->unsignedInteger('number')->unique()->default(DB::raw("nextval('order_number_seq')"));
            $table->string('status', 20)->index();
            $table->string('source', 20);
            $table->string('locale', 2)->default('az');

            $table->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
            $table->string('customer_name', 100);
            $table->string('customer_phone', 20);
            // Who receives it; empty: the customer themself.
            $table->string('recipient_name', 100)->nullable();
            $table->string('recipient_phone', 20)->nullable();
            $table->boolean('anonymous')->default(false);

            // Delivery or pickup at the shop; the zone and window copied as they were when ordered.
            $table->string('fulfilment', 10);
            $table->foreignId('delivery_zone_id')->nullable()->constrained()->nullOnDelete();
            $table->jsonb('zone_name')->nullable();
            $table->date('delivery_date');
            $table->foreignId('delivery_slot_id')->nullable()->constrained()->nullOnDelete();
            $table->time('slot_from')->nullable();
            $table->time('slot_to')->nullable();
            $table->string('address')->nullable();
            $table->string('address_note')->nullable();
            $table->decimal('lat', 9, 6)->nullable();
            $table->decimal('lng', 9, 6)->nullable();

            $table->text('card_text')->nullable();
            $table->text('comment')->nullable();
            $table->text('staff_note')->nullable();
            $table->boolean('send_photo')->default(true);

            // Money in qəpik.
            $table->unsignedInteger('items_total');
            $table->unsignedInteger('delivery_price')->default(0);
            $table->unsignedInteger('slot_price')->default(0);
            $table->unsignedInteger('discount')->default(0);
            $table->unsignedInteger('total');

            $table->foreignId('payment_method_id')->nullable()->constrained()->nullOnDelete();
            $table->string('payment_status', 20)->default('pending');

            $table->foreignId('florist_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('courier_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('cancel_reason')->nullable();
            $table->timestamp('status_changed_at')->nullable();
            $table->timestamp('delivered_at')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->timestamps();

            $table->index(['delivery_date', 'status']);
            $table->index('customer_phone');
        });
        // Dropped with the table (migrate:fresh leaves no stray sequence).
        DB::statement('ALTER SEQUENCE order_number_seq OWNED BY orders.number');

        // What was ordered, copied as it was: names and choices stay even if the product changes or goes.
        Schema::create('order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->nullable()->constrained()->nullOnDelete();
            $table->string('type', 20);
            $table->jsonb('name');
            $table->jsonb('choice')->nullable();
            $table->jsonb('details')->nullable();
            $table->string('photo_url')->nullable();
            $table->unsignedSmallInteger('quantity');
            $table->unsignedInteger('base_price');
            $table->unsignedTinyInteger('sale_percent')->nullable();
            $table->unsignedInteger('unit_price');
            $table->unsignedInteger('total');
            $table->unsignedSmallInteger('position')->default(0);
        });

        // Each attempt to take money for an order: cash to the courier, a card payment, a top-up, a refund.
        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained()->cascadeOnDelete();
            $table->foreignId('payment_method_id')->nullable()->constrained()->nullOnDelete();
            $table->string('gateway', 40);
            $table->unsignedInteger('amount');
            $table->string('status', 20)->index();
            $table->string('reference')->nullable()->index();
            $table->text('redirect_url')->nullable();
            $table->string('message')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->foreignId('received_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payments');
        Schema::dropIfExists('order_items');
        Schema::dropIfExists('orders');
        DB::statement('DROP SEQUENCE IF EXISTS order_number_seq');
        Schema::dropIfExists('customers');
    }
};

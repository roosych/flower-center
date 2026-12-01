<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Wholesale: price groups (a percent off the retail price), a partner's terms (credit limit, days to pay), who a
 * product is for, orders of partners and the money they bring in, spread over their unpaid orders.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('price_groups', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100)->unique();
            $table->unsignedTinyInteger('discount_percent');
            // The group a new partner gets: one at most.
            $table->boolean('is_default')->default(false);
            $table->string('note')->nullable();
            $table->timestamps();
        });

        Schema::table('partners', function (Blueprint $table) {
            $table->foreignId('price_group_id')->nullable()->after('type')->constrained()->nullOnDelete();
            // Null: no credit, paid on delivery; a sum (qəpik): how much may be owed at once.
            $table->unsignedInteger('credit_limit')->nullable()->after('price_group_id');
            // Days after delivery to pay an order.
            $table->unsignedSmallInteger('payment_days')->default(0)->after('credit_limit');
        });

        Schema::table('products', function (Blueprint $table) {
            // all | retail (the site only) | partners (wholesale only).
            $table->string('audience', 10)->default('all')->after('is_active')->index();
            $table->unsignedSmallInteger('partner_min_qty')->nullable()->after('audience');
            $table->unsignedSmallInteger('partner_qty_step')->nullable()->after('partner_min_qty');
        });

        Schema::table('orders', function (Blueprint $table) {
            $table->foreignId('partner_id')->nullable()->after('customer_id')->constrained()->nullOnDelete();
            // A partner's order: to be paid by this day, set when it is delivered (delivery + the partner's days).
            $table->date('due_on')->nullable()->after('delivered_at');
        });

        Schema::table('order_items', function (Blueprint $table) {
            // Which discount `sale_percent` is: the retail sale or the partner's group (the better of the two).
            $table->string('discount_source', 10)->nullable()->after('sale_percent');
        });

        // Money a partner brought in at once, spread over its unpaid orders, oldest first (`payments.partner_payment_id`).
        Schema::create('partner_payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('partner_id')->constrained()->cascadeOnDelete();
            $table->foreignId('payment_method_id')->nullable()->constrained()->nullOnDelete();
            $table->unsignedInteger('amount');
            $table->date('paid_on');
            $table->string('note')->nullable();
            $table->foreignId('received_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::table('payments', function (Blueprint $table) {
            $table->foreignId('partner_payment_id')->nullable()->after('order_id')->constrained()->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('payments', fn (Blueprint $table) => $table->dropConstrainedForeignId('partner_payment_id'));
        Schema::dropIfExists('partner_payments');
        Schema::table('order_items', fn (Blueprint $table) => $table->dropColumn('discount_source'));
        Schema::table('orders', function (Blueprint $table) {
            $table->dropConstrainedForeignId('partner_id');
            $table->dropColumn('due_on');
        });
        Schema::table('products', fn (Blueprint $table) => $table->dropColumn(['audience', 'partner_min_qty', 'partner_qty_step']));
        Schema::table('partners', function (Blueprint $table) {
            $table->dropConstrainedForeignId('price_group_id');
            $table->dropColumn(['credit_limit', 'payment_days']);
        });
        Schema::dropIfExists('price_groups');
    }
};

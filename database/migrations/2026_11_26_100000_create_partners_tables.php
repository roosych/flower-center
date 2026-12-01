<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Wholesale clients (shops, wholesalers, florists, hotels, events) and their people, who sign in by phone with an
 * SMS code: no password. Kept apart from staff (`users`) and from storefront customers.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('partners', function (Blueprint $table) {
            $table->id();
            $table->string('name', 150);
            // The tax number (VÖEN): 10 digits; not every partner has one.
            $table->string('voen', 10)->nullable()->unique();
            $table->string('type', 20)->index();
            // pending: applied by themselves, prices hidden until approved; active; blocked.
            $table->string('status', 20)->index();
            $table->string('address')->nullable();
            $table->text('note')->nullable();
            $table->foreignId('manager_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('blocked_reason')->nullable();
            $table->timestamps();
        });

        // The partner's people: the owner now; staff of their own are planned (`role`), not built yet.
        Schema::create('partner_users', function (Blueprint $table) {
            $table->id();
            $table->foreignId('partner_id')->constrained()->cascadeOnDelete();
            $table->string('name', 100);
            $table->string('phone', 20)->unique();
            $table->string('role', 20)->default('owner');
            $table->string('locale', 2)->default('az');
            $table->boolean('is_active')->default(true);
            $table->timestamp('last_login_at')->nullable();
            $table->timestamps();
        });

        // One-time codes sent by SMS; only a hash is kept.
        Schema::create('sms_codes', function (Blueprint $table) {
            $table->id();
            $table->string('phone', 20)->index();
            $table->string('code_hash');
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->timestamp('expires_at');
            $table->timestamp('used_at')->nullable();
            $table->string('ip', 45)->nullable();
            $table->timestamp('created_at')->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sms_codes');
        Schema::dropIfExists('partner_users');
        Schema::dropIfExists('partners');
    }
};

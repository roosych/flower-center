<?php

use App\Models\Setting;
use App\Support\SiteSettings;
use Illuminate\Database\Migrations\Migration;

/**
 * A customer hears only that the order is placed, delivered or cancelled: "confirmed" and "ready" are switched off
 * where nobody has chosen yet.
 */
return new class extends Migration
{
    public function up(): void
    {
        $messages = Setting::query()->where('key', 'messages')->first();
        if ($messages && ($messages->value['events_off'] ?? []) === []) {
            $messages->value = [...$messages->value, 'events_off' => ['order_confirmed', 'order_ready']];
            $messages->save();
        }

        app(SiteSettings::class)->forget();
    }

    public function down(): void {}
};

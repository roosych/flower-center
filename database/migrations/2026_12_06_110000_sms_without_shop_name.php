<?php

use App\Models\MessageTemplate;
use Illuminate\Database\Migrations\Migration;

/** An SMS comes from the shop's name (the sender), so its text does not start with it: "{shop_name}: " is dropped. */
return new class extends Migration
{
    public function up(): void
    {
        MessageTemplate::query()->where('channel', 'sms')->where('body', 'like', '{shop_name}: %')->get()
            ->each(function (MessageTemplate $template) {
                $rest = mb_substr($template->body, mb_strlen('{shop_name}: '));
                $template->body = mb_strtoupper(mb_substr($rest, 0, 1)).mb_substr($rest, 1);
                $template->save();
            });
    }

    public function down(): void {}
};

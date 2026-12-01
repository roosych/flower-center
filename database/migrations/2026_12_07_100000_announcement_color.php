<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * The bar on top of the site takes any colour (#RRGGBB) instead of one of four named tones: the owner's tone
 * becomes the colour it was drawn with.
 */
return new class extends Migration
{
    private const TONES = ['rose' => '#E8336B', 'green' => '#1F9D55', 'dark' => '#18181B', 'gold' => '#E9C46A'];

    public function up(): void
    {
        $row = DB::table('settings')->where('key', 'marketing')->first();
        if ($row === null) {
            return;
        }
        $value = json_decode($row->value, true) ?: [];
        if (isset($value['announcement_tone'])) {
            $value['announcement_color'] = self::TONES[$value['announcement_tone']] ?? '#E0195F';
            unset($value['announcement_tone']);
            DB::table('settings')->where('key', 'marketing')->update(['value' => json_encode($value, JSON_UNESCAPED_UNICODE)]);
        }
    }

    public function down(): void
    {
        $row = DB::table('settings')->where('key', 'marketing')->first();
        if ($row === null) {
            return;
        }
        $value = json_decode($row->value, true) ?: [];
        if (isset($value['announcement_color'])) {
            $value['announcement_tone'] = array_search($value['announcement_color'], self::TONES, true) ?: 'rose';
            unset($value['announcement_color']);
            DB::table('settings')->where('key', 'marketing')->update(['value' => json_encode($value, JSON_UNESCAPED_UNICODE)]);
        }
    }
};

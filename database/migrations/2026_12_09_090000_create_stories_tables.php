<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Stories on the storefront's home page (decided 2026-11-27, as on the sample site) in place of the promises: a row
 * of tiles, each opens slides (photo, title, text, a button). The promises become the first story, "Why us", one
 * slide each, so nothing the shop said goes missing; the owner adds photos to it later.
 */
return new class extends Migration
{
    /** What the promises were by default, for a shop that never saved its own. */
    private const PROMISES = [
        ['title' => ['az' => '3 saatdan çatdırılma', 'ru' => 'Доставка от 3 часов'], 'text' => ['az' => 'Bakı üzrə, seçdiyiniz vaxt aralığında', 'ru' => 'По Баку, в выбранный интервал']],
        ['title' => ['az' => 'Buketin şəkli', 'ru' => 'Фото букета'], 'text' => ['az' => 'Çatdırılmadan əvvəl WhatsApp-a göndərəcəyik', 'ru' => 'Пришлём в WhatsApp перед доставкой']],
        ['title' => ['az' => 'Güllər 5 gün qalacaq', 'ru' => 'Цветы простоят 5 дней'], 'text' => ['az' => 'Yoxsa buketi pulsuz dəyişəcəyik', 'ru' => 'Или бесплатно заменим букет']],
    ];

    private const BACKGROUNDS = ['#F6E7EC', '#EEF0E2', '#F3EDE4'];

    public function up(): void
    {
        Schema::create('stories', function (Blueprint $table) {
            $table->id();
            $table->json('title');
            $table->boolean('is_active')->default(true);
            // Shown from / until these shop days (inclusive); null: no limit.
            $table->date('starts_on')->nullable();
            $table->date('ends_on')->nullable();
            $table->unsignedInteger('position')->default(0)->index();
            $table->timestamps();
        });

        Schema::create('story_slides', function (Blueprint $table) {
            $table->id();
            $table->foreignId('story_id')->constrained()->cascadeOnDelete();
            $table->json('title')->nullable();
            $table->json('text')->nullable();
            $table->json('button_text')->nullable();
            $table->string('button_url')->nullable();
            // Behind the text (and the whole slide without a photo).
            $table->string('background', 7)->default('#F6F1EC');
            $table->unsignedInteger('position')->default(0);
            $table->timestamps();
            $table->index(['story_id', 'position']);
        });

        $row = DB::table('settings')->where('key', 'marketing')->first();
        $saved = $row ? (json_decode($row->value, true)['promises'] ?? null) : null;
        $promises = is_array($saved) ? $saved : self::PROMISES;
        if ($promises === []) {
            return;
        }

        $now = now();
        $story = DB::table('stories')->insertGetId([
            'title' => json_encode(['az' => 'Niyə biz', 'ru' => 'Почему мы'], JSON_UNESCAPED_UNICODE),
            'is_active' => true,
            'position' => 1,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        foreach (array_values($promises) as $i => $promise) {
            DB::table('story_slides')->insert([
                'story_id' => $story,
                'title' => json_encode($promise['title'] ?? [], JSON_UNESCAPED_UNICODE),
                'text' => isset($promise['text']) ? json_encode($promise['text'], JSON_UNESCAPED_UNICODE) : null,
                'background' => self::BACKGROUNDS[$i % count(self::BACKGROUNDS)],
                'position' => $i + 1,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('story_slides');
        Schema::dropIfExists('stories');
    }
};

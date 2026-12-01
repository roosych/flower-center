<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The shop's colours of flowers (az + ru, swatch), chosen by constructors instead of typing a name on each product.
 * Filled with the colours florists use; the owner adds rare ones. `hex` null: a mix (drawn as several colours).
 */
return new class extends Migration
{
    private const PALETTE = [
        ['qirmizi', 'Qırmızı', 'Красный', '#C8102E'],
        ['bordo', 'Bordo', 'Бордовый', '#6D071A'],
        ['moruq', 'Moruq rəngi', 'Малиновый', '#B3004F'],
        ['fuksiya', 'Fuksiya', 'Фуксия', '#D6197F'],
        ['cehrayi', 'Çəhrayı', 'Розовый', '#F28DB2'],
        ['aciq-cehrayi', 'Açıq çəhrayı', 'Нежно-розовый', '#F8C8DC'],
        ['pudra', 'Pudra', 'Пудровый', '#E8C4C0'],
        ['ag', 'Ağ', 'Белый', '#FFFFFF'],
        ['krem', 'Krem', 'Кремовый', '#F5ECD7'],
        ['fil-sumuyu', 'Fil sümüyü', 'Айвори', '#FFFBEF'],
        ['sari', 'Sarı', 'Жёлтый', '#F6C915'],
        ['limon', 'Limon rəngi', 'Лимонный', '#F4EB5C'],
        ['narinci', 'Narıncı', 'Оранжевый', '#F57C1F'],
        ['saftali', 'Şaftalı', 'Персиковый', '#F9B88F'],
        ['mercan', 'Mərcan', 'Коралловый', '#F26E5E'],
        ['qizilbaliq', 'Qızılbalıq', 'Лососевый', '#F59A7D'],
        ['terrakota', 'Terrakota', 'Терракотовый', '#C2553C'],
        ['yasemen', 'Yasəmən', 'Сиреневый', '#C8A2C8'],
        ['lavanda', 'Lavanda', 'Лавандовый', '#B9A3E3'],
        ['benovseyi', 'Bənövşəyi', 'Фиолетовый', '#6B3FA0'],
        ['goy', 'Göy', 'Синий', '#1F4FA3'],
        ['mavi', 'Mavi', 'Голубой', '#8EC5E8'],
        ['firuzeyi', 'Firuzəyi', 'Бирюзовый', '#2BB3A8'],
        ['yasil', 'Yaşıl', 'Зелёный', '#4C8C3A'],
        ['aciq-yasil', 'Açıq yaşıl', 'Салатовый', '#A8D672'],
        ['bej', 'Bej', 'Бежевый', '#D9C3A5'],
        ['kapucino', 'Kapuçino', 'Капучино', '#B08968'],
        ['qara', 'Qara', 'Чёрный', '#2B2B2B'],
        ['ikirengli', 'İkirəngli', 'Двухцветный', null],
        ['miks', 'Miks', 'Микс', null],
    ];

    public function up(): void
    {
        Schema::create('flower_colors', function (Blueprint $table) {
            $table->id();
            $table->string('code', 40)->unique();
            $table->jsonb('name');
            $table->string('hex', 7)->nullable();
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('position')->default(0);
            $table->timestamps();
        });

        $now = now();
        DB::table('flower_colors')->insert(array_map(fn (array $c, int $i) => [
            'code' => $c[0],
            'name' => json_encode(['az' => $c[1], 'ru' => $c[2]], JSON_UNESCAPED_UNICODE),
            'hex' => $c[3],
            'position' => $i + 1,
            'created_at' => $now,
            'updated_at' => $now,
        ], self::PALETTE, array_keys(self::PALETTE)));
    }

    public function down(): void
    {
        Schema::dropIfExists('flower_colors');
    }
};

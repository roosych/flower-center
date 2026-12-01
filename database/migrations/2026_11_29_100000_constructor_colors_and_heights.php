<?php

use App\Support\Slugger;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * A constructor's colour is one of the shop's colours (`flower_colors`), not a name typed on each product; a height is
 * a number of centimetres, its label ("60 sm / 60 см") is made by language. Colours typed so far are matched to the
 * list by name (one not found is added to the list); heights take the first number of their name.
 */
return new class extends Migration
{
    public function up(): void
    {
        // Heights.
        Schema::table('product_stem_options', fn (Blueprint $table) => $table->unsignedSmallInteger('height')->nullable()->after('product_id'));
        foreach (DB::table('product_stem_options')->orderBy('product_id')->orderBy('position')->orderBy('id')->get()->groupBy('product_id') as $rows) {
            $taken = [];
            foreach ($rows->values() as $i => $row) {
                $name = json_decode($row->name, true) ?: [];
                preg_match('/\d+/', ($name['az'] ?? '').' '.($name['ru'] ?? ''), $m);
                $height = min(999, (int) ($m[0] ?? 0)) ?: 10 * ($i + 1);
                while (in_array($height, $taken, true)) {
                    $height++;
                }
                $taken[] = $height;
                DB::table('product_stem_options')->where('id', $row->id)->update(['height' => $height]);
            }
        }
        Schema::table('product_stem_options', function (Blueprint $table) {
            $table->unsignedSmallInteger('height')->nullable(false)->change();
            $table->dropColumn('name');
        });
        $this->deferredUnique('product_stem_options', 'height');

        // Colours.
        Schema::table('product_colors', fn (Blueprint $table) => $table->foreignId('flower_color_id')->nullable()->after('product_id')->constrained()->restrictOnDelete());
        $palette = DB::table('flower_colors')->get()->map(fn ($c) => ['id' => $c->id, 'names' => array_map($this->norm(...), array_values(json_decode($c->name, true) ?: []))]);
        foreach (DB::table('product_colors')->orderBy('product_id')->orderBy('position')->orderBy('id')->get()->groupBy('product_id') as $rows) {
            $taken = [];
            foreach ($rows as $row) {
                $name = array_filter(json_decode($row->name, true) ?: []);
                $id = $this->match($palette, $name);
                if ($id === null || in_array($id, $taken, true)) {
                    $id = $this->addColor($name, $row->color);
                    $palette->push(['id' => $id, 'names' => array_map($this->norm(...), array_values($name))]);
                }
                $taken[] = $id;
                DB::table('product_colors')->where('id', $row->id)->update(['flower_color_id' => $id]);
            }
        }
        Schema::table('product_colors', function (Blueprint $table) {
            $table->unsignedBigInteger('flower_color_id')->nullable(false)->change();
            $table->dropColumn(['name', 'color']);
        });
        $this->deferredUnique('product_colors', 'flower_color_id');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE product_colors DROP CONSTRAINT product_colors_product_id_flower_color_id_unique');
        DB::statement('ALTER TABLE product_stem_options DROP CONSTRAINT product_stem_options_product_id_height_unique');
        Schema::table('product_colors', function (Blueprint $table) {
            $table->jsonb('name')->nullable();
            $table->string('color', 7)->nullable();
        });
        foreach (DB::table('product_colors')->join('flower_colors', 'flower_colors.id', '=', 'product_colors.flower_color_id')
            ->get(['product_colors.id', 'flower_colors.name', 'flower_colors.hex']) as $row) {
            DB::table('product_colors')->where('id', $row->id)->update(['name' => $row->name, 'color' => $row->hex]);
        }
        Schema::table('product_colors', function (Blueprint $table) {
            $table->dropConstrainedForeignId('flower_color_id');
        });

        Schema::table('product_stem_options', fn (Blueprint $table) => $table->jsonb('name')->nullable());
        foreach (DB::table('product_stem_options')->get(['id', 'height']) as $row) {
            DB::table('product_stem_options')->where('id', $row->id)->update(['name' => json_encode(['az' => "{$row->height} sm", 'ru' => "{$row->height} см"], JSON_UNESCAPED_UNICODE)]);
        }
        Schema::table('product_stem_options', function (Blueprint $table) {
            $table->dropColumn('height');
        });
    }

    /** Once per product, checked at the end of the saving transaction: rows of a list may swap their values. */
    private function deferredUnique(string $table, string $column): void
    {
        DB::statement("ALTER TABLE {$table} ADD CONSTRAINT {$table}_product_id_{$column}_unique UNIQUE (product_id, {$column}) DEFERRABLE INITIALLY DEFERRED");
    }

    private function norm(string $text): string
    {
        return trim(preg_replace('/\s+/u', ' ', mb_strtolower($text)));
    }

    /** By the name in either language; "Красные" finds "Красный" (same start without the ending). */
    private function match($palette, array $name): ?int
    {
        $names = array_map($this->norm(...), array_values($name));
        foreach ($palette as $color) {
            if (array_intersect($names, $color['names'])) {
                return $color['id'];
            }
        }
        foreach ($names as $n) {
            $stem = mb_substr($n, 0, max(4, mb_strlen($n) - 2));
            if (mb_strlen($n) < 4 || str_contains($n, ' ')) {
                continue;
            }
            foreach ($palette as $color) {
                foreach ($color['names'] as $known) {
                    if (! str_contains($known, ' ') && str_starts_with($known, $stem)) {
                        return $color['id'];
                    }
                }
            }
        }

        return null;
    }

    private function addColor(array $name, ?string $hex): int
    {
        $name = $name ?: ['az' => 'Rəng'];
        $name['az'] ??= reset($name);
        $base = Slugger::make($name['az'], 'az') ?: 'reng';
        $code = $base;
        for ($n = 2; DB::table('flower_colors')->where('code', $code)->exists(); $n++) {
            $code = "{$base}-{$n}";
        }

        return DB::table('flower_colors')->insertGetId([
            'code' => $code,
            'name' => json_encode($name, JSON_UNESCAPED_UNICODE),
            'hex' => $hex ? strtoupper($hex) : null,
            'position' => (int) DB::table('flower_colors')->max('position') + 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
};

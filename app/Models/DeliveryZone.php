<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;
use Spatie\Translatable\HasTranslations;

/**
 * An area the shop delivers to, with its price, the order sum from which delivery is free, the smallest order,
 * and how long before a time window an order must come in. Drawn as a circle or a polygon; `area` (PostGIS)
 * follows the drawing on every save. Money in qəpik.
 */
#[Fillable(['name', 'description', 'color', 'shape', 'center_lat', 'center_lng', 'radius_m', 'polygon', 'price', 'free_from', 'min_order', 'lead_minutes', 'is_active', 'position'])]
class DeliveryZone extends Model
{
    use HasTranslations, LogsActivity;

    public const CIRCLE = 'circle';

    public const POLYGON = 'polygon';

    public array $translatable = ['name', 'description'];

    /** The PostGIS column is written by SQL, never read as an attribute. */
    protected $hidden = ['area'];

    protected function casts(): array
    {
        return [
            'center_lat' => 'float',
            'center_lng' => 'float',
            'radius_m' => 'integer',
            'polygon' => 'array',
            'price' => 'integer',
            'free_from' => 'integer',
            'min_order' => 'integer',
            'lead_minutes' => 'integer',
            'is_active' => 'boolean',
            'position' => 'integer',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (self $zone) {
            $zone->position = $zone->position ?: (int) static::query()->max('position') + 1;
        });
        static::saved(fn (self $zone) => $zone->syncArea());
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logOnly(['name', 'shape', 'center_lat', 'center_lng', 'radius_m', 'price', 'free_from', 'min_order', 'lead_minutes', 'is_active'])
            ->logOnlyDirty()
            ->dontLogEmptyChanges();
    }

    /** Recomputes the PostGIS area from the drawing: a circle becomes a 64-sided polygon on the earth's surface. */
    public function syncArea(): void
    {
        if ($this->shape === self::CIRCLE) {
            DB::update(
                'update delivery_zones set area = ST_Buffer(ST_SetSRID(ST_MakePoint(?, ?), 4326)::geography, ?, 16) where id = ?',
                [$this->center_lng, $this->center_lat, $this->radius_m, $this->id],
            );
        } else {
            DB::update(
                'update delivery_zones set area = ST_GeomFromGeoJSON(?)::geography where id = ?',
                [json_encode(['type' => 'Polygon', 'coordinates' => [self::closeRing($this->polygon ?? [])]]), $this->id],
            );
        }
    }

    /** The zone's shape as GeoJSON, for maps. */
    public function geometry(): ?array
    {
        $json = DB::scalar('select ST_AsGeoJSON(area, 6) from delivery_zones where id = ?', [$this->id]);

        return $json ? json_decode($json, true) : null;
    }

    /** The active zone a point is in; where zones overlap, the smaller (more precise) one. */
    public static function at(float $lat, float $lng): ?self
    {
        return static::query()
            ->where('is_active', true)
            ->whereRaw('ST_Covers(area, ST_SetSRID(ST_MakePoint(?, ?), 4326)::geography)', [$lng, $lat])
            ->orderByRaw('ST_Area(area) asc')
            ->first();
    }

    public function scopeOrdered(Builder $query): void
    {
        $query->orderBy('position')->orderBy('id');
    }

    /** GeoJSON wants the first point repeated at the end. @param list<array{0: float, 1: float}> $points */
    public static function closeRing(array $points): array
    {
        if ($points !== [] && $points[0] !== end($points)) {
            $points[] = $points[0];
        }

        return array_values($points);
    }
}

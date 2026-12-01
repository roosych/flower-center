<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;

/**
 * A wholesale price group: its partners pay the retail price less `discount_percent` (or the retail sale, when
 * that is lower). The default group is given to every new partner.
 */
#[Fillable(['name', 'discount_percent', 'is_default', 'note'])]
class PriceGroup extends Model
{
    use LogsActivity;

    protected function casts(): array
    {
        return ['discount_percent' => 'integer', 'is_default' => 'boolean'];
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logOnly(['name', 'discount_percent', 'is_default'])->logOnlyDirty()->dontLogEmptyChanges();
    }

    public function partners(): HasMany
    {
        return $this->hasMany(Partner::class);
    }

    public static function default(): ?self
    {
        return static::query()->where('is_default', true)->first();
    }
}

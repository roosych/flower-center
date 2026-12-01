<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;

/** A delivery time window ("10:00–12:00") on chosen weekdays, with an optional extra charge (qəpik) and a daily limit. */
#[Fillable(['starts_at', 'ends_at', 'weekdays', 'price', 'capacity', 'is_active'])]
class DeliverySlot extends Model
{
    use LogsActivity;

    protected function casts(): array
    {
        return ['weekdays' => 'array', 'price' => 'integer', 'capacity' => 'integer', 'is_active' => 'boolean'];
    }

    /** "10:00", whatever the database returns ("10:00:00"). */
    public function from(): string
    {
        return substr((string) $this->starts_at, 0, 5);
    }

    public function to(): string
    {
        return substr((string) $this->ends_at, 0, 5);
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()->logOnly(['starts_at', 'ends_at', 'weekdays', 'price', 'capacity', 'is_active'])->logOnlyDirty()->dontLogEmptyChanges();
    }
}

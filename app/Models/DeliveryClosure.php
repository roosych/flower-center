<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Spatie\Translatable\HasTranslations;

/** A day without delivery, with the reason customers see ("Novruz bayramı"). */
#[Fillable(['date', 'reason'])]
class DeliveryClosure extends Model
{
    use HasTranslations;

    public array $translatable = ['reason'];

    protected function casts(): array
    {
        return ['date' => 'date:Y-m-d'];
    }
}

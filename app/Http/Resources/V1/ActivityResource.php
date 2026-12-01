<?php

namespace App\Http\Resources\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Spatie\Activitylog\Models\Activity;

/** One line of the activity log: who did what to which record, with the values before and after. @mixin Activity */
class ActivityResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'event' => $this->event,
            'description' => $this->description,
            'subject_type' => $this->subject_type,
            'subject_id' => $this->subject_id,
            // What the record is called, even after it was deleted: the name it had in the log.
            'subject_name' => $this->subject?->name
                ?? data_get($this->attribute_changes, 'attributes.name')
                ?? data_get($this->attribute_changes, 'old.name'),
            'causer' => $this->causer ? ['id' => $this->causer->getKey(), 'name' => $this->causer->name] : null,
            'changes' => $this->attribute_changes,
            // Extra facts of a manual entry (the device signed out, …).
            'properties' => $this->properties?->isNotEmpty() ? $this->properties : null,
            'created_at' => $this->created_at,
        ];
    }
}

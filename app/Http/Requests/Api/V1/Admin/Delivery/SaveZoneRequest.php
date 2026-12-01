<?php

namespace App\Http\Requests\Api\V1\Admin\Delivery;

use App\Enums\Permission;
use App\Models\DeliveryZone;
use App\Support\Translations;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * A zone drawn as a circle (`center` + `radius_m`) or a polygon (`polygon`: [[lng, lat], …], at least 3 points,
 * not crossing itself). Money in qəpik.
 */
class SaveZoneRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can(Permission::DeliveryManage->value);
    }

    public function rules(): array
    {
        $zone = $this->zone();
        $partial = $zone !== null;
        $shape = $this->input('shape', $zone?->shape);
        $circle = $shape === DeliveryZone::CIRCLE;
        $polygon = $shape === DeliveryZone::POLYGON;
        $need = fn (bool $when) => $when ? ($partial && ! $this->has('shape') ? 'sometimes' : 'required') : 'prohibited';

        return [
            ...Translations::rules('name', required: true, max: 60, sometimes: $partial),
            ...Translations::rules('description', max: 200, sometimes: true),
            'color' => ['sometimes', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'shape' => [$partial ? 'sometimes' : 'required', Rule::in([DeliveryZone::CIRCLE, DeliveryZone::POLYGON])],
            'center_lat' => [$need($circle), 'numeric', 'between:-90,90'],
            'center_lng' => [$need($circle), 'numeric', 'between:-180,180'],
            // From a courtyard to the whole Absheron peninsula.
            'radius_m' => [$need($circle), 'integer', 'between:100,100000'],
            'polygon' => [$need($polygon), 'array', 'min:3', 'max:300'],
            'polygon.*' => ['array:0,1', 'size:2'],
            'polygon.*.0' => ['numeric', 'between:-180,180'],
            'polygon.*.1' => ['numeric', 'between:-90,90'],
            'price' => [$partial ? 'sometimes' : 'required', 'integer', 'min:0', 'max:10000000'],
            'free_from' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:100000000'],
            'min_order' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:100000000'],
            'lead_minutes' => ['sometimes', 'integer', 'between:0,4320'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /** PostGIS decides whether the drawn polygon is a proper area. */
    public function after(): array
    {
        return [function (Validator $validator) {
            if ($validator->errors()->isNotEmpty() || ! is_array($points = $this->input('polygon'))) {
                return;
            }
            $geojson = json_encode(['type' => 'Polygon', 'coordinates' => [DeliveryZone::closeRing($points)]]);
            if (! DB::scalar('select ST_IsValid(ST_GeomFromGeoJSON(?))', [$geojson])) {
                $validator->errors()->add('polygon', __('admin.delivery.polygon_invalid'));
            }
        }];
    }

    public function attributes(): array
    {
        return [
            'name.az' => __('admin.delivery.fields.name'),
            'polygon' => __('admin.delivery.fields.polygon'),
            'center_lat' => __('admin.delivery.fields.center'),
            'center_lng' => __('admin.delivery.fields.center'),
            'radius_m' => __('admin.delivery.fields.radius_m'),
        ];
    }

    private function zone(): ?DeliveryZone
    {
        return $this->route('zone');
    }
}

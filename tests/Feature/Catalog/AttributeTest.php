<?php

namespace Tests\Feature\Catalog;

use App\Enums\Permission;
use App\Models\Attribute;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AttributeTest extends TestCase
{
    use RefreshDatabase;

    private const ALL = [Permission::AttributesView, Permission::AttributesCreate, Permission::AttributesUpdate, Permission::AttributesDelete];

    public function test_attributes_need_permission(): void
    {
        $this->actingAsStaff(Permission::TagsView);

        $this->getJson('/api/v1/admin/attributes')->assertForbidden();
    }

    public function test_values_get_codes_from_names(): void
    {
        $this->actingAsStaff(...self::ALL);

        $this->postJson('/api/v1/admin/attributes', [
            'name' => ['az' => 'Tərkib', 'ru' => 'Цветы в составе'],
            'type' => 'multiselect',
            'values' => [
                ['name' => ['az' => 'Qızılgül', 'ru' => 'Роза']],
                ['name' => ['az' => 'Lalə', 'ru' => 'Тюльпан'], 'code' => 'Tulip'],
            ],
        ])->assertCreated()
            ->assertJsonPath('data.code', 'terkib')
            ->assertJsonPath('data.values.*.code', ['qizilgul', 'tulip']);

        // Colours are the palette's: there is no colour kind of attribute.
        $this->postJson('/api/v1/admin/attributes', ['name' => ['az' => 'Rəng'], 'type' => 'color'])
            ->assertJsonValidationErrors('type');
    }

    public function test_values_are_synced_in_order_and_changes_logged(): void
    {
        $user = $this->actingAsStaff(...self::ALL);
        $attribute = Attribute::create(['name' => ['az' => 'Üslub'], 'code' => 'style', 'type' => 'select']);
        $classic = $attribute->values()->create(['name' => ['az' => 'Klassik'], 'code' => 'classic', 'position' => 1]);
        $attribute->values()->create(['name' => ['az' => 'Rustik'], 'code' => 'rustic', 'position' => 2]);

        $this->patchJson("/api/v1/admin/attributes/{$attribute->id}", ['values' => [
            ['name' => ['az' => 'Minimalist']],
            ['id' => $classic->id, 'name' => ['az' => 'Klassik']],
        ]])->assertOk()
            ->assertJsonPath('data.values.*.code', ['minimalist', 'classic'])
            ->assertJsonPath('data.values.1.id', $classic->id);
        $this->assertDatabaseMissing('attribute_values', ['code' => 'rustic']);

        $this->assertDatabaseHas('activity_log', ['subject_type' => 'attribute', 'causer_id' => $user->id, 'event' => 'updated']);
    }

    public function test_number_has_a_unit_and_no_values_and_stays_a_number(): void
    {
        $this->actingAsStaff(...self::ALL);

        $id = $this->postJson('/api/v1/admin/attributes', ['name' => ['az' => 'Hündürlük', 'ru' => 'Высота'], 'type' => 'number', 'unit' => ['az' => 'sm', 'ru' => 'см']])
            ->assertCreated()->assertJsonPath('data.unit.ru', 'см')->json('data.id');

        $this->patchJson("/api/v1/admin/attributes/{$id}", ['values' => [['name' => ['az' => 'X']]]])->assertJsonValidationErrors('values');
        $this->patchJson("/api/v1/admin/attributes/{$id}", ['type' => 'select'])->assertJsonValidationErrors('type');
        $this->postJson('/api/v1/admin/attributes', ['name' => ['az' => 'Hündürlük 2'], 'code' => 'Height!', 'type' => 'number'])->assertJsonValidationErrors('code');
    }

    public function test_storefront_filters(): void
    {
        $style = Attribute::create(['name' => ['az' => 'Üslub', 'ru' => 'Стиль'], 'code' => 'uslub', 'type' => 'select']);
        $style->values()->create(['name' => ['az' => 'Klassik', 'ru' => 'Классика'], 'code' => 'klassik', 'position' => 1]);
        Attribute::create(['name' => ['az' => 'Hündürlük'], 'unit' => ['az' => 'sm', 'ru' => 'см'], 'code' => 'height', 'type' => 'number']);
        Attribute::create(['name' => ['az' => 'Daxili'], 'code' => 'internal', 'type' => 'select', 'is_filterable' => false]);

        $this->getJson('/api/v1/store/attributes?locale=ru')->assertOk()
            ->assertJsonPath('data.*.code', ['uslub', 'height'])
            ->assertJsonPath('data.0.values.0', ['code' => 'klassik', 'name' => 'Классика'])
            ->assertJsonPath('data.1.unit', 'см')
            ->assertJsonPath('data.1.values', null);
    }

    public function test_an_attribute_is_shown_ordered_and_removed_with_its_values(): void
    {
        $this->actingAsStaff(...self::ALL);
        $style = Attribute::create(['name' => ['az' => 'Üslub'], 'code' => 'style', 'type' => 'select']);
        $style->values()->create(['name' => ['az' => 'Klassik'], 'code' => 'classic', 'position' => 1]);
        $height = Attribute::create(['name' => ['az' => 'Hündürlük'], 'code' => 'height', 'type' => 'number', 'unit' => 'sm']);
        $other = Attribute::create(['name' => ['az' => 'Başqa'], 'code' => 'other', 'type' => 'select']);
        $foreign = $other->values()->create(['name' => ['az' => 'X'], 'code' => 'x', 'position' => 1]);

        $this->getJson("/api/v1/admin/attributes/{$style->id}")->assertOk()->assertJsonPath('data.values.0.code', 'classic');

        // A value of another attribute is not taken over.
        $this->patchJson("/api/v1/admin/attributes/{$style->id}", ['values' => [['id' => $foreign->id, 'name' => ['az' => 'Oğru']]]])
            ->assertJsonValidationErrors('values.0.id');
        $this->assertSame($other->id, $foreign->fresh()->attribute_id);

        $this->postJson('/api/v1/admin/attributes/reorder', ['ids' => [$height->id, $other->id, $style->id]])->assertNoContent();
        $this->getJson('/api/v1/admin/attributes')->assertJsonPath('data.*.id', [$height->id, $other->id, $style->id]);
        $this->postJson('/api/v1/admin/attributes/reorder', ['ids' => [$style->id]])->assertJsonValidationErrors('ids');

        $this->deleteJson("/api/v1/admin/attributes/{$style->id}")->assertNoContent();
        $this->assertDatabaseMissing('attribute_values', ['code' => 'classic']);
        $this->getJson("/api/v1/admin/attributes/{$style->id}")->assertNotFound();
    }
}

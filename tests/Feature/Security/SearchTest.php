<?php

namespace Tests\Feature\Security;

use App\Models\Category;
use App\Models\Customer;
use App\Models\Partner;
use App\Models\Product;
use App\Models\Role;
use App\Models\StockItem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Every search box of the panel takes what is typed as text: "%" and "_" are characters, not "anything", and a comma
 * (which list filters may read as a list) is part of the text — no error.
 */
class SearchTest extends TestCase
{
    use RefreshDatabase;

    private const LISTS = [
        '/api/v1/admin/users?filter[search]=',
        '/api/v1/admin/roles?filter[search]=',
        '/api/v1/admin/products?filter[search]=',
        '/api/v1/admin/orders?filter[search]=',
        '/api/v1/admin/customers?filter[search]=',
        '/api/v1/admin/partners?filter[search]=',
        '/api/v1/admin/stock/items?filter[search]=',
        '/api/v1/admin/messages/log?filter[search]=',
        '/api/v1/admin/orders/partners?search=',
        '/api/v1/admin/orders/products?search=',
    ];

    public function test_a_wildcard_or_a_comma_is_just_text(): void
    {
        $this->actingAsSuperAdmin();
        Role::create(['name' => 'Florist', 'guard_name' => 'web']);
        $category = Category::create(['name' => ['az' => 'Güllər']]);
        Product::create(['type' => 'bouquet', 'name' => ['az' => 'Buket'], 'category_id' => $category->id, 'price' => 100, 'is_active' => true]);
        Customer::create(['phone' => '+994501112233', 'name' => 'Aysel']);
        Partner::create(['name' => 'Gül Evi', 'type' => 'shop', 'status' => 'active']);
        StockItem::create(['name' => 'Roza', 'kind' => 'flower', 'unit' => 'stem']);

        $wrong = [];
        foreach (self::LISTS as $list) {
            foreach (['%25', '_', 'a,b', '%25,_'] as $text) {
                $response = $this->getJson($list.$text);
                if ($response->status() !== 200 || $response->json('data') !== []) {
                    $wrong[] = "{$list}{$text} → {$response->status()} ".mb_substr((string) $response->getContent(), 0, 120);
                }
            }

            // Sent as a list (`search[]=`): no error either.
            $listed = $this->getJson(substr($list, 0, -1).'[]=zzz');
            if ($listed->status() !== 200) {
                $wrong[] = "{$list}[] → {$listed->status()}";
            }
        }

        $this->assertSame([], $wrong);

        // A real search still finds, comma and all.
        $this->getJson('/api/v1/admin/customers?filter[search]=Ays')->assertJsonCount(1, 'data');
        Customer::create(['phone' => '+994501112244', 'name' => 'Əliyev, Ruslan']);
        $this->getJson('/api/v1/admin/customers?filter[search]=Əliyev, R')->assertJsonCount(1, 'data');
    }
}

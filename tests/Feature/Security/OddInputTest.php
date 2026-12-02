<?php

namespace Tests\Feature\Security;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\Route as Router;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Query parameters a browser never sends but anyone can type (a list where one value is expected): every page of
 * the panel and the storefront answers with a refusal, never a server error.
 */
class OddInputTest extends TestCase
{
    use RefreshDatabase;

    private const ODD = [
        'search[]=a', 'q[]=a', 'per_page[]=1', 'page[]=1', 'sort[]=name', 'date[]=1', 'from[]=1', 'to[]=1', 'locale[]=az',
        'type[]=bouquet', 'ids[]=1', 'partner_id[]=1', 'phone[]=1', 'status[]=new', 'zone[]=1', 'zone_id[]=1', 'days[]=3',
        'lat[]=1', 'lng[]=1', 'category[]=1', 'tag[]=1', 'color[]=a', 'price_from[]=1', 'sale[]=1', 'categories[]=a',
        'format[]=csv', 'past[]=1', 'home[]=1', 'limit[]=1', 'filter[search][]=a', 'filter[status][]=x', 'filter[trashed][]=x',
    ];

    public function test_odd_query_parameters_are_refused_not_crashed_on(): void
    {
        Sanctum::actingAs(User::factory()->superAdmin()->create()->fresh());
        $routes = collect(Router::getRoutes()->getRoutes())
            ->filter(fn (Route $route) => in_array('GET', $route->methods(), true) && str_starts_with($route->uri(), 'api/v1/') && ! str_contains($route->uri(), '{'));

        $crashed = [];
        foreach ($routes as $route) {
            foreach (self::ODD as $odd) {
                $response = $this->getJson('/'.$route->uri().'?'.$odd);
                if ($response->status() >= 500) {
                    $crashed[] = "/{$route->uri()}?{$odd} → {$response->status()} ".mb_substr((string) ($response->json('message') ?? ''), 0, 120);
                }
            }
        }

        $this->assertSame([], $crashed);
    }
}

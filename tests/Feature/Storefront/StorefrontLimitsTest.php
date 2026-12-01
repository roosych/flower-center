<?php

namespace Tests\Feature\Storefront;

use App\Support\Storefront;
use Illuminate\Http\Request;
use Tests\TestCase;

class StorefrontLimitsTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['app.storefront_key' => 'site-key']);
    }

    public function test_anyone_else_is_limited_per_address(): void
    {
        foreach (range(1, 120) as $i) {
            $this->getJson('/api/v1/store/payment-methods')->assertOk();
        }
        $this->getJson('/api/v1/store/payment-methods')->assertTooManyRequests();
        // A wrong key is no key.
        $this->getJson('/api/v1/store/payment-methods', ['X-Storefront-Key' => 'guess'])->assertTooManyRequests();
    }

    public function test_the_sites_server_reads_without_a_limit(): void
    {
        // Every visitor's page comes from the site's one address: a shared limit took the whole site down.
        foreach (range(1, 130) as $i) {
            $this->getJson('/api/v1/store/payment-methods', ['X-Storefront-Key' => 'site-key'])->assertOk();
        }
    }

    public function test_the_visitor_is_believed_only_from_the_sites_server(): void
    {
        $request = fn (array $headers) => tap(Request::create('/api/v1/store/orders', 'POST', server: ['REMOTE_ADDR' => '10.0.0.5']), fn (Request $r) => $r->headers->add($headers));

        $this->assertSame('203.0.113.7', Storefront::visitorIp($request(['X-Storefront-Key' => 'site-key', 'X-Visitor-Ip' => '203.0.113.7'])));
        // Without the key the named address is ignored (anyone could name any), nor is a broken one taken.
        $this->assertSame('10.0.0.5', Storefront::visitorIp($request(['X-Visitor-Ip' => '203.0.113.7'])));
        $this->assertSame('10.0.0.5', Storefront::visitorIp($request(['X-Storefront-Key' => 'site-key', 'X-Visitor-Ip' => 'nonsense'])));

        config(['app.storefront_key' => null]);
        $this->assertFalse(Storefront::fromServer($request(['X-Storefront-Key' => ''])));
    }
}

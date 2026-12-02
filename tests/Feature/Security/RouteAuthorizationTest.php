<?php

namespace Tests\Feature\Security;

use App\Models\PartnerUser;
use Illuminate\Contracts\Routing\UrlRoutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Route;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Route as Router;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Every route of the panel, called by a signed-in staff member without a single permission: refused (403), apart from
 * the few that are any staff member's own (their profile, their sessions, signing out).
 *
 * The route's models are replaced by unsaved ones, so the check runs before anything is looked up: a route that
 * answers anything but 403 here lets someone without the permission get as far as the controller. A new route is
 * covered by this test without touching it.
 */
class RouteAuthorizationTest extends TestCase
{
    use RefreshDatabase;

    /** Open to any signed-in staff member: about themselves only. */
    private const ANY_STAFF = [
        'admin.me.show',
        'admin.me.update',
        'admin.me.password',
        'admin.me.sessions',
        'admin.me.sessions.destroy',
        'admin.auth.logout',
        // The home page: today's date for everyone, each block only with its own permission (DashboardTest).
        'admin.dashboard',
    ];

    public function test_a_staff_member_without_permissions_is_refused_everywhere(): void
    {
        $this->actingAsStaff();
        $routes = collect(Router::getRoutes()->getRoutes())
            ->filter(fn (Route $route) => in_array('auth:sanctum', $route->gatherMiddleware(), true)
                && str_starts_with((string) $route->getName(), 'admin.')
                && ! in_array($route->getName(), self::ANY_STAFF, true));
        $this->assertGreaterThan(100, $routes->count());

        $let = $routes->map(fn (Route $route) => $this->call_($route))->filter()->values()->all();

        $this->assertSame([], $let, 'Let through without a permission');
    }

    public function test_a_guest_and_a_partners_token_open_nothing_in_the_panel(): void
    {
        $routes = $this->signedInRoutes('admin.');

        $guest = $routes->map(fn (Route $route) => $this->call_($route, 401))->filter()->values()->all();
        $this->assertSame([], $guest, 'Open to a guest');

        Sanctum::actingAs(new PartnerUser(['name' => 'X', 'phone' => '+994501112233']));
        $partner = $routes->map(fn (Route $route) => $this->call_($route, 401))->filter()->values()->all();
        $this->assertSame([], $partner, "Open to a partner's token");
    }

    public function test_a_staff_token_opens_nothing_of_the_partners(): void
    {
        $this->actingAsSuperAdmin();

        $let = $this->signedInRoutes('partner.')->map(fn (Route $route) => $this->call_($route, 401))->filter()->values()->all();

        $this->assertSame([], $let, "Open to a staff member's token");
    }

    /** @return Collection<int, Route> */
    private function signedInRoutes(string $prefix): Collection
    {
        $routes = collect(Router::getRoutes()->getRoutes())
            ->filter(fn (Route $route) => in_array('auth:sanctum', $route->gatherMiddleware(), true) && str_starts_with((string) $route->getName(), $prefix))
            ->values();
        $this->assertNotEmpty($routes);

        return $routes;
    }

    /** Calls the route; null if refused as expected, else what it answered. */
    private function call_(Route $route, int $refused = 403): ?string
    {
        $name = $route->getName();

        // Each model in the route becomes an unsaved one: nothing to find, nothing to change.
        $models = collect($route->signatureParameters(['subClass' => UrlRoutable::class]))
            ->mapWithKeys(fn (\ReflectionParameter $parameter) => [$parameter->getName() => $parameter->getType()->getName()]);
        $binders = new \ReflectionProperty(Router::getFacadeRoot(), 'binders');
        $binders->setValue(Router::getFacadeRoot(), []);
        foreach ($route->parameterNames() as $parameter) {
            $class = $models[$parameter] ?? $models[Str::camel($parameter)] ?? null;
            if ($class !== null) {
                Router::bind($parameter, fn () => (new $class)->forceFill(['id' => 1]));
            }
        }

        // Other parameters get a value the route accepts: an enum's first case, the first of a fixed list, else 1.
        $types = collect($route->signatureParameters())->mapWithKeys(fn (\ReflectionParameter $p) => [$p->getName() => $p->getType()?->getName()]);
        $uri = preg_replace_callback('/\{([^}?]+)\??\}/', function (array $m) use ($route, $types) {
            $type = $types[$m[1]] ?? null;
            if ($type && enum_exists($type)) {
                return $type::cases()[0]->value;
            }
            $pattern = $route->wheres[$m[1]] ?? null;

            return $pattern && ! preg_match('/^[\[\]0-9\-+\\\\d]+$/', $pattern) ? explode('|', trim($pattern, '()'))[0] : '1';
        }, $route->uri());
        $method = collect($route->methods())->first(fn ($m) => $m !== 'HEAD');

        $response = $this->json($method, '/'.$uri);

        return $response->status() === $refused ? null
            : "{$method} /{$route->uri()} ({$name}) → {$response->status()} ".mb_substr((string) $response->getContent(), 0, 200);
    }
}

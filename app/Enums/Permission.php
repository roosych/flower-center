<?php

namespace App\Enums;

/**
 * Every permission of the admin panel. They are defined here, in code, because the code checks them;
 * roles are created by the owner in the panel from these. `php artisan permissions:sync` writes them
 * to the database (and removes ones that were dropped from this list).
 *
 * The value is "<group>.<action>"; the labels live in lang/{locale}/permissions.php.
 */
enum Permission: string
{
    case DashboardView = 'dashboard.view';

    case UsersView = 'users.view';
    case UsersCreate = 'users.create';
    case UsersUpdate = 'users.update';
    case UsersDelete = 'users.delete';

    case RolesView = 'roles.view';
    case RolesCreate = 'roles.create';
    case RolesUpdate = 'roles.update';
    case RolesDelete = 'roles.delete';

    case ActivityView = 'activity.view';

    case SettingsManage = 'settings.manage';

    case CategoriesView = 'categories.view';
    case CategoriesCreate = 'categories.create';
    case CategoriesUpdate = 'categories.update';
    case CategoriesDelete = 'categories.delete';

    case TagsView = 'tags.view';
    case TagsCreate = 'tags.create';
    case TagsUpdate = 'tags.update';
    case TagsDelete = 'tags.delete';

    case AttributesView = 'attributes.view';
    case AttributesCreate = 'attributes.create';
    case AttributesUpdate = 'attributes.update';
    case AttributesDelete = 'attributes.delete';

    case ProductsView = 'products.view';
    case ProductsCreate = 'products.create';
    case ProductsUpdate = 'products.update';
    case ProductsDelete = 'products.delete';

    case DeliveryView = 'delivery.view';
    case DeliveryManage = 'delivery.manage';

    case OrdersView = 'orders.view';
    case OrdersCreate = 'orders.create';
    case OrdersUpdate = 'orders.update';
    case OrdersStatus = 'orders.status';

    case PaymentsView = 'payments.view';
    case PaymentsManage = 'payments.manage';

    case StockView = 'stock.view';
    case StockManage = 'stock.manage';

    case PartnersView = 'partners.view';
    case PartnersManage = 'partners.manage';
    case PartnersPayments = 'partners.payments';

    case CustomersView = 'customers.view';
    case CustomersManage = 'customers.manage';

    case MessagesView = 'messages.view';
    case MessagesManage = 'messages.manage';

    case StoriesManage = 'stories.manage';

    case PagesManage = 'pages.manage';

    case ReportsView = 'reports.view';

    public function group(): string
    {
        return strstr($this->value, '.', true);
    }

    public function label(): string
    {
        return __('permissions.'.$this->value);
    }

    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $permission) => $permission->value, self::cases());
    }
}

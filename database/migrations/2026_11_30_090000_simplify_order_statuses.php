<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

/**
 * The board loses "assembling" and "delivering": an order is new, confirmed, ready or delivered. Orders in them
 * become ready — their flowers are already written off, as a ready order's are.
 *
 * Moving orders and marking cash received gets its own permission (`orders.status`), apart from changing an
 * order; the roles that could do it with `orders.update` keep it.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('orders')->whereIn('status', ['assembling', 'delivering'])->update(['status' => 'ready']);

        $update = DB::table('permissions')->where('name', 'orders.update')->where('guard_name', 'web')->value('id');
        if ($update === null) {
            return;
        }
        $status = DB::table('permissions')->where('name', 'orders.status')->where('guard_name', 'web')->value('id')
            ?? DB::table('permissions')->insertGetId(['name' => 'orders.status', 'guard_name' => 'web', 'created_at' => now(), 'updated_at' => now()]);
        $roles = DB::table('role_has_permissions')->where('permission_id', $update)->pluck('role_id');
        foreach ($roles as $role) {
            DB::table('role_has_permissions')->insertOrIgnore(['permission_id' => $status, 'role_id' => $role]);
        }
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        // The statuses are not split back: nothing tells which ready order was on its way.
    }
};

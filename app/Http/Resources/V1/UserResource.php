<?php

namespace App\Http\Resources\V1;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin User */
class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'phone' => $this->phone,
            'telegram_id' => $this->telegram_id,
            'locale' => $this->locale,
            'is_active' => $this->is_active,
            'is_super_admin' => $this->is_super_admin,
            'email_verified_at' => $this->email_verified_at,
            // Invited and has not set a password yet: when the link was sent and until when it works (in the past — expired).
            'invitation' => $this->isInvited() ? [
                'sent_at' => $this->invited_at,
                'expires_at' => $this->inviteExpiresAt(),
            ] : null,
            'last_login_at' => $this->last_login_at,
            'created_at' => $this->created_at,
            'deleted_at' => $this->deleted_at,
            'roles' => RoleResource::collection($this->whenLoaded('roles')),
        ];
    }
}

<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * An Azerbaijani phone number in E.164: "+994" and nine digits ("+994501234567").
 * The panel's inputs send it in this form; the storefront and other clients must too.
 */
class AzPhone implements ValidationRule
{
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value) || ! preg_match('/^\+994\d{9}\z/', $value)) {
            $fail('validation.az_phone')->translate();
        }
    }
}

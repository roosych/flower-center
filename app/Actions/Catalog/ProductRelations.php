<?php

namespace App\Actions\Catalog;

/** What a product is loaded with, for the panel's list and its edit page. */
final class ProductRelations
{
    public const LIST = ['media', 'category', 'stemOptions', 'colors', 'packagings'];

    public const DETAIL = ['media', 'seo', 'category', 'categories:id', 'tags:id', 'attributeValues', 'stemOptions', 'colors', 'packagings', 'components', 'mixCategories:id'];
}

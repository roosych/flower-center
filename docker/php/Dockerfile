# Built from the repository root (see .dockerignore).
#   dev — tools only; the code is mounted from the host (docker-compose.yml).
#   A prod stage will be added before the first deployment.

FROM php:8.5-fpm-alpine AS base

# gd + exif: product photos (JPEG, PNG, WebP) and their conversions.
RUN apk add --no-cache git unzip bash icu-dev libzip-dev postgresql-dev libpng-dev libjpeg-turbo-dev libwebp-dev freetype-dev oniguruma-dev linux-headers \
    && apk add --no-cache --virtual .build-deps $PHPIZE_DEPS \
    && docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp \
    && docker-php-ext-install -j"$(nproc)" pdo_pgsql pgsql intl zip bcmath pcntl gd exif \
    && pecl install redis && docker-php-ext-enable redis \
    && apk del .build-deps

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
COPY docker/php/uploads.ini /usr/local/etc/php/conf.d/uploads.ini
WORKDIR /var/www/html


FROM base AS dev

ARG UID=1000
ARG GID=1000
RUN addgroup -g ${GID} app 2>/dev/null; adduser -D -u ${UID} -G app app 2>/dev/null || true
USER app

FROM php:8.3-apache

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        libjpeg62-turbo-dev \
        libonig-dev \
        libpng-dev \
        libwebp-dev \
    && docker-php-ext-configure gd --with-jpeg --with-webp \
    && docker-php-ext-install -j"$(nproc)" gd mbstring pdo_mysql \
    && a2enmod headers \
    && rm -rf /var/lib/apt/lists/*

COPY . /var/www/html/

RUN printf 'upload_max_filesize=10M\npost_max_size=12M\n' > /usr/local/etc/php/conf.d/uploads.ini \
    && chown -R www-data:www-data /var/www/html/images/uploads

WORKDIR /var/www/html

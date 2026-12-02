#!/bin/sh
set -e
PORT="${PORT:-10000}"

# Apache dengarkan port dari Render
sed -i "s/^Listen .*/Listen ${PORT}/" /etc/apache2/ports.conf
sed -i "s/<VirtualHost \*:[0-9]*>/<VirtualHost *:${PORT}>/" /etc/apache2/sites-available/000-default.conf

# Kalau APP_KEY belum diisi di Render, buat sementara (sesi login akan reset tiap restart)
if [ -z "$APP_KEY" ]; then
  export APP_KEY="base64:$(head -c 32 /dev/urandom | base64)"
  echo "APP_KEY tidak diset, memakai key sementara."
fi

php artisan route:cache || true
php artisan view:cache || true
chown -R www-data:www-data storage bootstrap/cache database

exec apache2-foreground

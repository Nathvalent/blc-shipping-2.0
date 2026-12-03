#!/bin/bash
# Deploy BLC Shipping di server. Jalankan: sudo bash deploy/deploy.sh
set -e
ROOT=/var/www/BLC_Shipping
cd "$ROOT"

echo "== Cek prasyarat =="
for c in git php composer node npm nginx; do
  command -v "$c" >/dev/null || { echo "ERROR: '$c' belum terpasang"; exit 1; }
done
[ -S /var/run/php/php8.3-fpm.sock ] || echo "WARNING: socket php8.3-fpm tidak ditemukan (sudo apt install php8.3-fpm / sesuaikan versi di nginx conf)"

echo "== Git pull =="
git config --global --add safe.directory "$ROOT" 2>/dev/null || true
git pull

# .env: pakai template production kalau belum ada / masih berisi localhost (hasil copy .env.example)
for d in blc-shipping-frontend blc-shipping-websocket; do
  if [ ! -f "$d/.env" ] || grep -q "localhost" "$d/.env"; then
    echo "-> set $d/.env dari .env.production.example"
    cp "$d/.env.production.example" "$d/.env"
  fi
done

BE="$ROOT/blc-shipping-backend"
if [ ! -f "$BE/.env" ] || grep -q "localhost" "$BE/.env"; then
  echo "-> set backend .env dari .env.production.example (DB_USERNAME/DB_PASSWORD/APP_KEY lama dipertahankan)"
  OLD_USER=$(grep -E '^DB_USERNAME=' "$BE/.env" 2>/dev/null | cut -d= -f2- || true)
  OLD_PASS=$(grep -E '^DB_PASSWORD=' "$BE/.env" 2>/dev/null | cut -d= -f2- || true)
  OLD_KEY=$(grep -E '^APP_KEY=' "$BE/.env" 2>/dev/null | cut -d= -f2- || true)
  [ -f "$BE/.env" ] && cp "$BE/.env" "$BE/.env.bak.$(date +%Y%m%d%H%M%S)"
  cp "$BE/.env.production.example" "$BE/.env"
  # root tanpa password dari .env.example tidak dianggap kredensial valid
  if [ -n "$OLD_USER" ] && [ "$OLD_USER" != "root" -o -n "$OLD_PASS" ]; then
    sed -i "s|^DB_USERNAME=.*|DB_USERNAME=${OLD_USER}|" "$BE/.env"
    sed -i "s|^DB_PASSWORD=.*|DB_PASSWORD=${OLD_PASS}|" "$BE/.env"
  fi
  [ -n "$OLD_KEY" ] && sed -i "s|^APP_KEY=.*|APP_KEY=${OLD_KEY}|" "$BE/.env"
fi

if ! grep -qE '^DB_USERNAME=.+' "$BE/.env"; then
  echo "ERROR: DB_USERNAME di $BE/.env masih kosong."
  echo "       Edit dulu: sudo nano $BE/.env  (isi DB_USERNAME & DB_PASSWORD), lalu jalankan ulang script ini."
  exit 1
fi

echo "== Backend =="
cd "$BE"
export COMPOSER_ALLOW_SUPERUSER=1
composer install --no-dev --optimize-autoloader --no-interaction
grep -q "^APP_KEY=base64" .env || php artisan key:generate --force
php artisan migrate --force
php artisan config:cache
php artisan route:cache
chown -R www-data:www-data storage bootstrap/cache
chmod -R 775 storage bootstrap/cache

echo "== Frontend =="
cd "$ROOT/blc-shipping-frontend"
npm install
npm run build
[ -f dist/index.html ] || { echo "ERROR: build frontend gagal (dist/index.html tidak ada)"; exit 1; }

echo "== WebSocket =="
cd "$ROOT/blc-shipping-websocket"
npm install --omit=dev
command -v pm2 >/dev/null || npm install -g pm2
pm2 restart blc-shipping-ws --update-env 2>/dev/null || pm2 start index.js --name blc-shipping-ws
pm2 save
pm2 startup systemd -u root --hp /root >/dev/null 2>&1 || true

echo "== Nginx =="
cp "$ROOT/deploy/nginx/blc_shipping.conf" /etc/nginx/sites-available/blc_shipping
ln -sf /etc/nginx/sites-available/blc_shipping /etc/nginx/sites-enabled/blc_shipping
nginx -t && systemctl reload nginx

echo "Selesai -> https://shipping-blc.petra.ac.id/"
echo "Cek cepat: curl -I http://127.0.0.1:81/  dan  curl http://127.0.0.1:6001/"

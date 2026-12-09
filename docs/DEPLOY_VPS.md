# Deploy su VPS (Linux + Nginx / Caddy)

**Sonic SPG Engine** in produzione è un'app **100% statica** (`web/dist/`): non serve alcun processo Node.js sempre acceso in background, consuma quasi zero RAM e regge migliaia di giocatori contemporanei da una normalissima VPS.

---

## 1. Primo Setup sulla VPS

Requisiti: **Git** e **Node.js 26** o più recente (usato solo in fase di build; la versione è in `.nvmrc`).

```bash
git clone https://github.com/DikeInside/Sonic-spg-Engine.git /var/www/sonic-spg-engine
cd /var/www/sonic-spg-engine
chmod +x scripts/deploy-vps.sh
./scripts/deploy-vps.sh
```

Lo script `scripts/deploy-vps.sh` esegue automaticamente:
1. `git pull --ff-only origin main`
2. `npm ci` in `web/`
3. `npm test` (tutti i test Vitest — blocca il deploy se qualcosa fallisce)
4. `npm run build` → genera `web/dist/` pronto da servire (con tutti gli sprite e audio già inclusi con percorsi relativi `./`; i file di `assets/` che il gioco non usa vengono tolti, vedi `web/src/build/unpublishedAssets.ts`).

Per ogni aggiornamento futuro sulla VPS basterà lanciare:

```bash
cd /var/www/sonic-spg-engine && ./scripts/deploy-vps.sh
```

---

## 2. Configurazione Web Server

### Opzione A — Nginx (es. `/etc/nginx/sites-available/sonic`)

```nginx
server {
    listen 80;
    server_name sonic.tuodominio.it;

    root /var/www/sonic-spg-engine/web/dist;
    index index.html;

    gzip on;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml;
    gzip_min_length 1024;

    # Asset statici versionati (JS/CSS) e media 16-bit (PNG/OGG/WAV)
    location ~* \.(js|css|png|ogg|wav|json)$ {
        expires 7d;
        add_header Cache-Control "public";
    }

    # Manifest della web app installabile: tipo giusto e sempre aggiornato
    location ~* \.webmanifest$ {
        default_type application/manifest+json;
        add_header Cache-Control "no-cache";
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

Attiva il sito e abilita HTTPS con Certbot:

```bash
sudo ln -s /etc/nginx/sites-available/sonic /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d sonic.tuodominio.it
```

### Opzione B — Caddy (`/etc/caddy/Caddyfile`, HTTPS automatico zero-config)

```caddy
sonic.tuodominio.it {
    root * /var/www/sonic-spg-engine/web/dist
    encode zstd gzip
    file_server
}
```

### Opzione C — Sottopercorso (es. `https://tuodominio.it/sonic/`)

Grazie a `base: './'` e agli URL relativi (`assetUrl()`), puoi servire `web/dist/` anche dentro un sottopercorso senza toccare il codice:

```nginx
location /sonic/ {
    alias /var/www/sonic-spg-engine/web/dist/;
    index index.html;
    try_files $uri $uri/ /sonic/index.html;
}
```

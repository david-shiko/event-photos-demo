# Выкладка бэкенда

Ниже — варианты от самого дешёвого к самому предсказуемому. Код один и тот же: контейнер
`api` на 8787 плюс Caddy, который держит сертификат и проксирует `/api`.

## Варианты площадки

| Где | Адрес | Деньги | Чего стоит | Когда годится |
|---|---|---|---|---|
| Домашний комп + Cloudflare Tunnel | свой домен или `*.trycloudflare.com` | 0 | комп включён, исходящий канал ~20 Мбит | демо, первые люди |
| Домашний комп + Tailscale Funnel | `имя.хвост.ts.net` | 0 | то же, Funnel только на портах 443/8443/10000 | закрытое демо |
| VPS, домена нет | `любое.IP.sslip.io` | 0 за домен | сертификат выдаётся на это имя | демо на своём железе |
| VPS + домен | `event.example.ru` | домен 200–1500 ₽/год | 1 ГБ RAM, 40 ГБ диска | показывать людям |
| Готовый PaaS (Fly, Render) | их поддомен | 0–5 $ | диск эфемерный, файлы надо в S3 | не сейчас: код хранит файлы локально |
| GitHub Pages | — | 0 | только статика, API туда не встанет | только фронт |

Порядок такой: сначала демо на своём или на VPS без домена, домен — когда появится почтовый
провайдер с проверкой отправителя, приложение OAuth у Яндекса/Google и платёжка. Всем трём нужен
постоянный HTTPS-адрес и точный redirect URI, поэтому до этого домен не нужен.

Домашний комп безопасен, пока наружу торчит туннель, а не порт роутера: входящих соединений
на дом нет, домашний IP не публикуется, TLS снимает Cloudflare или Tailscale. Опасен не хостинг
дома, а проброс 443 на роутере и DDNS — этого делать не надо.

## Один адрес вместо двух

Лучше отдавать сайт и API с одного домена: тогда куки первого лица, `SameSite=Lax` и никакого
CORS. Caddy в `compose.yml` так и настроен: `/api/*` в контейнер, всё остальное — статика из
`../out`. Для этого перед выкладкой соберите фронт без базового пути:

```bash
cd .. && NEXT_PUBLIC_BASE_PATH= npm run build
```

Если фронт остаётся на GitHub Pages, адрес API будет чужим для страницы. Тогда:

```env
PUBLIC_ORIGIN=https://david-shiko.github.io/event-photos-demo
API_ORIGIN=https://api.example.ru
CORS_ORIGINS=https://david-shiko.github.io
COOKIE_SAMESITE=none
```

Браузеры режут сторонние куки всё сильнее, поэтому жить так можно, но лучше переехать на один адрес.

## VPS: шаги

```bash
# 1. На сервере: docker и compose
apt update && apt install -y docker.io docker-compose-v2

# 2. Код и настройки
git clone <репозиторий> event-photos && cd event-photos/web/api
cp .env.example .env
# DOMAIN, PUBLIC_ORIGIN, API_ORIGIN, SECRET, TOKEN_KEY, MAIL_WEBHOOK_URL

# 3. Секреты
openssl rand -base64 32   # SECRET
openssl rand -base64 32   # TOKEN_KEY

# 4. Сборка и запуск
docker compose up -d --build
docker compose logs -f api
```

Проверка после выкладки:

```bash
curl -s https://DOMAIN/api/health          # {"ok":true}
curl -sI https://DOMAIN/                   # 200 и Strict-Transport-Security
```

Порт 8787 наружу не открыт: compose его не публикует, снаружи виден только Caddy на 80/443.

## Без домена

`DOMAIN=95-217-1-2.sslip.io` (свои цифры IP через дефис) — Caddy получит обычный сертификат
Let's Encrypt, браузер не ругнётся. То же работает с `nip.io`. Это нормальный адрес для демо,
но не для писем: почтовые провайдеры требуют домен с SPF и DKIM.

## Домашний комп

### Cloudflare Tunnel

```bash
cloudflared tunnel login
cloudflared tunnel create event-photos
cloudflared tunnel route dns event-photos event.example.ru
cloudflared tunnel run --url http://127.0.0.1:8080 event-photos
cloudflared service install
```

Caddy в этом случае не нужен: отдайте компорту `docker compose up -d api` с
`ports: ['127.0.0.1:8787:8787']` и укажите туннелю `http://127.0.0.1:8787`. TLS и адрес — на
стороне Cloudflare, домашний IP не виден.

### Tailscale Funnel

```bash
tailscale funnel --bg 443 http://127.0.0.1:8787
tailscale funnel status
```

Адрес вида `https://машина.хвост.ts.net`. Funnel слушает только 443, 8443 и 10000; домашний IP
тоже не публикуется. Минус — адрес чужой зоны и лимит по трафику.

## Данные и бэкап

Всё лежит в `api/data`: `event-photos.db` (SQLite, WAL) и `events/<id>/{orig,previews}`.
Превью одного мероприятия — около 34 МБ, квота мероприятия 10 ГБ.

```bash
# база без остановки
sqlite3 data/event-photos.db ".backup '/backup/ep-$(date +%F).db'"
# файлы
rsync -a data/events/ /backup/events/
```

Раз в сутки по cron достаточно: база целая, файлы неизменяемые (у кадра своё имя).

## Обновление

```bash
git pull && cd web/api && docker compose up -d --build && docker compose ps
```

Миграции — `src/db/schema.sql` на `create table if not exists`: база догоняет схему сама.
Перед крупной правкой схемы — бэкап из раздела выше.

## Что смотреть в логах

`docker compose logs -f api` — Fastify пишет JSON. Ошибки отправки кода дают `502 channel_failed`,
отказ провайдера диска — `disk_token_failed`. Оба означают внешнюю сторону, а не наш код.

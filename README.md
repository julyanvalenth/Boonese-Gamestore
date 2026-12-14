# Boonese Gaming Backend (`boonese-gamestore`)

Backend layanan marketplace key game digital yang dibangun menggunakan **NestJS** dan **SQLite**, dilengkapi dengan unit/integration testing (**Jest + Supertest**), load testing (**Grafana k6**), telemetry metrics (**Prometheus + `prom-client`**), dan monitoring dashboard (**Grafana**).

## Teknologi

- **Framework**: NestJS 11 (`@nestjs/core`, `@nestjs/platform-express`)
- **Database**: SQLite (`sqlite3`)
- **Testing**: Jest + Supertest
- **Load Testing**: Grafana k6 ([`test-load.js`](./test-load.js))
- **Metrics & Monitoring**: `prom-client`, Prometheus ([`prometheus.yml`](./prometheus.yml)), Grafana ([`boonese-gaming-dashboard.json`](./boonese-gaming-dashboard.json))

## Struktur Proyek

```text
boonese-gamestore/
├── src/
│   ├── app.module.ts
│   ├── main.ts
│   ├── database/                    # Koneksi SQLite, inisialisasi tabel & seed data
│   ├── users/                       # Modul profil & validasi role user
│   ├── games/
│   │   ├── games.spec.ts            # Test skenario Not Found Game
│   │   └── ...
│   ├── game-key/                    # Manajemen stok & status key game
│   ├── transactions/
│   │   ├── transactions.spec.ts     # Test skenario Purchase & Out of Stock
│   │   └── ...
│   └── metrics/                     # Endpoint GET /metrics (prom-client)
├── test-load.js                     # Script load testing k6
├── prometheus.yml                   # Konfigurasi scrape Prometheus
├── boonese-gaming-dashboard.json    # Export dashboard Grafana
└── package.json
```

## Setup & Menjalankan Aplikasi

1. Install dependencies:

```bash
npm install
```

2. Jalankan server backend (default di `http://localhost:3030`, bisa diubah lewat environment variable `PORT`):

```bash
# development (watch mode)
npm run start:dev

# standard
npm run start

# production
npm run build
npm run start:prod
```

Saat pertama kali dijalankan, aplikasi otomatis membuat file `boonese-gamestore.sqlite` di working directory, menginisialisasi tabel (`users`, `games`, `game_keys`, `transactions`), dan mengisi data awal:
- **3 users**: `id: 1` (`ADMIN`), `id: 2` (`USER`), `id: 3` (`USER`)
- **10 games**: masing-masing memiliki 3 game key berstatus `AVAILABLE`

## Daftar Endpoint

| Method | Endpoint | Keterangan |
|---|---|---|
| `GET` | `/` | Health / hello endpoint |
| `GET` | `/games` | Katalog semua game beserta `availableStock` |
| `GET` | `/games/:id` | Detail game berdasarkan ID (`404` jika tidak ditemukan) |
| `POST` | `/games` | Tambah game baru (khusus `ADMIN`, sertakan `requestUserId`) |
| `PUT` | `/games/:id` | Update data game (khusus `ADMIN`, sertakan `requestUserId`) |
| `DELETE` | `/games/:id` | Hapus game tanpa transaksi/sold key (khusus `ADMIN`, `requestUserId` di body/query) |
| `POST` | `/game-key` | Tambah game key baru (khusus `ADMIN`, `requestUserId`, `gameId`, `keyCode`) |
| `POST` | `/transactions/purchase` | Beli game key, body `{ userId, gameId }` |
| `GET` | `/transactions/user/:userId` | Riwayat transaksi user |
| `GET` | `/users/:id` | Profil user |
| `GET` | `/metrics` | Raw metrics format Prometheus |

## Unit Testing (Jest)

Test dijalankan dengan `npm test` (mengisolasi database di temporary directory dengan me-mock `process.cwd()`):

```bash
npm test
```

Cakupan test saat ini (2 test suites, 6 tests):
- [`src/games/games.spec.ts`](./src/games/games.spec.ts) — `Games - Not Found Game` (`GET /games/:id` 404, `gamesService.findOne` throws `NotFoundException`, `POST /transactions/purchase` game tidak ditemukan).
- [`src/transactions/transactions.spec.ts`](./src/transactions/transactions.spec.ts) — `Successful Purchase Workflow` (pembelian sukses, key berubah `SOLD`, transaksi tersimpan, stok berkurang) & `Out of Stock Validation` (`400` saat key habis dan tidak membuat transaksi baru).

Untuk melihat coverage:

```bash
npm run test:cov
```

## Load Testing (Grafana k6)

Pastikan aplikasi backend sedang berjalan di `http://localhost:3030`, lalu jalankan:

```bash
k6 run test-load.js
```

Konfigurasi di [`test-load.js`](./test-load.js):
- **Stages**: ramp-up `15s` ke `50` VUs → steady `30s` pada `50` VUs → ramp-down `15s` ke `0` VUs.
- **Thresholds**: `http_req_duration` `p(95)<250` dan `http_req_failed` `rate<0.02`.
- **Scenario**: `GET /games` dengan validasi status `200`, katalog tidak kosong, dan jeda `sleep(0.5)`.

## Telemetry & Monitoring (Prometheus & Grafana)

### 1. Prometheus

Aplikasi mengekspos default process/Node.js metrics melalui [`MetricsService`](./src/metrics/metrics.service.ts) dengan label default `app="boonese-gamestore"` pada endpoint `GET /metrics`.

Jalankan Prometheus dengan konfigurasi [`prometheus.yml`](./prometheus.yml) (scrape interval `5s`, job `boonese-gamestore`, target `localhost:3030`):

```bash
prometheus --config.file=prometheus.yml
```

### 2. Grafana Dashboard

1. Jalankan Grafana dan tambahkan data source **Prometheus** yang mengarah ke server Prometheus (misalnya `http://localhost:9090`).
2. Import file [`boonese-gaming-dashboard.json`](./boonese-gaming-dashboard.json) melalui menu **Dashboards → New → Import**.
3. Dashboard menampilkan 3 panel (auto-refresh `5s`):
   - **Memory Usage** (*Gauge*): `process_resident_memory_bytes{job="boonese-gamestore"} / 1024 / 1024`
   - **Process Uptime** (*Stat*): `time() - process_start_time_seconds{job="boonese-gamestore"}` (days, hours, minutes, seconds)
   - **System CPU Usage** (*Time series*): `rate(process_cpu_seconds_total{job="boonese-gamestore"}[1m]) * 100`

# Boonese Gaming Backend (`boonese-gamestore`)

Backend layanan marketplace key game digital berbasis **NestJS** dan **SQLite**, dilengkapi dengan unit/integration testing (**Jest + Supertest**), load testing (**Grafana k6**), telemetry metrics (**Prometheus + `prom-client`**), dan monitoring dashboard (**Grafana**).

## Teknologi

- **Framework**: NestJS 11 (`@nestjs/core`, `@nestjs/platform-express`)
- **Database**: SQLite (`sqlite3`)
- **Testing**: Jest + Supertest
- **Load Testing**: Grafana k6 ([`test-load.js`](./test-load.js))
- **Metrics & Monitoring**: `prom-client`, Prometheus ([`prometheus.yml`](./prometheus.yml)), Grafana ([`boonese-gaming-dashboard.json`](./boonese-gaming-dashboard.json))

## Prasyarat

- **Node.js** v22+ dan **npm**
- **Grafana k6** (untuk menjalankan load test)
- **Prometheus** (untuk scraping metrics)
- **Grafana OSS** (untuk menampilkan dashboard monitoring)

## Struktur Proyek

```text
Boonese-Gamestore/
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
├── Dokumentasi Boonese Gaming.docx  # Dokumentasi proyek
└── package.json
```

## Setup & Menjalankan Aplikasi

1. Clone repository dan masuk ke folder proyek:

```bash
git clone https://github.com/julyanvalenth/Boonese-Gamestore.git
cd Boonese-Gamestore
```

2. Install dependencies:

```bash
npm install
```

3. Jalankan server backend (default di `http://localhost:3030`, bisa diubah lewat environment variable `PORT`):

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

Verifikasi server aktif dengan membuka `http://localhost:3030/games` di browser.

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

Contoh body pembelian (`POST /transactions/purchase`):

```json
{
  "userId": 2,
  "gameId": 1
}
```

## Unit Testing (Jest)

Test dijalankan menggunakan database SQLite terisolasi di temporary directory (dengan me-mock `process.cwd()`), sehingga database utama tidak terpengaruh:

```bash
# jalankan seluruh test
npm test

# jalankan test beserta laporan coverage
npm run test:cov
```

Cakupan test saat ini (**2 test suites, 6 tests**):
- [`src/games/games.spec.ts`](./src/games/games.spec.ts) — **Not Found Game** (`GET /games/:id` mengembalikan `404`, `gamesService.findOne` melempar `NotFoundException`, `POST /transactions/purchase` untuk game tidak ada mengembalikan `404` tanpa membuat transaksi).
- [`src/transactions/transactions.spec.ts`](./src/transactions/transactions.spec.ts) — **Successful Purchase Workflow** (pembelian sukses, key berubah `SOLD`, transaksi tersimpan, stok berkurang 1) dan **Out of Stock Validation** (`400` saat key habis tanpa membuat transaksi baru).

## Load Testing (Grafana k6)

Pastikan server backend sedang berjalan di `http://localhost:3030`, lalu jalankan:

```bash
k6 run test-load.js
```

Konfigurasi di [`test-load.js`](./test-load.js):

| Bagian | Konfigurasi |
|---|---|
| **Stages** | Ramp-up `15s` → `50` VUs, steady `30s` pada `50` VUs, ramp-down `15s` → `0` VUs |
| **Thresholds** | `http_req_duration`: `p(95)<250` dan `http_req_failed`: `rate<0.02` |
| **Scenario** | `GET /games`, validasi status `200` & katalog tidak kosong, jeda `sleep(0.5)` |

## Telemetry & Monitoring (Prometheus & Grafana)

### 1. Prometheus

Aplikasi mengekspos default process/Node.js metrics melalui [`MetricsService`](./src/metrics/metrics.service.ts) dengan label default `app="boonese-gamestore"` pada endpoint `http://localhost:3030/metrics`.

Jalankan Prometheus dengan konfigurasi [`prometheus.yml`](./prometheus.yml) (scrape interval `5s`, job `boonese-gamestore`, target `localhost:3030`):

```bash
prometheus --config.file=prometheus.yml
```

Buka `http://localhost:9090/targets` dan pastikan target `boonese-gamestore` berstatus **UP**.

### 2. Grafana Dashboard

1. Jalankan Grafana lalu buka `http://localhost:3000` (login default: `admin` / `admin`).
2. Tambahkan data source Prometheus melalui **Connections → Data sources → Add data source → Prometheus**, isi URL `http://localhost:9090`, lalu klik **Save & test**.
3. Import file [`boonese-gaming-dashboard.json`](./boonese-gaming-dashboard.json) melalui menu **Dashboards → New → Import** dan pilih data source Prometheus yang telah dibuat.

Panel yang tersedia pada dashboard (auto-refresh `5s`):

| Panel | Visualisasi | PromQL |
|---|---|---|
| **Memory Usage** | Gauge | `process_resident_memory_bytes{job="boonese-gamestore"} / 1024 / 1024` |
| **Process Uptime** | Stat | `time() - process_start_time_seconds{job="boonese-gamestore"}` (dipecah ke `days`, `hours`, `minutes`, `seconds`) |
| **System CPU Usage** | Time series | `rate(process_cpu_seconds_total{job="boonese-gamestore"}[1m]) * 100` |

# MauKeMana

**MauKeMana** adalah aplikasi web statis gratis untuk menemukan **5 tempat terbaik** dan **semua yang terdekat** di seluruh dunia — tanpa database, tanpa login, dan tanpa API key.

Dibangun dengan **Astro**, **Tailwind CSS v4**, **TypeScript**, dan **MapLibre GL JS** dengan alur 3 langkah yang bersih dan cepat.

## Fitur Utama

- **1. Pilih Lokasi (Split-Screen + Peta Interaktif)**
  - Deteksi lokasi otomatis via GPS perangkat.
  - Pencarian manual global dengan autocomplete (**Photon**).
  - Pilihan cepat kota populer dalam & luar negeri (*Menteng, Ancol, Blok M, Sentul, Braga, Ubud, Shibuya, Paris, Marina Bay*).
  - **Hover** chip kota untuk pratinjau di peta, atau **klik langsung di peta** untuk memindahkan titik lokasi (*reverse geocoding*).
- **2. Pilih Kategori & Jarak**
  - 6 kategori siap pakai: *Kuliner & Makan*, *Hiburan & Wisata*, *Kopi & Nongkrong*, *Belanja*, *Taman & Alam*, dan *Museum & Budaya*.
  - Pilihan radius `1 km`, `3 km`, `5 km`, `10 km`, `25 km`, hingga `50 km` dengan **lingkaran radius live** di peta.
  - Input kata kunci bebas opsional (mis. `Dufan`, `sushi`, `taman`).
- **3. Hasil Rekomendasi (Full-Width Tanpa Peta)**
  - **Top 5 Terbaik di Sekitarmu** berdasarkan kelengkapan informasi publik OpenStreetMap & jarak, lengkap dengan tombol **Cari Lagi** untuk menampilkan 5 kandidat terbaik berikutnya.
  - **Semua yang Terdekat** diurutkan dari jarak terdekat ke terjauh dengan pencarian cepat nama tempat.
  - Foto asli dari **Wikipedia / Wikimedia Commons** (jika tersedia), atau ikon kategori bersih sebagai fallback.
  - Tautan langsung ke **Google Maps** yang di-zoom ke koordinat cabang terdekat (`/@{lat},{lng},18z`).

## Tech Stack

- [Astro](https://astro.build/) (`output: 'static'`)
- [Tailwind CSS v4](https://tailwindcss.com/) (`@tailwindcss/vite`)
- [TypeScript](https://www.typescriptlang.org/)
- [MapLibre GL JS](https://maplibre.org/) + [OpenFreeMap](https://openfreemap.org/)
- [@lucide/astro](https://lucide.dev/)

## Sumber Data Gratis

- **Geocoding & Reverse Geocoding:** [Photon](https://photon.komoot.io/)
- **Data Tempat:** [Overpass API](https://overpass-api.de/) / [OpenStreetMap](https://www.openstreetmap.org/copyright) (dengan failover berurutan ke beberapa server publik)
- **Foto Tempat:** Wikipedia Summary API & [Wikimedia Commons](https://commons.wikimedia.org/)
- **Peta:** [OpenFreeMap](https://openfreemap.org/) (`liberty` style)

## Menjalankan Secara Lokal

```bash
# Install dependencies
npm install

# Jalankan server pengembangan
npm run dev

# Build situs statis untuk produksi
npm run build

# Preview hasil build
npm run preview
```

## Lisensi

© 2026 MauKeMana. Hak cipta dilindungi.

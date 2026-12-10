# hax-growth-teacher-haxcms

Situs **HAXcms asli** (scaffold `hax site create`, theme `clean-one`) untuk **guru** — privat.

Struktur mengikuti pola **[hax.cloud site.json](https://www.hax.cloud/site.json)** dan **[hax-growth-haxcms](https://andyid23.github.io/hax-growth-haxcms/)**:

```
site.json                        # JSON Outline Schema: welcome + daftar-siswa-tess
pages/item-<uuid>/index.html     # konten halaman (fragmen HTML; theme & shell dari HAXcms)
data/guru/kelas-tess.json        # payload penilaian-guru/v1 (absen, nama lengkap, tugas, nilai, status)
content/                         # fragmen sumber halaman (hasil build-teacher-content.mjs)
scripts/                         # fetch-names + build payload + build konten
assets/, 404.html, .well-known/  # aset scaffold HAXcms
```

Item saat ini:

| item | slug | judul |
|---|---|---|
| `item-add140fd-e17d-4e9c-a863-c88e490335bb` | `welcome` | Konsol Guru — Penilaian Kelas Tess |
| `item-4c0a0b70-dd46-455d-becd-2a7f7deeb476` | `daftar-siswa-tess` | Daftar Siswa — Tess |
| `item-01c86e5b-8828-4ba8-bdb5-4a3083d8304f` | `ekosistem-kelas-tess` | Peta Ekosistem — Tess (`<ecosystem-web>`) |

> ⚠️ **PRIVAT** — memuat nama siswa + nilai. Jangan aktifkan GitHub Pages (workflow Pages sudah dihapus dari repo ini). Jalankan lokal atau di balik autentikasi.

## Menjalankan

```bash
python3 -m http.server 8099
# beranda : http://localhost:8099/pages/item-add140fd-e17d-4e9c-a863-c88e490335bb/index.html
# daftar  : http://localhost:8099/pages/item-4c0a0b70-dd46-455d-becd-2a7f7deeb476/index.html
# payload : http://localhost:8099/data/guru/kelas-tess.json
```

Halaman `daftar-siswa-tess` memuat tabel pra-render **dan** mengambil ulang `../../data/guru/kelas-tess.json` di browser (progressive enhancement), jadi pembaruan payload langsung terlihat tanpa rebuild.

## Alur pembaruan (kelas Tess)

```bash
# 1. tarik Classroom (akun guru) — skrip dari repo hax-class-assessment
python3 ../hax-class-assessment/scripts/gc_sync.py --course-id 403591003383

# 2. nama lengkap roster -> config.local.json (mode 600, gitignored)
python3 scripts/fetch-names.py --course-id 403591003383

# 3. payload guru
node scripts/build-teacher-payload.mjs ../payload.json config.local.json data/guru/kelas-tess.json

# 4. fragmen konten -> tulis ke halaman (konten = milik penulis; struktur = milik CLI)
node scripts/build-teacher-content.mjs data/guru/kelas-tess.json content/daftar-siswa.html
cp content/daftar-siswa.html pages/item-4c0a0b70-dd46-455d-becd-2a7f7deeb476/index.html

# 5. halaman baru (jika perlu) tetap via CLI:
hax site node:add --title="Kelas Baru" --slug=kelas-baru --y --no-i
```

## Peta ekosistem (`<ecosystem-web>`)

Halaman `ekosistem-kelas-tess` memakai komponen ekosistem HAX seperti di [hax.cloud/ecosystem](https://www.hax.cloud/ecosystem): `<ecosystem-web src="../../data/guru/ecosystem-kelas-tess.json" web="kelas-tess" node="kelas" data-layout="side" site-nav>` + `<nav slot="menu"><site-menu></nav>`.

Bundle `data/guru/ecosystem-kelas-tess.json` mengikuti bentuk [ecosystem-webs.json](https://www.hax.cloud/ecosystem-webs.json):

```json
{"order":["kelas-tess"],"webs":{"kelas-tess":{"mmd":"flowchart TD …","json":{"meta":{…,"statusLabels":{…}},"nodes":{…},"evidence":{},"tours":[…]}}},"images":{},"icons":{},"slugs":{},"layers":{}}
```

- **Garis** didefinisikan di `mmd` (Mermaid): `kelas --- sN` (siswa), `sN --> tM` (sudah dinilai), `sN -.-> tM` (belum dinilai/belum mengumpulkan).
- **Rincian simpul** ada di `json.nodes[id].desc` (skor, status, selesai, per tugas) + `status` (`tuntas`/`menunggu`/`mengerjakan`/`belum`); `tours` memberi tur ringkas.
- Komponen dimuat dari CDN: `<script type="module" src="https://esm.run/@haxtheweb/ecosystem-web">`.

Regenerasi:

```bash
node scripts/build-teacher-ecosystem.mjs data/guru/kelas-tess.json \
  data/guru/ecosystem-kelas-tess.json content/ekosistem-kelas-tess.html
cp content/ekosistem-kelas-tess.html pages/item-01c86e5b-8828-4ba8-bdb5-4a3083d8304f/index.html
```

## Skema `penilaian-guru/v1`

`kelas {id,nama,slug,guru}` · `tugas[] {idx,judul,due,state,assigneeMode}` · `siswa[] {id,absen,nama,skor,level,status,selesai,mengumpulkan,targetN,menunggu,completionRate,tugas[]}` · `ringkasan {siswa,tugas,rataKelas,tuntas,menungguReview,belumMengumpulkan}`.

Status: `Tuntas` · `Menunggu review` · `Sedang mengerjakan` · `Belum mulai`. State submission: 0 belum · 1 menunggu review · 2 dinilai · 3 dikembalikan.

## Privasi

- Nama lengkap hanya di `config.local.json` (gitignored) dan `data/guru/*.json` repo **private** ini.
- Repo publik tetap anonim `stu-<hmac>` (`hax-growth-haxcms`, `hax-student-portfolio`, `hax-growth-student-dashboard`).
- Tidak ada skrip yang mencetak token/secret.

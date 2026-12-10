# hax-growth-teacher-haxcms

Situs **HAXcms khusus guru** (privat) — `/hax-content-authoring`-style static HAXcms site: `site.json` + `pages/item-<uuid>/index.html`.

Isi: daftar siswa **nama lengkap**, nomor absen, kelas, tugas, nilai, status pengerjaan (belum / menunggu review / sudah dinilai / tuntas), plus nama guru di header.

> ⚠️ **JANGAN aktifkan GitHub Pages.** Berisi nama siswa + nilai. Jalankan lokal (`python3 -m http.server`) atau di balik autentikasi (Cloudflare Access / Netlify password). Repo tetap **private**.

Pasangan publik (anonim, `stu-<hmac>`): [`hax-growth-haxcms`](https://github.com/andyid23/hax-growth-haxcms) · portofolio siswa: `hax-student-portfolio` · skrip penilaian: `hax-class-assessment`.

## Struktur

```
site.json                     # beranda item-ea1de7c7-…, daftar-siswa item-1645f2a9-…
pages/item-<uuid>/index.html  # 2 halaman
data/guru/kelas-<slug>.json   # penilaian-guru/v1
scripts/build-teacher-payload.mjs   # classroom-progress/v1 -> penilaian-guru/v1
scripts/build-teacher-page.mjs      # penilaian-guru/v1 -> HTML HAXcms
scripts/fetch-names.py        # nama lengkap roster Classroom -> config.local.json
```

## Alur

```bash
# 1. tarik data Classroom (akun guru) — gc_sync.py dari repo hax-class-assessment
python3 ../hax-class-assessment/scripts/gc_sync.py --course-id 403591003383

# 2. nama lengkap roster -> config.local.json (mode 600, gitignored)
python3 scripts/fetch-names.py --course-id 403591003383

# 3. payload guru (nama + absen masuk di sini)
node scripts/build-teacher-payload.mjs ../payload.json config.local.json data/guru/kelas-tess.json

# 4. halaman HAXcms
node scripts/build-teacher-page.mjs data/guru/kelas-tess.json \
  pages/item-1645f2a9-cae6-455a-aaf0-79d5a61c8c8b/index.html "Daftar Siswa — Tess"

# 5. jalankan lokal
python3 -m http.server 8099
# http://localhost:8099/pages/item-1645f2a9-cae6-455a-aaf0-79d5a61c8c8b/index.html
```

`config.example.json` = template `{"kelasNama","kelasSlug","guruNama","namaMap","absenMap"}`. `fetch-names.py` mengisinya otomatis: nama dari `profile.name.fullName`, absen urut nama (opsi `--absen-order roster`), guru dari endpoint teachers.

## Tampilan

- Kartu ringkasan: siswa · tugas · rata-rata kelas · tuntas · menunggu review.
- Tabel: **No · Nama · T1..Tn · Selesai · Rata² · Status**; sel nilai berisi angka, `⏳` menunggu review, `✓` dinilai, `↩` dikembalikan, `·` belum mengumpulkan, `–` tidak ditugaskan, `⏰` terlambat.
- Rincian per siswa (`<details>`): setiap tugas + status/nilai.

## Skema `penilaian-guru/v1`

```json
{
  "schema": "penilaian-guru/v1",
  "kelas": {"id": "403591003383", "nama": "Tess", "slug": "kelas-tess", "guru": "…"},
  "generated": "…",
  "tugas": [{"idx": 0, "judul": "…", "due": null, "state": "PUBLISHED", "assigneeMode": "ALL_STUDENTS"}],
  "siswa": [{"id": "stu-…", "absen": 1, "nama": "…", "skor": 90, "level": "mahir",
             "status": "Tuntas", "selesai": "4/4", "menunggu": 0,
             "tugas": [{"idx": 0, "judul": "…", "target": true, "state": 2, "stateLabel": "Sudah dinilai", "nilai": 90, "late": false}]}],
  "ringkasan": {"siswa": 3, "tugas": 4, "rataKelas": 69, "tuntas": 0, "menungguReview": 3, "belumMengumpulkan": 7}
}
```

Status: `Tuntas` (semua tugas dinilai) · `Menunggu review` · `Sedang mengerjakan` · `Belum mulai`. State submission: 0 belum · 1 menunggu review · 2 dinilai · 3 dikembalikan siswa.

## Privasi

- Nama lengkap hanya di `config.local.json` (gitignored) dan di payload/halaman repo **private** ini.
- Repo publik (`hax-growth-haxcms`, `hax-student-portfolio`, `hax-growth-student-dashboard`) tetap anonim `stu-<hmac>`.
- Skrip tidak pernah mencetak token/secret; token Classroom tetap di `/opt/data/mcp-tokens/` (600).

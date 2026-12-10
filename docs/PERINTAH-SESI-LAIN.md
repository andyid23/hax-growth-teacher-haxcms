# Perintah lengkap — sesi lain (tambah payload kelas dari Google Classroom)

Prasyarat yang sudah ada di mesin ini (tidak perlu dibuat ulang):

- Token OAuth guru: `/opt/data/mcp-tokens/classroom.json` (+ `classroom.client.json`), sudah pernah consent untuk `courses.readonly`, `rosters.readonly`, `coursework.students`, `student-submissions.students.readonly`, dsb.
- Secret HMAC anonim: `/opt/data/cache/scratch/.payload_hmac_secret` (mode 600). **Jangan pernah dicetak.**
- Repo: `~/…/hax-growth-teacher-haxcms` (situs HAXcms guru, publik + Pages) dan `hax-class-assessment` (skrip + arsip privat).

Semua perintah dijalankan dari **root repo `hax-growth-teacher-haxcms`**.

## 0. Cek akses & daftar kelas

```bash
# cek token masih hidup (harus HTTP 200)
python3 ../hax-class-assessment/scripts/gc_sync.py --list
# contoh keluaran: HTTP 200 lalu daftar courseId + nama + state
```

Catat `courseId` (digit) yang akan dipakai. Kelas Tess contoh: `403591003383`.

## 1. Tarik data kelas (aman, anonim)

```bash
# payload.json (classroom-progress/v1) — siswa sebagai stu-<hmac>, tanpa nama
python3 ../hax-class-assessment/scripts/gc_sync.py --course-id <COURSE_ID>
```

Kalau `403 The caller does not have permission` pada `courseWork`, akun OAuth bukan guru di kelas itu → pakai akun guru / minta re-consent `classroom_oauth.py`.

## 2. Nama lengkap + absen (lokal, mode 600)

```bash
python3 scripts/fetch-names.py --course-id <COURSE_ID> --slug kelas-<slug>
# menghasilkan config.local.json: {"kelasNama","kelasSlug","guruNama","namaMap","absenMap"}
# absen urut nama; opsi: --absen-order roster
```

## 3. Umpan balik guru (opsional, manual)

Edit `config.local.json`, tambah `catatanMap` — teks umpan balik per siswa (API Classroom **tidak** menyediakan komentar guru; yang tersedia hanya nilai, status, terlambat):

```json
"catatanMap": { "stu-xxxxxxxxxxxx": "Perbaiki bagian analisis; kumpulkan ulang sebelum Jumat." }
```

## 4. Bangun payload guru

```bash
node scripts/build-teacher-payload.mjs ../payload.json config.local.json data/guru/kelas-<slug>.json
```

Isi per siswa: `absen, nama, skor, level, status, selesai, mengumpulkan, targetN, menunggu, belum[] (judul tugas belum mengerjakan), catatan, tugas[] {nilai, state, stateLabel, late}`.

## 5. Bangun halaman HAXcms (tabel + peta ekosistem)

```bash
# tabel daftar siswa
node scripts/build-teacher-content.mjs data/guru/kelas-<slug>.json content/daftar-<slug>.html
cp content/daftar-<slug>.html pages/<item-uuid-da-slug>/index.html

# peta ekosistem (ecosystem-web)
node scripts/build-teacher-ecosystem.mjs data/guru/kelas-<slug>.json \
  data/guru/ecosystem-<slug>.json content/ekosistem-<slug>.html
cp content/ekosistem-<slug>.html pages/<item-uuid-ekosistem>/index.html
```

Halaman baru per kelas dibuat lewat CLI (bukan edit `site.json`):

```bash
hax site node:add --title="Daftar Siswa — <Kelas>" --slug=daftar-<slug> --y --no-i
hax site node:add --title="Peta Ekosistem — <Kelas>" --slug=ekosistem-<slug> --y --no-i
hax site site:items     # lihat item + id baru
```

## 6. Jalankan / publikasikan

```bash
# lokal (cek cepat)
python3 -m http.server 8099
#   http://localhost:8099/pages/<item-uuid>/index.html

# publik: commit + push (Pages otomatis rebuild)
git add -A && git commit -m "kelas <slug>: payload + halaman" && git push
sleep 90
curl -s -o /dev/null -w '%{http_code}\n' https://andyid23.github.io/hax-growth-teacher-haxcms/data/guru/kelas-<slug>.json
```

## 7. Banyak kelas sekaligus

```bash
for CID in 403591003383 499798658790; do
  python3 ../hax-class-assessment/scripts/gc_sync.py --course-id "$CID"
  python3 scripts/fetch-names.py --course-id "$CID" --out "config.$CID.json"
  node scripts/build-teacher-payload.mjs ../payload.json "config.$CID.json" "data/guru/kelas-$CID.json"
  node scripts/build-teacher-ecosystem.mjs "data/guru/kelas-$CID.json" "data/guru/ecosystem-$CID.json" "content/ekosistem-$CID.html"
done
```

## 8. Yang bisa & tidak bisa dilihat dari Classroom API

| Data | Tersedia? | Sumber |
|---|---|---|
| Daftar siswa + nama | ✅ | `/courses/<id>/students` (`profile.name.fullName`) |
| Daftar tugas | ✅ | `/courses/<id>/courseWork` |
| Nilai (assignedGrade) | ✅ | per submission |
| Status: belum/TURNED_IN/dinilai/dikembalikan | ✅ | `state` 0–3 |
| Terlambat | ✅ | `late` |
| Tingkat penyelesaian | ✅ | `completionRate` |
| Komentar/umpan balik guru di Classroom | ❌ | tidak diekspos API → pakai `catatanMap` lokal |
| Menulis nilai balik | ⚠️ | hanya courseWork yang dibuat oleh project API (yang dibuat via UI → 403) |

## 9. Pemecahan masalah

- **"web could not be loaded" / bundle tidak ditemukan** — halaman sekarang mencoba `../../data/guru/…`, `data/guru/…`, `meta[haxcms-base-path]`, dan segmen pertama path (pola hax-psu-edu yang memakai `data-haxcms-static-route`). Kalau semuanya gagal, halaman menampilkan daftar path yang dicoba. Jalankan dari root repo (bukan dari folder `pages/`).
- **JSON di `andyid23.github.io/data/...` 404** — path itu bukan milik repo; URL benar: `https://andyid23.github.io/hax-growth-teacher-haxcms/data/guru/kelas-<slug>.json`.
- **Nama tampil "Siswa N"** — `config.local.json` tidak ada/`namaMap` kosong; jalankan langkah 2.
- **Halaman kosong setelah update** — pastikan `cp content/… pages/<item-uuid>/index.html` dijalankan; cek `hax site site:items` untuk uuid yang benar.

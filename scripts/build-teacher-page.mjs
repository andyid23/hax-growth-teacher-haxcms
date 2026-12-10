#!/usr/bin/env node
// Render halaman HAXcms "Daftar Siswa" dari penilaian-guru/v1 -> HTML statis
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function badge(s) {
  const cls = s === 'Tuntas' ? 'ok' : s === 'Menunggu review' ? 'warn' : s === 'Belum mulai' ? 'bad' : 'mid';
  return `<span class="badge ${cls}">${esc(s)}</span>`;
}

function cell(t) {
  if (!t.target) return '<td class="muted" title="Tidak ditugaskan">–</td>';
  if (t.nilai !== null && t.nilai !== undefined) return `<td class="num"><strong>${esc(t.nilai)}</strong>${t.late ? '<span class="late" title="terlambat">⏰</span>' : ''}</td>`;
  if (t.state === 1) return '<td class="muted" title="Menunggu review">⏳</td>';
  if (t.state === 3) return '<td class="muted" title="Dikembalikan siswa">↩</td>';
  if (t.state === 2) return '<td class="muted" title="Sudah dinilai">✓</td>';
  return '<td class="muted" title="Belum mengumpulkan">·</td>';
}

function detail(s) {
  const rows = s.tugas.filter((t) => t.target).map((t) => {
    const v = t.nilai !== null && t.nilai !== undefined ? `<strong>${esc(t.nilai)}</strong>` : esc(t.stateLabel);
    return `<li><span class="w">${esc(t.judul)}</span> — ${v}${t.late ? ' <span class="late">⏰ terlambat</span>' : ''}</li>`;
  }).join('\n');
  return `<details class="stu"><summary><span class="ab">${esc(s.absen)}.</span> ${esc(s.nama)} ${badge(s.status)}</summary><ul>${rows}</ul></details>`;
}

export function renderPage(data, opts = {}) {
  const k = data.kelas || {};
  const tugas = data.tugas || [];
  const siswa = data.siswa || [];
  const r = data.ringkasan || {};
  const judul = opts.judul || `Daftar Siswa — ${k.nama || 'Kelas'}`;
  const head = tugas.map((t, i) => `<th scope="col" class="num" title="${esc(t.judul)}">T${i + 1}</th>`).join('');
  const body = siswa.map((s) => `<tr>
  <td class="num">${esc(s.absen)}</td>
  <td class="nama">${esc(s.nama)}</td>
  ${tugas.map((t) => cell(s.tugas[t.idx])).join('')}
  <td class="num">${esc(s.selesai)}</td>
  <td class="num"><strong>${s.skor === null ? '–' : esc(s.skor)}</strong></td>
  <td>${badge(s.status)}</td>
</tr>`).join('\n');

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(judul)}</title>
<style>
:root{--bg:#0b0f14;--surface:#121821;--line:#243040;--text:#e8eef6;--muted:#9fb0c3;--accent:#4da3ff;--ok:#3fb950;--warn:#d29922;--bad:#f85149;--mid:#58a6ff}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
header{padding:28px 24px 8px}
h1{margin:0 0 4px;font-size:26px}
.sub{color:var(--muted);margin:0}
main{padding:0 24px 48px;max-width:1200px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:20px 0}
.card{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:12px 14px}
.card .n{font-size:22px;font-weight:700}
.card .l{color:var(--muted);font-size:13px}
.tablewrap{overflow-x:auto;border:1px solid var(--line);border-radius:10px;background:var(--surface)}
table{border-collapse:collapse;width:100%;min-width:640px}
th,td{padding:10px 12px;border-bottom:1px solid var(--line);text-align:left;white-space:nowrap}
th{background:#0e141d;color:var(--muted);font-size:13px;text-transform:uppercase;letter-spacing:.04em;position:sticky;top:0}
td.num,th.num{text-align:center}
td.nama{font-weight:600;white-space:normal;min-width:180px}
tbody tr:hover{background:#16202c}
.muted{color:var(--muted)}
.badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid}
.badge.ok{color:var(--ok);border-color:var(--ok)}
.badge.warn{color:var(--warn);border-color:var(--warn)}
.badge.bad{color:var(--bad);border-color:var(--bad)}
.badge.mid{color:var(--mid);border-color:var(--mid)}
.late{color:var(--warn);font-size:12px;margin-left:2px}
h2{font-size:18px;margin:32px 0 12px}
details.stu{background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:10px 14px;margin:8px 0}
details.stu summary{cursor:pointer;font-weight:600}
details.stu ul{margin:10px 0 2px;padding-left:20px;color:var(--text)}
details.stu li{margin:4px 0}
.w{color:var(--text)}
footer{color:var(--muted);font-size:12px;padding:0 24px 32px}
</style>
</head>
<body>
<header>
<h1>${esc(judul)}</h1>
<p class="sub">Kelas ${esc(k.nama)}${k.guru ? ` · Guru: ${esc(k.guru)}` : ''} · ID ${esc(k.id)} · dibuat ${esc(data.generated)}</p>
</header>
<main>
<section class="cards" aria-label="Ringkasan">
<div class="card"><div class="n">${esc(r.siswa)}</div><div class="l">Siswa</div></div>
<div class="card"><div class="n">${esc(r.tugas)}</div><div class="l">Tugas</div></div>
<div class="card"><div class="n">${r.rataKelas === null ? '–' : esc(r.rataKelas)}</div><div class="l">Rata-rata kelas</div></div>
<div class="card"><div class="n">${esc(r.tuntas)}</div><div class="l">Tuntas</div></div>
<div class="card"><div class="n">${esc(r.menungguReview)}</div><div class="l">Menunggu review</div></div>
</section>
<div class="tablewrap">
<table>
<thead><tr><th scope="col" class="num">No</th><th scope="col">Nama</th>${head}<th scope="col" class="num">Selesai</th><th scope="col" class="num">Rata²</th><th scope="col">Status</th></tr></thead>
<tbody>
${body}
</tbody>
</table>
</div>
<p class="muted" style="font-size:13px">Keterangan kolom: angka = nilai · ⏳ menunggu review · ✓ dinilai tanpa angka · · belum mengumpulkan · ↩ dikembalikan siswa · – tidak ditugaskan · ⏰ terlambat</p>
<h2>Rincian per siswa</h2>
${siswa.map(detail).join('\n')}
</main>
<footer>Data lokal guru — jangan dipublikasikan. Sumber: Google Classroom (gc_sync) → penilaian-guru/v1.</footer>
</body>
</html>
`;
}

const isMain = process.argv[1] && process.argv[1] === new URL(import.meta.url).pathname;
if (isMain) {
  const [inPath, outPath, judul] = process.argv.slice(2);
  if (!inPath || !outPath) { console.error('usage: node build-teacher-page.mjs <penilaian-guru.json> <out.html> [judul]'); process.exit(2); }
  const data = JSON.parse(readFileSync(inPath, 'utf8'));
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, renderPage(data, { judul }));
  console.log(`OK ${outPath} rows=${data.siswa.length} works=${data.tugas.length}`);
}

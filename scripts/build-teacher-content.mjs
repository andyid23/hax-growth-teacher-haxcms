#!/usr/bin/env node
// Render FRAGMEN konten HAXcms (tanpa <html>/<head>) dari penilaian-guru/v1.
// Halaman memuat tabel pra-render + skrip yang mengambil ulang payload JSON guru.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function badge(s) {
  const cls = s === 'Tuntas' ? 'ok' : s === 'Menunggu review' ? 'warn' : s === 'Belum mulai' ? 'bad' : 'mid';
  return `<span class="kg-badge ${cls}">${esc(s)}</span>`;
}

function cell(t) {
  if (!t.target) return '<td class="kg-muted" title="Tidak ditugaskan">–</td>';
  if (t.nilai !== null && t.nilai !== undefined) return `<td class="kg-num"><strong>${esc(t.nilai)}</strong>${t.late ? '<span class="kg-late" title="terlambat">⏰</span>' : ''}</td>`;
  if (t.state === 1) return '<td class="kg-muted" title="Menunggu review">⏳</td>';
  if (t.state === 3) return '<td class="kg-muted" title="Dikembalikan siswa">↩</td>';
  if (t.state === 2) return '<td class="kg-muted" title="Sudah dinilai">✓</td>';
  return '<td class="kg-muted" title="Belum mengumpulkan">·</td>';
}

function detail(s) {
  const rows = (s.tugas || []).filter((t) => t.target).map((t) => {
    const v = t.nilai !== null && t.nilai !== undefined ? `<strong>${esc(t.nilai)}</strong>` : esc(t.stateLabel);
    return `<li><span>${esc(t.judul)}</span> — ${v}${t.late ? ' <span class="kg-late">⏰ terlambat</span>' : ''}</li>`;
  }).join('\n');
  const belum = (s.belum || []).length ? `<p class="kg-hint">Belum mengerjakan: ${esc((s.belum || []).join(' · '))}</p>` : '';
  const catatan = s.catatan ? `<p class="kg-hint">Umpan balik guru: ${esc(s.catatan)}</p>` : '';
  return `<details class="kg-stu"><summary><span class="kg-ab">${esc(s.absen)}.</span> ${esc(s.nama)} ${badge(s.status)}</summary><ul>${rows}</ul>${belum}${catatan}</details>`;
}

export function renderFragment(data) {
  const k = data.kelas || {};
  const tugas = data.tugas || [];
  const siswa = data.siswa || [];
  const r = data.ringkasan || {};
  const head = tugas.map((t, i) => `<th scope="col" class="kg-num" title="${esc(t.judul)}">T${i + 1}</th>`).join('');
  const body = siswa.map((s) => `<tr>
<td class="kg-num">${esc(s.absen)}</td>
<td class="kg-nama">${esc(s.nama)}</td>
${tugas.map((t) => cell(s.tugas[t.idx])).join('')}
<td class="kg-num">${esc(s.selesai)}</td>
<td class="kg-num"><strong>${s.skor === null ? '–' : esc(s.skor)}</strong></td>
<td>${badge(s.status)}</td>
</tr>`).join('\n');

  return `<h2>Daftar Siswa — ${esc(k.nama)}</h2>
<p>Kelas ${esc(k.nama)}${k.guru ? ` · Guru: ${esc(k.guru)}` : ''} · ID ${esc(k.id)} · dibangun ${esc(data.generated)}</p>

<div class="kg-cards" id="kg-cards">
  <div class="kg-card"><div class="kg-n">${esc(r.siswa)}</div><div class="kg-l">Siswa</div></div>
  <div class="kg-card"><div class="kg-n">${esc(r.tugas)}</div><div class="kg-l">Tugas</div></div>
  <div class="kg-card"><div class="kg-n">${r.rataKelas === null ? '–' : esc(r.rataKelas)}</div><div class="kg-l">Rata-rata kelas</div></div>
  <div class="kg-card"><div class="kg-n">${esc(r.tuntas)}</div><div class="kg-l">Tuntas</div></div>
  <div class="kg-card"><div class="kg-n">${esc(r.menungguReview)}</div><div class="kg-l">Menunggu review</div></div>
</div>

<div class="kg-wrap">
<table class="kg-table" id="kg-table">
<thead><tr><th scope="col" class="kg-num">No</th><th scope="col">Nama</th>${head}<th scope="col" class="kg-num">Selesai</th><th scope="col" class="kg-num">Rata²</th><th scope="col">Status</th></tr></thead>
<tbody id="kg-body">
${body}
</tbody>
</table>
</div>
<p class="kg-hint">Angka = nilai · ⏳ menunggu review · ✓ dinilai · · belum mengumpulkan · ↩ dikembalikan siswa · – tidak ditugaskan · ⏰ terlambat</p>

<h3>Rincian per siswa</h3>
<div id="kg-detail">
${siswa.map(detail).join('\n')}
</div>

<p class="kg-hint">Payload JSON: <a href="../../data/guru/${esc(k.slug || 'kelas')}.json">data/guru/${esc(k.slug || 'kelas')}.json</a> — dimuat ulang otomatis oleh halaman ini.</p>

<style>
.kg-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin:18px 0}
.kg-card{border:1px solid var(--ddd-theme-default-limestoneGray, #d0d0d0);border-radius:10px;padding:12px 14px}
.kg-card .kg-n{font-size:22px;font-weight:700}
.kg-card .kg-l{font-size:13px;opacity:.75}
.kg-wrap{overflow-x:auto;border:1px solid var(--ddd-theme-default-limestoneGray, #d0d0d0);border-radius:10px}
.kg-table{border-collapse:collapse;width:100%;min-width:640px}
.kg-table th,.kg-table td{padding:10px 12px;border-bottom:1px solid var(--ddd-theme-default-limestoneGray, #d0d0d0);text-align:left;white-space:nowrap}
.kg-table th{font-size:13px;text-transform:uppercase;letter-spacing:.04em;opacity:.8}
.kg-num{text-align:center}
.kg-nama{font-weight:600;white-space:normal;min-width:170px}
.kg-muted{opacity:.6}
.kg-badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid currentColor}
.kg-badge.ok{color:#1a7f37}.kg-badge.warn{color:#9a6700}.kg-badge.bad{color:#b42318}.kg-badge.mid{color:#0b5cad}
.kg-late{font-size:12px;margin-left:2px;color:#9a6700}
.kg-hint{font-size:13px;opacity:.75}
.kg-stu{border:1px solid var(--ddd-theme-default-limestoneGray, #d0d0d0);border-radius:8px;padding:10px 14px;margin:8px 0}
.kg-stu summary{cursor:pointer;font-weight:600}
</style>

<script>
(function () {
  var url = '../../data/guru/${esc(k.slug || 'kelas')}.json';
  var state = { 0: 'Belum mengumpulkan', 1: 'Menunggu review', 2: 'Sudah dinilai', 3: 'Dikembalikan siswa' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function badge(s) {
    var c = s === 'Tuntas' ? 'ok' : s === 'Menunggu review' ? 'warn' : s === 'Belum mulai' ? 'bad' : 'mid';
    return '<span class="kg-badge ' + c + '">' + esc(s) + '</span>';
  }
  function cell(t) {
    if (!t.target) return '<td class="kg-muted" title="Tidak ditugaskan">–</td>';
    if (t.nilai !== null && t.nilai !== undefined) return '<td class="kg-num"><strong>' + esc(t.nilai) + '</strong>' + (t.late ? '<span class="kg-late" title="terlambat">⏰</span>' : '') + '</td>';
    if (t.state === 1) return '<td class="kg-muted" title="Menunggu review">⏳</td>';
    if (t.state === 3) return '<td class="kg-muted" title="Dikembalikan siswa">↩</td>';
    if (t.state === 2) return '<td class="kg-muted" title="Sudah dinilai">✓</td>';
    return '<td class="kg-muted" title="Belum mengumpulkan">·</td>';
  }
  function render(d) {
    var cards = document.getElementById('kg-cards');
    var r = d.ringkasan || {};
    if (cards) cards.innerHTML =
      '<div class="kg-card"><div class="kg-n">' + esc(r.siswa) + '</div><div class="kg-l">Siswa</div></div>' +
      '<div class="kg-card"><div class="kg-n">' + esc(r.tugas) + '</div><div class="kg-l">Tugas</div></div>' +
      '<div class="kg-card"><div class="kg-n">' + (r.rataKelas === null ? '–' : esc(r.rataKelas)) + '</div><div class="kg-l">Rata-rata kelas</div></div>' +
      '<div class="kg-card"><div class="kg-n">' + esc(r.tuntas) + '</div><div class="kg-l">Tuntas</div></div>' +
      '<div class="kg-card"><div class="kg-n">' + esc(r.menungguReview) + '</div><div class="kg-l">Menunggu review</div></div>';
    var body = document.getElementById('kg-body');
    if (body) body.innerHTML = (d.siswa || []).map(function (s) {
      return '<tr><td class="kg-num">' + esc(s.absen) + '</td><td class="kg-nama">' + esc(s.nama) + '</td>' +
        (d.tugas || []).map(function (t) { return cell(s.tugas[t.idx]); }).join('') +
        '<td class="kg-num">' + esc(s.selesai) + '</td><td class="kg-num"><strong>' + (s.skor === null ? '–' : esc(s.skor)) + '</strong></td><td>' + badge(s.status) + '</td></tr>';
    }).join('');
    var det = document.getElementById('kg-detail');
    if (det) det.innerHTML = (d.siswa || []).map(function (s) {
      var rows = (s.tugas || []).filter(function (t) { return t.target; }).map(function (t) {
        var v = (t.nilai !== null && t.nilai !== undefined) ? '<strong>' + esc(t.nilai) + '</strong>' : esc(t.stateLabel);
        return '<li><span>' + esc(t.judul) + '</span> — ' + v + (t.late ? ' <span class="kg-late">⏰ terlambat</span>' : '') + '</li>';
      }).join('');
      return '<details class="kg-stu"><summary><span class="kg-ab">' + esc(s.absen) + '.</span> ' + esc(s.nama) + ' ' + badge(s.status) + '</summary><ul>' + rows + '</ul></details>';
    }).join('');
  }
  var rel = '../../data/guru/${esc(k.slug || 'kelas')}.json';
  var file = 'data/guru/${esc(k.slug || 'kelas')}.json';
  var cands = [rel, file];
  try {
    var meta = document.querySelector('meta[name="haxcms-base-path"]');
    if (meta && meta.content) cands.push(meta.content.replace(/\\/?$/, '/') + file);
    var seg = location.pathname.split('/').filter(Boolean)[0];
    if (seg && seg.indexOf('.') === -1) cands.push('/' + seg + '/' + file);
  } catch (e) {}
  function showError(tried) {
    var box = document.getElementById('kg-cards');
    if (box) box.innerHTML = '<div class="kg-card" style="grid-column:1/-1"><strong>Payload guru tidak ditemukan.</strong> Dicoba: ' + tried.join(' · ') + '. Jalankan situs dari folder repo (<code>python3 -m http.server</code>) atau cek path data/guru/.</div>';
  }
  (function attempt(i) {
    if (i >= cands.length) { showError(cands); return; }
    fetch(cands[i], { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then(function (d) {
      if (d && d.schema === 'penilaian-guru/v1') render(d);
      else throw new Error('schema');
    }).catch(function () { attempt(i + 1); });
  })(0);
})();
</script>`;
}

const isMain = process.argv[1] && process.argv[1] === new URL(import.meta.url).pathname;
if (isMain) {
  const [inPath, outPath] = process.argv.slice(2);
  if (!inPath || !outPath) { console.error('usage: node build-teacher-content.mjs <penilaian-guru.json> <fragment.html>'); process.exit(2); }
  const data = JSON.parse(readFileSync(inPath, 'utf8'));
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, renderFragment(data));
  console.log(`OK ${outPath} siswa=${data.siswa.length} works=${data.tugas.length} bytes=${renderFragment(data).length}`);
}

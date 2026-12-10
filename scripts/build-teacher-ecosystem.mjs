#!/usr/bin/env node
// penilaian-guru/v1 -> bundle ecosystem-web (webs.<id>.{mmd,json}) + fragmen halaman HAXcms.
// Struktur mengikuti https://www.hax.cloud/ecosystem-webs.json (order, webs, images, icons, slugs, layers).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const short = (s, n = 34) => (String(s ?? '').length > n ? String(s).slice(0, n - 1) + '…' : String(s ?? ''));

export function buildEcosystem(data, opts = {}) {
  const k = data.kelas || {};
  const webId = opts.webId || (k.slug || 'kelas');
  const tugas = data.tugas || [];
  const siswa = data.siswa || [];
  const nodes = {};
  const lines = ['flowchart LR', `  kelas["${k.nama || 'Kelas'}"]`];

  nodes.kelas = {
    desc: `Kelas ${k.nama || ''} (ID ${k.id || '-'}) — guru ${k.guru || '-'} · ${siswa.length} siswa · ${tugas.length} tugas · rata-rata ${data.ringkasan?.rataKelas ?? '-'}`,
    always: true,
  };

  siswa.forEach((s, i) => {
    const id = 's' + (i + 1);
    lines.push(`  ${id}["${esc(s.absen)}. ${short((s.nama || '').split(' ')[0], 10)}"]`);
    lines.push(`  kelas ==> ${id}`);
    nodes[id] = {
      desc: `Absen ${s.absen} · ${s.nama} · skor ${s.skor === null ? '-' : s.skor} (${s.level}) · ${s.status} · selesai ${s.selesai} · menunggu review ${s.menunggu}` +
        ((s.belum || []).length ? `\nBelum mengerjakan: ${s.belum.join(', ')}` : '') +
        (s.catatan ? `\nUmpan balik guru: ${s.catatan}` : ''),
      status: s.status === 'Tuntas' ? 'tuntas' : s.status === 'Menunggu review' ? 'menunggu' : s.status === 'Sedang mengerjakan' ? 'mengerjakan' : 'belum',
    };
  });

  tugas.forEach((t, i) => {
    const id = 't' + (i + 1);
    lines.push(`  ${id}["T${i + 1}"]`);
    const masuk = siswa.filter((s) => {
      const tt = (s.tugas || [])[t.idx];
      return tt && tt.target && tt.state !== null && tt.state >= 1;
    }).length;
    lines.push(masuk > 0 ? `  kelas --> ${id}` : `  kelas -.-> ${id}`);
    nodes[id] = {
      desc: `Tugas ${i + 1}: ${t.judul} · ${t.assigneeMode} · status ${t.state || '-'}` +
        `\n${masuk}/${siswa.length} siswa sudah mengumpulkan` +
        (masuk < siswa.length ? ` · belum: ${siswa.filter((s) => { const tt = (s.tugas || [])[t.idx]; return !(tt && tt.target && tt.state !== null && tt.state >= 1); }).map((s) => s.absen + '. ' + s.nama).join(', ')}` : ''),
    };
  });

  // Keterkaitan siswa↔tugas TIDAK digambar sebagai garis (terlalu padat);
  // rincian per tugas ada di desc simpul siswa dan simpul tugas.

  siswa.forEach((s, si) => {
    (s.tugas || []).filter((t) => t.target).forEach((t) => {
      const ti = t.idx + 1;
      if (!tugas[t.idx]) return;
      const nilai = t.nilai !== null && t.nilai !== undefined ? ` · nilai ${t.nilai}` : ` · ${t.stateLabel}`;
      nodes['s' + (si + 1)].desc += `\n- T${ti}: ${t.judul}${nilai}${t.late ? ' (terlambat)' : ''}`;
    });
  });

  const json = {
    meta: {
      name: `Ekosistem ${k.nama || 'Kelas'}`,
      updated: (data.generated || new Date().toISOString()).slice(0, 10),
      about: 'Data siswa, tugas, nilai dan status pengerjaan dari penilaian-guru/v1. Garis tebal = sudah dinilai, garis putus-putus = belum dinilai/belum mengumpulkan.',
      statusLabels: { tuntas: 'Tuntas', menunggu: 'Menunggu review', mengerjakan: 'Sedang mengerjakan', belum: 'Belum mulai' },
    },
    nodes,
    evidence: {},
    tours: [
      {
        id: 'ringkas',
        label: 'Ringkas',
        message: `Kelas ${k.nama || ''}: ${siswa.length} siswa, ${tugas.length} tugas.`,
        scenes: [
          { caption: `Kelas ${k.nama || ''}: ${siswa.length} siswa, rata-rata ${data.ringkasan?.rataKelas ?? '-'}, ${data.ringkasan?.menungguReview ?? 0} menunggu review.`, nodes: ['kelas'] },
          { caption: 'Siswa (klik untuk rincian skor & status).', nodes: siswa.map((_, i) => 's' + (i + 1)) },
          { caption: 'Tugas kelas.', nodes: tugas.map((_, i) => 't' + (i + 1)) },
        ],
      },
    ],
  };

  return {
    order: [webId],
    webs: { [webId]: { mmd: lines.join('\n'), json } },
    images: {},
    icons: {},
    slugs: { ['web:' + webId]: (k.slug || 'kelas') },
    layers: {},
  };
}

export function renderEcosystemFragment(data, opts = {}) {
  const k = data.kelas || {};
  const webId = opts.webId || (k.slug || 'kelas');
  const src = opts.src || `../../data/guru/ecosystem-${k.slug || 'kelas'}.json`;
  return `<h2>Peta Ekosistem — ${esc(k.nama || 'Kelas')}</h2>
<p>Graf ekosistem kelas dari <a href="https://www.hax.cloud/ecosystem">komponen <code>ecosystem-web</code></a>: kelas di kiri; cabang atas = siswa, cabang bawah = tugas. Klik simpul untuk rincian (skor, status, tugas yang belum dikerjakan, umpan balik). Garis penuh = ada siswa yang mengumpulkan; garis putus-putus = belum ada submission sama sekali.</p>

<div class="kg-eco">
<ecosystem-web src="${esc(src)}" web="${esc(webId)}" node="kelas" data-layout="below" site-nav>
  <nav slot="menu" class="sitemenu" aria-label="Site menu"><site-menu dark-mode></site-menu></nav>
</ecosystem-web>
</div>

<style>
.kg-eco{width:100%;min-height:760px;margin:18px 0}
.kg-eco ecosystem-web{display:block;width:100%;height:760px}
@media (max-width:700px){.kg-eco,.kg-eco ecosystem-web{height:900px}}
</style>

<script>
(function () {
  var slug = '${esc(k.slug || 'kelas')}';
  var el = document.querySelector('ecosystem-web');
  if (!el) return;
  function base() {
    var b = '';
    try {
      var m = document.querySelector('meta[name="haxcms-base-path"]');
      if (m && m.content) b = m.content;
    } catch (e) {}
    return b;
  }
  function cands(file) {
    var b = base();
    var list = [file];
    if (b) list.push((b.slice(-1) === '/' ? b : b + '/') + file);
    try {
      var seg = location.pathname.split('/').filter(Boolean)[0];
      if (seg && seg.indexOf('.') === -1) list.push('/' + seg + '/' + file);
    } catch (e) {}
    list.push('../../' + file);
    return list;
  }
  function fail(title, tried) {
    var p = document.createElement('p');
    p.className = 'kg-hint';
    p.innerHTML = '<strong>' + title + '</strong> Dicoba: ' + tried.filter(Boolean).join(' · ') + '.';
    el.parentNode.insertBefore(p, el.nextSibling);
  }
  var dataCands = cands('data/guru/ecosystem-' + slug + '.json').concat([el.getAttribute('src')].filter(Boolean));
  var jsCands = cands('assets/ecosystem-web.bundle.js').concat(['https://esm.run/@haxtheweb/ecosystem-web']);
  function setData() {
    (function t(i) {
      if (i >= dataCands.length) { fail('Bundle ekosistem tidak ditemukan.', dataCands); return; }
      fetch(dataCands[i], { cache: 'no-store' }).then(function (r) { if (!r.ok) throw 0; return r.json(); })
        .then(function (d) { if (d && d.webs) el.setAttribute('src', dataCands[i]); else throw 0; })
        .catch(function () { t(i + 1); });
    })(0);
  }
  function load(i) {
    if (customElements.get('ecosystem-web')) { setData(); return; }
    if (i >= jsCands.length) { fail('Komponen ecosystem-web gagal dimuat.', jsCands); return; }
    var s = document.createElement('script');
    s.type = 'module';
    s.src = jsCands[i];
    s.onload = function () { setTimeout(function () { customElements.get('ecosystem-web') ? setData() : load(i + 1); }, 800); };
    s.onerror = function () { load(i + 1); };
    document.head.appendChild(s);
  }
  load(0);
})();
</script>

<h3>Ringkasan cepat</h3>
<ul>
  <li>${esc(data.ringkasan?.siswa ?? 0)} siswa · ${esc(data.ringkasan?.tugas ?? 0)} tugas · rata-rata kelas ${data.ringkasan?.rataKelas ?? '–'}</li>
  <li>${esc(data.ringkasan?.tuntas ?? 0)} tuntas · ${esc(data.ringkasan?.menungguReview ?? 0)} menunggu review · ${esc(data.ringkasan?.belumMengumpulkan ?? 0)} submission belum masuk</li>
  <li>Payload: <a href="${esc(src)}">${esc(src.replace('../../', ''))}</a> · tabel lengkap di <a href="daftar-siswa-tess">Daftar Siswa — Tess</a></li>
</ul>

<noscript><p>Tampilan graf memerlukan JavaScript. Tabel data tetap tersedia di halaman Daftar Siswa.</p></noscript>`;
}

const isMain = process.argv[1] && process.argv[1] === new URL(import.meta.url).pathname;
if (isMain) {
  const [inPath, bundlePath, fragPath] = process.argv.slice(2);
  if (!inPath || !bundlePath) { console.error('usage: node build-teacher-ecosystem.mjs <penilaian-guru.json> <ecosystem-bundle.json> [fragment.html]'); process.exit(2); }
  const data = JSON.parse(readFileSync(inPath, 'utf8'));
  const bundle = buildEcosystem(data);
  mkdirSync(dirname(bundlePath), { recursive: true });
  writeFileSync(bundlePath, JSON.stringify(bundle, null, 2));
  const web = bundle.order[0];
  const b = bundle.webs[web];
  console.log(`OK ${bundlePath} web=${web} nodes=${Object.keys(b.json.nodes).length} mmd_lines=${b.mmd.split('\n').length}`);
  if (fragPath) {
    mkdirSync(dirname(fragPath), { recursive: true });
    writeFileSync(fragPath, renderEcosystemFragment(data, { webId: web, src: '../../data/guru/' + bundlePath.split('/').pop() }));
    console.log('OK fragment', fragPath);
  }
}

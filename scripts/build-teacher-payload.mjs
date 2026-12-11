#!/usr/bin/env node
// penilaian-guru/v1 — classroom-progress/v1 -> payload GURU (nama, absen, tugas, nilai, status)
// Nama asli hanya lewat config.local.json (gitignored). Tanpa namaMap -> "Siswa N".
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const STATE = { 0: 'Belum mengumpulkan', 1: 'Menunggu review', 2: 'Sudah dinilai', 3: 'Dikembalikan siswa' };

function levelOf(avg) {
  if (avg === null || avg === undefined) return 'belum';
  if (avg >= 80) return 'mahir';
  if (avg >= 60) return 'cukup';
  return 'perlu-bimbingan';
}

export function buildTeacherPayload(input, config = {}) {
  const works = (input.courseWork || []).map((w, idx) => ({
    idx, judul: w.title || `Tugas ${idx + 1}`, due: w.due ?? null,
    state: w.state || null, assigneeMode: w.assigneeMode || 'ALL_STUDENTS',
    maxPoints: w.maxPoints ?? null,
  }));
  const namaMap = config.namaMap || {};
  const absenMap = config.absenMap || {};

  const siswa = (input.students || []).map((s) => {
    const stBy = new Map((s.states || []).map((x) => [x.idx, x.state]));
    const grBy = new Map((s.gradeByIdx || []).map((x) => [x.idx, x.grade]));
    const late = new Set(s.lateIdx || []);
    const target = new Set(s.targetIdx || []);
    const tugas = works.map((w) => {
      const isTarget = target.has(w.idx);
      const state = stBy.has(w.idx) ? stBy.get(w.idx) : null;
      // Tidak mengumpulkan (belum/tidak ada submission) -> nilai otomatis 10.
      const nilai = grBy.has(w.idx) ? grBy.get(w.idx)
        : (isTarget && (state === null || state === 0) ? 10 : null);
      return {
        idx: w.idx, judul: w.judul, target: isTarget,
        state, stateLabel: isTarget ? STATE[state] ?? STATE[0] : 'Tidak ditugaskan',
        nilai, late: late.has(w.idx),
      };
    });
    const dinilai = tugas.filter((t) => t.nilai !== null && t.nilai !== undefined);
    const skor = dinilai.length ? Math.round(dinilai.reduce((a, t) => a + t.nilai, 0) / dinilai.length) : null;
    const targetTugas = tugas.filter((t) => t.target);
    const mengumpulkan = targetTugas.filter((t) => t.state !== null && t.state >= 1).length;
    const targetN = targetTugas.length;
    const menunggu = targetTugas.filter((t) => t.state === 1).length;
    const belum = targetTugas.filter((t) => t.state === null || t.state === 0).map((t) => t.judul);
    // Status berbasis submission (bukan nilai — nilai 10 otomatis bukan tuntas).
    const belumN = belum.length;
    const status = targetN > 0 && belumN === 0 && menunggu === 0 ? 'Tuntas'
      : menunggu > 0 ? 'Menunggu review'
      : mengumpulkan > 0 ? 'Sedang mengerjakan' : 'Belum mulai';
    return {
      id: s.id, nama: namaMap[s.id] || null, absen: absenMap[s.id] ?? null,
      skor, level: levelOf(skor), status,
      selesai: `${mengumpulkan}/${targetN}`, mengumpulkan, targetN, menunggu,
      belum, catatan: (config.catatanMap || {})[s.id] || null,
      completionRate: s.completionRate ?? null, tugas,
    };
  });

  siswa.sort((a, b) => (a.absen ?? 999) - (b.absen ?? 999) || String(a.nama || a.id).localeCompare(String(b.nama || b.id)));
  siswa.forEach((s, i) => { if (s.absen === null) s.absen = i + 1; if (!s.nama) s.nama = `Siswa ${s.absen}`; });

  const skorList = siswa.map((s) => s.skor).filter((v) => v !== null);
  return {
    schema: 'penilaian-guru/v1',
    kelas: { id: input.meta?.courseId ?? config.kelasId ?? null, nama: config.kelasNama || 'Kelas', slug: config.kelasSlug || 'kelas', guru: config.guruNama || null },
    generated: input.meta?.generated || new Date().toISOString(),
    tugas: works,
    siswa,
    ringkasan: {
      siswa: siswa.length, tugas: works.length,
      rataKelas: skorList.length ? Math.round(skorList.reduce((a, b) => a + b, 0) / skorList.length) : null,
      tuntas: siswa.filter((s) => s.status === 'Tuntas').length,
      menungguReview: siswa.reduce((a, s) => a + s.menunggu, 0),
      belumMengumpulkan: siswa.reduce((a, s) => a + s.tugas.filter((t) => t.target && (t.state === null || t.state === 0)).length, 0),
    },
    catatan: 'Data lokal guru — berisi nama. Jangan publikasikan; simpan namaMap di config.local.json (gitignored).',
  };
}

const isMain = process.argv[1] && process.argv[1] === new URL(import.meta.url).pathname;
if (isMain) {
  const [inPath, cfgPath, outPath] = process.argv.slice(2);
  if (!inPath || !outPath) { console.error('usage: node build-teacher-payload.mjs <payload.json> <config.json|-> <out.json>'); process.exit(2); }
  const input = JSON.parse(readFileSync(inPath, 'utf8'));
  const config = cfgPath && cfgPath !== '-' ? JSON.parse(readFileSync(cfgPath, 'utf8')) : {};
  const out = buildTeacherPayload(input, config);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log(`OK ${outPath} siswa=${out.siswa.length} tugas=${out.tugas.length} rata=${out.ringkasan.rataKelas}`);
}

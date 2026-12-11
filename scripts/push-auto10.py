#!/usr/bin/env python3
"""push-auto10.py — nilai 10 otomatis untuk submission yang TIDAK PERNAH dikumpulkan.

Sumber kebenaran: Google Classroom API (bukan payload lokal), jadi data selalu segar.

Dry-run (default): hanya menampilkan daftar yang AKAN dinilai + bloker skala poin.
Tulis: wajib --write dan --mode (draft|returned):
  draft    -> draftGrade=10, hanya guru yang lihat (siswa tidak tahu)
  returned -> assignedGrade=10 + state=RETURNED, langsung terlihat siswa

Penggunaan:
  python3 scripts/push-auto10.py --course-id 403591003383
  python3 scripts/push-auto10.py --course-id 403591003383 --write --mode draft
"""
import argparse
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "hax-class-assessment", "scripts"))
from gc_sync import load_token, refresh_access_token, gc_get  # noqa: E402
import httpx  # noqa: E402

API = "https://classroom.googleapis.com/v1"


def gc_patch(url: str, tok: dict, body: dict, params: dict | None = None):
    def do(t):
        return httpx.patch(
            url,
            headers={"Authorization": "Bearer " + t["access_token"],
                     "Content-Type": "application/json"},
            json=body, params=params, timeout=30,
        )
    r = do(tok)
    if r.status_code == 401 and tok.get("refresh_token"):
        refresh_access_token(tok)
        r = do(tok)
    return r


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--course-id", required=True)
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--mode", choices=["draft", "returned"], default="draft")
    args = ap.parse_args()

    tok = load_token()
    work = gc_get(f"{API}/courses/{args.course_id}/courseWork?pageSize=100", tok).json()
    items = work.get("courseWork", [])
    print(f"courseWork: {len(items)}")

    plan, skipped = [], []
    for w in items:
        if not w.get("maxPoints"):
            skipped.append((w["title"], "maxPoints kosong — skala poin belum di-set"))
            continue
        sub = gc_get(
            f"{API}/courses/{args.course_id}/courseWork/{w['id']}/studentSubmissions",
            tok, params={"states": ["CREATED", "NEW"]},
        ).json()
        for s in sub.get("studentSubmissions", []):
            plan.append((w["title"], s["userId"], s["id"]))

    print(f"\n== DRY-RUN (tidak menulis) ==" if not args.write else f"\n== TULIS mode={args.mode} ==")
    for t, uid, sid in plan:
        print(f"  [{t}] {uid} ({sid}) -> 10")
    for t, why in skipped:
        print(f"  [SKIP] {t}: {why}")
    print(f"\nakan dinilai: {len(plan)} | skip: {len(skipped)}")

    if not args.write:
        print("dry-run — tidak ada yang ditulis ke Classroom. Tambahkan --write --mode draft|returned untuk menulis.")
        return

    if not plan:
        print("tidak ada target untuk ditulis.")
        return

    ok, fail = 0, 0
    for t, uid, sid in plan:
        body = {"draftGrade": 10} if args.mode == "draft" else {"assignedGrade": 10, "state": "RETURNED"}
        mask = "draftGrade" if args.mode == "draft" else "assignedGrade,state"
        r = gc_patch(f"{API}/courses/{args.course_id}/courseWork/~/studentSubmissions/{sid}", tok, body,
                     params={"updateMask": mask})
        if r.status_code in (200, 201):
            ok += 1
            print(f"  OK  [{t}] {uid}")
        else:
            fail += 1
            print(f"  GAGAL [{t}] {uid}: {r.status_code} {r.text[:200]}")
    print(f"\nselesai: {ok} berhasil, {fail} gagal")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Ambil NAMA LENGKAP roster Google Classroom -> config.local.json (namaMap) untuk situs guru.

- Memakai token yang sama dengan gc_sync.py (/opt/data/mcp-tokens/classroom.json).
- ID anonim dihitung dengan secret HMAC yang sama, sehingga cocok dengan payload.json.
- Output mode 600 dan WAJIB gitignored (berisi nama asli).
- Tidak pernah mencetak token/secret.
"""
import argparse
import hashlib
import hmac
import json
import os
import re
import sys
import time

import httpx

GC_HOST = "classroom" + ".googleapis.com"
OAUTH_HOST = "oauth2" + ".googleapis.com"
GC_API = "https://" + GC_HOST + "/v1"
TOKEN_URL = "https://" + OAUTH_HOST + "/token"
TOKEN_PATH = "/opt/data/mcp-tokens/classroom.json"
CLIENT_PATH = "/opt/data/mcp-tokens/classroom.client.json"
HMAC_SECRET_PATH = "/opt/data/cache/scratch/.payload_hmac_secret"


def load_token() -> dict:
    with open(TOKEN_PATH) as f:
        return json.load(f)


def save_token(tok: dict) -> None:
    with open(TOKEN_PATH, "w") as f:
        json.dump(tok, f)
    os.chmod(TOKEN_PATH, 0o600)


def refresh_access_token(tok: dict) -> dict:
    with open(CLIENT_PATH) as f:
        client = json.load(f)
    r = httpx.post(TOKEN_URL, data={
        "client_id": client["client_id"],
        "client_secret": client["client_secret"],
        "refresh_token": tok["refresh_token"],
        "grant_type": "refresh_token",
    }, timeout=30)
    if r.status_code != 200:
        print("REFRESH GAGAL: HTTP", r.status_code, file=sys.stderr)
        sys.exit(2)
    new = r.json()
    tok["access_token"] = new["access_token"]
    tok["expires_in"] = new.get("expires_in")
    tok["expiry"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + new.get("expires_in", 3600)))
    save_token(tok)
    return tok


def gc_get(url: str, tok: dict, params: dict | None = None) -> httpx.Response:
    headers = {"Authorization": "Bearer " + tok["access_token"]}
    r = httpx.get(url, headers=headers, params=params, timeout=30)
    if r.status_code == 401 and tok.get("refresh_token"):
        tok = refresh_access_token(tok)
        headers = {"Authorization": "Bearer " + tok["access_token"]}
        r = httpx.get(url, headers=headers, params=params, timeout=30)
    return r


def hmac_secret() -> bytes:
    secret = os.environ.get("PAYLOAD_HMAC_SECRET")
    if secret:
        return secret.encode()
    if os.path.exists(HMAC_SECRET_PATH):
        with open(HMAC_SECRET_PATH) as f:
            return f.read().strip().encode()
    print("SECRET TIDAK ADA: " + HMAC_SECRET_PATH, file=sys.stderr)
    sys.exit(2)


def anon_id(secret: bytes, user_id: str) -> str:
    return "stu-" + hmac.new(secret, user_id.encode(), hashlib.sha256).hexdigest()[:12]


def paginate(url: str, tok: dict, params: dict, key: str) -> list:
    items, page_token = [], None
    while True:
        p = dict(params)
        if page_token:
            p["pageToken"] = page_token
        r = gc_get(url, tok, params=p)
        if r.status_code != 200:
            print("HTTP", r.status_code, r.text[:200], file=sys.stderr)
            sys.exit(3)
        data = r.json()
        items.extend(data.get(key, []))
        page_token = data.get("nextPageToken")
        if not page_token:
            return items


def mask(name: str) -> str:
    parts = name.split()
    if not parts:
        return "?"
    return parts[0] + (" " + parts[-1][0] + "***" if len(parts) > 1 else " ***")


def main() -> None:
    ap = argparse.ArgumentParser(description="Roster nama lengkap Classroom -> config.local.json")
    ap.add_argument("--course-id", required=True, help="ID kelas (digit)")
    ap.add_argument("--course-name", default=None, help="nama kelas (default: dari API)")
    ap.add_argument("--slug", default=None, help="slug kelas (default: dari nama)")
    ap.add_argument("--out", default="site/config.local.json", help="file output (mode 600)")
    ap.add_argument("--absen-order", choices=["name", "roster"], default="name",
                    help="urutan nomor absen: nama (default) atau urutan API")
    args = ap.parse_args()

    if not re.fullmatch(r"\d+", args.course_id):
        print("--course-id harus digit", file=sys.stderr)
        sys.exit(2)

    tok = load_token()
    secret = hmac_secret()
    base = GC_API + "/courses/" + args.course_id

    course_name = args.course_name
    if not course_name:
        r = gc_get(base, tok, params={"fields": "name"})
        course_name = r.json().get("name") if r.status_code == 200 else "Kelas"

    students = paginate(base + "/students", tok,
                        {"pageSize": 100, "fields": "students(userId,profile/name/fullName)"}, "students")
    teachers = paginate(base + "/teachers", tok,
                        {"pageSize": 100, "fields": "teachers(userId,profile/name/fullName)"}, "teachers")

    nama_map, rows = {}, []
    for s in students:
        uid = s.get("userId")
        full = (s.get("profile", {}).get("name", {}) or {}).get("fullName") or uid
        anon = anon_id(secret, uid)
        nama_map[anon] = full
        rows.append({"anon": anon, "nama": full})

    if args.absen_order == "name":
        rows.sort(key=lambda x: x["nama"].lower())
    absen_map = {r["anon"]: i + 1 for i, r in enumerate(rows)}

    guru = None
    if teachers:
        t = teachers[0]
        guru = (t.get("profile", {}).get("name", {}) or {}).get("fullName")

    slug = args.slug
    if not slug:
        slug = "kelas-" + re.sub(r"[^a-z0-9]+", "-", course_name.lower()).strip("-")

    out = {
        "kelasNama": course_name,
        "kelasSlug": slug,
        "guruNama": guru,
        "namaMap": nama_map,
        "absenMap": absen_map,
    }
    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    fd = os.open(args.out, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)

    print(f"OK {args.out} | kelas={course_name} | siswa={len(nama_map)} | guru={guru}")
    for r in rows[:3]:
        print(f"  absen {absen_map[r['anon']]:>2}  {mask(r['nama'])}  ({r['anon']})")


if __name__ == "__main__":
    main()

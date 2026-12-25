#!/usr/bin/env python3
"""Deploy PC Builder static site to Vercel project `pcbuilder`
(domain pcbuilder.zerostudio.tech) via the connector CLI.
Same pattern as bazardam-repo/tools/deploy.py. Run manually / by coordinator:
    python3 tools/deploy.py
Prereq: Vercel project `pcbuilder` exists and pcbuilder.zerostudio.tech is
attached to it (Vercel dashboard or connector), Cloudflare DNS CNAME added.
"""
import subprocess, json, hashlib, base64, pathlib, sys
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent
TEAM = "team_rPb0iCjhFDXaL2y7e7dxCznK"
PROJECT = "pcbuilder"
INCLUDE_DIRS = ["css", "js", "data", "assets"]
INCLUDE_FILES = ["index.html", "manifest.webmanifest", "sw.js", "robots.txt",
                 "sitemap.xml", "vercel.json", "README.md"]

def call(name, args):
    r = subprocess.run(["/opt/hatch/bin/vercel", "call-tool", "--name", name,
                        "--arguments-json", json.dumps(args)],
                       capture_output=True, text=True)
    if r.returncode != 0:
        print("FAIL", name, r.stdout[:500], r.stderr[:300]); sys.exit(1)
    return json.loads(r.stdout)

files = [ROOT / f for f in INCLUDE_FILES if (ROOT / f).exists()]
for d in INCLUDE_DIRS:
    files += sorted(p for p in (ROOT / d).rglob("*") if p.is_file() and p.name != "components.json")

seen = {}
def upload(p):
    data = p.read_bytes(); sha = hashlib.sha1(data).hexdigest()
    if sha not in seen:
        seen[sha] = True
        call("upload_file", {"teamId": TEAM, "xVercelDigest": sha,
                             "contentLength": len(data),
                             "requestBody": base64.b64encode(data).decode()})
    return {"file": str(p.relative_to(ROOT)), "sha": sha, "size": len(data)}

with ThreadPoolExecutor(max_workers=4) as ex:
    refs = list(ex.map(upload, files))
print(f"uploaded {len(refs)} files")
out = call("create_deployment", {"teamId": TEAM, "forceNew": "1", "requestBody": {
    "name": PROJECT, "project": PROJECT, "target": "production", "files": refs,
    "projectSettings": {"framework": None}}})
print(json.dumps(out)[:2000])

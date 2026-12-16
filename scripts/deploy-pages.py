import base64, json, mimetypes, os, subprocess, sys, urllib.request
from blake3 import blake3

ROOT = os.path.expanduser("~/workspace/frc-7526-merged/dist")
PROJECT = "frc-learning"

files = {}
for dirpath, _, names in os.walk(ROOT):
    for n in names:
        full = os.path.join(dirpath, n)
        rel = "/" + os.path.relpath(full, ROOT)
        data = open(full, "rb").read()
        ext = n.rsplit(".",1)[-1]
        h = blake3(base64.b64encode(data) + ext.encode()).hexdigest()[:32]
        files[rel] = {"hash": h, "data": data, "ext": ext}
manifest = {rel: v["hash"] for rel, v in files.items() if rel not in ("/_headers","/_redirects","/_routes.json")}
print(f"{len(files)} files")

def cf_execute(code):
    r = subprocess.run(["/opt/hatch/bin/cloudflare", "execute", "--arguments-json",
                        json.dumps({"code": code})], capture_output=True, text=True)
    if r.returncode != 0:
        print(r.stdout[-2000:], r.stderr[-2000:]); sys.exit(1)
    return r.stdout

out = cf_execute(f"""async () => {{
const r = await cloudflare.request({{method:"GET", path:`/accounts/${{accountId}}/pages/projects/{PROJECT}/upload-token`}});
return r.result.jwt;
}}""")
# extract jwt (long token) from output
import re
m = re.search(r'eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+', out)
if not m:
    print("no jwt in output:", out[:500]); sys.exit(1)
jwt = m.group(0)
print("got upload token")

def api(path, payload):
    req = urllib.request.Request("https://api.cloudflare.com/client/v4/pages/assets/" + path,
        data=json.dumps(payload).encode(),
        headers={"Authorization": f"Bearer {jwt}", "Content-Type": "application/json"})
    with urllib.request.urlopen(req) as resp:
        return json.load(resp)

hashes = list(manifest.values())
missing = api("check-missing", {"hashes": hashes})["result"]
print(f"missing: {len(missing)}")
by_hash = {v["hash"]: (rel, v) for rel, v in files.items()}
batch = []
for h in missing:
    rel, v = by_hash[h]
    ct = mimetypes.guess_type(rel)[0] or "application/octet-stream"
    if rel.endswith(".js"): ct = "application/javascript"
    if rel.endswith(".webmanifest"): ct = "application/manifest+json"
    if rel in ("/_headers", "/_redirects"): ct = "text/plain"
    batch.append({"key": h, "value": base64.b64encode(v["data"]).decode(),
                  "metadata": {"contentType": ct}, "base64": True})
for i in range(0, len(batch), 20):
    api("upload", batch[i:i+20])
    print(f"uploaded {min(i+20,len(batch))}/{len(batch)}")
api("upsert-hashes", {"hashes": hashes})
missing2 = api("check-missing", {"hashes": hashes})["result"]
print("missing after upload:", missing2)
if missing2: sys.exit(1)

code = f"""async () => {{
const fd = new FormData();
fd.append("manifest", {json.dumps(json.dumps(manifest))});
fd.append("_headers", new Blob([{json.dumps(open(ROOT+"/_headers").read())}], {{type:"text/plain"}}), "_headers");
fd.append("_redirects", new Blob([{json.dumps(open(ROOT+"/_redirects").read())}], {{type:"text/plain"}}), "_redirects");
fd.append("branch", "main");
fd.append("commit_message", "全面優化：教學/官網/內部系統/全站體驗");
const r = await cloudflare.request({{method:"POST", path:`/accounts/${{accountId}}/pages/projects/{PROJECT}/deployments`, body: fd}});
return {{id: r.result.id, url: r.result.url, stage: r.result.latest_stage}};
}}"""
print(cf_execute(code)[-1500:])

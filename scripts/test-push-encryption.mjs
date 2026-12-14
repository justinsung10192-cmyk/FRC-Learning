// Web Push 加密測試：RFC 8291 附錄 A 官方測試向量解密，
// 加上經 Worker /api/push/send 發送路徑的 round-trip（模擬瀏覽器端解密）。
// 用法：node scripts/test-push-encryption.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import worker from "../worker/src/index.js";
import { applyAuthMigration, seedSession } from "./auth-test-helper.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`  ✓ ${name}` + (detail ? ` — ${detail}` : "")); }
  else { failed++; console.log(`  ✗ ${name}` + (detail ? ` — ${detail}` : "")); }
}

const b64uEncode = (bytes) => Buffer.from(bytes).toString("base64url");
const b64uDecode = (str) => new Uint8Array(Buffer.from(str, "base64url"));
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

async function hkdf(ikm, salt, info, len) {
  const base = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info }, base, len * 8
  ));
}

// 模擬瀏覽器（user agent）端解密：RFC 8291 §3.4 + RFC 8188。
async function decryptPush(uaPrivateKey, uaPublic, authSecret, body) {
  const salt = body.slice(0, 16);
  const rs = new DataView(body.buffer, body.byteOffset).getUint32(16, false);
  const idlen = body[20];
  const asPublic = body.slice(21, 21 + idlen);
  const ciphertext = body.slice(21 + idlen);
  if (rs !== 4096) throw new Error(`rs=${rs}`);
  const asKey = await crypto.subtle.importKey(
    "raw", asPublic, { name: "ECDH", namedCurve: "P-256" }, false, []
  );
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits(
    { name: "ECDH", public: asKey }, uaPrivateKey, 256
  ));
  const keyInfo = concat(new TextEncoder().encode("WebPush: info\0"), uaPublic, asPublic);
  const ikm = await hkdf(ecdhSecret, authSecret, keyInfo, 32);
  const cek = await hkdf(ikm, salt, new TextEncoder().encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(ikm, salt, new TextEncoder().encode("Content-Encoding: nonce\0"), 12);
  const aesKey = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["decrypt"]);
  const record = new Uint8Array(await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: nonce, tagLength: 128 }, aesKey, ciphertext
  ));
  // 去掉尾端填充：最後一個非零 byte 必須是 0x02 分隔標記。
  let end = record.length;
  while (end > 0 && record[end - 1] === 0x00) end--;
  if (record[end - 1] !== 0x02) throw new Error("missing 0x02 delimiter");
  return record.slice(0, end - 1);
}

async function importUaPrivate(privateScalarB64u, publicB64u) {
  const pub = b64uDecode(publicB64u);
  return crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC", crv: "P-256",
      x: b64uEncode(pub.slice(1, 33)),
      y: b64uEncode(pub.slice(33, 65)),
      d: privateScalarB64u
    },
    { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]
  );
}

console.log("\n== RFC 8291 附錄 A 測試向量 ==");
{
  // RFC 8291 §5 / 附錄 A 的完整範例（明文、瀏覽器金鑰、auth secret、加密後 body）。
  const uaPublic = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
  const uaPrivate = "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94";
  const authSecret = "BTBZMqHH6r4Tts7J_aSIgg";
  const expectedBody =
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIg" +
    "Dll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVB" +
    "St2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN";
  const body = b64uDecode(expectedBody);
  check("RFC 向量 body 長度 144 bytes（86 header + 41 明文 + 1 分隔 + 16 tag）", body.length === 144, `len=${body.length}`);
  const uaKey = await importUaPrivate(uaPrivate, uaPublic);
  const plain = await decryptPush(uaKey, b64uDecode(uaPublic), b64uDecode(authSecret), body);
  check(
    "RFC 向量解密還原明文",
    new TextDecoder().decode(plain) === "When I grow up, I want to be a watermelon",
    new TextDecoder().decode(plain)
  );
}

console.log("\n== Worker /api/push/send round-trip ==");
{
  // 模擬 D1（同 test-worker-local.mjs 的作法）。
  const migration = readFileSync(join(root, "migrations/0001_init.sql"), "utf8")
    + "\n" + readFileSync(join(root, "migrations/0002_team.sql"), "utf8");
  const db = new DatabaseSync(":memory:");
  db.exec(migration);
applyAuthMigration(db, root);

  // 測試用 VAPID 金鑰（僅本機測試產生，不外流）。
  const vapid = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]
  );
  const vapidPublic = b64uEncode(new Uint8Array(await crypto.subtle.exportKey("raw", vapid.publicKey)));
  const vapidPrivate = b64uEncode(new Uint8Array(await crypto.subtle.exportKey("pkcs8", vapid.privateKey)));

  const env = {
    VAPID_PUBLIC_KEY: vapidPublic,
    VAPID_PRIVATE_KEY: vapidPrivate,
    VAPID_SUBJECT: "mailto:test@example.com",
    DB: {
      prepare(sql) {
        const stmt = db.prepare(sql);
        const bound = (...params) => ({
          run() { const info = stmt.run(...params); return { success: true, meta: { changes: info.changes } }; },
          all() { return { results: stmt.all(...params) }; },
          first() { const row = stmt.get(...params); return row === undefined ? null : row; }
        });
        return {
          bind: (...params) => bound(...params),
          run: () => bound().run(),
          all: () => bound().all(),
          first: () => bound().first()
        };
      }
    }
  };

  // 管理者帳號 + 一筆瀏覽器訂閱（ECDH 金鑰對 + auth secret）。
  db.prepare("INSERT INTO profiles (id, name, email, role, created_at) VALUES (?, ?, ?, 'admin', ?)")
    .run("admin1", "測試管理者", "admin@test.local", new Date().toISOString());
seedSession(db, "admin1");
  const uaKeys = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]
  );
  const uaPublic = new Uint8Array(await crypto.subtle.exportKey("raw", uaKeys.publicKey));
  const authSecret = crypto.getRandomValues(new Uint8Array(16));
  db.prepare("INSERT INTO push_subscriptions (profile_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)")
    .run("admin1", "https://push.example.net/push/abc123", b64uEncode(uaPublic), b64uEncode(authSecret), new Date().toISOString());

  // 攔截 Worker 對推播服務的 fetch，保存請求後回 201。
  const captured = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    captured.push({ url: String(url), init });
    return new Response(null, { status: 201 });
  };
  let res;
  try {
    const req = new Request("https://test.local/api/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer test-token-admin1" },
      body: JSON.stringify({ title: "集會通知", body: "今晚七點線上集會", url: "/meetings" })
    });
    res = await worker.fetch(req, env);
  } finally {
    globalThis.fetch = realFetch;
  }
  const data = await res.json();
  check("send 回 sent=1, failed=0", res.status === 200 && data.sent === 1 && data.failed === 0, JSON.stringify(data));
  check("有送出 1 筆推播請求", captured.length === 1);

  const { init } = captured[0];
  check("Content-Encoding 為 aes128gcm", init.headers["Content-Encoding"] === "aes128gcm");
  check("Content-Type 為 application/octet-stream", init.headers["Content-Type"] === "application/octet-stream");
  check("TTL 保留 86400", init.headers.TTL === "86400");
  check(
    "Authorization 為 VAPID 格式且帶公鑰",
    /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/.test(init.headers.Authorization)
      && init.headers.Authorization.endsWith(vapidPublic)
  );

  const bodyBytes = new Uint8Array(init.body);
  const plain = await decryptPush(uaKeys.privateKey, uaPublic, authSecret, bodyBytes);
  const payload = JSON.parse(new TextDecoder().decode(plain));
  check(
    "瀏覽器端解密還原通知內容",
    payload.title === "集會通知" && payload.body === "今晚七點線上集會" && payload.url === "/meetings",
    JSON.stringify(payload)
  );
  check(
    "密文不含明文標題",
    !new TextDecoder("utf-8", { fatal: false }).decode(bodyBytes).includes("集會通知")
  );

  // 失效訂閱（410）應被清除。
  globalThis.fetch = async () => new Response(null, { status: 410 });
  try {
    const req = new Request("https://test.local/api/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer test-token-admin1" },
      body: JSON.stringify({ title: "再測試" })
    });
    const res2 = await worker.fetch(req, env);
    const data2 = await res2.json();
    const remaining = db.prepare("SELECT COUNT(*) AS n FROM push_subscriptions").get().n;
    check("410 失效訂閱計入 failed 且被清除", data2.failed === 1 && remaining === 0, JSON.stringify(data2));
  } finally {
    globalThis.fetch = realFetch;
  }
}

console.log(`\n推播加密測試：${passed}/${passed + failed} 通過`);
if (failed > 0) process.exit(1);

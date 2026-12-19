// 本機單元測試：node --test test/（純邏輯；真語音接收需 Discord 環境，無法在此測）
const { test } = require("node:test");
const assert = require("node:assert/strict");
const m = require("../meeting");

test("meeting id 格式與驗證", () => {
  const id = m.makeMeetingId(new Date("2026-12-19T13:30:45Z"), "A1B2C3D4");
  assert.equal(id, "mtg_20261219T133045_a1b2c3d4");
  assert.ok(m.isValidMeetingId(id));
  assert.ok(!m.isValidMeetingId("mtg_../etc/passwd"));
  assert.ok(!m.isValidMeetingId(""));
  assert.ok(!m.isValidMeetingId(null));
});

test("知情同意公告含開始者/停止方式/保存期限/退出方式", () => {
  const text = m.consentText({
    starterName: "幹部甲", channelName: "會議室", meetingId: "mtg_20261219T133045_a1b2c3d4",
    retentionDays: 30, title: "週會",
  });
  for (const s of ["幹部甲", "會議室", "mtg_20261219T133045_a1b2c3d4", "30 天", "/meeting stop", "離開語音頻道", "AI 轉錄"]) {
    assert.ok(text.includes(s), `公告缺少：${s}`);
  }
});

test("分段規劃：25 分鐘切 10/10/5，0 秒無段", () => {
  assert.deepEqual(m.planSegments(1500, 10), [
    { index: 0, startSec: 0, durationSec: 600 },
    { index: 1, startSec: 600, durationSec: 600 },
    { index: 2, startSec: 1200, durationSec: 300 },
  ]);
  assert.deepEqual(m.planSegments(0, 10), []);
  assert.deepEqual(m.planSegments(60, 10), [{ index: 0, startSec: 0, durationSec: 60 }]);
});

test("混音參數以 adelay 對齊發言偏移", () => {
  const args = m.mixArgs(
    [{ path: "a.pcm", offsetMs: 0 }, { path: "b.pcm", offsetMs: 65000 }],
    "out.mp3",
  );
  const filter = args[args.indexOf("-filter_complex") + 1];
  assert.ok(filter.includes("adelay=65000|65000"));
  assert.ok(filter.includes("amix=inputs=2"));
  const single = m.mixArgs([{ path: "a.pcm", offsetMs: 5000 }], "out.mp3");
  assert.ok(single[single.indexOf("-filter_complex") + 1].includes("adelay=5000|5000"));
});

test("切段參數：16kHz mono mp3", () => {
  const args = m.segmentArgs("full.mp3", "seg.mp3", 600, 600);
  assert.ok(args.includes("16000") && args.includes("libmp3lame"));
  assert.equal(args[args.indexOf("-ss") + 1], "600");
});

test("指令驗證：delete 需合法 meeting id", () => {
  assert.ok(m.validateMeetingAction("start").ok);
  assert.ok(!m.validateMeetingAction("bogus").ok);
  assert.ok(!m.validateMeetingAction("delete", { meetingId: "../../x" }).ok);
  assert.ok(m.validateMeetingAction("delete", { meetingId: "mtg_20261219T133045_a1b2c3d4" }).ok);
});

test("回報 payload：completed 含 fileRef/分段/參與者/到期日", () => {
  const p = m.buildReportPayload("completed", {
    meetingId: "mtg_20261219T133045_a1b2c3d4",
    title: "週會",
    guildId: "g1", voiceChannelId: "v1", voiceChannelName: "會議室", textChannelId: "t1",
    startedBy: { id: "u1", name: "幹部甲" },
    startedAt: "2026-12-19T13:30:45.000Z", endedAt: "2026-12-19T13:55:45.000Z",
    durationSec: 1500, retentionDays: 30,
    participants: [{ id: 123, name: "甲" }],
    fileRef: "srv:abc12345",
    segments: [{ index: 0, startSec: 0, durationSec: 600, fileRef: "srv:seg00001" }],
  });
  assert.equal(p.event, "completed");
  assert.equal(p.fileRef, "srv:abc12345");
  assert.equal(p.fileName, "mtg_20261219T133045_a1b2c3d4.mp3");
  assert.equal(p.segments[0].fileName, "mtg_20261219T133045_a1b2c3d4-seg001.mp3");
  assert.equal(p.participants[0].id, "123");
  assert.equal(p.expiresAt, "2027-01-18T13:30:45.000Z");
  assert.equal(p.durationSec, 1500);
});

test("檔名含 meeting id；標題清洗控制字元", () => {
  assert.equal(m.segmentFileName("mtg_x", 9), "mtg_x-seg010.mp3");
  assert.equal(m.sanitizeTitle("a\nb"), "a b");
  assert.equal(m.sanitizeTitle(""), "Discord 會議錄音");
});

// 會議錄音儲存測試：node tests/test-meetings.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MeetingStore, isValidMeetingId, parseSrvRef } from '../app/lib/meetings.mjs';
import { normalizeConfig } from '../app/lib/util.mjs';

const storageDir = mkdtempSync(join(tmpdir(), 'frc-meetings-'));
const cfg = normalizeConfig({ secret: 'x'.repeat(32), storageDir, meeting: { retentionDays: 30 } });
assert.equal(cfg.meeting.segmentMinutes, 10);
assert.equal(normalizeConfig({ meeting: { retentionDays: 99999 } }).meeting.retentionDays, 3650);

const store = new MeetingStore(cfg, null);
const id = 'mtg_20261219T133045_a1b2c3d4';
assert.ok(isValidMeetingId(id));
assert.ok(!isValidMeetingId('../../etc'));
assert.equal(parseSrvRef('srv:abc12345'), 'abc12345');
assert.equal(parseSrvRef('srv:../evil'), null);
assert.equal(parseSrvRef('https://x'), null);

// 假音檔（完整 + 2 分段）落在 files/<fileId>/data
for (const fid of ['fullfile1', 'segfile01', 'segfile02']) {
  mkdirSync(join(storageDir, 'files', fid), { recursive: true });
  writeFileSync(join(storageDir, 'files', fid, 'data'), 'mp3');
}

const reg = await store.register({
  meetingId: id, title: '週會', startedAt: '2026-12-19T13:30:45.000Z',
  endedAt: '2026-12-19T13:55:45.000Z', durationSec: 1500, retentionDays: 30,
  participants: [{ id: 'u1', name: '甲' }],
  fileRef: 'srv:fullfile1',
  segments: [
    { index: 0, startSec: 0, durationSec: 600, fileRef: 'srv:segfile01' },
    { index: 1, startSec: 600, durationSec: 600, fileRef: 'srv:segfile02' },
    { index: 2, startSec: 1200, durationSec: 300, fileRef: 'srv:../evil' },
  ],
});
assert.equal(reg.expiresAt, '2027-01-18T13:30:45.000Z');
const meta = await store.readMeta(id);
assert.equal(meta.segments[2].fileRef, null); // 不合法 ref 被清掉
assert.deepEqual(await store.list(), [id]);

// 未到期 sweep 不刪；到期後連音檔一起刪
assert.deepEqual((await store.sweep(new Date('2027-01-01T00:00:00Z'))).deleted, []);
assert.ok(existsSync(join(storageDir, 'files', 'fullfile1', 'data')));
const swept = await store.sweep(new Date('2027-01-19T00:00:00Z'));
assert.deepEqual(swept.deleted, [id]);
assert.ok(!existsSync(join(storageDir, 'meetings', id)));
assert.ok(!existsSync(join(storageDir, 'files', 'fullfile1')));
assert.ok(!existsSync(join(storageDir, 'files', 'segfile01')));

// 手動刪除（meta 未登記、只給 fileRefs）與路徑穿越防護
mkdirSync(join(storageDir, 'files', 'orphan001'), { recursive: true });
const del = await store.deleteMeeting('mtg_20261220T100000_deadbeef', { fileRefs: ['srv:orphan001', 'srv:../evil'] });
assert.equal(del.existed, false);
assert.deepEqual(del.deletedFiles, ['srv:orphan001']);
await assert.rejects(() => store.deleteMeeting('../../etc'), /格式不正確/);

console.log('test-meetings: all passed');

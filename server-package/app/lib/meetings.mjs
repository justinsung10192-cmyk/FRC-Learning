// 會議錄音（Meeting AI）校內儲存：storageDir/meetings/<meetingId>/meta.json
// 音檔本體走既有檔案服務（storageDir/files/<fileId>/data，Worker 以 srv:<fileId> 引用），
// 本模組只管會議中繼資料、保存期限掃除與刪除（連同音檔/分段檔一併刪）。
// 觸發方式：Worker 經 poll 派 job（meeting-register / meeting-delete / meeting-sweep），
// 以及伺服器啟動與定期 sweep。meetingId / fileId 皆嚴格驗證，杜絕路徑穿越。
import { mkdir, readdir, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { FILE_ID_RE } from './util.mjs';

// 與 discord-bot/meeting.js 的 makeMeetingId 同格式
export const MEETING_ID_RE = /^mtg_\d{8}T\d{6}_[0-9a-f]{8}$/;
export const isValidMeetingId = (id) => typeof id === 'string' && MEETING_ID_RE.test(id);

// "srv:<fileId>" -> fileId（不合法回 null）
export function parseSrvRef(ref) {
  if (typeof ref !== 'string' || !ref.startsWith('srv:')) return null;
  const id = ref.slice(4);
  return FILE_ID_RE.test(id) ? id : null;
}

export function meetingExpiresAt(startedAtIso, retentionDays) {
  const start = new Date(startedAtIso).getTime();
  if (!Number.isFinite(start)) return null;
  return new Date(start + retentionDays * 24 * 60 * 60 * 1000).toISOString();
}

export class MeetingStore {
  constructor(cfg, logger) {
    this.cfg = cfg;
    this.logger = logger;
    this.baseDir = join(cfg.storageDir, 'meetings');
    this.retentionDays = cfg.meeting?.retentionDays ?? 30;
  }

  dirFor(meetingId) {
    if (!isValidMeetingId(meetingId)) throw new Error(`meetingId 格式不正確：${meetingId}`);
    return join(this.baseDir, meetingId);
  }

  // 登記一場會議（Worker 在 bot 回報 completed 後派工）。冪等：重送覆寫 meta。
  async register(meta) {
    const dir = this.dirFor(meta?.meetingId);
    await mkdir(dir, { recursive: true });
    const retentionDays = Number(meta.retentionDays) > 0 ? Math.round(Number(meta.retentionDays)) : this.retentionDays;
    const record = {
      meetingId: meta.meetingId,
      title: String(meta.title || '').slice(0, 200),
      startedAt: meta.startedAt || null,
      endedAt: meta.endedAt || null,
      durationSec: Math.max(0, Math.round(Number(meta.durationSec) || 0)),
      participants: Array.isArray(meta.participants)
        ? meta.participants.slice(0, 200).map((p) => ({ id: String(p.id), name: String(p.name || '').slice(0, 100) }))
        : [],
      fileRef: parseSrvRef(meta.fileRef) ? meta.fileRef : null,
      segments: Array.isArray(meta.segments)
        ? meta.segments.map((s) => ({
          index: s.index, startSec: s.startSec, durationSec: s.durationSec,
          fileRef: parseSrvRef(s.fileRef) ? s.fileRef : null,
        }))
        : [],
      retentionDays,
      expiresAt: meta.expiresAt || meetingExpiresAt(meta.startedAt, retentionDays),
      registeredAt: new Date().toISOString(),
    };
    const tmp = join(dir, 'meta.json.tmp');
    await writeFile(tmp, JSON.stringify(record, null, 2), 'utf8');
    await rename(tmp, join(dir, 'meta.json'));
    this.logger?.info(`會議登記 ${record.meetingId}（${record.durationSec}s，${record.segments.length} 段，到期 ${record.expiresAt}）`);
    return { meetingId: record.meetingId, expiresAt: record.expiresAt, segments: record.segments.length };
  }

  async readMeta(meetingId) {
    try {
      return JSON.parse(await readFile(join(this.dirFor(meetingId), 'meta.json'), 'utf8'));
    } catch {
      return null;
    }
  }

  async list() {
    try {
      const names = await readdir(this.baseDir);
      return names.filter(isValidMeetingId);
    } catch {
      return [];
    }
  }

  // 刪除一場會議：meetings/<id>/ 整個目錄 + meta 與 payload 引用的 files/<fileId>/（完整錄音與分段）。
  // payload.fileRefs 可補 meta 尚未登記就要求刪除的情況。回實際刪除清單，不假裝。
  async deleteMeeting(meetingId, { fileRefs = [] } = {}) {
    const dir = this.dirFor(meetingId);
    const meta = await this.readMeta(meetingId);
    const refs = new Set(fileRefs);
    if (meta?.fileRef) refs.add(meta.fileRef);
    for (const s of meta?.segments || []) if (s.fileRef) refs.add(s.fileRef);
    const deletedFiles = [];
    for (const ref of refs) {
      const fileId = parseSrvRef(ref);
      if (!fileId) continue;
      await rm(join(this.cfg.storageDir, 'files', fileId), { recursive: true, force: true });
      deletedFiles.push(ref);
    }
    const existed = meta !== null;
    await rm(dir, { recursive: true, force: true });
    this.logger?.info(`會議刪除 ${meetingId}（meta 存在=${existed}，刪音檔 ${deletedFiles.length} 個）`);
    return { meetingId, existed, deletedFiles };
  }

  // 保存期限掃除：expiresAt 已過（或無 expiresAt 但 startedAt 超過 retentionDays）者刪除。
  async sweep(now = new Date()) {
    const deleted = [];
    for (const meetingId of await this.list()) {
      const meta = await this.readMeta(meetingId);
      if (!meta) continue; // 無 meta 的目錄不亂刪，留人工確認
      const expiry = meta.expiresAt || meetingExpiresAt(meta.startedAt, meta.retentionDays || this.retentionDays);
      if (expiry && new Date(expiry).getTime() <= now.getTime()) {
        await this.deleteMeeting(meetingId);
        deleted.push(meetingId);
      }
    }
    if (deleted.length) this.logger?.info(`會議保存期限掃除：刪除 ${deleted.length} 場（${deleted.join(', ')}）`);
    return { deleted, remaining: (await this.list()).length };
  }
}

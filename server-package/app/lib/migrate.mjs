// migrate-drive job：從 Google Drive 串流下載到本機檔案儲存
// 預設來源 https://drive.google.com/uc?export=download&id=<driveFileId>
// 測試可由 config.driveDownloadBaseUrl 或環境變數 FRC_DRIVE_BASE_URL 覆寫 base URL
import { mkdir, rm, writeFile, rename, stat } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { FILE_ID_RE } from './util.mjs';
import { isDangerousFile, storageUsedBytes } from './files.mjs';

const DRIVE_ID_RE = /^[A-Za-z0-9_-]{5,128}$/;

export async function migrateDrive(cfg, payload, logger) {
  const driveFileId = payload?.driveFileId;
  const newFileId = payload?.newFileId;
  const name = String(payload?.name || newFileId || 'file');
  const type = String(payload?.type || 'application/octet-stream');
  if (typeof driveFileId !== 'string' || !DRIVE_ID_RE.test(driveFileId)) throw new Error('driveFileId 格式錯誤');
  if (typeof newFileId !== 'string' || !FILE_ID_RE.test(newFileId)) throw new Error('newFileId 格式錯誤');
  if (isDangerousFile(name, type)) throw new Error('此檔案類型不允許遷移（危險類型）');

  const base = (process.env.FRC_DRIVE_BASE_URL || cfg.driveDownloadBaseUrl || 'https://drive.google.com').replace(/\/+$/, '');
  const url = `${base}/uc?export=download&id=${encodeURIComponent(driveFileId)}`;

  const dir = join(cfg.storageDir, 'files', newFileId);
  const dataPath = join(dir, 'data');
  const tmpPath = join(dir, 'data.tmp');

  // 已完整存在則冪等回傳
  try {
    const meta = JSON.parse(await (await import('node:fs/promises')).readFile(join(dir, 'meta.json'), 'utf8'));
    if (meta?.complete) {
      const size = (await stat(dataPath)).size;
      return { fileId: newFileId, size };
    }
  } catch { /* 不存在，繼續下載 */ }

  const usedBefore = await storageUsedBytes(cfg.storageDir);
  let existingSize = 0;
  try { existingSize = (await stat(dataPath)).size; } catch { /* 無 */ }

  const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(10 * 60 * 1000) });
  if (!res.ok || !res.body) throw new Error(`Drive 下載失敗（HTTP ${res.status}）`);
  const contentLength = Number(res.headers.get('content-length')) || 0;
  if (contentLength > 0 && usedBefore - existingSize + contentLength > cfg.quotaBytes) {
    try { await res.body.cancel(); } catch { /* 忽略 */ }
    throw new Error('儲存空間配額不足，無法遷移此檔案');
  }
  // Drive 對大檔/未公開檔會回 HTML 確認頁而非檔案內容
  const ctype = (res.headers.get('content-type') || '').toLowerCase();
  if (ctype.includes('text/html') && !/\.html?$/i.test(name)) {
    try { await res.body.cancel(); } catch { /* 忽略 */ }
    throw new Error('Drive 回傳網頁而非檔案（檔案可能未公開分享或需要登入確認）');
  }

  await mkdir(dir, { recursive: true });
  let written = 0;
  const counter = async function* (source) {
    for await (const chunk of source) {
      written += chunk.length;
      if (usedBefore - existingSize + written > cfg.quotaBytes) {
        throw new Error('儲存空間配額不足，無法遷移此檔案');
      }
      yield chunk;
    }
  };
  try {
    await pipeline(Readable.fromWeb(res.body), counter, createWriteStream(tmpPath));
    await rename(tmpPath, dataPath);
  } catch (e) {
    await rm(tmpPath, { force: true }).catch(() => {});
    throw e;
  }
  const meta = {
    fileId: newFileId, name, size: written, type,
    complete: true, completedAt: new Date().toISOString(), migratedFrom: 'google-drive',
  };
  await writeFile(join(dir, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8');
  logger?.info(`migrate-drive 完成 fileId=${newFileId} size=${written}`);
  return { fileId: newFileId, size: written };
}

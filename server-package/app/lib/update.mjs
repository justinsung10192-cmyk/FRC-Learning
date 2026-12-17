// 自動更新檢查（選填，config updateCheckUrl 預設空 = 關閉）：
// 只提示有新版，不自動下載/執行更新（避免供應鏈風險）；更新仍由人下載新版 zip 跑 update.ps1 一鍵完成。
// 來源回應格式：JSON {version, url?, notes?} 或純文字版本號（如 "1.1.0"）。

export function compareVersions(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '').replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}

export function parseUpdateResponse(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  try {
    const json = JSON.parse(t);
    if (json && typeof json.version === 'string') {
      return {
        version: json.version.replace(/^v/i, ''),
        url: typeof json.url === 'string' ? json.url : '',
        notes: typeof json.notes === 'string' ? json.notes : '',
      };
    }
  } catch { /* 非 JSON，試純文字版本號 */ }
  const m = t.match(/^v?(\d+\.\d+\.\d+)$/);
  if (m) return { version: m[1], url: '', notes: '' };
  return null;
}

// 回傳 {checkedAt, latest, updateAvailable} 或 null（未設定/檢查失敗，失敗原因記 log）
export async function checkForUpdate(cfg, currentVersion, { fetchImpl = fetch, logger } = {}) {
  const url = String(cfg.updateCheckUrl || '').trim();
  if (!url) return null;
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(15000) });
    if (res.status < 200 || res.status >= 300) {
      logger?.warn(`更新檢查失敗 HTTP ${res.status}`);
      return null;
    }
    const latest = parseUpdateResponse(await res.text());
    if (!latest) {
      logger?.warn('更新檢查回應格式無法解析（需 JSON {version} 或純文字版本號）');
      return null;
    }
    return {
      checkedAt: new Date().toISOString(),
      latest,
      updateAvailable: compareVersions(latest.version, currentVersion) > 0,
    };
  } catch (e) {
    logger?.warn(`更新檢查失敗：${e.message}`);
    return null;
  }
}

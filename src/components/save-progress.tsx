// 「儲存進度」列（2026-12-16）：按鈕＋上次儲存時間＋未儲存提示。
// dirty 以 snapshot 字串與 baseline 比對；baseline 由父層在載入已存進度後
// 設定（null＝尚未載入完，不判定 dirty）。有未儲存變更時離開頁面會提醒。
import { useEffect, useRef, useState } from "react";
import { formatSavedAt, saveLessonDraft } from "@/lib/lesson-draft";

export function SaveProgressBar({
  track,
  lessonId,
  profileId,
  snapshot,
  baseline,
  initialSavedAt,
  label = "儲存進度",
  restoredNote,
}: {
  track: string;
  lessonId: string;
  profileId: string | null;
  /** 目前未完成進度（可 JSON 序列化）；伺服器以淺層合併存入，不覆寫其他區塊。 */
  snapshot: Record<string, unknown>;
  /** 已儲存/已載入狀態的 snapshot 字串；null 表示還在載入。 */
  baseline: string | null;
  initialSavedAt?: string | null;
  label?: string;
  restoredNote?: string;
}) {
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(initialSavedAt ?? null);
  const [savedSnapshot, setSavedSnapshot] = useState<string | null>(null);
  const [error, setError] = useState("");
  const snapshotStr = JSON.stringify(snapshot);
  const effectiveBaseline = savedSnapshot ?? baseline;
  const dirty = effectiveBaseline != null && snapshotStr !== effectiveBaseline;
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;

  useEffect(() => {
    if (initialSavedAt) setSavedAt(initialSavedAt);
  }, [initialSavedAt]);

  // 換課時清掉上一課的儲存狀態，避免 dirty 判定串課。
  useEffect(() => {
    setSavedSnapshot(null);
    setSavedAt(null);
    setError("");
  }, [track, lessonId]);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  const save = async () => {
    if (!profileId || saving) return;
    setSaving(true);
    setError("");
    try {
      const draft = await saveLessonDraft(track, lessonId, snapshot);
      setSavedAt(draft.updatedAt);
      setSavedSnapshot(snapshotStr);
    } catch (err) {
      setError(
        "儲存失敗：" + (err instanceof Error ? err.message : "未知錯誤") + "，請檢查網路後再按一次儲存進度。",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => void save()}
        disabled={!profileId || saving}
        aria-busy={saving}
        className="min-h-11 rounded-xl border border-blue-600 px-4 py-2 text-sm font-medium text-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:text-blue-300"
      >
        {saving ? "儲存中…" : `💾 ${label}`}
      </button>
      <span role="status" className="text-xs text-slate-500 dark:text-slate-400">
        {!profileId
          ? "登入後可把進度存到帳號，換裝置也能接著做（未登入草稿只存這台裝置）。"
          : dirty
            ? "有未儲存的進度，按儲存進度存到帳號，之後回來可接著做，不必一次完成。"
            : savedAt
              ? `進度已儲存（${formatSavedAt(savedAt)}，台北時間），離開再回來會自動載入。`
              : "做到一半可按儲存進度存到帳號，之後回來接著做，不必一次完成。"}
        {restoredNote ? ` ${restoredNote}` : ""}
      </span>
      {error && (
        <span role="alert" className="text-xs text-red-600 dark:text-red-400">
          {error}
        </span>
      )}
    </div>
  );
}

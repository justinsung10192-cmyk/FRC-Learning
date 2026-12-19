import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  CalendarDays,
  CheckSquare,
  Download,
  Loader2,
  Lock,
  Mic,
  Plus,
  Send,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useProfile } from "@/context/ProfileContext";
import { useUserRole } from "@/hooks/use-user-role";
import { EmptyState, LoadError, LoadingState, PageHeader, SearchField, ShowMore, matchesQuery } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, apiDelete, apiGet, apiPatch, apiPost, apiPut, asArray } from "@/lib/api";
import { DateTime } from "@/components/date-time";
import type { ActionItem, Meeting } from "@/lib/types";

// 會議紀錄範本（2026-12-14）：一鍵帶入段落骨架，幹部再填內容；
// 已有內容時附加在後面，不覆蓋既有紀錄。
const MEETING_TEMPLATES: Array<{ id: string; label: string; category: string; content: string }> = [
  {
    id: "weekly", label: "例會範本", category: "例會",
    content: "## 本週進度\n- 程式組：\n- 機構/繪圖組：\n- 加工組：\n- 公關/行政：\n\n## 討論與決議\n- \n\n## 下週目標\n- ",
  },
  {
    id: "design", label: "設計檢討範本", category: "設計檢討",
    content: "## 設計目標\n- \n\n## 方案比較\n- 方案 A：\n- 方案 B：\n\n## 決議\n- 採用：\n- 理由：\n\n## 風險與待驗證\n- ",
  },
  {
    id: "postmortem", label: "賽後檢討範本", category: "賽後檢討",
    content: "## 比賽結果摘要\n- \n\n## 做得好的\n- \n\n## 問題與根因\n- \n\n## 改進措施（負責人/期限見待辦）\n- ",
  },
];

const EMPTY_FORM = {
  title: "",
  meeting_date: "",
  category: "",
  attendees: "",
  content_markdown: "",
  ai_summary: "",
  decisions: "",
  expires_at: "",
};

// ---- AI 會議紀錄（2026-12-19 還原取消版並依新契約對接） ----
// 契約：POST /api/meetings/ai/start（必帶 consentAnnounced:true，Worker 建
// mtg_ 會議列並排 meeting-record-start job 給 bot 領取錄音）、
// POST /api/meetings/:id/ai/stop|transcribe|summarize|publish、
// DELETE /api/meetings/:id/recording|transcript、
// PATCH /api/meetings/:id（編輯草稿/保存期限；手動會議 PUT 同路徑仍可用）。
// 發布 Discord 連結帶 ?meeting=<id> 深連結（本頁已支援開啟對應詳情）。欄位 source/status/
// transcript_text/ai_summary/decisions/recording_file_ref/expires_at/
// published_at/error_message。

/** 進行中狀態：列表/詳情需輪詢刷新 */
const ACTIVE_STATUSES = new Set(["recording", "transcribing", "summarizing"]);

const STATUS_LABELS: Record<string, string> = {
  recording: "錄音中",
  recorded: "已錄音，待產生逐字稿",
  stopped: "已停止錄音",
  transcribing: "逐字稿產生中",
  transcribed: "逐字稿完成，待 AI 產生紀錄",
  summarizing: "AI 紀錄產生中",
  draft: "草稿（未發布）",
  published: "已發布",
  error: "處理失敗",
  failed: "處理失敗",
};

function isAiMeeting(m: Meeting): boolean {
  return (
    (m.source != null && m.source !== "manual") ||
    m.status != null ||
    m.transcript_text != null ||
    m.ai_summary != null ||
    m.recording_file_ref != null
  );
}

function getSummary(m: Meeting): string | null {
  return m.ai_summary ?? m.summary ?? null;
}

function getTranscript(m: Meeting): string | null {
  return m.transcript_text ?? m.transcript ?? null;
}

function normalizeDecisions(m: Meeting): string[] {
  if (Array.isArray(m.decisions)) return m.decisions.filter((d) => typeof d === "string" && d.trim());
  if (typeof m.decisions === "string") return m.decisions.split("\n").map((s) => s.trim()).filter(Boolean);
  return [];
}

/** 錯誤訊息明確化：校內伺服器離線要講清楚，不要只丟 HTTP 碼。 */
function describeError(err: unknown, fallback: string): string {
  const message = err instanceof Error ? err.message : fallback;
  const code = err instanceof ApiError ? err.code : null;
  const status = err instanceof ApiError ? err.status : null;
  if (
    code?.includes("offline") ||
    code?.includes("server_unavailable") ||
    status === 502 ||
    status === 503 ||
    /離線|offline/i.test(message)
  ) {
    return `校內伺服器目前離線，錄音／逐字稿／AI 產生暫時無法進行，請等校內伺服器恢復連線後再試。（${message}）`;
  }
  return message;
}

// ---- 匯出 .md（前端 Blob 下載，手動與 AI 會議皆支援） ----

/** 台北日期 YYYY-MM-DD（檔名與內文用）；日期損壞時退回今天（台北）。 */
function taipeiDate(value: string | null | undefined): string {
  const ms = value ? new Date(value).getTime() : NaN;
  const base = Number.isNaN(ms) ? Date.now() : ms;
  return new Date(base + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function sanitizeFilenamePart(text: string): string {
  const cleaned = text
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "")
    .slice(0, 80);
  return cleaned || "會議紀錄";
}

function buildMeetingMarkdown(meeting: Meeting, includeTranscript: boolean): string {
  const lines: string[] = [`# ${meeting.title}`, ""];
  lines.push(`- 日期：${taipeiDate(meeting.meeting_date ?? meeting.created_at)}`);
  if (meeting.category) lines.push(`- 分類：${meeting.category}`);
  const attendees = meeting.attendees ?? [];
  lines.push(`- 與會者：${attendees.length > 0 ? attendees.join("、") : "（未記錄）"}`);
  lines.push("");

  const summary = getSummary(meeting);
  if (summary?.trim()) lines.push("## 摘要", "", summary.trim(), "");

  if (meeting.content_markdown?.trim()) {
    lines.push("## 會議內容", "", meeting.content_markdown.trim(), "");
  }

  const decisions = normalizeDecisions(meeting);
  if (decisions.length > 0) {
    lines.push("## 決議", "", ...decisions.map((d) => `- ${d}`), "");
  }

  const items = (meeting.action_items ?? []) as ActionItem[];
  if (items.length > 0) {
    lines.push(
      "## 待辦事項",
      "",
      ...items.map(
        (a) => `- [${a.done ? "x" : " "}] ${a.text}${a.assignee ? `（負責人：${a.assignee}）` : ""}`,
      ),
      "",
    );
  }

  // 逐字稿僅在呼叫端確認幹部可見且使用者勾選時才傳入 true。
  const transcript = getTranscript(meeting);
  if (includeTranscript && transcript?.trim()) {
    lines.push("## 逐字稿", "", transcript.trim(), "");
  }

  return lines.join("\n");
}

function downloadMeetingMarkdown(meeting: Meeting, includeTranscript: boolean) {
  const markdown = buildMeetingMarkdown(meeting, includeTranscript);
  const filename = `${taipeiDate(meeting.meeting_date ?? meeting.created_at)}-${sanitizeFilenamePart(meeting.title)}.md`;
  const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // 立即 revoke 可能讓部分瀏覽器取消下載，延遲釋放。
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast.success(`已下載 ${filename}`);
}

// 來源/狀態徽章。草稿與失敗是幹部才需要處理的狀態，不顯示給一般成員
// （一般成員本來就不該收到未發布草稿；這裡再擋一層呈現）。
function MeetingBadges({ meeting, canModerate }: { meeting: Meeting; canModerate: boolean }) {
  const status = meeting.status ?? undefined;
  const active = status != null && ACTIVE_STATUSES.has(status);
  const failed = status === "error" || status === "failed" || !!meeting.error_message;
  return (
    <>
      {isAiMeeting(meeting) && (
        <Badge className="border-transparent bg-indigo-100 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/15">
          <Mic className="mr-1 h-3 w-3" />
          Discord 錄音
        </Badge>
      )}
      {status && status !== "published" && (canModerate || active) && (
        <Badge
          variant={failed ? "destructive" : "secondary"}
          className={
            status === "draft"
              ? "border-transparent bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/15"
              : status === "recording"
                ? "border-transparent bg-red-100 text-red-700 hover:bg-red-100 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/15"
                : undefined
          }
        >
          {active && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
          {STATUS_LABELS[status] ?? status}
        </Badge>
      )}
      {status === "published" && (
        <Badge className="border-transparent bg-emerald-100 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/15">
          <Send className="mr-1 h-3 w-3" />
          已發布
        </Badge>
      )}
      {canModerate && failed && status !== "error" && status !== "failed" && (
        <Badge variant="destructive">
          <AlertTriangle className="mr-1 h-3 w-3" />
          處理失敗
        </Badge>
      )}
    </>
  );
}

type ConfirmAction = {
  kind: "publish" | "delete-recording" | "delete-transcript";
  meeting: Meeting;
};

export default function Meetings() {
  const { profile } = useProfile();
  const { canModerate } = useUserRole();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);

  const [viewing, setViewing] = useState<Meeting | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Meeting | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Meeting | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [when, setWhen] = useState<"all" | "upcoming" | "past">("all");
  const [visible, setVisible] = useState(20);
  const [todoBusy, setTodoBusy] = useState<string | null>(null);
  // AI 操作 busy key：`${meetingId}:${action}`，避免同場連按、也擋跨場重疊操作
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  const [startTitle, setStartTitle] = useState("");
  const [startVoiceChannelId, setStartVoiceChannelId] = useState("");
  const [startConsent, setStartConsent] = useState(false);
  const [startBusy, setStartBusy] = useState(false);
  const [includeTranscript, setIncludeTranscript] = useState(false);
  const [retentionDays, setRetentionDays] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const viewingIdRef = useRef<string | null>(null);
  const handledDeepLinkRef = useRef<string | null>(null);

  const load = useCallback(async (): Promise<Meeting[] | null> => {
    if (!profile) return null;
    try {
      const data = await apiGet("/api/meetings");
      const list = asArray<Meeting>(data, "meetings");
      setMeetings(list);
      setLoadError("");
      // 詳情開著時同步最新狀態（輪詢/操作後），不搶使用者切換的畫面。
      if (viewingIdRef.current) {
        const fresh = list.find((m) => m.id === viewingIdRef.current);
        if (fresh) setViewing(fresh);
      }
      return list;
    } catch (err) {
      setLoadError(describeError(err, "讀取會議失敗"));
      return null;
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void load();
  }, [load]);

  // 狀態輪詢：任一會議錄音/轉錄/摘要進行中時每 5 秒刷新，全部結束自動停。
  const hasActive = meetings.some((m) => m.status != null && ACTIVE_STATUSES.has(m.status));
  useEffect(() => {
    if (!hasActive) return;
    const timer = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(timer);
  }, [hasActive, load]);

  // 開啟/關閉詳情時同步 ?meeting=<id>，連結可直接分享給幹部或成員。
  function openViewing(meeting: Meeting | null) {
    setViewing(meeting);
    viewingIdRef.current = meeting?.id ?? null;
    setIncludeTranscript(false);
    setRetentionDays("");
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (meeting) next.set("meeting", meeting.id);
        else next.delete("meeting");
        return next;
      },
      { replace: true },
    );
  }

  // 深連結：?meeting=<id> 在列表載入後開啟對應詳情（每個 id 只處理一次，
  // 關閉詳情會移除參數，不會被重新打開）。
  const meetingParam = searchParams.get("meeting");
  useEffect(() => {
    if (!meetingParam) {
      handledDeepLinkRef.current = null;
      return;
    }
    if (loading || loadError) return;
    if (handledDeepLinkRef.current === meetingParam) return;
    handledDeepLinkRef.current = meetingParam;
    const found = meetings.find((m) => m.id === meetingParam);
    if (found) {
      setViewing(found);
      viewingIdRef.current = found.id;
    } else {
      toast.error("找不到連結指定的會議，可能尚未發布、已刪除，或你沒有查看權限。");
    }
  }, [meetingParam, meetings, loading, loadError]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setActionItems([{ id: crypto.randomUUID(), text: "", done: false, assignee: "" }]);
    setCreateOpen(true);
  }

  // datetime-local 顯示台北牆鐘時間（直接切 UTC 字串編輯一次就位移 +8 小時）。
  // 後端日期若損壞，留空讓幹部重填，不可讓 toISOString() 拋 RangeError。
  function toLocalInput(value: string | null | undefined): string {
    if (!value) return "";
    const ms = new Date(value).getTime();
    return Number.isNaN(ms) ? "" : new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 16);
  }

  function openEdit(meeting: Meeting) {
    setEditing(meeting);
    setForm({
      title: meeting.title,
      meeting_date: toLocalInput(meeting.meeting_date),
      category: meeting.category ?? "",
      attendees: (meeting.attendees ?? []).join("、"),
      content_markdown: meeting.content_markdown ?? "",
      ai_summary: getSummary(meeting) ?? "",
      decisions: normalizeDecisions(meeting).join("\n"),
      expires_at: toLocalInput(meeting.expires_at),
    });
    setActionItems(
      (meeting.action_items ?? []).length > 0
        ? (meeting.action_items as ActionItem[]).map((a) => ({ ...a }))
        : [{ id: crypto.randomUUID(), text: "", done: false, assignee: "" }],
    );
    setCreateOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!profile || saving) return;
    setSaving(true);

    const attendees = form.attendees
      ? form.attendees.split(/[、,，]/).map((s) => s.trim()).filter(Boolean)
      : [];
    const items = actionItems
      .filter((a) => a.text.trim())
      .map((a) => ({
        id: a.id,
        text: a.text.trim(),
        done: a.done,
        assignee: a.assignee.trim() || undefined,
      }));
    const meetingDate = form.meeting_date
      ? new Date(form.meeting_date.length === 16 ? `${form.meeting_date}:00+08:00` : `${form.meeting_date}+08:00`).toISOString()
      : null;

    try {
      if (editing && isAiMeeting(editing)) {
        // 編輯 AI 草稿走契約 PATCH /api/meetings/:id。欄位同時送 snake_case
        // （契約欄位名）與既有 PUT 的 camelCase，容忍 Worker 兩種命名；
        // 若 Worker 嚴格拒絕未知欄位，需依其錯誤訊息收斂（見交付報告）。
        const expiresAt = form.expires_at
          ? new Date(form.expires_at.length === 16 ? `${form.expires_at}:00+08:00` : `${form.expires_at}+08:00`).toISOString()
          : null;
        const decisions = form.decisions.split("\n").map((s) => s.trim()).filter(Boolean);
        await apiPatch(`/api/meetings/${encodeURIComponent(editing.id)}`, {
          title: form.title.trim(),
          meeting_date: meetingDate,
          meetingDate,
          category: form.category.trim() || null,
          attendees,
          content_markdown: form.content_markdown.trim() || null,
          contentMarkdown: form.content_markdown.trim() || null,
          action_items: items,
          actionItems: items,
          ai_summary: form.ai_summary.trim() || null,
          aiSummary: form.ai_summary.trim() || null,
          decisions,
          expires_at: expiresAt,
          expiresAt,
        });
      } else if (editing) {
        await apiPut(`/api/meetings/${encodeURIComponent(editing.id)}`, {
          title: form.title.trim(),
          meetingDate,
          category: form.category.trim() || null,
          attendees,
          contentMarkdown: form.content_markdown.trim() || null,
          actionItems: items,
        });
      } else {
        await apiPost("/api/meetings", {
          title: form.title.trim(),
          meetingDate,
          category: form.category.trim() || null,
          attendees,
          contentMarkdown: form.content_markdown.trim() || null,
          actionItems: items,
        });
      }
    } catch (err) {
      setSaving(false);
      toast.error(describeError(err, "儲存失敗，請稍後再試"));
      return;
    }
    setSaving(false);
    toast.success(editing ? "會議已更新" : "會議已建立");
    setCreateOpen(false);
    void load();
  }

  // ---- AI 會議操作 ----

  async function handleStartRecording(e: FormEvent) {
    e.preventDefault();
    if (startBusy) return;
    if (!startConsent) {
      toast.error("請先確認已告知所有與會者並取得錄音同意。");
      return;
    }
    setStartBusy(true);
    let startedId: string | null = null;
    try {
      const voiceChannelId = startVoiceChannelId.trim();
      if (voiceChannelId && !/^\d{5,25}$/.test(voiceChannelId)) {
        toast.error("語音頻道 ID 格式不正確（純數字），或留空使用機器人預設頻道。");
        setStartBusy(false);
        return;
      }
      const data = await apiPost<{ id?: string; meeting?: Meeting } & Partial<Meeting>>(
        "/api/meetings/ai/start",
        {
          title: startTitle.trim() || undefined,
          // 已勾選確認告知並取得同意才送出（Worker 未收到回 consent_required）。
          consentAnnounced: true,
          voiceChannelId: voiceChannelId || undefined,
        },
      );
      startedId = data?.meeting?.id ?? data?.id ?? null;
    } catch (err) {
      setStartBusy(false);
      toast.error(describeError(err, "開始錄音失敗，請稍後再試"), { duration: 9000 });
      return;
    }
    setStartBusy(false);
    setStartOpen(false);
    setStartTitle("");
    setStartVoiceChannelId("");
    setStartConsent(false);
    toast.success("已開始錄音。結束後請回到這裡按「停止錄音」，再產生逐字稿與 AI 紀錄。");
    const list = await load();
    const started = startedId ? list?.find((m) => m.id === startedId) : list?.find((m) => m.status === "recording");
    if (started) openViewing(started);
  }

  async function runAiAction(
    meeting: Meeting,
    action: "stop" | "transcribe" | "summarize",
  ) {
    const key = `${meeting.id}:${action}`;
    if (aiBusy) return;
    setAiBusy(key);
    const labels = {
      stop: "停止錄音",
      transcribe: "產生逐字稿",
      summarize: "AI 產生紀錄",
    } as const;
    try {
      await apiPost(`/api/meetings/${encodeURIComponent(meeting.id)}/ai/${action}`);
    } catch (err) {
      toast.error(`${labels[action]}失敗：${describeError(err, "請稍後再試")}`, { duration: 9000 });
      void load();
      return;
    } finally {
      setAiBusy(null);
    }
    toast.success(
      action === "stop"
        ? "已停止錄音，可接著產生逐字稿。"
        : action === "transcribe"
          ? "逐字稿產生已啟動，狀態會自動更新。"
          : "AI 紀錄產生已啟動，狀態會自動更新；完成後請檢查草稿再發布。",
    );
    void load();
  }

  async function handleConfirmAction() {
    if (!confirmAction || confirmBusy) return;
    const { kind, meeting } = confirmAction;
    setConfirmBusy(true);
    try {
      if (kind === "publish") {
        const data = await apiPost<{ discord?: boolean; discordPosted?: boolean; published?: boolean }>(
          `/api/meetings/${encodeURIComponent(meeting.id)}/ai/publish`,
        );
        toast.success(
          (data?.discord ?? data?.discordPosted) === false
            ? "會議紀錄已發布，但未發送到 Discord，請確認 Discord 頻道設定。"
            : "會議紀錄已發布到 Discord。",
        );
      } else if (kind === "delete-recording") {
        await apiDelete(`/api/meetings/${encodeURIComponent(meeting.id)}/recording`);
        toast.success("錄音檔已刪除。");
      } else {
        await apiDelete(`/api/meetings/${encodeURIComponent(meeting.id)}/transcript`);
        toast.success("逐字稿已刪除。");
      }
    } catch (err) {
      setConfirmBusy(false);
      toast.error(describeError(err, "操作失敗，請稍後再試"), { duration: 9000 });
      void load();
      return;
    }
    setConfirmBusy(false);
    setConfirmAction(null);
    void load();
  }

  /** 保存期限：填天數換算 expires_at，或清除（null=不自動清除）。 */
  async function handleRetention(meeting: Meeting, clear: boolean) {
    const key = `${meeting.id}:retention`;
    if (aiBusy) return;
    let expiresAt: string | null = null;
    let days: number | null = null;
    if (!clear) {
      days = Number(retentionDays.trim());
      if (!Number.isInteger(days) || days < 1 || days > 3650) {
        toast.error("保存天數請填 1–3650 的整數（例如 30）。");
        return;
      }
      expiresAt = new Date(Date.now() + days * 24 * 3600 * 1000).toISOString();
    }
    setAiBusy(key);
    try {
      await apiPatch(`/api/meetings/${encodeURIComponent(meeting.id)}`, {
        expires_at: expiresAt,
        expiresAt,
        retention_days: days,
        retentionDays: days,
      });
    } catch (err) {
      toast.error(`保存期限設定失敗：${describeError(err, "請稍後再試")}`, { duration: 9000 });
      return;
    } finally {
      setAiBusy(null);
    }
    toast.success(clear ? "已清除保存期限（不自動刪除）。" : `保存期限已設定：${days} 天後到期清除。`);
    setRetentionDays("");
    void load();
  }

  async function toggleActionItem(meeting: Meeting, id: string, done: boolean) {
    if (todoBusy) return;
    setTodoBusy(id);
    const items = (meeting.action_items as ActionItem[]).map((a) =>
      a.id === id ? { ...a, done } : a,
    );
    try {
      await apiPut(`/api/meetings/${encodeURIComponent(meeting.id)}`, {
        actionItems: items,
      });
    } catch (err) {
      toast.error(describeError(err, "更新待辦失敗，請稍後再試"));
      return;
    } finally {
      setTodoBusy(null);
    }
    setViewing({ ...meeting, action_items: items });
    void load();
  }

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await apiDelete(`/api/meetings/${encodeURIComponent(deleting.id)}`);
    } catch (err) {
      setDeleteBusy(false);
      toast.error(describeError(err, "刪除失敗，請稍後再試"));
      return;
    }
    setDeleteBusy(false);
    toast.success("會議已刪除");
    setDeleting(null);
    openViewing(null);
    void load();
  }

  const doneCount = (m: Meeting) => (m.action_items as ActionItem[]).filter((a) => a.done).length;

  const filtered = useMemo(() => {
    const now = Date.now();
    return meetings
      .filter((m) => {
        if (when === "all") return true;
        // 錄音中/處理中的會議永遠顯示在「全部」與「已結束」之外也要看得到：
        // meeting_date 可能是開始時間（過去），篩「即將舉行」時仍保留進行中。
        if (m.status != null && ACTIVE_STATUSES.has(m.status)) return true;
        const t = m.meeting_date ? new Date(m.meeting_date).getTime() : NaN;
        if (Number.isNaN(t)) return when === "past";
        return when === "upcoming" ? t >= now : t < now;
      })
      .filter((m) => matchesQuery(query, [m.title, m.category, getSummary(m), m.content_markdown, ...normalizeDecisions(m), ...(m.attendees ?? [])]))
      .slice()
      .sort((a, b) => (b.meeting_date ?? b.created_at ?? "").localeCompare(a.meeting_date ?? a.created_at ?? ""));
  }, [meetings, query, when]);

  const recordingNow = meetings.find((m) => m.status === "recording");

  return (
    <div className="space-y-6">
      <PageHeader
        title="會議紀錄"
        description="查看集會內容與待辦事項；幹部可開始 Discord 錄音並以 AI 產生紀錄"
        actions={
          canModerate ? (
            <div className="flex flex-wrap gap-2">
              {recordingNow ? (
                <Button variant="destructive" onClick={() => openViewing(recordingNow)}>
                  <Square className="mr-2 h-4 w-4" />
                  錄音中：{recordingNow.title}
                </Button>
              ) : (
                <Button variant="outline" onClick={() => setStartOpen(true)}>
                  <Mic className="mr-2 h-4 w-4" />
                  開始錄音
                </Button>
              )}
              <Button onClick={openCreate}>
                <Plus className="mr-2 h-4 w-4" />
                新增會議
              </Button>
            </div>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchField id="meeting-search" label="搜尋會議" placeholder="搜尋標題、分類、內容或與會者"
          value={query} onChange={(v) => { setQuery(v); setVisible(20); }} />
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="會議時間篩選" onKeyDown={radioGroupKeyDown}>
        {([["all", "全部"], ["upcoming", "即將舉行"], ["past", "已結束"]] as const).map(([id, label], idIdx, arr) => (
          <Button key={id} size="sm" variant={when === id ? "default" : "outline"}
            className="min-h-11 rounded-lg" role="radio" aria-checked={when === id}
            tabIndex={radioTabIndex(idIdx, arr.findIndex(([x]) => x === when))}
            onClick={() => { setWhen(id); setVisible(20); }}>
            {label}
          </Button>
        ))}
        </div>
      </div>
      {loadError && !loading && <LoadError message={loadError} onRetry={() => void load()} />}
      {loading ? (
        <LoadingState label="會議載入中…">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-2xl" />
          ))}
        </LoadingState>
      ) : loadError ? null : filtered.length === 0 ? (
        <EmptyState
          title={query || when !== "all" ? "沒有符合條件的會議" : "尚無會議紀錄"}
          hint={query || when !== "all" ? "清除搜尋或切回「全部」看其他會議。" : canModerate ? "按右上角「新增會議」建立手動紀錄，或「開始錄音」以 AI 產生紀錄。" : "幹部建立會議紀錄後會顯示在這裡。"}
          action={query || when !== "all" ? (
            <Button variant="outline" className="mt-2 min-h-11 rounded-xl"
              onClick={() => { setQuery(""); setWhen("all"); }}>清除篩選</Button>
          ) : undefined}
        />
      ) : (
        <div className="space-y-3">
          {filtered.slice(0, visible).map((meeting) => (
            <Card key={meeting.id} className="rounded-2xl">
              <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                  {isAiMeeting(meeting) ? <Mic className="h-6 w-6" /> : <CalendarDays className="h-6 w-6" />}
                </div>
                <button
                  type="button"
                  className="min-h-11 min-w-0 flex-1 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`查看會議詳情：${meeting.title}`}
                  onClick={() => openViewing(meeting)}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="break-words font-bold">{meeting.title}</h2>
                    {meeting.category && <Badge variant="outline">{meeting.category}</Badge>}
                    <MeetingBadges meeting={meeting} canModerate={canModerate} />
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    <DateTime value={meeting.meeting_date ?? meeting.created_at} withTime /> ·{" "}
                    {(meeting.attendees ?? []).length} 位與會者 ·{" "}
                    {(meeting.action_items ?? []).length} 項待辦
                  </p>
                  {getSummary(meeting) && (
                    <p className="mt-1 line-clamp-2 break-words text-sm text-muted-foreground">
                      {getSummary(meeting)}
                    </p>
                  )}
                  {canModerate && meeting.error_message && (
                    <p className="mt-1 line-clamp-2 break-words text-sm text-destructive">
                      {meeting.error_message}
                    </p>
                  )}
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-11 rounded-xl"
                    aria-label={`查看詳情：${meeting.title}`}
                    onClick={() => openViewing(meeting)}
                  >
                    查看詳情
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 rounded-xl text-muted-foreground"
                    onClick={() => downloadMeetingMarkdown(meeting, false)}
                    aria-label={`下載 Markdown：${meeting.title}（不含逐字稿）`}
                    title="下載 .md（不含逐字稿）"
                  >
                    <Download className="h-4 w-4" />
                  </Button>
                  {canModerate && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 rounded-xl text-muted-foreground hover:text-destructive"
                      onClick={() => setDeleting(meeting)}
                      aria-label={`刪除會議：${meeting.title}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
          <ShowMore shown={visible} total={filtered.length} unit="場會議"
            onMore={() => setVisible((v) => v + 20)} />
        </div>
      )}

      {/* 會議詳情 */}
      <Dialog open={!!viewing} onOpenChange={(open) => !open && openViewing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-2 pr-10">
              {viewing?.category && <Badge variant="outline">{viewing.category}</Badge>}
              {viewing && <MeetingBadges meeting={viewing} canModerate={canModerate} />}
              {viewing && (
                <Badge variant="secondary">
                  <CheckSquare className="mr-1 h-3 w-3" />
                  {doneCount(viewing)}/{(viewing.action_items as ActionItem[]).length} 完成
                </Badge>
              )}
            </div>
            <DialogTitle className="break-words pr-10 text-left">{viewing?.title}</DialogTitle>
            <DialogDescription className="text-left">
              {viewing ? <DateTime value={viewing.meeting_date ?? viewing.created_at} withTime /> : ""}
              {viewing?.published_at && (
                <> · 已發布於 <DateTime value={viewing.published_at} withTime /></>
              )}
            </DialogDescription>
          </DialogHeader>

          {viewing && (
            <div className="min-w-0 space-y-5">
              {canModerate && viewing.error_message && (
                <div role="alert" className="flex gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p className="min-w-0 break-words">
                    處理失敗：{viewing.error_message}
                    {/離線|offline/i.test(viewing.error_message) &&
                      " 校內伺服器恢復連線後，可重新執行產生逐字稿／AI 產生紀錄。"}
                  </p>
                </div>
              )}

              {(viewing.attendees ?? []).length > 0 && (
                <div>
                  <p className="mb-2 text-sm font-semibold">與會者</p>
                  <div className="flex flex-wrap gap-2">
                    {(viewing.attendees ?? []).map((name) => (
                      <Badge key={name} variant="secondary">{name}</Badge>
                    ))}
                  </div>
                </div>
              )}

              {getSummary(viewing)?.trim() && (
                <div>
                  <p className="mb-2 flex items-center gap-1 text-sm font-semibold">
                    <Sparkles className="h-4 w-4" /> 摘要
                  </p>
                  <p className="whitespace-pre-wrap break-words rounded-xl bg-muted p-4 text-sm leading-relaxed">
                    {getSummary(viewing)}
                  </p>
                </div>
              )}

              {normalizeDecisions(viewing).length > 0 && (
                <div>
                  <p className="mb-2 text-sm font-semibold">決議</p>
                  <ul className="list-disc space-y-1 rounded-xl bg-muted p-4 pl-8 text-sm leading-relaxed">
                    {normalizeDecisions(viewing).map((d, i) => (
                      <li key={i} className="break-words">{d}</li>
                    ))}
                  </ul>
                </div>
              )}

              {viewing.content_markdown && (
                <div>
                  <p className="mb-2 text-sm font-semibold">會議內容</p>
                  <p className="whitespace-pre-wrap break-words rounded-xl bg-muted p-4 text-sm leading-relaxed">
                    {viewing.content_markdown}
                  </p>
                </div>
              )}

              {(viewing.action_items ?? []).length > 0 && (
                <div>
                  <p className="mb-2 text-sm font-semibold">待辦事項</p>
                  <div className="space-y-2">
                    {(viewing.action_items as ActionItem[]).map((item) => (
                      <div key={item.id} className="flex items-center gap-3 rounded-xl border p-3">
                        <Checkbox
                          checked={item.done}
                          disabled={!canModerate || todoBusy === item.id}
                          aria-label={`待辦：${item.text}`}
                          onCheckedChange={(v) => void toggleActionItem(viewing, item.id, v === true)}
                        />
                        <div className="min-w-0 flex-1">
                          <p className={`break-words text-sm ${item.done ? "text-muted-foreground line-through" : ""}`}>
                            {item.text}
                          </p>
                          {item.assignee && (
                            <p className="text-xs text-muted-foreground">負責人：{item.assignee}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 逐字稿僅幹部可見：一般成員即使收到欄位也不呈現、不匯出 */}
              {canModerate && getTranscript(viewing)?.trim() && (
                <div>
                  <p className="mb-2 flex items-center gap-1 text-sm font-semibold">
                    <Lock className="h-4 w-4" /> 逐字稿（僅幹部可見）
                  </p>
                  <p className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-muted p-4 text-sm leading-relaxed">
                    {getTranscript(viewing)}
                  </p>
                </div>
              )}

              {/* 匯出 .md：逐字稿選項僅幹部且逐字稿存在時出現 */}
              <div className="flex flex-wrap items-center gap-3 rounded-xl border p-4">
                <Button
                  variant="outline"
                  className="min-h-11 rounded-xl"
                  onClick={() =>
                    downloadMeetingMarkdown(
                      viewing,
                      canModerate && includeTranscript && !!getTranscript(viewing)?.trim(),
                    )
                  }
                >
                  <Download className="mr-2 h-4 w-4" />
                  下載 .md
                </Button>
                {canModerate && getTranscript(viewing)?.trim() ? (
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                    <Checkbox
                      checked={includeTranscript}
                      onCheckedChange={(v) => setIncludeTranscript(v === true)}
                      aria-label="匯出包含逐字稿"
                    />
                    包含逐字稿（僅幹部）
                  </label>
                ) : (
                  <p className="text-xs text-muted-foreground">匯出內容：標題、日期、與會者、摘要、決議、待辦。</p>
                )}
              </div>

              {/* 幹部操作：AI 會議流程 */}
              {canModerate && isAiMeeting(viewing) && (
                <div className="space-y-4 rounded-xl border p-4">
                  <p className="text-sm font-semibold">幹部操作</p>
                  <div className="flex flex-wrap gap-2">
                    {viewing.status === "recording" && (
                      <Button
                        variant="destructive"
                        className="min-h-11 flex-1 rounded-xl sm:flex-none"
                        disabled={aiBusy != null}
                        onClick={() => void runAiAction(viewing, "stop")}
                      >
                        {aiBusy === `${viewing.id}:stop`
                          ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          : <Square className="mr-2 h-4 w-4" />}
                        停止錄音
                      </Button>
                    )}
                    {viewing.status !== "recording" && (viewing.recording_file_ref || viewing.status === "recorded" || viewing.status === "stopped" || viewing.status === "error" || viewing.status === "failed") && (
                      <Button
                        variant="outline"
                        className="min-h-11 flex-1 rounded-xl sm:flex-none"
                        disabled={aiBusy != null || viewing.status === "transcribing"}
                        onClick={() => void runAiAction(viewing, "transcribe")}
                      >
                        {aiBusy === `${viewing.id}:transcribe` || viewing.status === "transcribing"
                          ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          : <Mic className="mr-2 h-4 w-4" />}
                        {getTranscript(viewing) ? "重新產生逐字稿" : "產生逐字稿"}
                      </Button>
                    )}
                    {getTranscript(viewing)?.trim() && (
                      <Button
                        variant="outline"
                        className="min-h-11 flex-1 rounded-xl sm:flex-none"
                        disabled={aiBusy != null || viewing.status === "summarizing" || viewing.status === "transcribing"}
                        onClick={() => void runAiAction(viewing, "summarize")}
                      >
                        {aiBusy === `${viewing.id}:summarize` || viewing.status === "summarizing"
                          ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          : <Sparkles className="mr-2 h-4 w-4" />}
                        {getSummary(viewing) ? "重新 AI 產生紀錄" : "AI 產生紀錄"}
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      className="min-h-11 flex-1 rounded-xl sm:flex-none"
                      onClick={() => openEdit(viewing)}
                    >
                      編輯草稿
                    </Button>
                    {(viewing.status === "draft" || getSummary(viewing)) && viewing.status !== "recording" && (
                      <Button
                        className="min-h-11 flex-1 rounded-xl sm:flex-none"
                        disabled={aiBusy != null || viewing.status === "summarizing"}
                        onClick={() => setConfirmAction({ kind: "publish", meeting: viewing })}
                      >
                        <Send className="mr-2 h-4 w-4" />
                        {viewing.status === "published" ? "再次發布到 Discord" : "發布到 Discord"}
                      </Button>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="meeting-retention-days">
                      保存期限（錄音／逐字稿）
                      {viewing.expires_at
                        ? <>：目前到期 <DateTime value={viewing.expires_at} withTime /></>
                        : "：目前未設定（不自動清除）"}
                    </Label>
                    <div className="flex flex-wrap gap-2">
                      <Input
                        id="meeting-retention-days"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={3650}
                        placeholder="天數，例如 30"
                        value={retentionDays}
                        onChange={(e) => setRetentionDays(e.target.value)}
                        className="min-h-11 w-36 rounded-xl"
                      />
                      <Button
                        variant="outline"
                        className="min-h-11 rounded-xl"
                        disabled={aiBusy != null || !retentionDays.trim()}
                        onClick={() => void handleRetention(viewing, false)}
                      >
                        {aiBusy === `${viewing.id}:retention` && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        設定期限
                      </Button>
                      {viewing.expires_at && (
                        <Button
                          variant="ghost"
                          className="min-h-11 rounded-xl"
                          disabled={aiBusy != null}
                          onClick={() => void handleRetention(viewing, true)}
                        >
                          清除期限
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 border-t pt-3">
                    {viewing.recording_file_ref && (
                      <Button
                        variant="ghost"
                        className="min-h-11 rounded-xl text-destructive hover:text-destructive"
                        disabled={aiBusy != null}
                        onClick={() => setConfirmAction({ kind: "delete-recording", meeting: viewing })}
                      >
                        <Trash2 className="mr-2 h-4 w-4" />
                        刪除錄音
                      </Button>
                    )}
                    {getTranscript(viewing) && (
                      <Button
                        variant="ghost"
                        className="min-h-11 rounded-xl text-destructive hover:text-destructive"
                        disabled={aiBusy != null}
                        onClick={() => setConfirmAction({ kind: "delete-transcript", meeting: viewing })}
                      >
                        <Trash2 className="mr-2 h-4 w-4" />
                        刪除逐字稿
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {canModerate && viewing && !isAiMeeting(viewing) && (
            <DialogFooter>
              <Button variant="outline" className="min-h-11 rounded-xl" onClick={() => openEdit(viewing)}>
                編輯會議
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      {/* 開始錄音 */}
      <Dialog open={startOpen} onOpenChange={(open) => { setStartOpen(open); if (!open) setStartConsent(false); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>開始錄音</DialogTitle>
            <DialogDescription>
              在 Discord 語音頻道錄音，結束後產生逐字稿並以 AI 整理會議紀錄。
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleStartRecording} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="meeting-start-title">會議標題</Label>
              <Input
                id="meeting-start-title"
                placeholder="例如：幹部會議（留空由系統命名）"
                value={startTitle}
                onChange={(e) => setStartTitle(e.target.value)}
                className="min-h-11 rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="meeting-start-voice-channel">語音頻道 ID（選填）</Label>
              <Input
                id="meeting-start-voice-channel"
                placeholder="留空使用機器人預設語音頻道"
                inputMode="numeric"
                value={startVoiceChannelId}
                onChange={(e) => setStartVoiceChannelId(e.target.value)}
                className="min-h-11 rounded-xl"
              />
              <p className="text-xs text-muted-foreground">
                在 Discord 對語音頻道按右鍵「複製頻道 ID」（需開啟開發者模式）；也可直接在 Discord 用 /meeting start 開始錄音。
              </p>
            </div>
            <div className="rounded-xl bg-muted p-4 text-sm leading-relaxed">
              <p className="font-semibold">錄音同意提示</p>
              <p className="mt-1 text-muted-foreground">
                開始前請先告知所有與會者本次會議將錄音，並取得大家同意。錄音只用於產生逐字稿與
                AI 會議紀錄；逐字稿僅幹部可見，摘要、決議與待辦經幹部檢查發布後才會發到
                Discord。錄音與逐字稿可設定保存期限，幹部也可隨時刪除。
              </p>
              <label className="mt-3 flex min-h-11 cursor-pointer items-start gap-2">
                <Checkbox
                  checked={startConsent}
                  onCheckedChange={(v) => setStartConsent(v === true)}
                  aria-label="已告知與會者並取得錄音同意"
                  className="mt-0.5"
                />
                <span>我已告知所有與會者並取得錄音同意</span>
              </label>
            </div>
            <DialogFooter className="flex-wrap gap-2">
              <Button type="button" variant="outline" className="min-h-11 rounded-xl" onClick={() => setStartOpen(false)}>
                取消
              </Button>
              <Button type="submit" className="min-h-11 rounded-xl" disabled={startBusy || !startConsent} aria-busy={startBusy}>
                {startBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mic className="mr-2 h-4 w-4" />}
                {startBusy ? "啟動中…" : "開始錄音"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 發布 / 刪除錄音 / 刪除逐字稿確認 */}
      <Dialog open={!!confirmAction} onOpenChange={(open) => !open && setConfirmAction(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {confirmAction?.kind === "publish"
                ? "發布到 Discord？"
                : confirmAction?.kind === "delete-recording"
                  ? "刪除錄音？"
                  : "刪除逐字稿？"}
            </DialogTitle>
            <DialogDescription className="break-words">
              {confirmAction?.kind === "publish"
                ? `「${confirmAction.meeting.title}」的摘要、決議與待辦將發布並發送到 Discord。逐字稿不會公開。請確認草稿內容已檢查無誤。`
                : confirmAction?.kind === "delete-recording"
                  ? `「${confirmAction.meeting.title}」的錄音檔刪除後無法復原，也無法再重新產生逐字稿。已產生的逐字稿與紀錄不受影響。`
                  : `「${confirmAction?.meeting.title}」的逐字稿刪除後無法復原。已產生的摘要、決議與待辦不受影響。`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-wrap gap-2">
            <Button variant="outline" className="min-h-11 rounded-xl" onClick={() => setConfirmAction(null)}>
              取消
            </Button>
            <Button
              variant={confirmAction?.kind === "publish" ? "default" : "destructive"}
              className="min-h-11 rounded-xl"
              disabled={confirmBusy}
              aria-busy={confirmBusy}
              onClick={() => void handleConfirmAction()}
            >
              {confirmBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {confirmBusy
                ? "處理中…"
                : confirmAction?.kind === "publish"
                  ? "發布"
                  : "刪除"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 新增 / 編輯會議（AI 會議編輯草稿含摘要/決議/保存期限） */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? (isAiMeeting(editing) ? "編輯草稿" : "編輯會議") : "新增會議"}
            </DialogTitle>
            <DialogDescription>填寫會議資訊、內容與待辦事項</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="min-w-0 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="meeting-title">會議名稱</Label>
              <Input
                id="meeting-title"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="rounded-xl"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="meeting-date">會議時間</Label>
                <Input
                  id="meeting-date"
                  type="datetime-local"
                  value={form.meeting_date}
                  onChange={(e) => setForm({ ...form, meeting_date: e.target.value })}
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="meeting-cat">分類</Label>
                <Input
                  id="meeting-cat"
                  placeholder="例如：例會"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="rounded-xl"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="meeting-attendees">與會者（以頓號分隔姓名）</Label>
              <Input
                id="meeting-attendees"
                placeholder="例如：小明、小華"
                value={form.attendees}
                onChange={(e) => setForm({ ...form, attendees: e.target.value })}
                className="rounded-xl"
              />
            </div>

            {editing && isAiMeeting(editing) && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="meeting-ai-summary">AI 摘要（可修改）</Label>
                  <Textarea
                    id="meeting-ai-summary"
                    rows={4}
                    spellCheck={false}
                    placeholder="AI 產生的摘要，發布前請檢查…"
                    value={form.ai_summary}
                    onChange={(e) => setForm({ ...form, ai_summary: e.target.value })}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="meeting-decisions">決議（一行一項）</Label>
                  <Textarea
                    id="meeting-decisions"
                    rows={3}
                    spellCheck={false}
                    placeholder={"例如：\n採用方案 A\n下週完成底盤組裝"}
                    value={form.decisions}
                    onChange={(e) => setForm({ ...form, decisions: e.target.value })}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="meeting-expires-at">錄音／逐字稿保存期限（留空=不自動清除）</Label>
                  <Input
                    id="meeting-expires-at"
                    type="datetime-local"
                    value={form.expires_at}
                    onChange={(e) => setForm({ ...form, expires_at: e.target.value })}
                    className="rounded-xl"
                  />
                </div>
              </>
            )}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Label htmlFor="meeting-content">會議內容</Label>
                {MEETING_TEMPLATES.map((t) => (
                  <Button
                    key={t.id} type="button" variant="outline" size="sm" className="rounded-lg"
                    onClick={() => setForm((prev) => ({
                      ...prev,
                      category: prev.category || t.category,
                      content_markdown: prev.content_markdown.trim()
                        ? `${prev.content_markdown.trimEnd()}\n\n${t.content}`
                        : t.content,
                    }))}
                  >
                    {t.label}
                  </Button>
                ))}
              </div>
              <Textarea
                id="meeting-content"
                rows={5}
                spellCheck={false}
                placeholder="記錄會議重點與決議…"
                value={form.content_markdown}
                onChange={(e) => setForm({ ...form, content_markdown: e.target.value })}
                className="rounded-xl"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>待辦事項</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-lg"
                  onClick={() =>
                    setActionItems((prev) => [
                      ...prev,
                      { id: crypto.randomUUID(), text: "", done: false, assignee: "" },
                    ])
                  }
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  新增待辦
                </Button>
              </div>
              <div className="space-y-2" role="group" aria-label="待辦事項">
                {actionItems.map((item, itemIndex) => (
                  <div key={item.id} className="flex flex-wrap gap-2 sm:flex-nowrap">
                    <Input
                      aria-label={`第 ${itemIndex + 1} 項待辦內容`}
                      placeholder="待辦內容"
                      value={item.text}
                      onChange={(e) =>
                        setActionItems((prev) =>
                          prev.map((a) => (a.id === item.id ? { ...a, text: e.target.value } : a)),
                        )
                      }
                      className="min-w-0 flex-1 rounded-xl"
                    />
                    <Input
                      aria-label={`第 ${itemIndex + 1} 項待辦負責人`}
                      placeholder="負責人"
                      value={item.assignee ?? ""}
                      onChange={(e) =>
                        setActionItems((prev) =>
                          prev.map((a) =>
                            a.id === item.id ? { ...a, assignee: e.target.value } : a,
                          ),
                        )
                      }
                      className="w-28 rounded-xl"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="shrink-0 text-muted-foreground hover:text-destructive"
                      onClick={() =>
                        setActionItems((prev) => prev.filter((a) => a.id !== item.id))
                      }
                      aria-label={`移除待辦：${item.text.trim() || `第 ${itemIndex + 1} 項`}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <DialogFooter className="flex-wrap gap-2">
              <Button type="button" variant="outline" className="min-h-11 rounded-xl" onClick={() => setCreateOpen(false)}>
                取消
              </Button>
              <Button type="submit" className="min-h-11 rounded-xl" aria-busy={saving} disabled={saving}>
                {saving ? "儲存中…" : editing ? "儲存變更" : "建立會議"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 刪除確認 */}
      <Dialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>刪除會議？</DialogTitle>
            <DialogDescription className="break-words">
              「{deleting?.title}」刪除後將無法復原。
              {deleting && isAiMeeting(deleting) && "錄音與逐字稿也會一併刪除。"}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-wrap gap-2">
            <Button variant="outline" className="min-h-11 rounded-xl" onClick={() => setDeleting(null)}>
              取消
            </Button>
            <Button
              variant="destructive"
              className="min-h-11 rounded-xl"
              disabled={deleteBusy}
              onClick={() => void handleDelete()}
            >
              {deleteBusy ? "刪除中…" : "刪除"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

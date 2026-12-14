// 賽季官方日期（FIRST 官方行事曆，2026-12-14 查證）：
// https://www.firstinspires.org/programs/calendar
// 2027 Kickoff 2027-01-09 12:00 ET（台北 2027-01-10 01:00）；
// Official Q&A 2027-01-13 開啟；Week Zero 2027-02-20；
// Week 1 賽事 2027-03-03~03-07；FIRST Championship 2027-04-28~05-01（Houston）。
// 隊伍專屬日期（區域賽/營隊）不在此寫死，由管理員在教學管理「賽季日曆」
// 編輯（app_settings.season_calendar），未設定時官網顯示「日期公布後更新」。
import type { SeasonTeamEvent } from "./features-api";

export const FIRST_CALENDAR_URL = "https://www.firstinspires.org/programs/calendar";

export interface OfficialSeasonEvent {
  id: string;
  titleZh: string;
  titleEn: string;
  /** 開始時刻 ISO（含時區）；倒數以此為準 */
  startIso: string;
  /** 顯示用日期文字（台北） */
  dateLabelZh: string;
  dateLabelEn: string;
  noteZh: string;
  noteEn: string;
}

export const OFFICIAL_SEASON_EVENTS: OfficialSeasonEvent[] = [
  {
    id: "kickoff-2027",
    titleZh: "2027 FRC Kickoff 賽季揭幕",
    titleEn: "2027 FRC Kickoff",
    startIso: "2027-01-09T12:00:00-05:00",
    dateLabelZh: "2027/1/10 凌晨 1:00（台北）",
    dateLabelEn: "Jan 9, 2027, 12:00 PM ET",
    noteZh: "新賽季題目公布，建置期正式開始。",
    noteEn: "The new game is revealed and build season begins.",
  },
  {
    id: "qa-2027",
    titleZh: "官方 Q&A 系統開啟",
    titleEn: "Official Q&A Opens",
    startIso: "2027-01-13T12:00:00-05:00",
    dateLabelZh: "2027/1/14 凌晨 1:00（台北）",
    dateLabelEn: "Jan 13, 2027, 12:00 PM ET",
    noteZh: "規則疑問的官方提問管道開啟。",
    noteEn: "The official rules Q&A system opens.",
  },
  {
    id: "week-zero-2027",
    titleZh: "Week Zero 測試賽",
    titleEn: "Week Zero",
    startIso: "2027-02-20T07:00:00-05:00",
    dateLabelZh: "2027/2/20（美東）",
    dateLabelEn: "Feb 20, 2027 (ET)",
    noteZh: "正式賽前在官方場地測試機器人的機會。",
    noteEn: "A chance to test the robot on an official field before events.",
  },
  {
    id: "week1-2027",
    titleZh: "Week 1 區域賽開打",
    titleEn: "Week 1 Competition Events",
    startIso: "2027-03-03T00:00:00-05:00",
    dateLabelZh: "2027/3/3–3/7（美東）",
    dateLabelEn: "Mar 3–7, 2027 (ET)",
    noteZh: "2027 賽季第一週正式賽事。",
    noteEn: "The first week of official 2027 events.",
  },
  {
    id: "championship-2027",
    titleZh: "FIRST Championship 世界大賽",
    titleEn: "FIRST Championship",
    startIso: "2027-04-28T07:00:00-04:00",
    dateLabelZh: "2027/4/28–5/1（Houston）",
    dateLabelEn: "Apr 28–May 1, 2027 (Houston)",
    noteZh: "賽季最終站，於休士頓舉行。",
    noteEn: "The season finale in Houston, Texas.",
  },
];

export interface CountdownParts {
  days: number; hours: number; minutes: number; seconds: number; past: boolean;
}

export function countdownParts(targetMs: number, nowMs: number): CountdownParts {
  const diff = targetMs - nowMs;
  if (diff <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0, past: true };
  const sec = Math.floor(diff / 1000);
  return {
    days: Math.floor(sec / 86400),
    hours: Math.floor((sec % 86400) / 3600),
    minutes: Math.floor((sec % 3600) / 60),
    seconds: sec % 60,
    past: false,
  };
}

/** 隊伍日期（YYYY-MM-DD）視為台北當天 09:00 開始倒數。 */
export function teamEventStartMs(ev: SeasonTeamEvent): number {
  return Date.parse(`${ev.date}T09:00:00+08:00`);
}

/** 下一個未來的官方或隊伍事件（倒數目標）；全過了回 null。 */
export function nextSeasonEvent(
  teamEvents: SeasonTeamEvent[], nowMs: number,
): { titleZh: string; titleEn: string; startMs: number } | null {
  const candidates = [
    ...OFFICIAL_SEASON_EVENTS.map((e) => ({
      titleZh: e.titleZh, titleEn: e.titleEn, startMs: Date.parse(e.startIso),
    })),
    ...teamEvents.map((e) => ({
      titleZh: e.titleZh, titleEn: e.titleEn || e.titleZh, startMs: teamEventStartMs(e),
    })),
  ].filter((c) => c.startMs > nowMs).sort((a, b) => a.startMs - b.startMs);
  return candidates[0] || null;
}

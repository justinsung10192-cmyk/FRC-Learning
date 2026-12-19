// 互動式課程版型引擎（2026-12-19 課 6 樣板，依互動改版提案第 4 節）。
// 小關卡全部純前端判題、即時回饋，不吃校內伺服器判題佇列；
// 答錯點名迷思＋提示階梯，不直接給答案（多次失敗才解鎖參考解，與既有判題一致）。
// 元件刻意做成資料驅動，之後 24 課共用同一套版型。
import { useMemo, useRef, useState, type ReactNode } from "react";

/* ---------- 版面區塊 ---------- */

export function LessonSection({
  id,
  step,
  title,
  children,
}: {
  id: string;
  step: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 rounded-2xl border bg-card p-4 shadow-sm sm:p-6">
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">{step}</p>
      <h2 className="mt-1 text-xl font-bold sm:text-2xl">{title}</h2>
      <div className="mt-3 space-y-4 text-[15px] leading-relaxed">{children}</div>
    </section>
  );
}

export function ConceptCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
      <h3 className="font-bold">{title}</h3>
      <div className="mt-2 space-y-2">{children}</div>
    </div>
  );
}

/* ---------- 術語：首次出現內文白話解釋，之後點按看定義（手機無 hover） ---------- */

export function Term({ name, definition }: { name: string; definition: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="border-b border-dashed border-primary font-medium text-primary"
      >
        {name}
      </button>
      {open && (
        <span className="absolute left-0 top-full z-20 mt-1 block w-64 max-w-[80vw] rounded-xl border bg-popover p-3 text-sm leading-relaxed text-popover-foreground shadow-lg">
          <strong>{name}</strong>：{definition}
        </span>
      )}
    </span>
  );
}

/* ---------- 程式碼區塊（簡易 Java 語法高亮） ---------- */

const JAVA_KEYWORDS =
  /\b(package|import|public|private|protected|class|extends|implements|void|double|int|boolean|final|static|new|return|if|else|while|for|true|false|null|this)\b/g;

export function highlightJava(code: string): ReactNode[] {
  // 先切出字串與註解，避免關鍵字著色進字串/註解裡。
  const parts: ReactNode[] = [];
  const tokenRe = /("(?:[^"\\]|\\.)*")|(\/\/.*$)/gm;
  let last = 0;
  let key = 0;
  const pushPlain = (text: string) => {
    let l = 0;
    for (const m of text.matchAll(JAVA_KEYWORDS)) {
      if (m.index > l) parts.push(text.slice(l, m.index));
      parts.push(
        <span key={key++} className="text-sky-300">
          {m[0]}
        </span>,
      );
      l = m.index + m[0].length;
    }
    if (l < text.length) parts.push(text.slice(l));
  };
  for (const m of code.matchAll(tokenRe)) {
    if (m.index > last) pushPlain(code.slice(last, m.index));
    parts.push(
      <span key={key++} className={m[1] ? "text-amber-300" : "text-slate-400"}>
        {m[0]}
      </span>,
    );
    last = m.index + m[0].length;
  }
  if (last < code.length) pushPlain(code.slice(last));
  return parts;
}

export function CodeBlock({ code, label }: { code: string; label?: string }) {
  return (
    <figure className="overflow-hidden rounded-xl border">
      {label && (
        <figcaption className="bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground">
          {label}
        </figcaption>
      )}
      <pre className="overflow-x-auto whitespace-pre-wrap break-words bg-slate-900 p-3 font-mono text-[13px] leading-relaxed text-slate-100">
        <code>{highlightJava(code)}</code>
      </pre>
    </figure>
  );
}

/** 範例先行：逐行標註（subgoal label），標註寫「這行在做什麼」。 */
export function AnnotatedExample({
  lines,
}: {
  lines: { code: string; note?: string }[];
}) {
  return (
    <div className="overflow-hidden rounded-xl border">
      <div className="bg-slate-900 p-3 font-mono text-[13px] leading-relaxed text-slate-100">
        {lines.map((l, i) => (
          <div key={i} className="flex items-baseline gap-3">
            <span className="w-5 shrink-0 select-none text-right text-slate-500">{i + 1}</span>
            <span className="min-w-0">
              <code className="whitespace-pre-wrap break-words">{highlightJava(l.code) || " "}</code>
              {l.note && (
                <span className="block font-sans text-xs leading-relaxed text-emerald-300">
                  ↳ {l.note}
                </span>
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- 小關卡共用：回饋與提示階梯 ---------- */

type Feedback = { ok: boolean; text: string } | null;

function FeedbackBox({ feedback }: { feedback: Feedback }) {
  if (!feedback) return null;
  return (
    <p
      role="status"
      className={`rounded-xl border p-3 text-sm leading-relaxed ${
        feedback.ok
          ? "border-emerald-500/50 bg-emerald-500/10"
          : "border-amber-500/50 bg-amber-500/10"
      }`}
    >
      {feedback.ok ? "✅ " : "🤔 "}
      {feedback.text}
    </p>
  );
}

function HintLadder({ hints, attempts }: { hints: string[]; attempts: number }) {
  const [shown, setShown] = useState(0);
  if (hints.length === 0) return null;
  return (
    <div className="space-y-2">
      {hints.slice(0, shown).map((h, i) => (
        <p key={i} className="rounded-xl bg-muted p-3 text-sm leading-relaxed">
          💡 提示 {i + 1}：{h}
        </p>
      ))}
      {shown < hints.length && (
        <button
          type="button"
          onClick={() => setShown((v) => v + 1)}
          className="min-h-11 rounded-xl border px-4 py-2 text-sm font-medium"
        >
          {attempts === 0 ? "先自己想想，需要時看提示" : `看提示（${shown + 1}/${hints.length}）`}
        </button>
      )}
    </div>
  );
}

export function ChallengeShell({
  title,
  minutes,
  children,
  done,
}: {
  title: string;
  minutes: string;
  children: ReactNode;
  done: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border-2 p-4 ${done ? "border-emerald-500/60" : "border-primary/40"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">
          🎯 小關卡：{title} {done && <span className="text-emerald-600">完成 ✓</span>}
        </h3>
        <span className="text-xs text-muted-foreground">約 {minutes}</span>
      </div>
      <div className="mt-3 space-y-3">{children}</div>
    </div>
  );
}

/* ---------- 預測輸出 / 觀念選擇題（選項對應迷思，答錯點名迷思） ---------- */

export interface ChoiceOption {
  text: string;
  /** 答錯時點名的迷思；正解選項放答對說明 */
  feedback: string;
}

export function ChoiceChallenge({
  question,
  options,
  answerIndex,
  hints = [],
  onDone,
}: {
  question: ReactNode;
  options: ChoiceOption[];
  answerIndex: number;
  hints?: string[];
  onDone?: () => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const [attempts, setAttempts] = useState(0);
  const done = picked === answerIndex;
  return (
    <div className="space-y-3">
      <div>{question}</div>
      <div className="grid gap-2">
        {options.map((o, i) => (
          <button
            key={i}
            type="button"
            disabled={done}
            onClick={() => {
              setPicked(i);
              if (i !== answerIndex) setAttempts((v) => v + 1);
              else onDone?.();
            }}
            className={`min-h-11 rounded-xl border px-4 py-2 text-left text-[15px] transition ${
              picked === i
                ? i === answerIndex
                  ? "border-emerald-500 bg-emerald-500/10 font-medium"
                  : "border-amber-500 bg-amber-500/10"
                : "hover:border-primary/60"
            }`}
          >
            {o.text}
          </button>
        ))}
      </div>
      <FeedbackBox
        feedback={
          picked === null
            ? null
            : { ok: done, text: options[picked].feedback }
        }
      />
      {!done && <HintLadder hints={hints} attempts={attempts} />}
    </div>
  );
}

/* ---------- 逐步填空（1–3 空，前端比對，容許等價寫法） ---------- */

export interface BlankSpec {
  /** 可接受答案（正規化空白後比對） */
  accept: string[];
  placeholder: string;
  /** 答錯時的迷思提示 */
  wrongHint: string;
}

const normalize = (s: string) => s.replace(/\s+/g, "").replace(/；/g, ";").toLowerCase();

export function FillBlankChallenge({
  intro,
  template,
  blanks,
  hints = [],
  successText,
  onDone,
}: {
  intro: ReactNode;
  /** 以 ___ 標記空格的程式碼範本 */
  template: string;
  blanks: BlankSpec[];
  hints?: string[];
  successText: string;
  onDone?: () => void;
}) {
  const segments = useMemo(() => template.split("___"), [template]);
  const [values, setValues] = useState<string[]>(() => blanks.map(() => ""));
  const [checked, setChecked] = useState<boolean[] | null>(null);
  const [attempts, setAttempts] = useState(0);
  const done = checked !== null && checked.every(Boolean);

  const check = () => {
    const result = blanks.map((b, i) =>
      b.accept.some((a) => normalize(a) === normalize(values[i])),
    );
    setChecked(result);
    if (result.every(Boolean)) onDone?.();
    else setAttempts((v) => v + 1);
  };

  return (
    <div className="space-y-3">
      <div>{intro}</div>
      <div className="overflow-x-auto rounded-xl bg-slate-900 p-3 font-mono text-[13px] leading-loose text-slate-100">
        {segments.map((seg, i) => (
          <span key={i}>
            <span className="whitespace-pre-wrap">{highlightJava(seg)}</span>
            {i < blanks.length && (
              <input
                value={values[i]}
                disabled={done}
                onChange={(e) => {
                  const next = [...values];
                  next[i] = e.target.value;
                  setValues(next);
                  setChecked(null);
                }}
                placeholder={blanks[i].placeholder}
                aria-label={`空格 ${i + 1}`}
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                className={`mx-1 inline-block w-36 rounded-md border-2 bg-slate-800 px-2 py-0.5 font-mono text-[13px] text-amber-200 outline-none ${
                  checked === null
                    ? "border-primary/70"
                    : checked[i]
                      ? "border-emerald-500"
                      : "border-amber-500"
                }`}
              />
            )}
          </span>
        ))}
      </div>
      {!done && (
        <button
          type="button"
          onClick={check}
          className="min-h-11 rounded-xl bg-primary px-5 py-2 font-medium text-primary-foreground"
        >
          檢查
        </button>
      )}
      <FeedbackBox
        feedback={
          checked === null
            ? null
            : done
              ? { ok: true, text: successText }
              : {
                  ok: false,
                  text: blanks
                    .map((b, i) => (checked[i] ? null : `空格 ${i + 1}：${b.wrongHint}`))
                    .filter(Boolean)
                    .join(" "),
                }
        }
      />
      {!done && <HintLadder hints={hints} attempts={attempts} />}
    </div>
  );
}

/* ---------- Parsons 排序（手機點選替代拖拉：點一行選取，再點目標位置插入） ---------- */

export function ParsonsChallenge({
  intro,
  lines,
  distractor,
  hints = [],
  successText,
  onDone,
}: {
  intro: ReactNode;
  /** 正確順序的程式行 */
  lines: string[];
  /** 干擾行（不屬於正確程式，學員要自己排除——點 ✕ 移除） */
  distractor?: string;
  hints?: string[];
  successText: string;
  onDone?: () => void;
}) {
  const initial = useMemo(() => {
    // 固定打亂順序（不用 random，截圖與測試可重現）：奇偶交錯再反轉
    const all = distractor ? [...lines, distractor] : [...lines];
    const shuffled = [
      ...all.filter((_, i) => i % 2 === 1),
      ...all.filter((_, i) => i % 2 === 0),
    ].reverse();
    return shuffled.map((text, i) => ({ id: i, text }));
  }, [lines, distractor]);
  const [order, setOrder] = useState(initial);
  const [selected, setSelected] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [attempts, setAttempts] = useState(0);
  const done = feedback?.ok === true;

  const move = (from: number, to: number) => {
    const next = [...order];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setOrder(next);
    setFeedback(null);
  };

  const check = () => {
    const texts = order.map((o) => o.text);
    if (texts.length === lines.length && texts.every((t, i) => t === lines[i])) {
      setFeedback({ ok: true, text: successText });
      onDone?.();
      return;
    }
    setAttempts((v) => v + 1);
    // 點名第一個放錯的位置，不直接給完整答案
    let firstWrong = texts.findIndex((t, i) => t !== lines[i]);
    if (firstWrong === -1) firstWrong = lines.length;
    setFeedback({
      ok: false,
      text:
        distractor && texts.includes(distractor)
          ? "程式裡混進了一行不屬於這段邏輯的干擾行，先想想哪一行跟目標無關，用 ✕ 把它移除。"
          : `前 ${firstWrong} 行順序正確，第 ${firstWrong + 1} 行放錯了——想想這一步執行時，前面需要先準備好什麼。`,
    });
  };

  return (
    <div className="space-y-3">
      <div>{intro}</div>
      <p className="text-sm text-muted-foreground">
        操作：點一行選取，再點另一行把它移到那個位置；也可以用 ↑↓ 微調。
      </p>
      <ol className="space-y-2">
        {order.map((item, i) => (
          <li
            key={item.id}
            className={`flex items-center gap-2 rounded-xl border p-2 ${
              selected === i ? "border-primary bg-primary/10" : ""
            }`}
          >
            <button
              type="button"
              disabled={done}
              onClick={() => {
                if (selected === null) setSelected(i);
                else if (selected === i) setSelected(null);
                else {
                  move(selected, i);
                  setSelected(null);
                }
              }}
              className="min-h-11 min-w-0 flex-1 rounded-lg bg-slate-900 px-3 py-2 text-left font-mono text-[12px] text-slate-100"
            >
              <code className="whitespace-pre-wrap break-words">{highlightJava(item.text)}</code>
            </button>
            <div className="flex shrink-0 flex-col gap-1">
              <button
                type="button"
                aria-label="上移"
                disabled={done || i === 0}
                onClick={() => move(i, i - 1)}
                className="rounded-md border px-2 py-0.5 text-sm disabled:opacity-30"
              >
                ↑
              </button>
              <button
                type="button"
                aria-label="下移"
                disabled={done || i === order.length - 1}
                onClick={() => move(i, i + 1)}
                className="rounded-md border px-2 py-0.5 text-sm disabled:opacity-30"
              >
                ↓
              </button>
            </div>
            {distractor && (
              <button
                type="button"
                aria-label="移除這一行"
                disabled={done}
                onClick={() => {
                  setOrder(order.filter((_, j) => j !== i));
                  setSelected(null);
                  setFeedback(null);
                }}
                className="shrink-0 rounded-md border px-2 py-1 text-sm text-muted-foreground"
              >
                ✕
              </button>
            )}
          </li>
        ))}
      </ol>
      {!done && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={check}
            className="min-h-11 rounded-xl bg-primary px-5 py-2 font-medium text-primary-foreground"
          >
            檢查順序
          </button>
          <button
            type="button"
            onClick={() => {
              setOrder(initial);
              setSelected(null);
              setFeedback(null);
            }}
            className="min-h-11 rounded-xl border px-4 py-2 text-sm"
          >
            重置
          </button>
        </div>
      )}
      <FeedbackBox feedback={feedback} />
      {!done && <HintLadder hints={hints} attempts={attempts} />}
    </div>
  );
}

/* ---------- 馬達輸出滑桿試玩（先預測、再操作驗證；含慣性滑行） ---------- */

export function MotorSliderPlayground() {
  const [power, setPower] = useState(0);
  const [speed, setSpeed] = useState(0); // m/s，穩態約 power*3
  const [distance, setDistance] = useState(0);
  const [running, setRunning] = useState(false);
  const stateRef = useRef({ speed: 0, distance: 0, power: 0 });
  stateRef.current.power = power;

  const toggle = () => {
    if (running) {
      setRunning(false);
      return;
    }
    setRunning(true);
    const startedAt = performance.now();
    let last = startedAt;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      // 一階慣性：速度朝穩態靠近，power 歸零後滑行衰減（與模擬同型）
      const target = s.power * 3;
      s.speed += (target - s.speed) * Math.min(1, dt * 2.2);
      s.distance += s.speed * dt;
      setSpeed(s.speed);
      setDistance(s.distance);
      if (now - startedAt < 30000) requestAnimationFrame(tick);
      else setRunning(false);
    };
    requestAnimationFrame(tick);
  };

  const reset = () => {
    stateRef.current = { speed: 0, distance: 0, power };
    setSpeed(0);
    setDistance(0);
  };

  const pct = Math.min(100, Math.max(0, (distance / 5) * 100));
  return (
    <div className="space-y-3 rounded-2xl border-2 border-primary/40 p-4">
      <h3 className="font-bold">🎚️ 試玩：馬達輸出滑桿</h3>
      <p className="text-sm leading-relaxed">
        先猜：把輸出拉到 <code className="font-mono">0.5</code> 按開始，機器人會多快？
        再拉回 <code className="font-mono">0</code>，它會立刻停住，還是滑行一段？
      </p>
      <div className="relative h-14 overflow-hidden rounded-xl bg-muted">
        <div
          className="absolute bottom-1 text-3xl transition-none"
          style={{ left: `calc(${pct}% - 18px)` }}
          aria-hidden="true"
        >
          🤖
        </div>
        <div className="absolute bottom-0 left-[60%] h-full border-l-2 border-dashed border-emerald-500">
          <span className="ml-1 text-xs font-medium text-emerald-600">目標 3m</span>
        </div>
        <span className="absolute right-2 top-1 text-xs text-muted-foreground">練習區 5m</span>
      </div>
      <label className="block text-sm font-medium">
        輸出 power = <span className="font-mono">{power.toFixed(2)}</span>
        <input
          type="range"
          min={-1}
          max={1}
          step={0.05}
          value={power}
          onChange={(e) => setPower(Number(e.target.value))}
          className="mt-1 w-full accent-primary"
          aria-label="馬達輸出"
        />
      </label>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button
          type="button"
          onClick={toggle}
          className="min-h-11 rounded-xl bg-primary px-5 py-2 font-medium text-primary-foreground"
        >
          {running ? "暫停" : "開始"}
        </button>
        <button
          type="button"
          onClick={reset}
          className="min-h-11 rounded-xl border px-4 py-2"
        >
          重置位置
        </button>
        <span className="font-mono">
          速度 {speed.toFixed(2)} m/s・已走 {distance.toFixed(2)} m
        </span>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        觀察重點：輸出歸零後速度不是瞬間變 0，而是慢慢衰減——這段滑行就是本課綜合挑戰要對付的慣性。
        試著只用滑桿停在 3m 線上，體會為什麼需要「越接近目標、輸出越小」。
      </p>
    </div>
  );
}

// FRC 培訓缺口模擬器（2026-12-15）：配電/氣動、比賽實務、公關行政。
// 情境決策、排序與計算判定；實體技能仍由課程簽核把關，不假裝網站能取代。
import { useMemo, useState } from "react";
import type { SimProps } from "./sim-logic";
import {
  bestPick,
  breakerChoiceSafe,
  canChainValid,
  criticalPathDays,
  cylinderForceLbf,
  cylinderMeetsLoad,
  pneumaticPressuresSafe,
  scenarioResult,
  sequenceResult,
  voltageDropVolts,
  withinTolerance,
} from "./gap-sim-logic";
import { SimFeedback, SimShell, simButtonClass, simInputClass, simRangeClass, simSecondaryButtonClass, useSimPass } from "./shared";

type Question = { id: string; prompt: string; options: Array<{ id: string; label: string }>; answer: string; why: string };

function ScenarioSim({ title, goal, questions, onPass, onAttempt }: SimProps & { title: string; goal: string; questions: Question[] }) {
  const { passed, pass } = useSimPass(onPass);
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState("");
  const [attempts, setAttempts] = useState(0);
  const answerKey = useMemo(() => Object.fromEntries(questions.map((q) => [q.id, q.answer])), [questions]);
  const submit = () => {
    const result = scenarioResult(selections, answerKey);
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);
    if (result.passed) {
      setFeedback("全部決策正確。注意：網站判定的是觀念與流程，實體操作仍要依課程任務簽核。");
      pass({ correct: result.correct, total: result.total, attempts: nextAttempts });
    } else {
      const wrong = questions.filter((q) => selections[q.id] !== q.answer);
      setFeedback(`答對 ${result.correct}/${result.total}。先修正：${wrong.map((q) => q.why).join("；")}`);
      onAttempt?.({ correct: result.correct, total: result.total, attempts: nextAttempts });
    }
  };
  return (
    <SimShell title={title} goal={goal} passed={passed}>
      <div className="space-y-4">
        {questions.map((q, qi) => (
          <fieldset key={q.id} className="space-y-2 rounded-xl border p-3">
            <legend className="px-1 text-sm font-medium">{qi + 1}. {q.prompt}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {q.options.map((option) => (
                <label key={option.id} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${selections[q.id] === option.id ? "border-blue-600 bg-blue-50 dark:bg-blue-950" : ""}`}>
                  <input type="radio" name={`${title}-${q.id}`} checked={selections[q.id] === option.id} onChange={() => setSelections((s) => ({ ...s, [q.id]: option.id }))} className="h-5 w-5 shrink-0" />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <button type="button" className={simButtonClass} onClick={submit}>送出判定</button>
        <SimFeedback kind={passed ? "ok" : "warn"} text={feedback} />
      </div>
    </SimShell>
  );
}

function SequenceSim({ title, goal, items, expected, hint, onPass, onAttempt }: SimProps & {
  title: string; goal: string; items: Array<{ id: string; label: string }>; expected: string[]; hint: string;
}) {
  const { passed, pass } = useSimPass(onPass);
  const [selected, setSelected] = useState<string[]>([]);
  const [feedback, setFeedback] = useState("");
  const [attempts, setAttempts] = useState(0);
  const label = (id: string) => items.find((i) => i.id === id)?.label ?? id;
  const submit = () => {
    const result = sequenceResult(selected, expected);
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);
    if (result.passed) {
      setFeedback("順序正確。現場執行時仍要依當季規則與幹部指示確認。");
      pass({ correct: result.correct, total: result.total, attempts: nextAttempts });
    } else {
      setFeedback(`目前 ${result.correct}/${result.total} 個位置正確。提示：${hint}`);
      onAttempt?.({ correct: result.correct, total: result.total, attempts: nextAttempts });
    }
  };
  return (
    <SimShell title={title} goal={goal} passed={passed}>
      <p className="text-sm text-muted-foreground">依正確順序點選；點錯可用清除重排。</p>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => (
          <button key={item.id} type="button" disabled={selected.includes(item.id)} className={simSecondaryButtonClass} onClick={() => setSelected((s) => [...s, item.id])}>{item.label}</button>
        ))}
      </div>
      <ol className="list-decimal space-y-1 rounded-xl border p-3 pl-8 text-sm">
        {selected.length === 0 ? <li className="list-none text-muted-foreground">尚未選擇</li> : selected.map((id) => <li key={id}>{label(id)}</li>)}
      </ol>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={simButtonClass} disabled={selected.length !== expected.length} onClick={submit}>送出判定</button>
        <button type="button" className={simSecondaryButtonClass} onClick={() => setSelected([])}>清除重排</button>
      </div>
      <SimFeedback kind={passed ? "ok" : "warn"} text={feedback} />
    </SimShell>
  );
}

const q = (id: string, prompt: string, options: string[], answerIndex: number, why: string): Question => ({
  id, prompt, options: options.map((label, i) => ({ id: String(i), label })), answer: String(answerIndex), why,
});

export function PowerPathSim(props: SimProps) {
  return <SequenceSim {...props} title="電源路徑排序" goal="排出電池到馬達控制器的安全電源路徑，並辨認控制訊號不是主電源。" hint="先隔離與保護，再分配；roboRIO 供電與 CAN 訊號分開想。"
    items={[
      { id: "controller", label: "馬達控制器" }, { id: "battery", label: "12V 電池" }, { id: "pdh", label: "PDH/PDP 分支保護" },
      { id: "main", label: "120A 主斷路器" }, { id: "motor", label: "馬達" },
    ]} expected={["battery", "main", "pdh", "controller", "motor"]} />;
}

export function BreakerWireSim(props: SimProps) {
  const { passed, pass } = useSimPass(props.onPass);
  const [breaker, setBreaker] = useState(30);
  const [wireRating, setWireRating] = useState(40);
  const [drop, setDrop] = useState("");
  const [feedback, setFeedback] = useState("");
  const expectedDrop = voltageDropVolts(35, 0.004, 3);
  const submit = () => {
    const safe = breakerChoiceSafe(35, breaker, wireRating);
    const calc = withinTolerance(Number(drop), expectedDrop, 0.05);
    if (safe && calc) { setFeedback(`正確：保護涵蓋 35A 負載且不超過導線額定；壓降約 ${expectedDrop.toFixed(2)}V。`); pass({ breaker, wireRating, voltageDrop: expectedDrop }); }
    else { setFeedback(`尚未正確：${!safe ? "breaker 必須至少涵蓋負載且不能大於導線額定；" : ""}${!calc ? "壓降用 V=I×R×來回長度計算。" : ""}`); props.onAttempt?.({ breaker, wireRating }); }
  };
  return <SimShell title="斷路器、線徑與壓降" goal="負載 35A、導線每公尺 0.004Ω、來回 3m；選安全保護並算壓降。" passed={passed}>
    <label className="block text-sm">Breaker：{breaker}A<input className={simRangeClass} type="range" min="10" max="60" step="10" value={breaker} aria-valuetext={`${breaker} A`} onChange={(e) => setBreaker(Number(e.target.value))} /></label>
    <label className="block text-sm">導線額定：{wireRating}A<input className={simRangeClass} type="range" min="20" max="60" step="10" value={wireRating} aria-valuetext={`${wireRating} A`} onChange={(e) => setWireRating(Number(e.target.value))} /></label>
    <label className="block text-sm">壓降（V）<input className={simInputClass} inputMode="decimal" value={drop} onChange={(e) => setDrop(e.target.value)} /></label>
    <button type="button" className={simButtonClass} onClick={submit}>送出判定</button><SimFeedback kind={passed ? "ok" : "warn"} text={feedback} />
  </SimShell>;
}

export function ConnectorCheckSim(props: SimProps) {
  return <ScenarioSim {...props} title="壓接與線束檢查" goal="判斷哪些接法能上場、哪些必須重做。" questions={[
    q("strip", "剝線後銅絲被剪斷數股，最合適處置？", ["用膠帶包住繼續用", "剪掉重剝並重新壓接", "把 breaker 加大補償", "只在比賽時降低輸出"], 1, "受損導體要重做，不能靠保護或輸出掩蓋"),
    q("pull", "壓接完成後第一個基本驗證？", ["輕拉確認端子不鬆脫", "直接全速運轉馬達", "把線束全部束死固定", "量測 CAN 終端電阻"], 0, "先做機械拉力與外觀檢查"),
    q("strain", "活動機構旁線束應如何處理？", ["拉到最緊避免晃動", "任意垂落方便維修", "預留服務迴圈並做應力釋放", "與氣管綁成一束共用固定"], 2, "活動處需要服務迴圈與應力釋放"),
    q("label", "兩端標籤最重要的用途？", ["讓線束顏色更整齊", "快速追蹤來源、去向與維修", "取代所有電路圖紀錄", "證明線徑符合規則"], 1, "標籤是故障追蹤與交接工具"),
  ]} />;
}

export function CanChainSim(props: SimProps) {
  const { passed, pass } = useSimPass(props.onPass);
  const [topology, setTopology] = useState("star");
  const [terminations, setTerminations] = useState(1);
  const [duplicate, setDuplicate] = useState(true);
  const [swapped, setSwapped] = useState(false);
  const [feedback, setFeedback] = useState("");
  const submit = () => {
    const valid = canChainValid({ deviceIds: duplicate ? [1, 2, 2, 5] : [1, 2, 3, 5], topology, terminations, yellowGreenSwapped: swapped });
    if (valid) { setFeedback("正確：唯一 ID、串鏈、兩端終端、黃綠線未反接。"); pass({ topology, terminations }); }
    else { setFeedback("尚未正確：逐項檢查唯一 ID、串鏈拓撲、兩個終端與黃/綠線方向。"); props.onAttempt?.({ topology, terminations, duplicate, swapped }); }
  };
  return <SimShell title="CAN 串鏈診斷" goal="把有重複 ID、星狀分支與終端不足的 CAN 網路修到可上場狀態。" passed={passed}>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm">拓撲<select className={simInputClass} value={topology} onChange={(e) => setTopology(e.target.value)}><option value="star">星狀分支</option><option value="daisy-chain">串鏈 daisy-chain</option></select></label>
      <label className="text-sm">終端數量<select className={simInputClass} value={terminations} onChange={(e) => setTerminations(Number(e.target.value))}><option value="0">0</option><option value="1">1</option><option value="2">2</option><option value="3">3</option></select></label>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={duplicate} onChange={(e) => setDuplicate(e.target.checked)} className="h-5 w-5" />保留重複 CAN ID</label>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={swapped} onChange={(e) => setSwapped(e.target.checked)} className="h-5 w-5" />黃綠線反接</label>
    </div>
    <button type="button" className={simButtonClass} onClick={submit}>送出判定</button><SimFeedback kind={passed ? "ok" : "warn"} text={feedback} />
  </SimShell>;
}

export function SensorSignalSim(props: SimProps) {
  return <ScenarioSim {...props} title="感測器介面配對" goal="依訊號型態選介面，並避開供電與雜訊陷阱。" questions={[
    q("limit", "機械限位開關只有開/關，最直接介面？", ["Analog Input", "Digital Input", "Ethernet", "PWM Output"], 1, "二值開關用 DIO"),
    q("encoder", "需要位置與速度回授的馬達編碼器通常經由？", ["馬達控制器或 DIO 計數", "電池主電源線", "氣動電磁閥通道", "無線電天線"], 0, "編碼器回授進控制器或數位計數"),
    q("camera", "Limelight 類視覺裝置主要資料通道？", ["I2C", "PWM", "Ethernet/NetworkTables", "類比電壓"], 2, "視覺資料走網路"),
    q("noise", "感測器讀值受馬達雜訊干擾，優先檢查？", ["加大主斷路器", "接地、走線分離與連接器", "提高氣壓", "刪除所有濾波"], 1, "先查接地、走線與連接品質"),
  ]} />;
}

export function PneumaticPressureSim(props: SimProps) {
  const { passed, pass } = useSimPass(props.onPass);
  const [storage, setStorage] = useState(130); const [working, setWorking] = useState(70); const [relief, setRelief] = useState(125);
  const [vented, setVented] = useState(false); const [feedback, setFeedback] = useState("");
  const submit = () => {
    const safe = pneumaticPressuresSafe(storage, working, relief);
    if (safe && vented) { setFeedback("正確：儲壓 ≤120 psi、工作壓 ≤60 psi、洩壓閥約 125 psi，且維修前已洩壓確認。"); pass({ storage, working, relief }); }
    else { setFeedback(`尚未正確：${!safe ? "檢查 120/60/125 psi 三個界線；" : ""}${!vented ? "維修前必須開 vent 並確認壓力表歸零。" : ""}`); props.onAttempt?.({ storage, working, relief, vented }); }
  };
  return <SimShell title="氣壓安全設定" goal="把儲壓、工作壓與洩壓閥調到 FRC 教學安全界線，維修前完成洩壓。" passed={passed}>
    {[["儲壓 psi", storage, setStorage], ["工作壓 psi", working, setWorking], ["洩壓閥 psi", relief, setRelief]].map(([label, value, setter]) => (
      <label key={String(label)} className="block text-sm">{String(label)}：{String(value)}<input className={simRangeClass} type="range" min="0" max="150" step="5" value={Number(value)} aria-valuetext={`${String(value)} psi`} onChange={(e) => (setter as (n: number) => void)(Number(e.target.value))} /></label>
    ))}
    <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={vented} onChange={(e) => setVented(e.target.checked)} className="h-5 w-5" />已開 vent 並確認壓力表歸零，才開始維修</label>
    <button type="button" className={simButtonClass} onClick={submit}>送出判定</button><SimFeedback kind={passed ? "ok" : "warn"} text={feedback} />
  </SimShell>;
}

export function CylinderForceSim(props: SimProps) {
  const { passed, pass } = useSimPass(props.onPass);
  const [bore, setBore] = useState(1); const [pressure, setPressure] = useState(60); const [force, setForce] = useState(""); const [feedback, setFeedback] = useState("");
  const expected = cylinderForceLbf(bore, pressure);
  const submit = () => {
    const calc = withinTolerance(Number(force), expected, Math.max(2, expected * 0.05));
    const enough = cylinderMeetsLoad(bore, pressure, 80, 1.5);
    if (calc && enough) { setFeedback(`正確：理論推力約 ${expected.toFixed(0)} lbf，足以以 1.5 倍安全係數推動 80 lbf 負載。`); pass({ bore, pressure, force: Math.round(expected) }); }
    else { setFeedback(`尚未正確：${!calc ? "用 F=P×π×(bore/2)² 計算；" : ""}${!enough ? "目前推力未達 80 lbf 的 1.5 倍，需加大缸徑或在合法範圍調整壓力。" : ""}`); props.onAttempt?.({ bore, pressure }); }
  };
  return <SimShell title="氣缸推力選型" goal="負載 80 lbf、安全係數 1.5；選缸徑/工作壓並算理論推力。" passed={passed}>
    <label className="block text-sm">缸徑：{bore} inch<input className={simRangeClass} type="range" min="0.75" max="2.5" step="0.25" value={bore} aria-valuetext={`${bore} inch`} onChange={(e) => setBore(Number(e.target.value))} /></label>
    <label className="block text-sm">工作壓：{pressure} psi<input className={simRangeClass} type="range" min="20" max="60" step="5" value={pressure} aria-valuetext={`${pressure} psi`} onChange={(e) => setPressure(Number(e.target.value))} /></label>
    <label className="block text-sm">理論推力（lbf）<input className={simInputClass} inputMode="decimal" value={force} onChange={(e) => setForce(e.target.value)} /></label>
    <button type="button" className={simButtonClass} onClick={submit}>送出判定</button><SimFeedback kind={passed ? "ok" : "warn"} text={feedback} />
  </SimShell>;
}

export function FaultTreeSim(props: SimProps) {
  return <SequenceSim {...props} title="配電故障分段排查" goal="馬達不轉時依安全與證據順序排查，不亂換零件。" hint="先安全與電源，再通訊與控制，最後才換硬體。"
    items={[
      { id: "swap", label: "直接換馬達控制器" }, { id: "safe", label: "停用機器人並確認安全" }, { id: "power", label: "量測分支電源與 breaker" },
      { id: "can", label: "查 CAN ID、LED 與連接" }, { id: "code", label: "查程式輸出與 Driver Station" }, { id: "load", label: "斷開負載分段驗證" },
    ]} expected={["safe", "power", "can", "code", "load", "swap"]} />;
}

export function RuleTriageSim(props: SimProps) {
  return <ScenarioSim {...props} title="規則來源判讀" goal="分清手冊、更新、Q&A 與社群說法的證據等級。" questions={[
    q("source", "設計是否合法，最終依據？", ["社群論壇高讚回覆", "當季 Game Manual 與 Team Updates", "去年檢錄員口頭說法", "他隊照片看起來有做"], 1, "以當季手冊與正式更新為準"),
    q("qa", "Q&A 回覆與手冊文字看似衝突時？", ["選對自己有利的", "忽略 Q&A", "記錄問題並查最新更新/再提問", "直接照他隊做法"], 2, "保留證據並確認最新正式解釋"),
    q("change", "比賽前改了機構尺寸，應做什麼？", ["不用告知任何人", "重新自查並視需要 re-inspection", "只改 CAD 不量實物", "等裁判發現再說"], 1, "變更後重新確認檢錄狀態"),
    q("evidence", "規則決策紀錄最有用的內容？", ["只寫結論", "規則編號、版本、量測與照片", "隊員投票結果", "社群連結截圖"], 1, "證據要可追溯到規則與實物"),
  ]} />;
}

export function InspectionCheckSim(props: SimProps) {
  return <ScenarioSim {...props} title="檢錄自查" goal="在正式 inspection 前找出會被退回的項目。" questions={[
    q("bumper", "Bumper 有鬆動且號碼被遮住，應？", ["上場後再固定", "固定並確認號碼可辨識", "拆掉 bumper 減重", "用膠帶遮住號碼"], 1, "Bumper 固定與號碼辨識都要合格"),
    q("sharp", "外露鋒利金屬邊，正確處置？", ["提醒隊友小心即可", "倒角/包覆並重新檢查", "塗成鮮豔顏色", "藏在機構內側"], 1, "鋒利邊要實體處理"),
    q("battery", "電池固定帶鬆、端子裸露，應？", ["固定電池並絕緣端子", "比賽時用手扶", "換小電池不固定", "把端子塗油"], 0, "電池固定與端子絕緣是安全基本"),
    q("change", "檢錄後更換馬達與線路，應？", ["視變更重新自查/通知檢錄", "不需任何紀錄", "只通知隊長", "下一場再檢查"], 0, "變更可能影響檢錄合格狀態"),
  ]} />;
}

export function MatchCallSim(props: SimProps) {
  return <SequenceSim {...props} title="賽前溝通順序" goal="在有限時間內與聯盟夥伴確認計畫。" hint="先角色與 auto，再 teleop/endgame 與故障備案。"
    items={[
      { id: "end", label: "確認 endgame 與時間提醒" }, { id: "roles", label: "介紹各隊能力與角色" }, { id: "backup", label: "確認故障/防守備案" },
      { id: "auto", label: "確認 auto 起始位置與路徑" }, { id: "teleop", label: "確認 teleop 分工與動線" },
    ]} expected={["roles", "auto", "teleop", "end", "backup"]} />;
}

export function PitTriageSim(props: SimProps) {
  return <SequenceSim {...props} title="Pit 故障分流" goal="下一場前同時出現多個問題，依安全與上場必要性排序。" hint="安全先於得分；先恢復能安全上場，再追求性能。"
    items={[
      { id: "paint", label: "補外觀貼紙" }, { id: "battery", label: "換充飽電池並固定" }, { id: "sharp", label: "處理鬆脫鋒利零件" },
      { id: "can", label: "修復 CAN 斷線" }, { id: "test", label: "功能測試與檢錄自查" },
    ]} expected={["sharp", "battery", "can", "test", "paint"]} />;
}

export function ScoutDataSim(props: SimProps) {
  return <ScenarioSim {...props} title="Scouting 資料品質" goal="設計能支援策略決策、而不是只堆數字的紀錄。" questions={[
    q("field", "最有決策價值的欄位設計？", ["只記總分", "成功/嘗試、可靠性、故障與角色", "只記隊伍名氣", "每場寫長篇感想"], 1, "分母、可靠性與故障脈絡才可比較"),
    q("missing", "某場沒看到 endgame，應記錄？", ["填 0 分", "猜測成功", "標記缺失/未觀察", "複製上一場"], 2, "缺失不能假裝成失敗或成功"),
    q("bias", "避免 scouting 偏誤的方法？", ["只看強隊", "統一定義並抽查一致性", "讓一人記全部", "賽後憑印象補"], 1, "定義與一致性檢查降低偏誤"),
    q("pit", "Pit scouting 提問禮儀？", ["要求拆機證明", "簡短提問並尊重維修時間", "偷拍未公開機構", "打斷檢錄"], 1, "尊重對方時間與未公開資訊"),
  ]} />;
}

export function MatchPlanSim(props: SimProps) {
  return <ScenarioSim {...props} title="單場策略決策" goal="依聯盟能力與對手特性做分工，不三台擠同一位置。" questions={[
    q("auto", "兩位夥伴 auto 路徑重疊，應？", ["三台同時出發", "協調起始位置與路徑/備案", "取消所有 auto", "賽中再喊"], 1, "Auto 先協調避免碰撞"),
    q("defense", "何時派一台防守較合理？", ["永遠防守", "對手得分效率高且我方替代得分足夠", "只看隊伍排名", "教練心情"], 1, "防守是機會成本取捨"),
    q("end", "Endgame 前最需要確認？", ["口號", "時間、位置與失敗備案", "觀眾反應", "下一場對手"], 1, "時間與備案決定 endgame 成敗"),
    q("weak", "夥伴機構不穩，計畫應？", ["把關鍵任務全交給他", "給簡單可靠角色並準備接手", "公開責備", "不告知策略"], 1, "依可靠性分配角色"),
  ]} />;
}

export function PicklistSim(props: SimProps) {
  const candidates = [
    { id: "A", scoring: 95, reliability: 55, complement: 40, defense: 50 },
    { id: "B", scoring: 78, reliability: 92, complement: 95, defense: 70 },
    { id: "C", scoring: 85, reliability: 80, complement: 55, defense: 95 },
    { id: "D", scoring: 70, reliability: 98, complement: 70, defense: 60 },
  ];
  const { passed, pass } = useSimPass(props.onPass);
  const [choice, setChoice] = useState(""); const [feedback, setFeedback] = useState("");
  const best = bestPick(candidates);
  const submit = () => {
    if (choice === best?.id) { setFeedback("正確：不是只看最高得分，而是可靠性與互補性共同決定聯盟價值。"); pass({ choice }); }
    else { setFeedback("再想：我方已能得分但 endgame 弱，候選的可靠性與互補性權重很高。"); props.onAttempt?.({ choice }); }
  };
  return <SimShell title="Pick List 互補選擇" goal="我方得分強、endgame 弱；依得分/可靠性/互補/防守選最佳夥伴。" passed={passed}>
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="候選隊伍比較表（可左右捲動）"><table className="w-full text-sm"><caption className="sr-only">候選隊伍得分、可靠性、互補性與防守比較</caption><thead><tr><th scope="col" className="border p-2">隊伍</th><th scope="col" className="border p-2">得分</th><th scope="col" className="border p-2">可靠</th><th scope="col" className="border p-2">互補</th><th scope="col" className="border p-2">防守</th><th scope="col" className="border p-2">選</th></tr></thead>
      <tbody>{candidates.map((c) => <tr key={c.id}><th scope="row" className="border p-2 text-left font-normal">{c.id}</th><td className="border p-2">{c.scoring}</td><td className="border p-2">{c.reliability}</td><td className="border p-2">{c.complement}</td><td className="border p-2">{c.defense}</td><td className="border p-2"><input aria-label={`選 ${c.id}`} type="radio" name="pick" checked={choice === c.id} onChange={() => setChoice(c.id)} className="h-5 w-5" /></td></tr>)}</tbody></table></div>
    <button type="button" className={simButtonClass} onClick={submit}>送出判定</button><SimFeedback kind={passed ? "ok" : "warn"} text={feedback} />
  </SimShell>;
}

export function DriveReviewSim(props: SimProps) {
  return <ScenarioSim {...props} title="駕駛檢討與迭代" goal="用指標而不是感覺決定下一輪練習。" questions={[
    q("metric", "最能追蹤駕駛進步的紀錄？", ["只記勝負", "週期時間、失誤、碰撞與完成率", "只看最高分一場", "隊員投票"], 1, "過程指標比單場勝負穩定"),
    q("fault", "同一故障重複出現，應？", ["責備駕駛", "紀錄條件並分派根因修正", "忽略", "只換電池"], 1, "重複故障要進迭代清單"),
    q("practice", "練習安排較有效的是？", ["只打完整比賽", "拆解弱項短組反覆＋整合驗證", "永遠同一路線", "不休息連練"], 1, "拆解練習後要整合驗證"),
    q("real", "網站模擬與真駕駛關係？", ["網站通過等於會開", "網站練決策，真機練習仍須簽核", "真機不用練習", "只看影片即可"], 1, "真駕駛不能由網站取代"),
  ]} />;
}

export function ProjectPlanSim(props: SimProps) {
  const tasks = [
    { id: "design", days: 4, dependsOn: [] }, { id: "order", days: 3, dependsOn: ["design"] },
    { id: "build", days: 5, dependsOn: ["order"] }, { id: "media", days: 2, dependsOn: ["design"] },
    { id: "test", days: 3, dependsOn: ["build"] },
  ];
  const expected = criticalPathDays(tasks);
  const { passed, pass } = useSimPass(props.onPass);
  const [days, setDays] = useState(""); const [feedback, setFeedback] = useState("");
  const submit = () => {
    if (withinTolerance(Number(days), expected, 0)) { setFeedback(`正確：關鍵路徑 design→order→build→test 共 ${expected} 天，media 平行不延長總期。`); pass({ days: expected }); }
    else { setFeedback("再算：只加總相依鏈，平行任務取較長分支，不要全部相加。"); props.onAttempt?.({ days }); }
  };
  return <SimShell title="專案關鍵路徑" goal="Design 4天→採購3天→製作5天→測試3天；媒體2天在設計後平行。總工期幾天？" passed={passed}>
    <label className="block text-sm">總工期（天）<input className={simInputClass} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} /></label>
    <button type="button" className={simButtonClass} onClick={submit}>送出判定</button><SimFeedback kind={passed ? "ok" : "warn"} text={feedback} />
  </SimShell>;
}

export function SponsorPitchSim(props: SimProps) {
  return <ScenarioSim {...props} title="贊助提案檢查" goal="提案要誠實、可驗證、好維護關係，不誇大承諾。" questions={[
    q("claim", "提案中成效數字應？", ["估高一點較吸引人", "附來源、期間與計算方式", "只寫很多學生受益", "引用他隊數字"], 1, "數字要可追溯"),
    q("ask", "贊助需求描述較好的是？", ["給我們越多越好", "用途、金額/物資、時程與回報方式", "保證比賽冠軍", "承諾未核准曝光"], 1, "需求要具體且不保證競技結果"),
    q("thanks", "收到贊助後維護關係？", ["比賽後不用聯絡", "致謝、進度更新與成果報告", "只在需要錢時聯絡", "公開對方私人電話"], 1, "關係維護與個資保護並重"),
    q("reject", "對方婉拒時？", ["反覆施壓", "禮貌致謝並保留未來聯絡", "公開批評", "假裝已贊助"], 1, "尊重對方決定"),
  ]} />;
}

export function MediaCheckSim(props: SimProps) {
  return <ScenarioSim {...props} title="媒體發布檢查" goal="發布前確認同意、來源與無障礙。" questions={[
    q("consent", "未成年學生清楚特寫，未確認同意，應？", ["先發再說", "取得適當同意或改用不辨識畫面", "加濾鏡即可", "只發限時動態"], 1, "肖像與未成年同意先確認"),
    q("source", "使用他隊照片，最低要求？", ["裁掉浮水印", "取得許可並標示來源", "寫網路圖片", "改色後當自己的"], 1, "授權與來源標示不可省"),
    q("alt", "圖片 alt text 應？", ["寫檔名", "描述重要資訊與情境", "塞滿關鍵字", "空白"], 1, "Alt text 服務看不到圖片的人"),
    q("error", "貼文數字錯誤被指出，應？", ["刪留言", "更正並標示修正", "假裝沒看到", "改數字不說明"], 1, "透明更正建立信任"),
  ]} />;
}

export function ImpactMetricsSim(props: SimProps) {
  return <ScenarioSim {...props} title="推廣成效量測" goal="量測學習與參與品質，不灌水。" questions={[
    q("goal", "活動前先定義？", ["拍照數量", "目標族群、學習目標與成功指標", "社群按讚", "贈品數量"], 1, "先定義目標再選指標"),
    q("count", "同一學生參加三站，參與人次與不重複人數應？", ["混在一起報最大", "分開定義與呈現", "只報三倍人數", "不紀錄"], 1, "人次與人數不可混淆"),
    q("survey", "問卷設計較好的是？", ["只問滿意嗎", "前後測/具體行為與開放回饋", "引導選最高分", "必填姓名電話"], 1, "量測學習改變並保護個資"),
    q("limit", "成效報告應包含？", ["只寫成功", "方法、限制與下一步改進", "誇大推論", "刪除負面回饋"], 1, "限制與改進是證據的一部分"),
  ]} />;
}

export function AwardEvidenceSim(props: SimProps) {
  return <ScenarioSim {...props} title="獎項證據鏈" goal="把主張連到可驗證證據，而不是只講口號。" questions={[
    q("claim", "主張「影響很多學生」最需要？", ["形容詞更多", "對象、期間、參與與學習證據", "隊長保證", "照片越多越好"], 1, "主張要能被證據支撐"),
    q("story", "簡報結構較有效？", ["流水帳列活動", "問題→行動→結果→反思/下一步", "只講機器人規格", "先道歉"], 1, "故事要有因果與反思"),
    q("judge", "Judge 問到不知道的數字？", ["現場編一個", "誠實說明並指出可查紀錄", "轉移話題", "責怪隊友"], 1, "誠實與可追溯最重要"),
    q("pit", "Pit 介紹技術獎項應準備？", ["只背稿", "實物指向、設計取捨與測試證據", "誇大未完成功能", "只給社群連結"], 1, "技術主張要連到實物與測試"),
  ]} />;
}

export function EventPlanSim(props: SimProps) {
  return <SequenceSim {...props} title="活動行政流程" goal="排出活動前行政準備順序，避免現場才發現缺文件/器材。" hint="先確認人與規則，再交通器材，最後現場分工與復盤。"
    items={[
      { id: "review", label: "活動後復盤與紀錄" }, { id: "people", label: "確認參加名單與緊急聯絡" }, { id: "pack", label: "依清單打包並點交器材" },
      { id: "rules", label: "確認活動規則、文件與報名" }, { id: "roles", label: "分配現場角色與集合點" }, { id: "travel", label: "確認交通、住宿與時間" },
    ]} expected={["rules", "people", "travel", "pack", "roles", "review"]} />;
}

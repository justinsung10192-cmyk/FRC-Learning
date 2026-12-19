// command-3 射球序列（綜合課，階段 4，新序 26）。
// 綜合挑戰＝下方模擬驗收：到速才 feed、3 球全進（限 25 秒，命中容差 ±100）。
import {
  AnnotatedExample,
  ChallengeShell,
  ChoiceChallenge,
  CodeBlock,
  ConceptCard,
  FillBlankChallenge,
  LessonHeader,
  LessonSection,
  ParsonsChallenge,
  SyntaxTable,
  Term,
} from "@/components/interactive-lesson";
import {
  FinalChallengeSection,
  InteractiveShell,
  ReviewSection,
  useChallenges,
  type InteractiveLessonProps,
} from "./scaffold";
import { FlywheelPlayground } from "./playgrounds";

const TOTAL = 6;

export default function Command3Lesson({ edition }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL);
  const is2027 = edition === "2027";
  const set = is2027 ? "setThrottle" : "set";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "2027 Commands v3 以 coroutine 表達「等到速再 feed」序列，v2 保留（alpha）；到速門檻與驗收相同。",
        "Trigger 綁定概念兩版相同；馬達輸出 setThrottle（示意）。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
    >
      <LessonHeader
        prerequisites={["飛輪 PID 守速（ir-1）", "狀態機（command-2a）", "輸送帶計數（command-1）"]}
        newConcepts={["到速才 feed 的序列條件（|誤差| ≤ 50 才送）", "射後掉速 450 RPM 與回速等待", "Trigger／序列群組表達條件流程"]}
        terms={[
          { name: "feed（送球）", definition: "indexerMotor 開啟把一顆球推進飛輪；模擬中 indexer 輸出 > 0.3 視為 feed。" },
          { name: "Trigger", definition: "監看 boolean 條件（飛輪就緒、按鈕按下），成立那刻啟動綁定的 Command。" },
          { name: "回速等待", definition: "射出一球飛輪掉速約 450 RPM，等轉速回到就緒窗口再送下一顆。" },
          { name: "CommandScheduler", definition: "排程器：每 20ms 檢查 Trigger、執行 Command。主程式每圈要呼叫 run()。" },
        ]}
        outcome="寫出到速才 feed、射後等回速的射球序列，3 球全進且不浪費球。"
        minutes="約 20 分鐘，含試玩與下方模擬驗收。"
        spiral={[
          { concept: "狀態機序列", fromLessonId: "command-2a", fromLabel: "command-2a 狀態機入門", how: "加速→就緒→送球→回速就是狀態轉移，條件是到速" },
          { concept: "條件組合", fromLessonId: "java-2a", fromLabel: "java-2a 條件判斷", how: "feed 條件＝到速 && 還有球，&& 組合兩個條件" },
          { concept: "球數計數", fromLessonId: "command-1", fromLabel: "command-1 輸送帶與計數", how: "每 feed 一顆球數減一，射完序列自己結束" },
          { concept: "就緒窗口", fromLessonId: "ir-1a", fromLabel: "ir-1a 飛輪與前饋", how: "±50 就緒判斷變成 feed 的守門條件" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  🌀 螺旋複習 ir-1：飛輪守在 3500 RPM，現在把一顆球 feed 進去，
                  轉速會發生什麼事？下一顆球何時能送？
                </p>
              }
              options={[
                {
                  text: "掉速約 450 RPM 到 3050 附近，等回速進 ±50 窗口再送下一顆",
                  feedback: "正確。球帶走能量，這就是一顆一顆送的節奏原因。",
                },
                {
                  text: "轉速不變，立刻連送三顆",
                  feedback: "連送讓後面的球一顆比一顆沒力，全部射偏。",
                },
                {
                  text: "轉速上升，因為球幫忙推",
                  feedback: "球是被加速的，能量從飛輪來，飛輪只會變慢。",
                },
                {
                  text: "飛輪停轉，要重新開機",
                  feedback: "掉速 450 不是停轉，回授會把它拉回來。",
                },
              ]}
              answerIndex={0}
              hints={["試玩裡按 feed 看掉多少。"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="opening" step="開場問題" title="先想一想：飛輪還在加速就送球，會怎樣？">
        <p>
          飛輪會守速、輸送帶存了球，這課接成射球序列。鐵律一句：
          <strong>飛輪就緒前絕對不能送球</strong>。轉速不夠球速不足，
          掉在目標前浪費一顆，嚴重時卡在射手裡。
          射出瞬間誤差超過 ±100 RPM 就打偏——順序反了，前面機構全白組。
        </p>
      </LessonSection>

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：到速才 feed——序列條件守門">
          <p>
            序列三步：加速飛輪 → 確認就緒（|誤差| ≤ 50，比命中容差 ±100 嚴留邊際）
            → 才開 indexer
            <Term name="feed" definition="indexerMotor 輸出 > 0.3 視為送球；保持開啟每 0.5 秒連送一球。" />
            送一顆。feed 條件是條件組合（螺旋 java-2a）：
            到速 <code className="font-mono">&amp;&amp;</code> 還有球
            （BallsRemaining &gt; 0），兩個都成立才送，否則 indexer 停。
          </p>
          <CodeBlock
            label="最小範例"
            code={`boolean ready = Math.abs(error) <= 50;
if (ready && ballsRemaining > 0) {
  indexerMotor.${set}(0.8);   // feed 送球
} else {
  indexerMotor.${set}(0);     // 未到速：等
}`}
          />
        </ConceptCard>

        <FlywheelPlayground />

        <ConceptCard title="觀念 2：射後掉速與回速等待">
          <p>
            每射一球掉速約 450 RPM，誤差瞬間變 450，feed 條件自動不成立、
            indexer 停下等回速——不用另外寫計時，條件守門自然形成
            「射一顆、等回速、再射一顆」節奏（螺旋 command-2a 狀態轉移）。
            反過來若 feed 條件寫太寬（如誤差 ≤ 500 就送），
            掉速後立刻連送，後面的球全部打偏。門檻留邊際：就緒用 ±50，
            命中容差 ±100。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 3：Trigger 與序列群組（實機表達方式）">
          <p>
            實機 WPILib 有兩種表達同一序列的方式：
            <Term name="Trigger" definition="把「飛輪就緒」boolean 綁上送球 Command，排程器每 20ms 檢查，成立就啟動。" />
            監看就緒條件；或 SequentialCommandGroup 排流程
            （加速指令 isFinished 查就緒 → 送球 → 等回速 → 再送）。
            兩者核心相同：每步完成條件明確且一定成立，
            實機常加超時保護防卡死。本課驗收寫 periodic() 條件守門，
            邏輯與 Trigger 完全對應——條件成立才 feed。
            注意：綁了 Trigger 沒反應，先查主程式有沒有每圈呼叫
            CommandScheduler.run()。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：射球序列 periodic（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "@Override", note: "骨架標籤" },
            { code: "public void periodic() {", note: "每 20ms 推進序列" },
            { code: "  double targetRpm = SmartDashboard.getNumber(\"TargetRpm\", 3500);", note: "目標轉速" },
            { code: "  double balls = SmartDashboard.getNumber(\"BallsRemaining\", 0);", note: "剩球數" },
            { code: "  double currentRpm = flywheelMotor.getEncoder().getVelocity();", note: "目前轉速" },
            { code: "  double error = targetRpm - currentRpm;", note: "誤差" },
            { code: "  double voltage = targetRpm / 473 + error * 0.004;", note: "ir-1 守速公式" },
            { code: "  flywheelMotor.setVoltage(MathUtil.clamp(voltage, 0, 12));", note: "飛輪輸出" },
            { code: "  if (Math.abs(error) <= 50 && balls > 0) {", note: "到速且有球才 feed" },
            { code: `    indexerMotor.${set}(0.8);`, note: "送球" },
            { code: "  } else {", note: "未到速或沒球" },
            { code: `    indexerMotor.${set}(0);`, note: "等回速／結束" },
            { code: "  }", note: "" },
            { code: "}", note: "射後掉速，條件自動關門等回速" },
          ]}
        />
        {is2027 && (
          <p className="text-sm leading-relaxed">
            2027 版（alpha）：Commands v3 coroutine 可寫「await 到速再 feed」，
            v2 Trigger 保留；門檻 ±50／命中 ±100 不變。
          </p>
        )}
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：序列條件與節奏">
        <ChallengeShell title="填空：feed 守門條件" minutes="2 分鐘" done={done[1]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：就緒門檻、邏輯運算子、indexer 送球輸出門檻概念。</p>}
            template={`if (Math.abs(error) <= ___ ___ ballsRemaining > 0) {
  indexerMotor.${set}(0.8);  // > 0.3 視為 feed
} else {
  indexerMotor.${set}(0);
}
// 射出瞬間誤差超過 ___ RPM 就打偏`}
            blanks={[
              { accept: ["50"], placeholder: "就緒門檻", wrongHint: "比命中容差嚴的就緒窗口。" },
              { accept: ["&&"], placeholder: "邏輯運算子", wrongHint: "兩個條件都要成立用哪個？" },
              { accept: ["100"], placeholder: "打偏門檻", wrongHint: "命中容差 ±?。" },
            ]}
            hints={["50、&&、100。"]}
            successText="正確。守門條件寫對，節奏自動形成。"
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ChallengeShell title="預測：feed 條件寫太寬" minutes="1 分鐘" done={done[2]}>
          <ChoiceChallenge
            question={
              <p>
                學員把 feed 條件寫成誤差 ≤ 500 就送。第一顆射出掉速 450 後，
                第二顆會怎樣？
              </p>
            }
            options={[
              {
                text: "誤差 450 仍 ≤ 500 立刻連送，射出誤差遠超 ±100 打偏",
                feedback: "正確。門檻太寬等於沒守門，連送是射球序列最常見失敗。",
              },
              {
                text: "等回速後才送，正常命中",
                feedback: "條件在掉速瞬間就成立，不會等——守門門檻決定節奏。",
              },
              {
                text: "indexer 停住不動",
                feedback: "條件成立 indexer 開著，問題是送太早不是不送。",
              },
              {
                text: "飛輪自動加速補償",
                feedback: "回授在拉轉速，但球已經送出去了，來不及。",
              },
            ]}
            answerIndex={0}
            hints={["掉速 450 與門檻 500、命中容差 100 三個數字比一比。"]}
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：射球序列三步驟" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>把射球序列排回順序。有一行干擾行要移除。</p>}
            lines={[
              "加速：前饋＋回授把飛輪拉到目標轉速，indexer 不動",
              "確認就緒：|誤差| ≤ 50 且還有球",
              "送球：feed 一顆，球數減一",
              "等回速：掉速 450 後條件關門，回到確認就緒",
            ]}
            distractor="五顆球一口氣全部 feed，靠飛輪慣性射完"
            hints={["加速→就緒→送球→回速循環。", "干擾行正是連送打偏的寫法。"]}
            successText="正確。一顆一顆送是命中率的關鍵。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="診斷：Trigger 綁好卻沒反應" minutes="1 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                實機上 Trigger 與 Command 都綁好了，機器人卻完全沒反應。
                最先檢查什麼？
              </p>
            }
            options={[
              {
                text: "主程式每個週期有沒有呼叫 CommandScheduler.run()",
                feedback: "正確。排程器沒被呼叫，Trigger 不檢查、Command 不執行，靜悄悄沒反應。",
              },
              {
                text: "電池電壓",
                feedback: "電壓不足是出力弱，不是完全沒反應。",
              },
              {
                text: "飛輪增益",
                feedback: "增益影響守速品質，不影響指令啟不啟動。",
              },
              {
                text: "球數是不是 0",
                feedback: "球數影響 feed 條件，但其他指令也該有反應。",
              },
            ]}
            answerIndex={0}
            hints={["誰每 20ms 檢查 Trigger 條件？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="螺旋變形：就緒條件永遠達不到" minutes="1 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                🌀 螺旋變形（command-2a 轉移條件＋本課）：就緒門檻寫成誤差 ≤ 5 RPM，
                飛輪震盪在 ±30 進不去，序列卡死不射球。修法是？
              </p>
            }
            options={[
              {
                text: "門檻放寬到 ±50（命中容差 ±100 內留邊際），實機再加超時保護防卡死",
                feedback: "正確。轉移條件必須一定成立得了；太嚴卡死、太寬打偏，±50 是取捨點。",
              },
              {
                text: "把 kP 開到最大硬壓誤差",
                feedback: "kP 太大震盪更大，更進不了 ±5。",
              },
              {
                text: "拿掉就緒檢查直接射",
                feedback: "那就回到不到速打偏的老問題。",
              },
              {
                text: "等久一點總會進去",
                feedback: "震盪 ±30 是穩態，等待不會自己變小。",
              },
            ]}
            answerIndex={0}
            hints={["回想狀態機轉移條件：太嚴會怎樣？"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "Math.abs(error) <= 50 && balls > 0", parts: "feed 守門條件", role: "到速且有球才送" },
          { code: `indexerMotor.${set}(0.8)`, parts: "feed 輸出", role: "> 0.3 視為送球" },
          { code: "SmartDashboard.getNumber(\"BallsRemaining\", 0)", parts: "剩球數", role: "射完結束序列" },
          { code: "new Trigger(() -> ready).onTrue(feedCommand)", parts: "Trigger 綁定", role: "條件成立啟動指令（實機）" },
          { code: "CommandScheduler.getInstance().run()", parts: "排程器", role: "每圈呼叫，Trigger 才運作" },
        ]}
        errors={[
          { message: "第一顆進、後面全偏", meaning: "feed 門檻太寬連送，沒等回速。" },
          { message: "一直不射球", meaning: "就緒門檻太嚴達不到，或 balls 讀錯。" },
          { message: "不到速就射偏", meaning: "feed 沒守門條件，或條件符號寫反。" },
          { message: "Trigger 綁好沒反應", meaning: "沒呼叫 CommandScheduler.run()。" },
        ]}
      />

      <FinalChallengeSection title="綜合挑戰：到速才 feed，3 球全進（限 25 秒）">
        <p>
          在 ShooterSubsystem.periodic() 用 ir-1 公式守速，
          |誤差| ≤ 50 且 BallsRemaining &gt; 0 才開 indexer feed。
          射出誤差超過 ±100 打偏、每球掉速 450——守門寫對，
          節奏自動一顆一顆來，25 秒內 3 球全進。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "feed 守門條件兩個部分各是什麼？門檻為什麼用 50 不用 100？",
          "射後掉速 450，程式哪裡實現了回速等待？",
          "Trigger 沒反應先查什麼？",
        ]}
        spiralNote="狀態機（command-2a）變射球序列、條件組合（java-2a）變守門條件。下一課加眼睛：Limelight 瞄準，射球條件從一個變兩個。"
        nextLesson="Limelight 入門（sensors-4a）——tv/tx/ty 觀念課。"
      />
    </InteractiveShell>
  );
}

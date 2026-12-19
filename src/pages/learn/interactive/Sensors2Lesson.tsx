// sensors-2 PID 入門完整版（綜合課，階段 2 末，含階段二螺旋綜合關）。
// 綜合挑戰＝同頁下方既有模擬驗收（4m ±0.03m、過衝 <0.3m、斜坡、12 秒）。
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
import { PidPlayground } from "./playgrounds";

const TOTAL = 6;

export default function Sensors2Lesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  const is2027 = edition === "2027";
  const set = is2027 ? "setThrottle" : "set";
  const dash = is2027 ? "Telemetry" : "SmartDashboard";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "PID 增益等可調參數改用 Tunables 發布、唯讀遙測走 Telemetry（alpha）。",
        "PID 公式、調參順序與驗收門檻和 2026 相同——控制邏輯不重寫，只換 API 表面。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
    >
      <LessonHeader
        prerequisites={["PID 直覺：誤差與 P（sensors-2a）", "迴圈累加（java-2）", "編碼器距離/速度（sensors-1）"]}
        newConcepts={["I 項：累積誤差收穩態殘差", "D 項：看速度提前煞車壓過衝", "調參流程：P→D→I，一次一個"]}
        terms={[
          { name: "積分項 I", definition: "把每圈誤差累積起來乘 kI。停不到位時累積出力慢慢長大，推完最後一點距離。" },
          { name: "微分項 D", definition: "看誤差縮小速度（或直接用速度）提前減力，像接近停車位提前鬆油門。" },
          { name: "積分飽和（windup）", definition: "被卡住時誤差持續累積，障礙排除後累積出力爆發大過衝；要限制累積範圍。" },
          { name: "前饋（feedforward）", definition: "依目標直接給預估出力補摩擦，不等誤差出現；飛輪課正式教，WPILib 建議優先於 I。" },
          { name: "PIDController", definition: "WPILib 內建 PID 類別：calculate(目前值, 目標值) 回傳出力，setTolerance/atSetpoint 判斷到位。" },
        ]}
        outcome="手寫完整 PID（P+I+D）在斜坡上開 4 公尺，停在 ±0.03 公尺、過衝小於 0.3 公尺，並說得出調參順序。"
        minutes="約 25 分鐘。手機可以做完小關卡，綜合挑戰建議用電腦寫。"
        spiral={[
          { concept: "迴圈累加", fromLessonId: "java-2", fromLabel: "java-2 迴圈", how: "計數器累加變成 integral += error × dt，每圈累積誤差" },
          { concept: "感測器回授", fromLessonId: "sensors-1", fromLabel: "sensors-1 編碼器", how: "getDistance() 給位置、getRate() 給速度，P/I/D 三項的輸入齊全" },
          { concept: "比例控制", fromLessonId: "sensors-2a", fromLabel: "sensors-2a PID 直覺", how: "P 項原樣保留，I/D 各補停不到與過衝兩塊短板" },
          { concept: "角度正規化", fromLessonId: "sensors-3", fromLabel: "sensors-3 陀螺儀", how: "轉向 PID 用 enableContinuousInput 處理跨邊界，本課先認識" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  螺旋複習 sensors-2a：斜坡上純 P 停在離目標 0.1 公尺處不動，
                  原因是？
                </p>
              }
              options={[
                {
                  text: "穩態誤差：誤差小出力小，推不贏斜坡；需要 I 項累積或前饋補上",
                  feedback: "正確。本課 I 項就是收這個尾：累積誤差讓出力慢慢長大推完最後一點。",
                },
                {
                  text: "過衝太嚴重",
                  feedback: "停在目標前沒衝過去，是停不到位不是過衝。",
                },
                {
                  text: "編碼器讀值錯誤",
                  feedback: "讀值正確，是控制律缺一項。",
                },
              ]}
              answerIndex={0}
              hints={["誤差趨近 0 時 P 出力趨近多少？斜坡需要多少出力才站得住？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：I 項——累積誤差收尾">
          <p>
            <Term name="積分項 I" definition="integral 每圈累加 error × dt（0.02 秒），出力加 kI × integral。誤差存在越久，補的力越大。" />
            的工作是消除穩態誤差：P 出力太小推不動的最後一點，累積久了就推得動。
            寫法就是螺旋 java-2 的累加器換成誤差：
          </p>
          <CodeBlock
            label="最小範例"
            code={`integral += error * 0.02;                       // 每圈累積（dt = 20ms）
integral = MathUtil.clamp(integral, -1, 1);     // 限制累積，防飽和
double power = KP * error + KI * integral;`}
          />
          <p className="text-sm leading-relaxed">
            危險是
            <Term name="積分飽和" definition="被卡住時誤差一直累積，放開瞬間累積出力爆發大過衝。對策：clamp 累積範圍、到位或被卡時 reset。" />
            ：機器人被卡住誤差持續累積，障礙一排除出力爆發。WPILib 官方建議能不用 I 就不用——
            飛輪這類系統用
            <Term name="前饋" definition="依目標直接給預估出力（例如轉速/473），不等誤差出現。飛輪課 ir-1 正式教。" />
            補摩擦更穩定，I 留作最後手段並限制累積。本課斜坡情境純 P 殘差約 0.1 公尺、
            驗收 ±0.03，I 是必需品，正好練它。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 2：D 項——看速度提前煞車">
          <p>
            <Term name="微分項 D" definition="依誤差縮小速度減力：衝向目標太快就先煞車。手刻常用 -kD × 速度（對量測值微分），避免目標突變時微分暴衝。" />
            像開車接近停車位提前鬆油門。驗收已給速度（encoder.getRate()），直接用：
            <code className="font-mono">power = kP×error + kI×integral − kD×velocity</code>。
            注意符號：往目標衝（velocity 正）要<strong>減</strong>力，所以是減 kD×velocity。
          </p>
          <p className="text-sm">
            D 的弱點是怕雜訊：感測器讀值跳動被微分放大，kD 調太高輸出抖動，所以保守調。
            三項分工記牢：<strong>P 看現在差多少（主引擎）、I 看過去累積差多少（收尾）、
            D 看縮小多快（煞車）</strong>。
          </p>
        </ConceptCard>

        <PidPlayground showID />

        <ChallengeShell title="預測：三項各管什麼" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <p>
                滑桿試玩：kP=0.6、kI=0、kD=0 停在 3.86（殘差 0.14）；
                加 kD=0.12 後還是 3.86；再加 kI=0.15 停進 4.01、過衝 0.10 通過。
                為什麼加 D 沒解決殘差？
              </p>
            }
            options={[
              {
                text: "D 只在移動時煞車，停住時速度 0、D 出力 0；殘差要靠 I 累積推完",
                feedback: "正確。D 管過衝不管殘差，I 管殘差不管過衝——三項分工不能互換。",
              },
              {
                text: "kD 還不夠大，加大就能推到目標",
                feedback: "D 項是減力不是加力，加大只會煞更兇，停更遠。",
              },
              {
                text: "D 項符號寫反了",
                feedback: "符號正確（減 kD×velocity）。停住時 velocity=0，D 本來就不出力。",
              },
              {
                text: "要先加 I 再加 D 順序才對",
                feedback: "調參順序是 P→D→I，但殘差成因與順序無關：D 停住時不出力。",
              },
            ]}
            answerIndex={0}
            hints={["停住時 velocity 是多少？D 項出力是多少？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：調參流程與 PIDController">
          <p>
            口訣：<strong>先只調 P（I、D 歸零）到快但微晃 → 加一點 D 壓搖擺 →
            還有殘差再加一點 I 或前饋</strong>。一次只動一個參數、改完就測並記錄；
            同時改兩個，調好了也不知道為什麼好，換機構又從零開始。
            參數抽成常數放 {dash} 即時調整，是比賽現場標準做法
            {is2027 ? "（2027 改 Tunables）" : ""}。
          </p>
          <CodeBlock
            label="WPILib PIDController 寫法（驗收也可用）"
            code={`PIDController pid = new PIDController(0.6, 0.15, 0.12);
pid.setTolerance(0.03);
// periodic() 每圈：
double power = MathUtil.clamp(
    pid.calculate(encoder.getDistance(), target), -1, 1);
boolean done = pid.atSetpoint();  // 誤差進容忍範圍`}
          />
          <p className="text-sm leading-relaxed">
            calculate 參數順序是（目前值, 目標值）別寫反。轉向控制加
            enableContinuousInput(-180, 180) 處理角度跨邊界（螺旋 sensors-3）。
            模擬任務要求在 periodic() 手寫三項或用 PIDController 都可——
            手寫過一次，才知道它在幫你做什麼。起始增益參考：kP≈0.6、kI≈0.15（integral clamp ±1）、kD≈0.12。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：手寫 PID（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "private double integral = 0;", note: "field 跨圈累積（螺旋 java-3a）" },
            { code: "@Override", note: "骨架標籤" },
            { code: "public void periodic() {", note: "閉迴路每 20ms 一圈" },
            { code: `  double target = ${dash}.getNumber("TargetDistance", 4);`, note: "讀目標 4 公尺" },
            { code: "  double error = target - encoder.getDistance();", note: "誤差＝目標 − 目前" },
            { code: "  integral += error * 0.02;", note: "I：累積誤差（螺旋累加器）" },
            { code: "  integral = MathUtil.clamp(integral, -1, 1);", note: "防積分飽和" },
            { code: "  double power = 0.6 * error + 0.15 * integral", note: "P + I" },
            { code: "      - 0.12 * encoder.getRate();", note: "D：速度煞車，符號是減" },
            { code: "  power = MathUtil.clamp(power, -1, 1);", note: "限幅後才給馬達" },
            { code: `  leftMotor.${set}(power);`, note: "左右同出力" },
            { code: `  rightMotor.${set}(power);` },
            { code: "}", note: "下一圈重新量測" },
          ]}
        />
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：I/D 符號與調參順序">
        <ChallengeShell title="填空：完整 PID 公式" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：累積步長、防飽和上限、D 項符號。</p>}
            template={`integral += error * ___;
integral = MathUtil.clamp(integral, -1, ___);
double power = 0.6 * error + 0.15 * integral ___ 0.12 * encoder.getRate();`}
            blanks={[
              { accept: ["0.02"], placeholder: "dt 秒", wrongHint: "periodic 每 20ms 一圈，dt 是幾秒？" },
              { accept: ["1", "1.0"], placeholder: "上限", wrongHint: "clamp 上下限對稱，下限 -1。" },
              { accept: ["-"], placeholder: "符號", wrongHint: "往目標衝太快要減力，D 項前面是加還是減？" },
            ]}
            hints={["dt=0.02；integral clamp ±1；D 是煞車所以減。"]}
            successText="正確。這就是綜合挑戰的完整公式，增益可在滑桿試玩先驗證再寫進去。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：調參流程" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>把調參步驟排回標準順序。有一行干擾行要移除。</p>}
            lines={[
              "kI、kD 歸零，只調 kP：由小加大到反應快但開始微過衝",
              "加入 kD：由小加大壓住搖擺，不讓輸出抖動",
              "檢查穩態誤差：停在容忍外再加一點 kI 或前饋",
              "記錄每組參數與結果，參數抽成常數方便現場微調",
            ]}
            distractor="三個參數同時加大，找整體感覺最好的組合"
            hints={[
              "口訣 P→D→I，一次只動一個參數。",
              "干擾行同時改三個，調好了也不知道為什麼好。",
            ]}
            successText="正確。一次一個參數＋記錄，是比賽現場調 PID 的紀律。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="預測：積分飽和" minutes="1 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                機器人被對手卡住 3 秒（誤差一直 2 公尺），integral 沒 clamp 累積到很大，
                卡住解除瞬間會發生什麼事？
              </p>
            }
            options={[
              {
                text: "積分飽和：累積出力爆發，機器人大幅過衝",
                feedback: "正確。所以 integral 要 clamp 範圍，被卡/到位時考慮 reset。I 是最後手段的原因就在這。",
              },
              {
                text: "沒事，I 項會自動歸零",
                feedback: "不會自動歸零，累積多少就補多少力，除非你 clamp 或 reset。",
              },
              {
                text: "D 項會把過衝完全抵銷",
                feedback: "D 只能煞車減緩，擋不住長時間累積的積分爆發。",
              },
              {
                text: "編譯錯誤",
                feedback: "這是執行期行為問題，編譯器看不出來。",
              },
            ]}
            answerIndex={0}
            hints={["卡住期間 integral 一直發生什麼變化？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="階段二螺旋綜合關：底盤全套診斷" minutes="3 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                🌀 階段二綜合情境：新底盤上電測試連出四個狀況——
                ①推搖桿機器人倒退 ②自動開 2.5m 只走 0.3m 就停
                ③轉向從 170° 轉到 -170° 繞了一大圈 ④斜坡停定點差 0.1m 停不到。
                四個根因依序是？
              </p>
            }
            options={[
              {
                text: "①getLeftY 忘記取負 ②換算漏除齒輪比 8.45 ③誤差沒正規化 ④純 P 穩態誤差缺 I 項",
                feedback: "全對！四課的典型錯誤一次診斷完：符號、換算、正規化、穩態誤差——這就是階段二底盤的完整除錯清單。",
              },
              {
                text: "①死區太大 ②kP 太小 ③kD 太大 ④編碼器壞了",
                feedback: "逐項想：倒退是符號問題、只走八分之一是固定倍率換算問題、繞大圈是正規化問題、差 0.1 停不到是穩態誤差。",
              },
              {
                text: "①馬達反轉沒設 ②電池沒電 ③陀螺儀漂移 ④過衝太嚴重",
                feedback: "馬達反轉會原地打轉不是倒退；八分之一是換算倍率；繞大圈不是漂移（漂移是幾度）；停不到是殘差不是過衝。",
              },
              {
                text: "四個都是 PID 增益沒調好",
                feedback: "只有④與 PID 有關。①②③分別是搖桿符號、編碼器換算、角度正規化——先修對層級再調參。",
              },
            ]}
            answerIndex={0}
            hints={["每個狀況對應本階段一課的典型錯誤，逐項配對。"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "integral += error * 0.02;", parts: "累加器／誤差×dt", role: "I 項累積，dt=20ms" },
          { code: "MathUtil.clamp(integral, -1, 1)", parts: "限幅", role: "防積分飽和" },
          { code: "- 0.12 * encoder.getRate()", parts: "減／kD×速度", role: "D 項煞車，符號是減" },
          { code: "new PIDController(0.6, 0.15, 0.12)", parts: "new／kP,kI,kD", role: "WPILib 內建 PID" },
          { code: "pid.calculate(current, target)", parts: "目前值, 目標值", role: "回傳本圈出力，順序別反" },
          { code: "pid.setTolerance(0.03) / atSetpoint()", parts: "容忍／到位判斷", role: "誤差進容忍範圍回傳 true" },
          { code: "pid.enableContinuousInput(-180, 180)", parts: "連續輸入範圍", role: "轉向 PID 跨邊界正規化" },
        ]}
        errors={[
          { message: "停在容忍外不動", meaning: "穩態誤差：加 I 或前饋，不要只加大 kP。" },
          { message: "過衝搖擺穩不住", meaning: "kP 太大或缺 D；先降 kP 再加 D。" },
          { message: "被卡後放開大暴衝", meaning: "積分飽和：integral 沒 clamp。" },
          { message: "輸出抖動", meaning: "kD 太高放大感測器雜訊，調保守。" },
          { message: "越修正越遠", meaning: "誤差方向反，或 calculate 參數順序反。" },
        ]}
      />

      <FinalChallengeSection title="正式驗收：斜坡精準停定點">
        <p>
          開到 TargetDistance（4 公尺）、停在 ±0.03 公尺內穩定 0.5 秒、過衝小於 0.3 公尺，
          限時 12 秒。地面是斜坡：power=0 往後滑，純 P 穩態誤差約 0.1 公尺必須靠 I 消除，
          D 壓過衝。先用滑桿試玩找到能過的增益，再寫進 periodic()。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "P/I/D 各看什麼？（現在/過去累積/變化速度）",
          "調參順序口訣是什麼？為什麼一次只動一個？",
          "積分飽和怎麼防？",
          "calculate() 參數順序是什麼？",
        ]}
        spiralNote="階段二完成：搖桿符號、編碼器換算、陀螺儀正規化、PID 三項合成精準底盤。PID 之後螺旋重現於飛輪守速（ir-1）、Limelight tx 轉向（sensors-4）、砲塔追蹤（turret-1）。"
        nextLesson="進球機構 Intake——底盤會動了，開始組裝得分機構。"
      />
    </InteractiveShell>
  );
}

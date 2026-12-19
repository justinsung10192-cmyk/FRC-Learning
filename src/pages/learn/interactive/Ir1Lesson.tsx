// ir-1 飛輪 PID 守速（綜合課，階段 4，新序 25）。
// 綜合挑戰＝下方模擬驗收：3500±50 RPM 穩定 1 秒（限 15 秒）。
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

export default function Ir1Lesson({ edition }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL);
  const is2027 = edition === "2027";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "2027 套件 org.wpilib.*、馬達輸出 setThrottle（示意，alpha）；前饋＋PID 公式與 3500±50 門檻相同。",
        "WPILib PIDController / SimpleMotorFeedforward 概念兩版相同，2027 類別位置以正式版為準。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
    >
      <LessonHeader
        prerequisites={["飛輪與前饋（ir-1a）", "PID 完整版 I/D（sensors-2）", "clamp 限幅（java-4）"]}
        newConcepts={["前饋＋回授相加的完整守速公式", "積分累積與防飽和（夾 integral）", "電壓 clamp 0~12 與調參順序"]}
        terms={[
          { name: "回授（Feedback）", definition: "量實際轉速、算誤差、依誤差修正輸出。誤差大補多、誤差小收。" },
          { name: "kP（比例增益）", definition: "每 1 RPM 誤差補多少伏特。本課參考值約 0.004 V/RPM。" },
          { name: "積分飽和", definition: "誤差長期存在時 integral 越累越大，誤差變小後衝過頭；要夾住 integral 範圍。" },
          { name: "clamp（限幅）", definition: "把計算值夾在硬體範圍內：電壓只能 0~12 V，用 MathUtil.clamp。" },
        ]}
        outcome="寫出前饋＋P（＋小 I）守速程式，把飛輪拉到 3500 並穩定在 ±50 內 1 秒。"
        minutes="約 22 分鐘，含試玩與下方模擬驗收。"
        spiral={[
          { concept: "PID 參數", fromLessonId: "sensors-2a", fromLabel: "sensors-2a PID 直覺", how: "kP 從底盤位置控制搬到飛輪轉速控制，量級不同要重調" },
          { concept: "I 累積", fromLessonId: "sensors-2", fromLabel: "sensors-2 PID 完整版", how: "迴圈累加誤差消長期小誤差，同樣要防積分飽和" },
          { concept: "clamp", fromLessonId: "java-4", fromLabel: "java-4 static 與多載", how: "clamp 從練習題變成電壓 0~12 與 integral 限幅" },
          { concept: "前饋", fromLessonId: "ir-1a", fromLabel: "ir-1a 飛輪與前饋", how: "前饋給 7.4 V 起點，本課回授補負載損失 90 RPM" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  🌀 螺旋複習 ir-1a：純前饋停在 3410 RPM（誤差 90）。
                  加上回授項 error × 0.004 後，電壓變多少？轉速會往哪走？
                </p>
              }
              options={[
                {
                  text: "7.4 + 90 × 0.004 = 7.76 V，轉速上升接近 3500，誤差縮小回授自動收小",
                  feedback: "正確。誤差越大補越多，接近目標自動收——這就是比例回授。",
                },
                {
                  text: "7.4 − 0.36 = 7.04 V，轉速下降",
                  feedback: "符號反了：誤差為正（轉速不足）要加電壓不是減。",
                },
                {
                  text: "電壓不變，回授只影響顯示",
                  feedback: "回授直接加進輸出電壓，才補得掉負載損失。",
                },
                {
                  text: "衝到 12 V 全速",
                  feedback: "0.36 V 的修正量級合理，不會衝滿——增益就是控制修正大小的。",
                },
              ]}
              answerIndex={0}
              hints={["先算 90 × 0.004，再想誤差正負與加減電壓的關係。"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="opening" step="開場問題" title="先想一想：只用 P、不用前饋，守得住 3500 嗎？">
        <p>
          純 P 的輸出 = 誤差 × kP。誤差接近 0 時輸出也接近 0——
          但維持 3500 RPM 需要約 7.6 V，誤差必須長期維持很大才給得出這電壓，
          結果不是到不了目標、就是 kP 開太大來回震盪。
          所以完整公式是<strong>前饋給大致電壓＋回授修誤差</strong>，缺一不可。
        </p>
      </LessonSection>

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：前饋＋回授相加">
          <p>
            完整電壓 = 前饋（targetRpm / 473）+ 回授（error × kP）。
            參考量級 kP ≈ 0.004：誤差 90 RPM 補 0.36 V，
            正好補掉負載損失；誤差 500（剛射完球掉速）補 2 V 加速回速；
            誤差進 ±50 後修正只剩 ±0.2 V，穩定不震盪。
            實機可用 WPILib 的
            <Term name="PIDController" definition="WPILib 內建 PID 計算類別；SimpleMotorFeedforward 則算前饋。概念與手刻相同。" />
            與 SimpleMotorFeedforward，輸出相加即可。
          </p>
          <CodeBlock
            label="最小範例"
            code={`double error = targetRpm - currentRpm;
double voltage = targetRpm / 473 + error * 0.004;`}
          />
        </ConceptCard>

        <FlywheelPlayground />

        <ConceptCard title="觀念 2：積分消殘差，但要防飽和">
          <p>
            P 修完可能還剩一點長期小誤差，積分項
            <code className="font-mono">integral += error * 0.02</code>
            （每圈 20ms，螺旋 sensors-2 迴圈累加）慢慢補掉。
            但加速初期誤差大，integral 會累積過頭（積分飽和），
            到速後衝過目標——所以把 integral 夾在 ±2000 內，
            積分增益給很小（約 0.00002）。本課驗收 P＋前饋就夠，
            I 是消除殘差的保險。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 3：clamp 0~12 與調參順序">
          <p>
            誤差很大時公式可能算出 15 V 或負電壓，硬體給不出來：
            <code className="font-mono">MathUtil.clamp(voltage, 0, 12)</code>
            夾住再 setVoltage（螺旋 java-4 clamp）。
            調參順序：先確認前饋大致到位 → 加 P 修誤差 → 需要才少量 I →
            震盪就降 P 或加 D。一次只改一個參數並記錄，
            四個數字一起亂調永遠不知道誰起作用。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：守速 periodic（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "private double integral = 0;", note: "field：積分跨圈累積" },
            { code: "@Override", note: "骨架標籤" },
            { code: "public void periodic() {", note: "每 20ms 守速一次" },
            { code: "  double targetRpm = SmartDashboard.getNumber(\"TargetRpm\", 3500);", note: "目標 3500" },
            { code: "  double currentRpm = flywheelMotor.getEncoder().getVelocity();", note: "目前轉速" },
            { code: "  double error = targetRpm - currentRpm;", note: "誤差" },
            { code: "  integral += error * 0.02;", note: "I 累積（每圈 20ms）" },
            { code: "  integral = MathUtil.clamp(integral, -2000, 2000);", note: "防積分飽和" },
            { code: "  double voltage = targetRpm / 473", note: "前饋 ≈ 7.4 V" },
            { code: "      + error * 0.004 + integral * 0.00002;", note: "＋P 回授＋小 I" },
            { code: "  voltage = MathUtil.clamp(voltage, 0, 12);", note: "電壓限幅" },
            { code: "  flywheelMotor.setVoltage(voltage);", note: "輸出" },
            { code: "}", note: "下一圈再量再修" },
          ]}
        />
        {is2027 && (
          <p className="text-sm leading-relaxed">
            2027 版（alpha）：SmartDashboard 改 Telemetry（示意）、套件 org.wpilib.*；
            公式、增益量級與 ±50 門檻不變。
          </p>
        )}
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：守速公式與調參">
        <ChallengeShell title="填空：完整守速公式" minutes="2 分鐘" done={done[1]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：前饋除數、P 增益量級、電壓 clamp 上限。</p>}
            template={`double voltage = targetRpm / ___ + error * ___;
voltage = MathUtil.clamp(voltage, 0, ___);
flywheelMotor.setVoltage(voltage);`}
            blanks={[
              { accept: ["473"], placeholder: "前饋除數", wrongHint: "每伏特轉速。" },
              { accept: ["0.004"], placeholder: "kP 量級", wrongHint: "誤差 90 補約 0.36 V，增益是多少？" },
              { accept: ["12"], placeholder: "電壓上限", wrongHint: "電池電壓上限幾伏特？" },
            ]}
            hints={["473、0.004、12。"]}
            successText="正確。這就是下方驗收要寫的公式骨架。"
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ChallengeShell title="預測：kP 開太大會怎樣" minutes="1 分鐘" done={done[2]}>
          <ChoiceChallenge
            question={
              <p>
                學員把 kP 從 0.004 改成 0.05（12 倍），誤差 90 時回授補 4.5 V。
                轉速會發生什麼事？
              </p>
            }
            options={[
              {
                text: "衝過 3500、誤差變負又大幅收電壓，來回震盪進不了 ±50 穩定 1 秒",
                feedback: "正確。增益太大修正過頭，震盪是 PID 最常見的調參錯誤。",
              },
              {
                text: "更快到速且更穩定",
                feedback: "快不等於穩：修正量超過需要就會過衝震盪。",
              },
              {
                text: "轉速停在 3410 不變",
                feedback: "那是沒回授的結果；kP 太大是震盪不是停滯。",
              },
              {
                text: "編譯錯誤",
                feedback: "數字合法，是調參問題不是語法問題。",
              },
            ]}
            answerIndex={0}
            hints={["誤差 90 補 4.5 V 需要嗎？衝過後誤差變號又補多少？"]}
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="診斷：integral 沒夾住" minutes="1 分鐘" done={done[3]}>
          <ChoiceChallenge
            question={
              <p>
                飛輪從靜止加速，integral 一路累積沒上限；到 3500 後轉速繼續衝到 3900
                才慢慢回來。問題與修法是？
              </p>
            }
            options={[
              {
                text: "積分飽和：加速期誤差大累積過頭，把 integral 夾在 ±2000 並給小增益",
                feedback: "正確。I 只負責消長期小誤差，不能讓它主導加速過程。",
              },
              {
                text: "前饋算錯，把 473 改小",
                feedback: "前饋正確；衝過頭是 integral 累積的存量在釋放。",
              },
              {
                text: "編碼器壞了",
                feedback: "讀值正常，是控制公式的存量問題。",
              },
              {
                text: "把 kP 開更大壓住",
                feedback: "kP 更大震盪更嚴重；先處理 integral 飽和。",
              },
            ]}
            answerIndex={0}
            hints={["加速時誤差大，integral 累了多少？到速後它還在。"]}
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：調參流程" minutes="2 分鐘" done={done[4]}>
          <ParsonsChallenge
            intro={<p>把飛輪調參的正確順序排好。有一行干擾行要移除。</p>}
            lines={[
              "先算前饋，確認轉速大致到位（差約 90 RPM）",
              "加 P 修誤差，觀察是否震盪",
              "需要時加少量 I 消長期小誤差，夾住 integral",
              "確認 ±50 窗口內穩定 1 秒，記錄參數",
            ]}
            distractor="四個參數一起調，找整體感覺最好的組合"
            hints={["一次只改一個參數。", "干擾行讓你永遠不知道誰起作用。"]}
            successText="正確。調參紀律和 sensors-2 一樣：一次一個、記錄結果。"
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="螺旋變形：電池電壓下降" minutes="1 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                🌀 螺旋變形（wpilib-2 馬達＋本課）：比賽後半電池變弱，
                同樣電壓指令實際出力下降、飛輪加速變慢。守速程式要改嗎？
              </p>
            }
            options={[
              {
                text: "不用改公式：回授看到誤差變大自動多補電壓，這正是回授的價值；流程預留加速時間",
                feedback: "正確。前饋估算會偏，但回授依實際誤差修正——這就是不能只靠前饋的原因。",
              },
              {
                text: "把目標轉速降低配合電池",
                feedback: "目標由射球距離決定，降了球就射不到；靠回授補償。",
              },
              {
                text: "把前饋除數改大",
                feedback: "改常數治標不治本，電壓還會繼續掉；回授自動適應。",
              },
              {
                text: "沒影響，馬達出力與電池無關",
                feedback: "電池變弱出力確實下降，加速變慢、守速變難。",
              },
            ]}
            answerIndex={0}
            hints={["回授看的是實際誤差，電池變化會反映在誤差上。"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "targetRpm / 473 + error * 0.004", parts: "前饋＋P", role: "完整守速電壓骨架" },
          { code: "integral += error * 0.02;", parts: "I 累積", role: "消長期小誤差（每圈 20ms）" },
          { code: "MathUtil.clamp(integral, -2000, 2000)", parts: "積分限幅", role: "防積分飽和衝過頭" },
          { code: "MathUtil.clamp(voltage, 0, 12)", parts: "電壓限幅", role: "夾在硬體範圍" },
          { code: "flywheelMotor.setVoltage(voltage)", parts: "輸出", role: "給飛輪電壓" },
        ]}
        errors={[
          { message: "停在 3410 進不了窗口", meaning: "只有前饋，缺回授補 90 RPM。" },
          { message: "轉速來回震盪 ±200", meaning: "kP 太大，降回 0.004 量級逐步調。" },
          { message: "到速後衝過頭很久才回來", meaning: "積分飽和，夾 integral、降 I 增益。" },
          { message: "到不了目標、誤差長期很大", meaning: "只用 P 不用前饋，或 kP 太小。" },
        ]}
      />

      <FinalChallengeSection title="綜合挑戰：3500±50 RPM 穩定 1 秒（限 15 秒）">
        <p>
          在 ShooterSubsystem.periodic() 讀 TargetRpm 與目前轉速，
          用前饋＋回授公式 setVoltage，把飛輪拉到 3500 並穩定在 ±50 內持續 1 秒。
          純前饋停在 3410 過不了；kP 太大震盪也過不了——量級照本課參考值。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "完整守速公式三項各負責什麼？",
          "kP 量級 0.004 是怎麼來的（誤差 90 補多少）？",
          "integral 為什麼要夾？不夾會怎樣？",
        ]}
        spiralNote="PID（sensors-2a/2）從底盤搬到飛輪、clamp（java-4）變電壓限幅。下一課把飛輪接上輸送帶：到速才 feed，射球序列。"
        nextLesson="射球序列（command-3）——3 球全進驗收。"
      />
    </InteractiveShell>
  );
}

// wpilib-2 馬達控制器（綜合課正式版，由 2026-12-19 課6樣板轉正式）。
// 綜合挑戰＝同頁下方既有模擬驗收（直行 3m ±0.15m），starter/passed_code 不動。
import {
  AnnotatedExample,
  ChallengeShell,
  ChoiceChallenge,
  CodeBlock,
  ConceptCard,
  FillBlankChallenge,
  LessonHeader,
  LessonSection,
  MotorSliderPlayground,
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

const TOTAL = 5;

export default function Wpilib2Lesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  const is2027 = edition === "2027";
  const set = is2027 ? "setThrottle" : "set";
  const dash = is2027 ? "Telemetry" : "SmartDashboard";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "馬達輸出方法 set() 改 setThrottle()（alpha 示意），比例語意相同。",
        "SmartDashboard 改 Telemetry，getNumber 方法名暫沿用（示意）。",
        "套件 org.wpilib.*、Systemcore 控制器；行為門檻與 2026 相同。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
    >
      <LessonHeader
        prerequisites={["starter 骨架解剖（wpilib-2a）", "變數、if、類別、方法呼叫（java-1a～java-4）"]}
        newConcepts={["馬達輸出是 -1.0 到 1.0 的比例", "慣性：歸零後滑行，要提前減速", "periodic() 每 20ms 被呼叫一次"]}
        terms={[
          { name: "馬達控制器", definition: "夾在程式與馬達之間的硬體，把比例換成電壓餵給馬達。" },
          { name: "差速底盤", definition: "左右各一組馬達，靠左右速度差轉向。" },
          { name: "編碼器（encoder）", definition: "量測輪子轉了多少的感測器，本課已換算成公尺。" },
          { name: "慣性滑行", definition: "出力歸零後機器人不會立刻停，還會往前滑一段。" },
          { name: "看門狗（MotorSafety）", definition: "太久沒收到新輸出就自動停馬達，防程式卡死暴衝。" },
        ]}
        outcome="寫出 DriveSubsystem 的 periodic()，讓機器人直行 3 公尺、停在 ±0.15 公尺內。"
        minutes="約 20 分鐘。手機可以做完小關卡，綜合挑戰建議用電腦寫。"
        spiral={[
          { concept: "變數與誤差", fromLessonId: "java-1a", fromLabel: "java-1a 變數與型別入門", how: "power 與 error 都是 double 盒子，公式依誤差調整出力" },
          { concept: "clamp 限幅", fromLessonId: "java-4", fromLabel: "java-4 static、多載與傳參照", how: "自己寫的 clamp 變成 MathUtil.clamp，交給馬達前先限幅" },
          { concept: "迴圈思維", fromLessonId: "java-2", fromLabel: "java-2 迴圈", how: "不用 while 等，periodic 每 20ms 重新判斷一次" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  螺旋複習方法呼叫（java-4a）：看到{" "}
                  <code className="font-mono">leftMotor.{set}(0.5);</code>，你的理解是？
                </p>
              }
              options={[
                {
                  text: `呼叫 leftMotor 這個物件的 ${set} 方法，把 0.5 當引數傳進去`,
                  feedback: "正確。物件.方法(引數) 就是 java-3a/4a 的寫法，這一課換成真馬達物件。",
                },
                {
                  text: `宣告一個叫 ${set} 的變數，值是 0.5`,
                  feedback: `常見混淆：宣告變數要寫型別（double ${set} = 0.5;）。有括號又有小數點，是在呼叫方法。`,
                },
                {
                  text: "把 leftMotor 的值改成 0.5",
                  feedback: "leftMotor 是物件不是數字，不能直接等於 0.5；要透過它的方法告訴它出力多少。",
                },
              ]}
              answerIndex={0}
              hints={["回想 java-3a：物件用小數點存取自己的方法。"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：輸出是比例，不是電壓">
          <p>
            程式不直接控制電壓，而是給
            <Term
              name="馬達控制器"
              definition="夾在程式與馬達之間的硬體（本課用 SparkMax），把 -1.0~1.0 的比例換成電壓餵給馬達。"
            />
            一個 -1.0 到 1.0 的比例：1.0 全速前進、0 停止、0.5 半速、-0.5 半速倒退。
            電池從 12.5V 掉到 11V，0.5 還是「一半出力」，程式不用跟著改。
            左右同速直行、速度不同轉向、一邊正一邊負原地旋轉——這就是差速底盤。
          </p>
          <CodeBlock
            label="最小範例"
            code={`leftMotor.${set}(0.5);   // 左馬達半速前進
rightMotor.${set}(0.5);  // 右馬達半速前進 → 直行
leftMotor.${set}(0);     // 停止出力（但還會滑行，觀念 2）`}
          />
          <p className="text-sm">
            輸出一定要限制在 -1 到 1：經過加減修正後可能超出，交給馬達前先 clamp
            （螺旋 java-4）。控制器通常會自己截斷，但依賴它等於放棄對行為的掌握。
          </p>
        </ConceptCard>

        <ChallengeShell title="預測：set(0.5) 之後呢？" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <p>
                機器人靜止時執行{" "}
                <code className="font-mono">leftMotor.{set}(0.5); rightMotor.{set}(0.5);</code>
                ，接下來最可能發生什麼？
              </p>
            }
            options={[
              {
                text: "立刻以全速的一半等速前進，不快不慢",
                feedback: "差一點：出力是半速沒錯，但機器人有質量，速度逐漸爬升到半速，不會瞬間跳到。這是慣性的另一面。",
              },
              {
                text: "逐漸加速，大約到全速的一半後維持",
                feedback: "正確。出力決定穩態速度，加速需要時間——所以停車也要預留滑行距離。",
              },
              {
                text: `只動一下就停，因為 ${set} 只執行一次`,
                feedback: `${set}() 是設定持續出力，不是推一下。設定後控制器一直維持，直到你給新值或看門狗逾時。`,
              },
              {
                text: "原地打轉，因為左右要給相反符號",
                feedback: "左右安裝朝向相反，確實有一邊要反轉——但那是建構子的骨架設定，設定完左右給同號就是直行。",
              },
            ]}
            answerIndex={1}
            hints={["騎腳踏車用力踩下去，速度是瞬間最高還是慢慢爬上去？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <MotorSliderPlayground />

        <ConceptCard title="觀念 2：慣性——停車要提前">
          <p>
            滑桿試玩應該有感覺：出力歸零，機器人還滑行一段，滑多遠跟當時速度成正比。
            全速衝向目標、到了才歸零，一定衝過頭。解法是<strong>依剩餘距離減速</strong>：
            離目標遠就快、接近就慢，到達時速度接近零，自然停得準。
            這是最原始的比例控制，PID 課會把它做完整，這一課先用直覺版。
          </p>
          <p className="text-sm">
            停止模式分 brake（主動煞車，停得快但頓）與 coast（放任滑行，平順但慢）；
            精準定位用 brake。模擬的慣性滑行是 coast 行為，先學會用減速曲線對付它。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 3：periodic() 每 20ms 被呼叫一次">
          <p>
            WPILib 排程器每 20 毫秒（每秒 50 次）呼叫你的 periodic()，
            你在裡面讀感測器、算出力、給馬達——讀→算→給，重複到比賽結束。
            所以 periodic() 裡<strong>不要寫 while 等</strong>（螺旋 java-2）：
            卡住不返回，其他子系統停擺，看門狗還會逾時停馬達。
            「等」交給排程器：這輪沒到目標，下一輪 20ms 後再檢查。
          </p>
          <p className="text-sm">
            右馬達反轉在建構子骨架設定（SparkMaxConfig.inverted(true)），
            因為左右齒輪箱鏡像安裝。設定完左右給相同輸出就是直行；
            之後查方向問題，第一個檢查它。養成習慣每週期都重新給輸出（哪怕是 0），不要給一次就放著。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：開 1 公尺停下（逐行看）">
        <p>
          先看能跑的完整寫法，目標開 1 公尺。三步節奏：
          <strong>讀誤差 → 算 power → clamp 後給馬達</strong>。綜合挑戰的 3 公尺版骨架相同。
        </p>
        <AnnotatedExample
          lines={[
            { code: "@Override", note: "骨架標籤，不用改" },
            { code: "public void periodic() {", note: "每 20ms 進來一次" },
            { code: "  double target = 1.0;", note: "目標距離 1 公尺" },
            { code: "  double error = target - encoder.getDistance();", note: "誤差＝還差多少公尺" },
            { code: "  double power = error * 0.5;", note: "出力與誤差成比例：越接近越小" },
            { code: "  power = MathUtil.clamp(power, -0.6, 0.6);", note: "限幅：最快六成出力（螺旋 clamp）" },
            { code: `  leftMotor.${set}(power);`, note: "左右給相同輸出＝直行" },
            { code: `  rightMotor.${set}(power);` },
            { code: "}", note: "返回，20ms 後再被呼叫" },
          ]}
        />
        <p className="text-sm leading-relaxed">
          為什麼停得準？誤差 1 公尺時 power 被 clamp 在 0.6；剩 0.4 公尺自動降到 0.2；
          剩 0.1 公尺只剩 0.05，慢慢爬進目標。減速是公式自動做的，不用寫一堆 if。
          <code className="font-mono">encoder.getDistance()</code> 是
          <Term
            name="編碼器"
            definition="量測輪子轉動的感測器；本課骨架已換算好，getDistance() 直接回傳已走公尺數，getRate() 回傳速度 m/s。"
          />
          讀值，骨架已換算成公尺，你不用管 ticks（編碼器課正式教換算）。
        </p>
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：從填空到自己組裝">
        <ChallengeShell title="填空：把範例改成綜合挑戰版" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={
              <p>
                綜合挑戰的目標距離從 {dash} 讀（模擬會給 3）。
                補上：讀目標、算誤差、限幅上限。
              </p>
            }
            template={`double target = ${dash}.___("TargetDistance", 3);
double error = target - encoder.___();
double power = MathUtil.clamp(error * 0.5, -0.85, ___);`}
            blanks={[
              { accept: ["getNumber"], placeholder: "方法名", wrongHint: `${dash} 讀數字的方法名想想看，get 開頭、跟 Number 有關。` },
              { accept: ["getDistance"], placeholder: "方法名", wrongHint: "要讀已走幾公尺，不是速度 getRate()。範例用過這個方法。" },
              { accept: ["0.85"], placeholder: "上限", wrongHint: "clamp 上下限要對稱：下限 -0.85，上限應該是？" },
            ]}
            hints={[
              "三個空格在範例與 starter 註解都出現過。",
              "clamp(value, min, max)：min 和 max 通常對稱，避免倒車比前進快。",
            ]}
            successText="正確。這三行就是綜合挑戰核心：讀目標→算誤差→比例出力並限幅。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：組出 periodic()" minutes="2–3 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>把打亂的程式行排回正確順序。有一行干擾行要移除。</p>}
            lines={[
              `double target = ${dash}.getNumber("TargetDistance", 3);`,
              "double error = target - encoder.getDistance();",
              "double power = MathUtil.clamp(error * 0.5, -0.85, 0.85);",
              `leftMotor.${set}(power);`,
              `rightMotor.${set}(power);`,
            ]}
            distractor="while (error > 0.15) { leftMotor.set(0.6); }"
            hints={[
              "順序就是讀→算→給：先有 target 和 error，才能算 power。",
              "干擾行用 while 等——觀念 3 說過 periodic 裡不能這樣等。",
            ]}
            successText="正確，而且排除了 while 干擾行：在 periodic 裡用迴圈等會卡住整個排程器。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="小改寫：停得太慢怎麼辦" minutes="2 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                程式用 <code className="font-mono">power = error * 0.5</code>，
                模擬結果停在離目標 0.3 公尺處不動（摩擦力贏了微小出力）。下一步最合理的調整？
              </p>
            }
            options={[
              {
                text: "把比例係數調大，例如 error * 0.8，讓小誤差時出力也夠大",
                feedback: "正確方向。係數越大接近目標出力越大、越能克服摩擦；太大會衝過頭震盪，這個取捨就是 PID 課的 kP。",
              },
              {
                text: "把 clamp 上限從 0.85 調到 1.0",
                feedback: "上限影響最快多快；停在 0.3 公尺時 power 只有 0.15，根本沒碰到上限。問題在小誤差出力太小。",
              },
              {
                text: "在 periodic() 裡加 while 迴圈，不到目標不返回",
                feedback: "會卡住排程器與看門狗。periodic 每輪檢查一次、立刻返回。",
              },
              {
                text: "左右馬達給不同出力，扭過去",
                feedback: "左右不同出力會轉向偏離直線。停不下來是出力大小問題，不是方向問題。",
              },
            ]}
            answerIndex={0}
            hints={["先算誤差 0.3 時 power 是多少，推得動機器人嗎？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "public void periodic()", parts: "public／void／periodic／()", role: "公開／不回傳／方法名／參數列" },
          { code: "private final SparkMax leftMotor", parts: "private／final／型別／名", role: "封裝／不更換／馬達欄位" },
          { code: "encoder.getDistance()", parts: "物件.方法()", role: "回傳已走公尺數" },
          { code: "MathUtil.clamp(power, -0.85, 0.85)", parts: "工具類別／限幅／三引數", role: "值、下限、上限" },
          { code: `leftMotor.${set}(power)`, parts: `物件.${set}（比例）`, role: is2027 ? "2027 輸出方法（alpha 示意）" : "給馬達 -1~1 比例出力" },
          { code: `${dash}.getNumber("TargetDistance", 3)`, parts: "儀表板.讀數字（key, 預設）", role: "讀模擬給的目標距離" },
        ]}
        errors={[
          { message: "; expected", meaning: "某行結尾忘了分號。" },
          { message: "cannot find symbol", meaning: "名字拼錯，或用了還沒宣告的變數。" },
          { message: "method does not override", meaning: "@Override 下方法名拼錯。" },
          { message: "機器人原地打轉", meaning: "左右符號相反或反轉設定沒做，先查建構子骨架。" },
        ]}
      />

      <FinalChallengeSection title="正式驗收：直行 3 公尺停定點">
        <p>
          在 DriveSubsystem 的 periodic() 寫完整邏輯，通過行為模擬驗收：
          直行 3 公尺、停在 ±0.15 公尺內、10 秒內穩定停下。
          starter 形狀與範例相同，這裡學的直接能用；卡住時回來看三步節奏，
          或用下方驗收區的提示階梯與 AI 除錯。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          `能用一句話說出 ${set}(0.5) 是什麼意思嗎？（比例，不是電壓）`,
          "為什麼不能全速衝到目標才歸零？（慣性滑行）",
          "periodic() 裡為什麼不能寫 while 等？（卡住排程器與看門狗）",
        ]}
        spiralNote="變數誤差、clamp、迴圈思維全部在本課螺旋重現為真控制。之後搖桿課把 power 換成駕駛輸入、編碼器課教 ticks 換算、PID 課把比例係數做成完整調參。"
        nextLesson="搖桿與 Arcade Drive——同樣的馬達，換成駕駛員即時控制，學死區與混控。"
      />
    </InteractiveShell>
  );
}

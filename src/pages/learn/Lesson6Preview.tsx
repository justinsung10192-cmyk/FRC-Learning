// 課 6「馬達控制器」互動改版樣板（2026-12-19，使用者選 A 全面改版、先看樣板）。
// 預覽路由 /learn-preview/wpilib-2：不取代生產課 6（/learn/wpilib-2），
// lesson id / passed_code / starter 形狀全不動；綜合挑戰連結回正式課驗收。
// 版型依提案第 4 節：標頭→開場問題→觀念卡→範例先行→小關卡→解剖表→綜合挑戰→回顧。
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AnnotatedExample,
  ChallengeShell,
  ChoiceChallenge,
  CodeBlock,
  ConceptCard,
  FillBlankChallenge,
  LessonSection,
  MotorSliderPlayground,
  ParsonsChallenge,
  Term,
} from "@/components/interactive-lesson";

const TOTAL_CHALLENGES = 5;

export default function Lesson6Preview() {
  const [done, setDone] = useState<boolean[]>(Array(TOTAL_CHALLENGES).fill(false));
  const mark = (i: number) =>
    setDone((prev) => {
      if (prev[i]) return prev;
      const next = [...prev];
      next[i] = true;
      return next;
    });
  const doneCount = done.filter(Boolean).length;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-3 py-4 sm:px-4">
      {/* 樣板標示：讓使用者/學員一眼知道這是預覽，不影響正式進度 */}
      <div className="rounded-2xl border-2 border-dashed border-amber-500/70 bg-amber-500/10 p-4">
        <p className="font-bold">🧪 互動改版樣板預覽（課 6 馬達控制器）</p>
        <p className="mt-1 text-sm leading-relaxed">
          這是新版型的樣板，不取代正式課 6，也不影響你的進度與已通過的程式。
          看完覺得版型 OK，之後 24 課都會照這個節奏改。正式驗收仍在
          <Link to="/learn/wpilib-2" className="mx-1 font-medium text-primary underline">
            正式課 6
          </Link>
          。
        </p>
        <p className="mt-2 text-sm font-medium" role="status">
          小關卡進度：{doneCount} / {TOTAL_CHALLENGES}
          {doneCount === TOTAL_CHALLENGES && "　全部完成，可以去挑戰綜合驗收了 🎉"}
        </p>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full bg-emerald-500 transition-all"
            style={{ width: `${(doneCount / TOTAL_CHALLENGES) * 100}%` }}
          />
        </div>
      </div>

      <header>
        <p className="text-sm text-muted-foreground">階段二：底盤・課 6</p>
        <h1 className="text-3xl font-bold">馬達控制器</h1>
        <p className="mt-2 leading-relaxed">
          讓機器人自己開 3 公尺、停在定點。這一課只學三件事，其餘都是骨架——先分清楚，
          就不會被 starter 的一整頁程式嚇到。
        </p>
      </header>

      {/* 0. 課標頭 */}
      <LessonSection id="header" step="開始之前" title="這一課的地圖">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-muted p-3">
            <h3 className="font-bold">前置知識（課 1–4）</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
              <li>變數與 double 小數（課 1）</li>
              <li>if 判斷（課 2）</li>
              <li>類別、物件、方法呼叫（課 3–4）</li>
            </ul>
          </div>
          <div className="rounded-xl bg-muted p-3">
            <h3 className="font-bold">本課新觀念（只有 3 個）</h3>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm">
              <li>馬達輸出是 -1.0 到 1.0 的「比例」</li>
              <li>慣性：歸零後還會滑行，要提前減速</li>
              <li>periodic()：程式每 20ms 被呼叫一次</li>
            </ol>
          </div>
          <div className="rounded-xl bg-muted p-3">
            <h3 className="font-bold">學完能做什麼</h3>
            <p className="mt-1 text-sm">
              寫出 DriveSubsystem 的 periodic()，讓機器人直行 3 公尺、停在 ±0.15 公尺內。
            </p>
          </div>
          <div className="rounded-xl bg-muted p-3">
            <h3 className="font-bold">預估時間</h3>
            <p className="mt-1 text-sm">約 20 分鐘。手機可以做完小關卡，綜合挑戰建議用電腦寫。</p>
          </div>
        </div>

        <ChallengeShell title="前置小測（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
          <ChoiceChallenge
            question={
              <p>
                課 4 學過方法呼叫。看到 <code className="font-mono">leftMotor.set(0.5);</code>
                ，你的理解是？
              </p>
            }
            options={[
              {
                text: "呼叫 leftMotor 這個物件的 set 方法，把 0.5 當引數傳進去",
                feedback: "正確。物件.方法(引數) 就是課 3–4 的寫法，這一課只是換成真馬達物件。",
              },
              {
                text: "宣告一個叫 set 的變數，值是 0.5",
                feedback:
                  "這是常見混淆：宣告變數要寫型別（double set = 0.5;）。有括號又有小數點，是在呼叫方法。",
              },
              {
                text: "把 leftMotor 的值改成 0.5",
                feedback:
                  "leftMotor 是物件不是數字，不能直接等於 0.5；要透過它的方法 set() 告訴它出力多少。",
              },
            ]}
            answerIndex={0}
            hints={["回想課 3：物件用小數點存取自己的方法，例如 motor.getSpeed()。"]}
            onDone={() => mark(0)}
          />
        </ChallengeShell>

        <div>
          <h3 className="font-bold">本課新術語（先看過，內文還會再解釋）</h3>
          <ul className="mt-2 space-y-1 text-sm leading-relaxed">
            <li><strong>馬達控制器</strong>：夾在程式與馬達之間的硬體，把「比例」換成電壓餵給馬達。</li>
            <li><strong>差速底盤</strong>：左右各一組馬達，靠左右速度差轉向。</li>
            <li><strong>CAN</strong>：機器人內部裝置共用的通訊線，每台裝置有編號（CAN ID）。</li>
            <li><strong>編碼器（encoder）</strong>：量測輪子轉了多少的感測器，本課已換算成公尺。</li>
            <li><strong>慣性滑行</strong>：出力歸零後機器人不會立刻停，還會往前滑一段。</li>
          </ul>
        </div>
      </LessonSection>

      {/* 橋接：課 5→6 斷崖 */}
      <LessonSection id="bridge" step="橋接小節" title="先看懂 starter：哪些是骨架、哪些你要寫">
        <p>
          課 5 之前你寫的都是自己從零開始的小程式。從這一課起，你寫的是「機器人程式的一塊零件」，
          檔案開頭會多出幾行沒學過的東西。好消息：<strong>它們大多是骨架，不用你改</strong>。
          先逐行認得它們在幹嘛：
        </p>
        <AnnotatedExample
          lines={[
            { code: "package frc.robot.subsystems;", note: "這個檔案住在哪個資料夾（套件），骨架" },
            { code: "", },
            { code: "import com.revrobotics.spark.SparkMax;", note: "借用廠商寫好的馬達類別，骨架" },
            { code: "import edu.wpi.first.wpilibj2.command.SubsystemBase;", note: "借用 WPILib 的子系統基底類別" },
            { code: "", },
            { code: "public class DriveSubsystem extends SubsystemBase {", note: "宣告類別；extends＝繼承（見下）" },
            { code: "  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);", note: "左馬達物件，CAN ID 1" },
            { code: "  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);", note: "右馬達物件，CAN ID 2" },
            { code: "", },
            { code: "  public DriveSubsystem() {", note: "建構子：物件出生時跑一次的設定" },
            { code: "    // 右馬達反轉設定（骨架，已幫你寫好）", note: "為什麼要反轉，觀念卡 3 會講" },
            { code: "  }", },
            { code: "", },
            { code: "  @Override", note: "標記：下面這個方法覆寫了基底類別的版本" },
            { code: "  public void periodic() {", note: "★ 你要寫的地方：每 20ms 執行一次" },
            { code: "    // TODO：讀誤差 → 算 power → 給左右馬達", },
            { code: "  }", },
            { code: "}", },
          ]}
        />
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>package</strong>：檔案的「地址」。Java 用套件整理檔案，你只要知道它必須跟資料夾對應，不用改。
          </li>
          <li>
            <strong>import</strong>：借用別人寫好的類別。SparkMax 是 REV 公司寫的馬達控制器類別，
            SubsystemBase 是 WPILib 寫的子系統基底類別——你不用自己寫馬達驅動。
          </li>
          <li>
            <strong>extends（繼承）</strong>：DriveSubsystem「是一種」SubsystemBase，
            所以自動擁有它排程呼叫 periodic() 的能力。你只負責填 periodic() 的內容。
          </li>
          <li>
            <strong>@Override</strong>：貼在方法上的標籤，告訴編譯器「我要覆寫基底類別的 periodic()」，
            寫錯字編譯器會提醒你。骨架，不用改。
          </li>
          <li>
            <strong>final</strong>：這個欄位指定後不再更換（左馬達永遠是那顆）。骨架。
          </li>
          <li>
            <strong>CAN ID</strong>：每台裝置在 CAN 通訊線上的編號。左馬達 1 號、右馬達 2 號，
            程式靠編號找到對的馬達——就像教室座號。
          </li>
        </ul>
        <p className="rounded-xl bg-muted p-3 text-sm">
          一句話總結：<strong>你只需要寫 periodic() 裡面的邏輯</strong>，
          其他都是骨架。之後每一課都是同一個形狀，認得一次就好。
        </p>
      </LessonSection>

      {/* 1. 開場問題 + 觀念卡 */}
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
          </p>
          <CodeBlock
            label="最小範例"
            code={`leftMotor.set(0.5);   // 左馬達半速前進
rightMotor.set(0.5);  // 右馬達半速前進 → 直行
leftMotor.set(0);     // 停止出力（但還會滑行，觀念 2）`}
          />
        </ConceptCard>

        <ChallengeShell title="預測：set(0.5) 之後呢？" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <p>
                機器人靜止時執行 <code className="font-mono">leftMotor.set(0.5); rightMotor.set(0.5);</code>
                ，接下來最可能發生什麼？
              </p>
            }
            options={[
              {
                text: "立刻以全速的一半等速前進，不快不慢",
                feedback:
                  "差一點：馬達出力是半速沒錯，但機器人有質量，速度是「逐漸」爬升到半速，不會瞬間跳到。這正是慣性的另一面。",
              },
              {
                text: "逐漸加速，大約到全速的一半後維持",
                feedback: "正確。出力決定穩態速度，加速過程需要時間——所以停車也要預留滑行距離。",
              },
              {
                text: "只動一下就停，因為 set 只執行一次",
                feedback:
                  "常見迷思：set() 是設定「持續出力」，不是推一下。設定後控制器會一直維持，直到你給新值（或看門狗逾時，後面會講）。",
              },
              {
                text: "原地打轉，因為左右要給相反符號",
                feedback:
                  "左右馬達安裝朝向相反，確實有一邊要反轉——但那是建構子裡的骨架設定（inverted），設定完之後左右給同號就是直行。",
              },
            ]}
            answerIndex={1}
            hints={["想想你騎腳踏車：用力踩下去，速度是瞬間到最高，還是慢慢爬上去？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <MotorSliderPlayground />

        <ConceptCard title="觀念 2：慣性——停車要提前">
          <p>
            剛才滑桿試玩應該有感覺到：出力歸零，機器人還會滑行一段，滑多遠跟當時速度成正比。
            全速衝向目標、到了才歸零，一定衝過頭。解法是<strong>依剩餘距離減速</strong>：
            離目標遠就快、接近就慢，到達時速度接近零，自然停得準。
          </p>
          <p>
            這其實就是最原始的「比例控制」：出力與誤差（目標 − 目前位置）成比例。
            課 10 會把它做成完整的 PID，這一課先用直覺版。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 3：periodic() 每 20ms 被呼叫一次">
          <p>
            機器人程式不是「從上到下跑一次就結束」。WPILib 的排程器每 20 毫秒（每秒 50 次）
            呼叫一次你的 <code className="font-mono">periodic()</code>，
            你在裡面讀感測器、算出力、給馬達——讀 → 算 → 給，重複到比賽結束。
          </p>
          <p>
            所以 periodic() 裡<strong>不要寫 while 迴圈等事情發生</strong>：
            你卡住不返回，排程器就沒辦法呼叫其他子系統，馬達看門狗還會逾時停馬達。
            「等」這件事交給排程器：這一輪沒到目標，下一輪 20ms 後再檢查一次就好。
          </p>
          <p>
            順帶一提觀念 1 的伏筆：右馬達在建構子裡被設定反轉
            （<code className="font-mono">SparkMaxConfig.inverted(true)</code>），
            因為左右齒輪箱鏡像安裝。設定完，左右給相同輸出就是直行——這是骨架，你不用寫，
            但要知道它存在，之後查方向問題時第一個檢查它。
          </p>
        </ConceptCard>
      </LessonSection>

      {/* 2. 範例先行 */}
      <LessonSection id="example" step="範例先行" title="完整範例：開 1 公尺停下（逐行看）">
        <p>
          先看一個能跑的完整寫法，目標是開 1 公尺。逐行讀標註，特別注意三步節奏：
          <strong>讀誤差 → 算 power → clamp 後給馬達</strong>。綜合挑戰的 3 公尺版，骨架一模一樣。
        </p>
        <AnnotatedExample
          lines={[
            { code: "@Override", note: "骨架標籤，不用改" },
            { code: "public void periodic() {", note: "每 20ms 進來一次" },
            { code: "  double target = 1.0;", note: "目標距離 1 公尺" },
            { code: "  double error = target - encoder.getDistance();", note: "誤差＝還差多少公尺" },
            { code: "  double power = error * 0.5;", note: "出力與誤差成比例：越接近越小" },
            { code: "  power = MathUtil.clamp(power, -0.6, 0.6);", note: "限幅：最快只用六成出力" },
            { code: "  leftMotor.set(power);", note: "左右給相同輸出＝直行" },
            { code: "  rightMotor.set(power);", },
            { code: "}", note: "返回，20ms 後排程器再呼叫" },
          ]}
        />
        <p className="text-sm leading-relaxed">
          為什麼這樣就停得準？誤差 1 公尺時 power 被 clamp 在 0.6；剩 0.4 公尺時 power 自動降到 0.2；
          剩 0.1 公尺時只剩 0.05，慢慢爬進目標。減速是公式自動做的，不用寫一堆 if。
          <code className="font-mono">encoder.getDistance()</code> 是
          <Term
            name="編碼器"
            definition="量測輪子轉動的感測器；本課骨架已換算好，getDistance() 直接回傳已走的公尺數，getRate() 回傳速度 m/s。"
          />
          讀值，骨架已換算成公尺，你不用管 ticks。
        </p>
      </LessonSection>

      {/* 3. 小關卡 */}
      <LessonSection id="challenges" step="動手" title="小關卡：從填空到自己組裝">
        <ChallengeShell title="填空：把範例改成開 3 公尺" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={
              <p>
                綜合挑戰的目標距離不是寫死的 1.0，而是從 SmartDashboard 讀
                （模擬會給 3）。把三個空格補上：讀目標、算誤差、限幅。
              </p>
            }
            template={`double target = SmartDashboard.___("TargetDistance", 3);
double error = target - encoder.___();
double power = MathUtil.clamp(error * 0.5, -0.85, ___);`}
            blanks={[
              {
                accept: ["getNumber"],
                placeholder: "方法名",
                wrongHint: "SmartDashboard 讀數字的方法名想想看，get 開頭、跟 Number 有關。",
              },
              {
                accept: ["getDistance"],
                placeholder: "方法名",
                wrongHint: "要讀「已走幾公尺」，不是速度 getRate()。範例裡用過這個方法。",
              },
              {
                accept: ["0.85"],
                placeholder: "上限",
                wrongHint: "clamp 的上下限要對稱：下限是 -0.85，上限應該是？",
              },
            ]}
            hints={[
              "三個空格在範例與 starter 註解裡都出現過：getNumber、getDistance 是方法名。",
              "clamp(value, min, max)：min 和 max 通常對稱，避免倒車比前進快。",
            ]}
            successText="正確。這三行就是綜合挑戰的核心：讀目標 → 算誤差 → 比例出力並限幅。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：組出 periodic()" minutes="2–3 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={
              <p>
                把打亂的程式行排回正確順序。注意：有一行干擾行混在裡面，
                它不屬於這段邏輯——找到它並移除。
              </p>
            }
            lines={[
              "double target = SmartDashboard.getNumber(\"TargetDistance\", 3);",
              "double error = target - encoder.getDistance();",
              "double power = MathUtil.clamp(error * 0.5, -0.85, 0.85);",
              "leftMotor.set(power);",
              "rightMotor.set(power);",
            ]}
            distractor="while (error > 0.15) { leftMotor.set(0.6); }"
            hints={[
              "順序就是「讀 → 算 → 給」：先有 target 和 error，才能算 power，最後才給馬達。",
              "干擾行用了 while 迴圈等——觀念 3 說過 periodic() 裡不能這樣等。",
            ]}
            successText="正確，而且你排除了 while 干擾行：在 periodic() 裡用迴圈等，會卡住整個排程器。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="小改寫：停得太慢怎麼辦" minutes="2 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                你的程式用 <code className="font-mono">power = error * 0.5</code>，
                模擬結果：機器人停在離目標 0.3 公尺處不動了（摩擦力贏了微小出力）。
                下一步最合理的調整是？
              </p>
            }
            options={[
              {
                text: "把比例係數調大，例如 error * 0.8，讓小誤差時出力也夠大",
                feedback:
                  "正確方向。係數越大、接近目標時出力越大，越能克服摩擦；但太大會衝過頭來回震盪，這個取捨就是課 10 的 kP 調參。",
              },
              {
                text: "把 clamp 上限從 0.85 調到 1.0",
                feedback:
                  "上限影響的是「最快多快」，停在 0.3 公尺時 power 只有 0.15，根本沒碰到上限，調上限沒用。問題在小誤差時的出力太小。",
              },
              {
                text: "在 periodic() 裡加 while 迴圈，不到目標就不返回",
                feedback:
                  "這會卡住排程器，其他子系統和看門狗都會出事。periodic() 的正確用法是每輪檢查一次、立刻返回。",
              },
              {
                text: "左右馬達給不同出力，讓它扭過去",
                feedback:
                  "左右不同出力會轉向，偏離直線。停不下來是出力大小問題，不是方向問題。",
              },
            ]}
            answerIndex={0}
            hints={["先算：誤差 0.3 時 power 是多少？這個出力推得動機器人嗎？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>
      </LessonSection>

      {/* 4. 語法解剖表 */}
      <LessonSection id="syntax" step="語法解剖" title="這一課出現的語法，逐部件拆給你看">
        <div className="overflow-x-auto">
          <table className="w-full table-fixed border-collapse text-[13px] sm:text-sm [&_td]:break-words"><colgroup><col className="w-[36%]" /><col className="w-[27%]" /><col className="w-[37%]" /></colgroup>
            <thead>
              <tr className="border-b text-left">
                <th className="py-2 pr-3">寫法</th>
                <th className="py-2 pr-3">部件</th>
                <th className="py-2">角色</th>
              </tr>
            </thead>
            <tbody className="[&_td]:border-b [&_td]:py-2 [&_td]:pr-3 [&_td]:align-top">
              <tr>
                <td className="font-mono">public void periodic()</td>
                <td>public／void／periodic／()</td>
                <td>公開／不回傳值／方法名／參數列（空＝不需引數）</td>
              </tr>
              <tr>
                <td className="font-mono">private final SparkMax leftMotor</td>
                <td>private／final／SparkMax／leftMotor</td>
                <td>只有本類別能用／指定後不更換／型別／欄位名</td>
              </tr>
              <tr>
                <td className="font-mono">new SparkMax(1, MotorType.kBrushless)</td>
                <td>new／SparkMax／1／kBrushless</td>
                <td>建立物件／建構子／CAN ID／無刷馬達種類</td>
              </tr>
              <tr>
                <td className="font-mono">encoder.getDistance()</td>
                <td>encoder／.／getDistance()</td>
                <td>物件／存取／方法呼叫，回傳已走公尺數</td>
              </tr>
              <tr>
                <td className="font-mono">MathUtil.clamp(power, -0.85, 0.85)</td>
                <td>MathUtil／clamp／三個引數</td>
                <td>WPILib 工具類別／限幅方法／值、下限、上限</td>
              </tr>
              <tr>
                <td className="font-mono">@Override</td>
                <td>標籤（annotation）</td>
                <td>宣告覆寫基底類別方法，寫錯字編譯器會抓</td>
              </tr>
              <tr>
                <td className="font-mono">extends SubsystemBase</td>
                <td>extends／基底類別</td>
                <td>繼承：自動擁有排程呼叫 periodic() 的能力</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="rounded-xl bg-muted p-3 text-sm leading-relaxed">
          <p className="font-bold">編譯錯誤人話對照（這一課最常見）</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            <li><span className="font-mono">; expected</span>：某行結尾忘了分號。</li>
            <li><span className="font-mono">cannot find symbol</span>：名字拼錯，或用了還沒宣告的變數。</li>
            <li><span className="font-mono">incompatible types</span>：型別對不上，例如把 double 塞進 int。</li>
            <li><span className="font-mono">method does not override</span>：@Override 下的方法名拼錯，跟基底類別對不上。</li>
          </ul>
        </div>
      </LessonSection>

      {/* 5. 綜合挑戰（保留正式驗收） */}
      <LessonSection id="final" step="綜合挑戰" title="正式驗收：直行 3 公尺停定點">
        <p>
          小關卡都做完，你已經用過本課全部新語法。最後一步去正式課 6，
          在 DriveSubsystem 的 periodic() 寫完整邏輯，通過行為模擬驗收：
          直行 3 公尺、停在 ±0.15 公尺內、10 秒內穩定停下。
        </p>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>starter 形狀與正式課完全相同，這裡學的直接能用。</li>
          <li>通過後程式存為 passed_code，課 20 匯出機器人程式時會組裝進去。</li>
          <li>卡住時回來看範例三步節奏，或用正式課的提示階梯與 AI 除錯。</li>
        </ul>
        <Link
          to="/learn/wpilib-2"
          className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 py-2 font-medium text-primary-foreground"
        >
          前往正式課 6 綜合挑戰 →
        </Link>
      </LessonSection>

      {/* 6. 回顧＋間隔複習 */}
      <LessonSection id="review" step="回顧" title="離開前，檢查自己真的懂了">
        <ul className="list-disc space-y-1 pl-5">
          <li>能用一句話說出 set(0.5) 是什麼意思嗎？（比例，不是電壓）</li>
          <li>為什麼不能全速衝到目標才歸零？（慣性滑行）</li>
          <li>periodic() 裡為什麼不能寫 while 等？（卡住排程器與看門狗）</li>
          <li>starter 裡哪些是骨架、哪裡才是你要寫的？（只寫 periodic() 內容）</li>
        </ul>
        <p className="text-sm leading-relaxed">
          間隔複習預告：課 7 開頭會混入一題本課變形題（左右出力不同會怎樣），
          課 8 會再問一次誤差與比例。答不出來就回這頁看觀念卡，不用重上整課。
        </p>
        <p className="text-sm text-muted-foreground">
          下一課：課 7 搖桿 Arcade——同樣的馬達，換成駕駛員即時控制，學死區與混控。
        </p>
      </LessonSection>
    </div>
  );
}

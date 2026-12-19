// sensors-1 編碼器（綜合課，階段 2）。
// 綜合挑戰＝同頁下方既有模擬驗收（2.5m ±0.05m、12 秒），starter 不動。
// 常數與驗收一致：2048 tick/馬達轉、齒輪比 8.45、輪徑 0.1524m。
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
import { EncoderPlayground } from "./playgrounds";

const TOTAL = 6;

export default function Sensors1Lesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  const is2027 = edition === "2027";
  const set = is2027 ? "setThrottle" : "set";
  const dash = is2027 ? "Telemetry" : "SmartDashboard";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "Encoder 類別移到 org.wpilib.hardware（alpha 示意），Systemcore 為 Smart IO 可配置埠位，接線前查埠位表。",
        "馬達輸出 set() 改 setThrottle()、SmartDashboard 改 Telemetry（方法名暫沿用，示意）。",
        "換算公式、常數與驗收門檻和 2026 相同——變的是 import，不是數學。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
    >
      <LessonHeader
        prerequisites={["馬達比例控制與誤差減速（wpilib-2）", "單位換算與整數除法陷阱（java-1）", "final 常數（java-1a）"]}
        newConcepts={["ticks 是馬達軸的脈衝數，不是距離", "換算鏈：ticks→馬達圈→輪子圈→公尺", "感測器盲點：打滑與歸零時機"]}
        terms={[
          { name: "編碼器（encoder）", definition: "裝在馬達軸上量轉動的感測器，軸每轉一圈送出固定脈衝數（ticks）。" },
          { name: "ticks", definition: "編碼器脈衝計數。本課 2048 ticks = 馬達轉一圈（Falcon 500 內建編碼器規格）。" },
          { name: "齒輪比", definition: "馬達與輪子的轉速比。本課 8.45:1，馬達轉 8.45 圈輪子才轉 1 圈。" },
          { name: "輪子周長", definition: "輪子轉一圈走的距離 = π × 輪徑。輪徑 0.1524m（6 吋），周長約 0.4788m。" },
          { name: "reset() 歸零", definition: "把目前位置定為 0，之後距離都相對這個基準點計算。" },
        ]}
        outcome="把 encoder.get() 的 ticks 換算成公尺，寫出距離控制，開 2.5 公尺停在 ±0.05 公尺內。"
        minutes="約 20 分鐘。手機可以做完小關卡，綜合挑戰建議用電腦寫。"
        spiral={[
          { concept: "單位換算", fromLessonId: "java-1", fromLabel: "java-1 運算、輸入輸出", how: "英吋→公分→公尺的鏈式換算，現在換成 ticks→圈數→公尺" },
          { concept: "final 常數", fromLessonId: "java-1a", fromLabel: "java-1a 變數與型別入門", how: "TICKS_PER_REV 等常數抽出來，機械改齒輪只改一處" },
          { concept: "誤差比例減速", fromLessonId: "wpilib-2", fromLabel: "wpilib-2 馬達控制器", how: "同樣的 power = error × 係數，只是距離改由自己從 ticks 算" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  螺旋複習整數除法（java-1）：ticks 是 int，寫{" "}
                  <code className="font-mono">double rev = ticks / 2048;</code>，
                  ticks = 3000 時 rev 是多少？
                </p>
              }
              options={[
                {
                  text: "1.46，Java 會自動把結果轉成小數",
                  feedback: "兩個 int 相除還是 int，小數被截掉。要寫 ticks / 2048.0 讓一邊是 double。",
                },
                {
                  text: "1.0，因為整數除法截掉小數；要寫 ticks / 2048.0",
                  feedback: "正確。距離讀值會一跳一跳就是這個坑；換算鏈每一步都要確保是 double 運算。",
                },
                {
                  text: "編譯錯誤，int 不能除以 int",
                  feedback: "可以除，只是結果截斷。編譯器不會救你，這是邏輯錯誤不是語法錯誤。",
                },
              ]}
              answerIndex={1}
              hints={["回想 java-1：5 / 2 是 2 不是 2.5。"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：ticks 量的是馬達軸，不是距離">
          <p>
            前兩課底盤會動會轉，但不知道自己在哪。量「走了多遠」靠
            <Term name="編碼器" definition="裝在馬達軸或傳動軸上，軸每轉一圈送出固定數量脈衝；程式數脈衝就知道軸轉了幾圈。" />
            。本課規格：<strong>2048 ticks = 馬達轉一圈</strong>、齒輪比 <strong>8.45:1</strong>
            （馬達轉 8.45 圈、輪子轉 1 圈）、輪徑 <strong>0.1524 公尺</strong>（6 吋輪）。
            所以讀到 2048 ticks 不是輪子一圈，輪子只轉了 1/8.45 圈——這是最常見的誤會。
          </p>
          <CodeBlock
            label="最小範例：讀原始值"
            code={`int ticks = encoder.get();  // 累計脈衝，向前為正（骨架已建立 encoder）`}
          />
        </ConceptCard>

        <ConceptCard title="觀念 2：換算鏈一步一步來">
          <p>
            三步，順序不能亂（螺旋 java-1 單位換算）：
          </p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>馬達圈數 = ticks ÷ 2048</li>
            <li>輪子圈數 = 馬達圈數 ÷ 8.45（齒輪比）</li>
            <li>距離 = 輪子圈數 × 輪子周長（π × 0.1524 ≈ 0.4788 公尺）</li>
          </ol>
          <p className="text-sm leading-relaxed">
            合併成每 tick 距離 = π × 0.1524 ÷ (2048 × 8.45) ≈ 0.0000277 公尺。
            開 2.5 公尺約 90,363 ticks，數字大很正常。
            常數抽成 final 並寫清來源（螺旋 java-1a）：機械組換齒輪或輪子，程式只改常數。
            症狀辨識：每次走兩倍遠或一半就停，先查換算，不要先調控制參數。
          </p>
          <CodeBlock
            label="最小範例：換算常數"
            code={`private static final double TICKS_PER_REV = 2048;
private static final double GEAR_RATIO = 8.45;
private static final double WHEEL_DIAMETER_M = 0.1524;
private static final double METERS_PER_TICK =
    Math.PI * WHEEL_DIAMETER_M / (TICKS_PER_REV * GEAR_RATIO);`}
          />
          <p className="text-sm">
            WPILib 外接編碼器可用 setDistancePerPulse() 設定每 tick 距離，之後 getDistance()
            直接回傳公尺；CAN 馬達內建編碼器透過廠商函式庫讀圈數再乘常數。
            觀念相同：<strong>原始讀值先換成物理單位，控制邏輯只碰公尺，不碰 ticks</strong>。
          </p>
        </ConceptCard>

        <EncoderPlayground />

        <ChallengeShell title="預測：忘記除齒輪比的症狀" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <p>
                學員換算時漏了除以 8.45，目標 2.5 公尺。機器人實際會停在哪？
              </p>
            }
            options={[
              {
                text: "走 8.45 倍遠，衝到 21 公尺",
                feedback: "方向反了：漏除齒輪比讓算出的距離放大 8.45 倍，程式以為早就到了，實際只走約八分之一就停。",
              },
              {
                text: "只走約 0.3 公尺就停（目標的約八分之一）",
                feedback: "正確。距離被高估 8.45 倍，程式誤判到達。固定倍率誤差＝換算鏈漏一步的典型症狀。",
              },
              {
                text: "完全不動",
                feedback: "程式還是會給出力，只是太早以為到達而減速停下。",
              },
              {
                text: "停得剛剛好，齒輪比會被馬達自動補償",
                feedback: "馬達不知道你的換算。常數錯多少，停的位置就錯多少倍。",
              },
            ]}
            answerIndex={1}
            hints={["算出的距離變大還是變小？程式會提早停還是衝過頭？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：感測器盲點——打滑與歸零">
          <p>
            編碼器量的是<strong>輪子轉動，不是車體移動</strong>：輪子打滑 ticks 照樣累積、距離高估；
            被撞歪它也不知道。所以適合短程直行，長程定位要融合陀螺儀與視覺（後面課程）。
            知道感測器盲點比會讀數字重要。
          </p>
          <p className="text-sm leading-relaxed">
            歸零時機：<code className="font-mono">encoder.reset()</code> 把目前位置定為 0。
            自動階段開始前歸零，距離相對起點；每個動作前重新歸零可避免誤差累積，
            但失去全域位置概念，依流程設計選。方向也要先驗證：往前開 ticks 卻變負，
            誤差越算越大、出力反向暴衝——上電先手推機器人看讀值方向，再寫控制。
            寫控制前先把換算結果送上 {dash}，手推已知距離（如一塊地磚）確認讀值正確。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：開 1 公尺停下（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "@Override", note: "骨架標籤" },
            { code: "public void periodic() {", note: "每 20ms 進來一次" },
            { code: "  double traveled = encoder.get() * METERS_PER_TICK;", note: "ticks 換成已走公尺" },
            { code: "  double error = 1.0 - traveled;", note: "誤差＝目標 − 目前（螺旋 wpilib-2）" },
            { code: "  double power = MathUtil.clamp(error * 0.6, -0.7, 0.7);", note: "比例減速並限幅" },
            { code: `  leftMotor.${set}(power);`, note: "左右同出力直行" },
            { code: `  rightMotor.${set}(power);` },
            { code: "}", note: "返回，20ms 後再算" },
          ]}
        />
        <p className="text-sm leading-relaxed">
          綜合挑戰把 1.0 換成 {dash} 讀的 TargetDistance（模擬給 2.5），骨架相同。
          驗收容忍 ±0.05 公尺比 wpilib-2 的 ±0.15 嚴格，係數 0.6、上限 0.7 是合理起點。
        </p>
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：換算練到反射">
        <ChallengeShell title="填空：換算公式" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={<p>補上換算常數的三個空格：周長用的 π、ticks/轉、齒輪比。</p>}
            template={`double metersPerTick = Math.___ * 0.1524 / (___ * ___);`}
            blanks={[
              { accept: ["PI"], placeholder: "常數名", wrongHint: "圓周率在 Math 裡叫什麼？全大寫兩個字母。" },
              { accept: ["2048", "2048.0"], placeholder: "ticks/轉", wrongHint: "馬達一圈的 ticks 數，本課規格。" },
              { accept: ["8.45"], placeholder: "齒輪比", wrongHint: "馬達轉幾圈輪子才轉一圈？" },
            ]}
            hints={["公式：π × 輪徑 ÷ (ticks/轉 × 齒輪比)。"]}
            successText="正確。記住分母兩個都要除：漏齒輪比停八分之一、漏 2048 直接暴衝。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="預測：輪子一圈走多遠" minutes="1 分鐘" done={done[3]}>
          <ChoiceChallenge
            question={<p>輪徑 0.1524 公尺，輪子轉一圈機器人走多遠？2048 ticks 又代表什麼？</p>}
            options={[
              {
                text: "一圈走 0.1524 公尺；2048 ticks 是輪子一圈",
                feedback: "兩個都錯：一圈距離是周長 π×輪徑；2048 ticks 是馬達一圈，輪子只轉 1/8.45 圈。",
              },
              {
                text: "一圈走約 0.4788 公尺（π × 輪徑）；2048 ticks 是馬達一圈",
                feedback: "正確。周長不是輪徑，編碼器裝在馬達軸不是輪軸——兩個觀念分清，換算就不會錯。",
              },
              {
                text: "一圈走約 0.4788 公尺；2048 ticks 是輪子一圈",
                feedback: "周長對了，但 ticks 是馬達軸的：經過 8.45 齒輪比，輪子圈數要再除 8.45。",
              },
              {
                text: "一圈走 1 公尺；2048 ticks 是 1 公尺",
                feedback: "把規格數字湊整數是常見迷思。實際值：周長約 0.4788m、每 tick 約 0.0000277m。",
              },
            ]}
            answerIndex={1}
            hints={["一圈距離和圓的哪個量有關？編碼器裝在哪根軸上？"]}
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：換算加控制" minutes="2 分鐘" done={done[4]}>
          <ParsonsChallenge
            intro={<p>把 periodic() 邏輯排回正確順序。有一行干擾行要移除。</p>}
            lines={[
              `double target = ${dash}.getNumber("TargetDistance", 2.5);`,
              "double traveled = encoder.get() * METERS_PER_TICK;",
              "double error = target - traveled;",
              "double power = MathUtil.clamp(error * 0.6, -0.7, 0.7);",
              `leftMotor.${set}(power);`,
              `rightMotor.${set}(power);`,
            ]}
            distractor="double traveled = encoder.get() / 2048;"
            hints={[
              "順序：讀目標 → 換算距離 → 算誤差 → 算 power → 輸出。",
              "干擾行只除 2048 就當公尺，漏齒輪比又漏周長。",
            ]}
            successText="正確，而且排除了只除 2048 的干擾行——那行算出的是馬達圈數，不是公尺。"
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="小改寫：讀值方向反了" minutes="2 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                上實機後機器人往前開，encoder.get() 卻越來越負，程式出力越來越大往前衝。
                最應該先做什麼？
              </p>
            }
            options={[
              {
                text: "確認讀值方向，必要時把換算結果取負號（或改接線/反轉設定），再寫控制",
                feedback: "正確。符號反了誤差越算越大、控制器越修正越遠。先手推驗證方向是感測器第一課。",
              },
              {
                text: "把比例係數調小，衝得慢一點就安全了",
                feedback: "方向錯誤時調小係數只是慢一點暴衝，問題沒解決。",
              },
              {
                text: "把目標距離改成負的配合讀值",
                feedback: "目標語意被污染，之後每個動作都要記得負號，遲早出事。修在感測器讀值這一層。",
              },
              {
                text: "換一顆電池，電壓不足讀值會變負",
                feedback: "讀值方向和電池無關，是接線/安裝方向問題。",
              },
            ]}
            answerIndex={0}
            hints={["誤差 = 目標 − 目前，目前值符號反了會發生什麼事？"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "new Encoder(0, 1)", parts: "new／類別／DIO 通道", role: is2027 ? "2027 Smart IO 埠位可配置（alpha 示意）" : "兩個數位輸入通道讀 A/B 相脈衝" },
          { code: "encoder.get()", parts: "物件.方法()", role: "累計 ticks（int，向前為正）" },
          { code: "encoder.get() * METERS_PER_TICK", parts: "ticks × 每 tick 公尺", role: "換算成已走距離（double）" },
          { code: "encoder.reset()", parts: "物件.方法()", role: "目前位置定為 0" },
          { code: `${dash}.getNumber("TargetDistance", 2.5)`, parts: "儀表板.讀數字（key, 預設）", role: "讀模擬給的目標距離" },
          { code: `leftMotor.${set}(power)`, parts: `物件.${set}（比例）`, role: is2027 ? "2027 輸出方法（alpha 示意）" : "給馬達 -1~1 比例出力" },
        ]}
        errors={[
          { message: "只走八分之一就停", meaning: "換算漏除齒輪比 8.45。" },
          { message: "距離差約 3.14 倍", meaning: "用輪徑代替周長，少乘 π。" },
          { message: "距離一跳一跳", meaning: "整數除法截斷，寫 2048.0 或用 double 常數。" },
          { message: "越開出力越大暴衝", meaning: "讀值方向反了，先手推驗證符號。" },
        ]}
      />

      <FinalChallengeSection title="正式驗收：開 2.5 公尺停定點">
        <p>
          只用 encoder ticks 控制：開到 TargetDistance（2.5 公尺）、停在 ±0.05 公尺內
          並穩定停下，限時 12 秒；衝出練習區（超過 4m 或倒退超過 0.5m）直接失敗。
          換算錯，停的位置全錯——先在小關卡把公式練熟再進驗收。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "2048 ticks 是誰轉一圈？輪子轉了多少？",
          "換算鏈三步是什麼？漏齒輪比的症狀是什麼？",
          "為什麼 ticks / 2048 要寫 2048.0？",
          "編碼器量不到什麼？（打滑、被撞歪）",
        ]}
        spiralNote="java-1 單位換算與整數除法、java-1a final 常數、wpilib-2 誤差減速在本課合成真距離控制。下一課陀螺儀補上方向量測，底盤距離＋朝向齊全。"
        nextLesson="陀螺儀——角度正規化，走最短路轉到目標方向。"
      />
    </InteractiveShell>
  );
}

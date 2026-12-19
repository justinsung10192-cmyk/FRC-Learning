// command-1a 邊緣偵測與計數（觀念課，階段 3，新序 20）。
// 完成判定＝小關卡全過；下一課 command-1 輸送帶存滿停機正式驗收。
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
  InteractiveShell,
  ReviewSection,
  useChallenges,
  type InteractiveLessonProps,
} from "./scaffold";
import { EdgeDetectPlayground } from "./playgrounds";

const TOTAL = 6;

export default function Command1aLesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  const is2027 = edition === "2027";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "DigitalInput 套件改 org.wpilib.hardware（alpha），Systemcore 為 Smart IO 可配置埠，接線前查埠位表。",
        "邊緣偵測邏輯（記上一圈、上升邊緣加一）與 2026 完全相同，不重寫。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
      isConcept
    >
      <LessonHeader
        prerequisites={["條件判斷 && / !（java-2a）", "計數器累加（java-2）", "field 跨圈保留狀態（java-3a）", "DigitalInput 讀感測器（ir-3）"]}
        newConcepts={["邊緣偵測：數跳變不數狀態", "計數狀態：球數與上一圈的值都是 field", "DigitalInput 通道與 get()"]}
        terms={[
          { name: "邊緣（edge）", definition: "訊號跳變的那一圈：false→true 是上升邊緣，true→false 是下降邊緣。" },
          { name: "prevSensor", definition: "存上一圈感測器值的 field。沒有它就分不出「新球到」和「球還停著」。" },
          { name: "ballsStored", definition: "計數 field：肚子裡目前幾顆球。吸入加一、射出減一。" },
          { name: "DIO 通道", definition: "DigitalInput 的接線編號，如 new DigitalInput(0) 接在 0 號埠。" },
          { name: "Trigger（預告）", definition: "WPILib 把邊緣偵測包好的類別：訊號跳變時自動觸發指令，git-2 正式教。" },
        ]}
        outcome="寫出邊緣偵測計數：一顆球通過感測器只加一，停多久都不重複數，並說得出 prev 為什麼要是 field。"
        minutes="約 20 分鐘，含波形試玩。手機可以全部做完。"
        spiral={[
          { concept: "條件組合", fromLessonId: "java-2a", fromLabel: "java-2a 條件判斷", how: "now && !prev 就是 && 與 ! 的實戰：這圈有、上一圈沒有" },
          { concept: "計數器", fromLessonId: "java-2", fromLabel: "java-2 迴圈", how: "迴圈計數器變成球數計數器，差別是加一的時機由邊緣決定" },
          { concept: "field 狀態", fromLessonId: "java-3a", fromLabel: "java-3a 類別與物件", how: "ballsStored 與 prevSensor 都要跨圈保留，放 field" },
          { concept: "BallCounter", fromLessonId: "java-3", fromLabel: "java-3 建構子與封裝", how: "判題寫過的 add/remove 邊界檢查，下一課變成真輸送帶滿球保護" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  螺旋複習 java-2：periodic() 每 20 毫秒跑一圈。
                  一顆球擋住感測器 1 秒，程式每圈讀到 true 就 ballsStored++，
                  球數會變成？
                </p>
              }
              options={[
                {
                  text: "50 顆——一顆球被重複數了 50 次",
                  feedback: "正確。1 秒 = 50 圈，數狀態不數邊緣就是這個下場。本課就是修它。",
                },
                {
                  text: "1 顆，程式知道是同一顆球",
                  feedback: "程式只看到 true/false，沒有記憶就分不出新球與停著的球。",
                },
                {
                  text: "5 顆，剛好滿球",
                  feedback: "50 圈每圈加一是 50，不是 5。",
                },
                {
                  text: "0 顆，感測器會自己去重",
                  feedback: "感測器只回報狀態，去重是你的程式要做的。",
                },
              ]}
              answerIndex={0}
              hints={["1 秒除以 20 毫秒是幾圈？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="opening" step="開場問題" title="先想一想：數球為什麼不能「看到球就加一」？">
        <p>
          上一課 hasBallSensor 只要回答「有沒有球」。這一課要回答「幾顆球」，
          難度立刻跳一級：球通過感測器要花時間，訊號連續很多圈都是 true。
          「看到就加一」會把一顆球數成幾十顆。解法只有一句話：
          <strong>數邊緣，不數狀態</strong>——只在訊號跳變的那一圈加一。
        </p>
      </LessonSection>

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：邊緣偵測——記住上一圈，比較這一圈">
          <p>
            <Term name="上升邊緣" definition="訊號由 false 跳到 true 的那一圈，代表一顆新球剛到達感測器。" />
            的判斷是螺旋 java-2a 的條件組合：<code className="font-mono">now &amp;&amp; !prev</code>
            （這圈 true、上一圈 false）。下降邊緣 <code className="font-mono">!now &amp;&amp; prev</code>
            代表球剛離開感測器。每圈結尾把 now 存進 prev，下一圈才有得比較——
            忘記更新 prev，邊緣判斷永遠用舊值，計數全亂。
          </p>
          <CodeBlock
            label="最小範例"
            code={`boolean now = sensorA.get();
if (now && !prevSensor) {   // 上升邊緣：一顆新球到
  ballsStored++;
}
prevSensor = now;           // 存給下一圈比較（忘記這行全亂）`}
          />
        </ConceptCard>

        <EdgeDetectPlayground />

        <ChallengeShell title="預測：波形數邊緣" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <p>
                感測器訊號依序是 0, 0, 1, 1, 1, 0, 1, 1, 0（每格一圈）。
                上升邊緣有幾次？代表幾顆球通過？
              </p>
            }
            options={[
              {
                text: "2 次，2 顆球",
                feedback: "正確。0→1 出現在第 3 與第 7 格，兩顆球；中間連續的 1 是同一顆球停著。",
              },
              {
                text: "5 次，5 顆球",
                feedback: "那是數狀態（1 的總格數）。邊緣只數 0→1 的跳變。",
              },
              {
                text: "3 次，3 顆球",
                feedback: "再逐格找：0 後面接 1 的位置只有兩處。",
              },
              {
                text: "9 次，每圈都算",
                feedback: "每圈都加正是要避免的錯誤寫法。",
              },
            ]}
            answerIndex={0}
            hints={["逐格找「上一格 0、這一格 1」的位置。"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 2：計數狀態——兩個 field，缺一不可">
          <p>
            計數需要記住兩件事：球數 <code className="font-mono">ballsStored</code> 與
            上一圈的值 <code className="font-mono">prevSensor</code>，兩者都是
            <Term name="field" definition="宣告在類別裡、跟著物件存在的變數，跨 periodic() 每一圈保留。" />
            （螺旋 java-3a）。宣告在 periodic() 裡面的是區域變數，每圈重新歸零：
            prev 永遠是初始 false，感測器 true 的每一圈都像上升邊緣，
            退化成「每圈都加一」的錯誤寫法。
          </p>
          <p className="text-sm leading-relaxed">
            計數要進出都算：吸入上升邊緣加一，射出時減一（command-3 射球序列會用）。
            只加不減，射完球程式還以為滿球，Intake 永遠不恢復。
            邊界保護沿用 java-3 BallCounter 的習慣：加之前檢查未滿、減之前檢查大於 0。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 3：DigitalInput——感測器的接線編號">
          <p>
            <code className="font-mono">new DigitalInput(0)</code> 的 0 是 DIO 通道
            {is2027 ? "（2027 Systemcore Smart IO 埠可配置，先查埠位表）" : "（roboRIO 上的接線埠編號）"}，
            就像 CAN ID 是馬達編號。通道寫錯，讀到的是別的感測器或永遠 false，
            症狀是「球明明通過了計數不動」——除錯先核對接線編號，
            再懷疑邏輯。下一課輸送帶會同時用 sensorA（通道 0）與 incomingSensor（通道 2）。
          </p>
          <p className="text-sm leading-relaxed">
            預告：WPILib 把邊緣偵測包成
            <Term name="Trigger" definition="訊號跳變時自動觸發指令的類別，內部就是記 prev 比較 now。git-2 按鈕綁定正式教。" />
            ，按鈕按下那一圈觸發一次、按住不重複觸發，原理和本課一模一樣。
            先手寫過一次，才知道 Trigger 在幫你做什麼。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：邊緣計數（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "private int ballsStored = 0;", note: "field：球數跨圈保留" },
            { code: "private boolean prevSensor = false;", note: "field：上一圈的值" },
            { code: "@Override", note: "骨架標籤" },
            { code: "public void periodic() {", note: "每 20ms 一圈" },
            { code: "  boolean now = sensorA.get();", note: "讀這一圈的感測器" },
            { code: "  if (now && !prevSensor && ballsStored < 5) {", note: "上升邊緣＋未滿才加" },
            { code: "    ballsStored++;", note: "一顆新球，只加一次" },
            { code: "  }", note: "" },
            { code: "  prevSensor = now;", note: "存給下一圈（最容易忘）" },
            { code: "}", note: "球停多久都不重複數" },
          ]}
        />
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：邊緣條件與 field 位置">
        <ChallengeShell title="填空：上升邊緣判斷" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：邊緣條件兩個運算子、每圈結尾的更新。</p>}
            template={`boolean now = sensorA.get();
if (now ___ ___prevSensor) {
  ballsStored++;
}
prevSensor = ___;`}
            blanks={[
              { accept: ["&&"], placeholder: "而且", wrongHint: "兩個條件都要成立：這圈 true 而且上一圈 false。" },
              { accept: ["!"], placeholder: "不是", wrongHint: "上一圈要「不是」true，取反符號是什麼？" },
              { accept: ["now"], placeholder: "存什麼", wrongHint: "把這一圈的值存給下一圈比較。" },
            ]}
            hints={["now && !prevSensor；結尾 prevSensor = now。"]}
            successText="正確。這四行就是邊緣偵測的全部，下一課直接用在輸送帶。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：每圈的計數流程" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>把 periodic() 裡的計數步驟排回正確順序。有一行干擾行要移除。</p>}
            lines={[
              "boolean now = sensorA.get(); 讀這一圈的值",
              "if (now && !prevSensor) ballsStored++; 上升邊緣才加一",
              "prevSensor = now; 存給下一圈比較",
            ]}
            distractor="if (now) ballsStored++; 看到球就加一"
            hints={[
              "先讀、再判斷邊緣、最後更新 prev，順序不能換。",
              "干擾行是數狀態，一顆球數成幾十顆。",
            ]}
            successText="正確。讀→邊緣判斷→更新 prev，每圈固定三步。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="診斷：prev 宣告錯位置" minutes="1 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                學員把 <code className="font-mono">boolean prevSensor = false;</code>
                寫在 periodic() 裡面第一行。球擋住感測器 1 秒，計數會怎樣？
              </p>
            }
            options={[
              {
                text: "每圈 prev 都重置為 false，true 的每一圈都像上升邊緣，加了約 50 次",
                feedback: "正確。區域變數每圈歸零，邊緣偵測退化成數狀態。prev 必須是 field。",
              },
              {
                text: "只加 1 次，寫法沒問題",
                feedback: "prev 每圈重置，!prev 永遠成立，擋多久加多少。",
              },
              {
                text: "編譯錯誤",
                feedback: "語法合法，編譯器看不出邏輯錯誤。",
              },
              {
                text: "計數不動",
                feedback: "恰恰相反：加太多，不是加不動。",
              },
            ]}
            answerIndex={0}
            hints={["區域變數的生命週期是多久？（螺旋 java-3a）"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="螺旋變形：下降邊緣數什麼" minutes="1 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                🌀 螺旋變形（java-3 BallCounter＋本課）：射球口感測器訊號
                由 true 跳到 false（下降邊緣），代表什麼？計數該怎麼動？
              </p>
            }
            options={[
              {
                text: "一顆球剛離開射球口，ballsStored 減一",
                feedback: "正確。進出都算：入口上升邊緣加一、出口下降邊緣減一，計數才和實際一致。",
              },
              {
                text: "新球到達，加一",
                feedback: "到達是上升邊緣；下降邊緣是離開。",
              },
              {
                text: "感測器壞了，歸零重數",
                feedback: "下降邊緣是正常訊號，不是故障。",
              },
              {
                text: "什麼都不用做，計數只加不減",
                feedback: "只加不減，射完球程式還以為滿球。",
              },
            ]}
            answerIndex={0}
            hints={["上升邊緣數進來，下降邊緣數什麼？"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "new DigitalInput(0)", parts: "new／DIO 通道", role: "建立數位感測器讀取" },
          { code: "sensorA.get()", parts: "物件.方法", role: "回傳目前 true/false" },
          { code: "now && !prevSensor", parts: "而且／取反", role: "上升邊緣：一顆新球到" },
          { code: "!now && prevSensor", parts: "取反／而且", role: "下降邊緣：球剛離開" },
          { code: "private boolean prevSensor;", parts: "field", role: "上一圈的值，跨圈保留" },
          { code: "prevSensor = now;", parts: "賦值", role: "每圈結尾更新，忘記全亂" },
          { code: "ballsStored++ / ballsStored--", parts: "遞增／遞減", role: "吸入加一、射出減一" },
        ]}
        errors={[
          { message: "一顆球數成幾十顆", meaning: "數狀態不數邊緣，或 prev 宣告成區域變數每圈重置。" },
          { message: "計數永遠不動", meaning: "DIO 通道寫錯讀到別的埠，或 prev 忘記更新卡在 true。" },
          { message: "射完球還顯示滿球", meaning: "只加不減：射出時要減一。" },
          { message: "球數超過 5 或變負數", meaning: "缺邊界檢查：加前檢查未滿、減前檢查大於 0。" },
        ]}
      />

      <ReviewSection
        checks={[
          "上升邊緣的條件怎麼寫？下降邊緣呢？",
          "prevSensor 為什麼必須是 field？",
          "每圈結尾忘記 prevSensor = now 會怎樣？",
          "計數為什麼進出都要算？",
        ]}
        spiralNote="條件（java-2a）變成邊緣判斷、計數器（java-2）變成球數、field（java-3a）記住上一圈。下一課輸送帶把計數接上滿球保護，BallCounter（java-3）正式上車。"
        nextLesson="輸送帶與計數（command-1）——存滿 5 顆自動停機驗收。"
      />
    </InteractiveShell>
  );
}

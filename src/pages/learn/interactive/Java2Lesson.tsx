// java-2 迴圈（綜合課，判題 rb-java-2-1~3 不動）。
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

const TOTAL = 6;

export default function Java2Lesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  return (
    <InteractiveShell edition={edition} doneCount={doneCount} total={TOTAL}>
      <LessonHeader
        prerequisites={["條件判斷 if/else 與邏輯組合（java-2a）", "變數換值與計數（java-1a、java-1）"]}
        newConcepts={["for 迴圈（次數已知）", "while 迴圈（只知何時停）", "break / continue 與 periodic 心智模型"]}
        terms={[
          { name: "迴圈", definition: "讓一段程式重複執行的結構，每一圈重新檢查條件。" },
          { name: "i++", definition: "i = i + 1 的簡寫，每圈把計數器加一。" },
          { name: "無限迴圈", definition: "條件永遠成立、停不下來的迴圈；在機器人上代表程式卡死。" },
          { name: "periodic", definition: "WPILib 每 20 毫秒呼叫一次你的方法；判斷邏輯每一圈重新看一次。" },
        ]}
        outcome="能用 for 讀 n 個輸入做統計、用 while 處理未知次數，並說出為什麼機器人程式不用 while 等待。"
        minutes="約 20 分鐘。小關卡手機可做，綜合判題建議用電腦寫。"
        spiral={[
          { concept: "條件判斷", fromLessonId: "java-2a", fromLabel: "java-2a 條件判斷", how: "條件變成迴圈的繼續條件，每一圈重新問一次" },
          { concept: "變數計數", fromLessonId: "java-1a", fromLabel: "java-1a 變數與型別入門", how: "盒子變成計數器：總分、進球數在迴圈裡累加" },
        ]}
        pretest={
          <ChallengeShell title="開場問題＋螺旋複習" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  練習射了 20 球，要統計總分。螺旋複習：java-2a 的條件在這裡能幫什麼忙？
                  先猜最好的做法是？
                </p>
              }
              options={[
                { text: "把讀分數、加總分的程式複製貼上 20 次", feedback: "能跑但改一次要改 20 處，而且球數變了就重寫。迴圈就是為重複而生。" },
                { text: "寫一個迴圈重複 20 次：每圈讀一球、判斷進沒進、累加計數器", feedback: "正確。條件（java-2a）放進迴圈裡，每一圈重新判斷——這就是本課核心。" },
                { text: "只讀第一球，其餘用猜的", feedback: "統計不能猜。每一球都要讀，差別只在用迴圈讀還是手寫 20 次。" },
              ]}
              answerIndex={1}
              hints={["重複的工作，程式有專門的結構。"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：for 迴圈，次數已知">
          <p>
            括號裡依序是<strong>起點、繼續條件、每圈的變化</strong>：
            <code className="font-mono">for (int i = 0; i &lt; 5; i++)</code>
            跑 5 次，i 從 0 到 4。i++ 是 i = i + 1 的簡寫。
            數球、印五個感測器讀值、讀 n 個輸入，都用 for。
          </p>
          <p className="text-sm">
            差一錯誤最常見：i &lt;= 5 會跑 6 次不是 5 次。數次數時先確認起點與終點含不含。
          </p>
        </ConceptCard>

        <ChallengeShell title="預測：迴圈跑幾次" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={<p><code className="font-mono">for (int i = 0; i &lt; 5; i++)</code> 這個迴圈跑幾次？i 的值依序是？</p>}
            options={[
              { text: "5 次，i 是 0、1、2、3、4", feedback: "正確。i=5 時條件 i < 5 不成立，停下來。" },
              { text: "6 次，i 是 0 到 5", feedback: "那是 i <= 5 的結果。差一錯誤就是這樣來的：終點含不含要看清楚。" },
              { text: "5 次，i 是 1 到 5", feedback: "起點寫 i = 0，所以從 0 開始。程式計數習慣從 0 起。" },
              { text: "無限次", feedback: "每圈 i++ 讓 i 變大，條件最後會變 false，所以會停。" },
            ]}
            answerIndex={0}
            hints={["一圈一圈追蹤 i：0→1→2→3→4→5，哪一步條件變 false？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 2：while 迴圈，只知何時停">
          <p>
            不知道要跑幾次、只知道何時停，用 while：感測器還沒觸發就繼續前進、
            轉速還沒達標就繼續加速。危險是條件永遠成立變成
            <Term name="無限迴圈" definition="條件永遠成立、停不下來的迴圈；在機器人上代表程式卡死、馬達停不下來。" />
            ——寫 while 前先想清楚：迴圈裡有什麼會讓條件最後能變成 false？
          </p>
          <CodeBlock
            label="最小範例"
            code={`int balls = 0;
while (balls < 5) {
  balls = balls + 1;   // 每一圈都要讓條件更接近 false
}`}
          />
        </ConceptCard>

        <ConceptCard title="觀念 3：break / continue 與 periodic 心智模型">
          <p>
            <code className="font-mono">break</code> 立刻跳出迴圈，
            <code className="font-mono">continue</code> 跳過這一圈剩下的部分直接進下一圈。
            迴圈裡放 if（每圈檢查轉速，夠了就 break）是常見組合，但濫用會讓邏輯難追蹤。
          </p>
          <p>
            更重要的觀念：<strong>機器人程式的主迴圈不是你寫的</strong>。
            WPILib 每 20 毫秒（50 Hz）呼叫一次你的 periodic 方法，
            你的判斷是「每一圈被叫進來、看一眼感測器、決定這一圈輸出」，
            而不是寫 while 在裡面等到目標達成。等條件成立才往下走的寫法會凍結整個程式：
            搖桿沒反應、其他機構停擺，安全看門狗甚至判定當機停掉所有馬達。
            正確做法是每一圈重新判斷。這一課判題先用一般迴圈練手感，馬達課開始用 20ms 週期思維。
          </p>
        </ConceptCard>

        <ChallengeShell title="預測：periodic 裡寫 while 等" minutes="1 分鐘" done={done[2]}>
          <ChoiceChallenge
            question={
              <p>
                在 teleopPeriodic() 裡寫 <code className="font-mono">while (!atSpeed) {"{ }"}</code>
                等飛輪到速，會怎樣？
              </p>
            }
            options={[
              { text: "沒事，等到速就繼續", feedback: "等待期間主迴圈被卡住：搖桿與其他子系統都停擺，看門狗可能停機。" },
              { text: "主迴圈被卡住，搖桿與其他子系統都停擺，看門狗可能停機", feedback: "正確。periodic 的正確用法是每圈判斷一次、立刻返回，下一圈再檢查。" },
              { text: "飛輪會加速比較快", feedback: "卡住程式不會讓飛輪變快，只會讓其他控制全部停擺。" },
            ]}
            answerIndex={1}
            hints={["等待的這段時間，排程器還能呼叫其他子系統嗎？"]}
            onDone={() => mark(2)}
          />
        </ChallengeShell>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：統計射球得分（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "int n = sc.nextInt();", note: "先讀球數 n" },
            { code: "int total = 0;", note: "計數器在迴圈外歸零" },
            { code: "int made = 0;", note: "進球數" },
            { code: "int missed = 0;", note: "沒進球數" },
            { code: "for (int i = 0; i < n; i++) {", note: "重複 n 次，每圈讀一球" },
            { code: "  int score = sc.nextInt();", note: "讀這一球的分數" },
            { code: "  total = total + score;", note: "累加總分（螺旋：變數計數）" },
            { code: "  if (score > 0) { made = made + 1; }", note: "條件放進迴圈（螺旋：java-2a）" },
            { code: "  else { missed = missed + 1; }", note: "0 分算沒進" },
            { code: "}", note: "迴圈結束，三個計數器都是最終值" },
          ]}
        />
        <p className="text-sm">
          計數器一定要在迴圈<strong>外</strong>宣告歸零：寫在迴圈裡，每圈都會重置，永遠數不上去。
        </p>
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：判題前的暖身">
        <ChallengeShell title="填空：死區與限幅（判題第三題核心）" minutes="2 分鐘" done={done[3]}>
          <FillBlankChallenge
            intro={
              <p>
                搖桿死區：絕對值小於 0.08 視為 0（剛好等於不歸零），再限幅到 -1.0 到 1.0。
                補上條件與邊界值。注意不要印出 -0.00。
              </p>
            }
            template={`double x = sc.nextDouble();
if (Math.abs(x) ___ 0.08) { x = 0; }
if (x > 1.0) { x = ___; }
if (x < -1.0) { x = -1.0; }
System.out.printf("%.2f\\n", x);`}
            blanks={[
              { accept: ["<"], placeholder: "比較", wrongHint: "小於才歸零、剛好等於不歸零，所以用 < 不是 <=。邊界值！" },
              { accept: ["1.0", "1"], placeholder: "邊界值", wrongHint: "超過上限就取邊界值 1.0，這叫限幅（clamp），java-4 會包成方法。" },
            ]}
            hints={[
              "題目說「小於 0.08」且「剛好等於不歸零」——這在暗示哪個符號？",
              "限幅：太大給上限、太小給下限、中間給原值。",
            ]}
            successText="正確。死區＋限幅之後會在搖桿課螺旋重現，變成真搖桿的處理。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：電池分級判題" minutes="2 分鐘" done={done[4]}>
          <ParsonsChallenge
            intro={<p>判題第一題：依電壓分級印 READY / OK / LOW / CHARGE（門檻含邊界）。排好並移除干擾行。</p>}
            lines={[
              "double voltage = sc.nextDouble();",
              "if (voltage >= 12.4) { System.out.println(\"READY\"); }",
              "else if (voltage >= 11.8) { System.out.println(\"OK\"); }",
              "else if (voltage >= 11.0) { System.out.println(\"LOW\"); }",
              "else { System.out.println(\"CHARGE\"); }",
            ]}
            distractor={'else if (voltage >= 12.4) { System.out.println("OK"); }'}
            hints={[
              "先讀輸入，再由高門檻往低門檻問。",
              "干擾行門檻與第一行重複，永遠輪不到它。",
            ]}
            successText="正確。高門檻往低門檻、邊界含等於——分級判題的固定形狀。"
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="小改寫：計數器放哪裡" minutes="1 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                統計程式把 <code className="font-mono">int total = 0;</code>
                寫在 for 迴圈裡面，結果總分永遠等於最後一球分數。為什麼？
              </p>
            }
            options={[
              { text: "每圈都重新宣告歸零，之前的累加被丟掉", feedback: "正確。計數器要在迴圈外宣告，迴圈裡只累加。" },
              { text: "for 迴圈不能做加法", feedback: "迴圈裡可以做任何事，問題在宣告位置。" },
              { text: "total 型別用錯", feedback: "int 沒錯；錯在每圈重置。" },
            ]}
            answerIndex={0}
            hints={["宣告那行每一圈都會執行一次，會發生什麼事？"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "for (int i = 0; i < n; i++)", parts: "起點／條件／每圈變化", role: "次數已知的重複" },
          { code: "while (balls < 5)", parts: "while（條件）", role: "只知何時停的重複" },
          { code: "i++", parts: "簡寫", role: "i = i + 1" },
          { code: "break / continue", parts: "跳出／跳過本圈", role: "迴圈流程控制" },
          { code: "total = total + score;", parts: "累加", role: "計數器在迴圈外宣告、裡面累加" },
        ]}
        errors={[
          { message: "迴圈跑 6 次不是 5 次", meaning: "i <= 5 差一錯誤，終點含不含看清楚。" },
          { message: "程式卡死不停", meaning: "while 條件裡的變數從沒被改變，變成無限迴圈。" },
        ]}
      />

      <FinalChallengeSection title="正式驗收：三道判題">
        <p>
          三題分別練：電池電壓分級（else if 順序與邊界）、迴圈統計射球得分（三個計數器）、
          搖桿死區與限幅（邊界不歸零、不要印 -0.00）。寫完在腦中跑邊界值：
          剛好等於門檻時走哪一邊？
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "for 括號裡三段各是什麼？",
          "while 寫之前要先想清楚什麼？（什麼讓條件變 false）",
          "為什麼機器人程式不用 while 等待？（卡住排程器與看門狗）",
        ]}
        spiralNote="迴圈之後螺旋重現：馬達課變成 periodic 每 20ms 判斷、狀態機課變成每圈檢查轉移、自動課變成自主序列推進。條件（java-2a）在本課變成迴圈繼續條件。"
        nextLesson="java-3a 類別與物件——把狀態與行為收進同一個盒子，組裝子系統的基本單位。"
      />
    </InteractiveShell>
  );
}

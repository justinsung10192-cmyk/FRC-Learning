// java-1 運算、輸入輸出（綜合課，判題 rb-java-1-1~3 不動）。
// Scanner/new/import/printf 以「先照抄範本」教：new 與 import 原理在
// java-3a/java-4a 解釋，這裡只要求認得讀/印的固定寫法（零基礎合約）。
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
} from "@/components/interactive-lesson";
import {
  FinalChallengeSection,
  InteractiveShell,
  ReviewSection,
  useChallenges,
  type InteractiveLessonProps,
} from "./scaffold";

const TOTAL = 6;

export default function Java1Lesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  return (
    <InteractiveShell edition={edition} doneCount={doneCount} total={TOTAL}>
      <LessonHeader
        prerequisites={["變數與四種型別（java-1a）", "宣告與換值（java-1a）"]}
        newConcepts={["運算子與整數除法（5 / 2 = 2）", "Scanner 讀輸入（範本，先照抄）", "printf 格式化輸出（小數位數）"]}
        terms={[
          { name: "運算子", definition: "做計算的符號：+ - * / 是加減乘除，% 是取餘數。" },
          { name: "整數除法", definition: "兩個 int 相除結果還是 int，小數部分直接丟掉。" },
          { name: "Scanner", definition: "讀輸入的工具；寫法先照抄範本，原理 java-3a 解釋。" },
          { name: "格式化輸出", definition: "控制印出小數位數的寫法，例如 %.2f 印到小數點後 2 位。" },
        ]}
        outcome="能寫出讀輸入→計算→格式化印出的完整判題程式，處理百分比換算、英吋換算、平均與商餘數。"
        minutes="約 20 分鐘。小關卡手機可做，綜合判題建議用電腦寫。"
        spiral={[
          { concept: "變數與型別", fromLessonId: "java-1a", fromLabel: "java-1a 變數與型別入門", how: "盒子拿來做單位換算，型別選錯答案就錯（整數除法陷阱）" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  螺旋複習 java-1a：<code className="font-mono">int percent = 50;</code>
                  之後想算馬達出力 0.5。先猜：<code className="font-mono">percent / 100</code> 會得到什麼？
                </p>
              }
              options={[
                { text: "0.5", feedback: "這正是本課最大的陷阱：兩個 int 相除是整數除法，50 / 100 = 0。往下看觀念 1。" },
                { text: "0，因為整數除法把小數丟掉", feedback: "正確，你已經避開判題第一題的陷阱了。要小數結果，至少一邊要寫成 100.0。" },
                { text: "編譯錯誤", feedback: "不會錯誤，會安靜地算出 0——這比編譯錯誤更危險，因為程式看起來能跑。" },
              ]}
              answerIndex={1}
              hints={["int 盒子裝不下小數；兩個 int 相除，結果型別是什麼？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：運算子與整數除法">
          <p>
            <code className="font-mono">+ - * /</code> 是加減乘除，
            <code className="font-mono">%</code> 是取餘數（7 % 2 = 1）。
            最重要的是<strong>整數除法</strong>：5 / 2 = 2 不是 2.5，因為兩個 int 相除還是 int。
            想要小數，至少一邊寫成小數：5.0 / 2 = 2.5，或先轉型 (double) 5 / 2。
          </p>
          <p>
            把 double 存進 int 編譯不會通過；寫 <code className="font-mono">(int) 2.9</code>
            強制轉型會直接截掉小數得到 2（不四捨五入）。算球數沒問題，拿來算距離就會出事。
          </p>
          <CodeBlock
            label="最小範例"
            code={`double avg = 5 / 2;        // 2.0，先整數除法再存進 double
double avg2 = 5.0 / 2;     // 2.5，一邊是小數就做小數除法
int quotient = 7 / 2;      // 3，商
int remainder = 7 % 2;     // 1，餘數`}
          />
        </ConceptCard>

        <ChallengeShell title="預測：平均每場得分" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <p>
                總分 17 分、打了 5 場。
                <code className="font-mono">double avg = (double) 17 / 5;</code> 的 avg 是？
              </p>
            }
            options={[
              { text: "3.0", feedback: "那是沒轉型的結果：17 / 5 先整數除法得 3。題目寫了 (double) 轉型，結果不同。" },
              { text: "3.4", feedback: "正確。先把 17 轉成 double，再除以 5 就做小數除法。判題第三題就是這個。" },
              { text: "3", feedback: "avg 是 double 盒子，值會是 3.4；寫 3 是把小數丟掉了。" },
              { text: "編譯錯誤", feedback: "(double) 轉型是合法寫法，把 int 暫時當 double 用。" },
            ]}
            answerIndex={1}
            hints={["(double) 17 之後，左邊變小數了，除法還會是整數除法嗎？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 2：Scanner 讀輸入（先照抄範本）">
          <p>
            判題程式要讀題目給的輸入。工具叫 Scanner，寫法是固定範本——
            <strong>現在先照抄、認得就好</strong>：
            <code className="font-mono">import</code> 與 <code className="font-mono">new</code>
            的原理分別在 java-3a（物件）與橋接課 wpilib-2a（import）解釋，
            判題範本已經幫你寫好開頭兩行。
          </p>
          <CodeBlock
            label="讀輸入範本（判題範本已預置前兩行）"
            code={`import java.util.*;                 // 範本已寫好，先照抄
Scanner sc = new Scanner(System.in); // 範本已寫好，先照抄
int balls = sc.nextInt();            // 讀一個整數
double power = sc.nextDouble();      // 讀一個小數
String name = sc.next();             // 讀一個不含空白的字串`}
          />
          <p className="text-sm">
            讀的順序和型別要和題目輸入說明一致：題目給「3 0.5」就先 nextInt() 再 nextDouble()，
            順序或型別錯了，後面全錯。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 3：印出結果，printf 控制小數位數">
          <p>
            一般輸出用 <code className="font-mono">System.out.println(值)</code> 印一行。
            小數要控制位數時用 <code className="font-mono">System.out.printf(格式, 值)</code>：
            %.2f 印到小數點後 2 位（四捨五入）、%.1f 是 1 位、%.4f 是 4 位、%d 是整數，
            格式字串裡的 \n 是換行。判題比對輸出很嚴格：要求 2 位就一定要印 2 位，少印一個 0 都算錯。
          </p>
          <p className="text-sm">
            String 可以用 + 拼接，例如 "球數：" + ballsStored，這是最基本的除錯手段：
            程式行為不如預期時，先把關鍵變數印出來。之後接真機器人，這個習慣變成把數值送上儀表板。
          </p>
        </ConceptCard>

        <ChallengeShell title="預測：printf 印出什麼" minutes="1 分鐘" done={done[2]}>
          <ChoiceChallenge
            question={
              <p>
                <code className="font-mono">System.out.printf("%.2f\n", 2.5);</code> 會印出什麼？
              </p>
            }
            options={[
              { text: "2.5 後面接換行", feedback: "%.2f 要求小數點後 2 位，2.5 要補成 2.50。少印一個 0 判題就算錯。" },
              { text: "2.50 後面接換行", feedback: "正確。%.2f 補齊 2 位小數，\\n 換行。" },
              { text: "%.2f", feedback: "格式字串裡的 %.2f 是「這裡放小數」的位置標記，會被後面的值取代。" },
              { text: "3", feedback: "%.2f 是四捨五入到小數 2 位，不是四捨五入到整數。" },
            ]}
            answerIndex={1}
            hints={["%.2f 的 2 是小數位數；2.5 只有 1 位小數，缺的位數補什麼？"]}
            onDone={() => mark(2)}
          />
        </ChallengeShell>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：讀、算、印（逐行看）">
        <p>每一道判題題目都是同一個節奏：<strong>讀輸入 → 計算 → 印結果</strong>。</p>
        <AnnotatedExample
          lines={[
            { code: "import java.util.*;", note: "範本已寫好，先照抄" },
            { code: "public class Main {", note: "範本骨架，java-3a 解釋 class" },
            { code: "  public static void main(String[] args) {", note: "程式從這裡開始執行，骨架" },
            { code: "    Scanner sc = new Scanner(System.in);", note: "讀輸入工具，範本已寫好" },
            { code: "    int balls = sc.nextInt();", note: "讀：球數（整數）" },
            { code: "    int points = sc.nextInt();", note: "讀：每球得分（整數）" },
            { code: "    int total = balls * points;", note: "算：總分存進變數" },
            { code: "    System.out.println(total);", note: "印：總分一行" },
            { code: "  }", note: "骨架結尾" },
            { code: "}", note: "骨架結尾" },
          ]}
        />
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：判題前的暖身">
        <ChallengeShell title="填空：百分比換算（判題第一題核心）" minutes="2 分鐘" done={done[3]}>
          <FillBlankChallenge
            intro={
              <p>
                馬達出力百分比 percent（int）換成 power（-1.0 到 1.0），再估算電壓。
                兩行都用 printf 印小數 2 位。把兩個空格補上。
              </p>
            }
            template={`double power = percent ___ 100.0;
double voltage = power * batteryVoltage;
System.out.printf("___\\n", power);
System.out.printf("%.2f\\n", voltage);`}
            blanks={[
              { accept: ["/"], placeholder: "運算子", wrongHint: "百分比換成比例是除以 100，而且要除以 100.0 才不會整數除法。" },
              { accept: ["%.2f"], placeholder: "格式", wrongHint: "小數 2 位的格式是 %.2f，和下一行相同。" },
            ]}
            hints={[
              "percent 是 int：除以 100 會整數除法歸零，除以 100.0 才得到小數。",
              "printf 格式：% 開頭、.2 是小數位數、f 是小數。",
            ]}
            successText="正確。這就是判題第一題的骨架：換算時避開整數除法、輸出控制位數。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：英吋換算（判題第二題）" minutes="2 分鐘" done={done[4]}>
          <ParsonsChallenge
            intro={<p>讀入英吋、換成公分與公尺、依序印出（公分 2 位、公尺 4 位）。移除干擾行。</p>}
            lines={[
              "double inches = sc.nextDouble();",
              "double cm = inches * 2.54;",
              "double meters = cm / 100.0;",
              "System.out.printf(\"%.2f\\n\", cm);",
              "System.out.printf(\"%.4f\\n\", meters);",
            ]}
            distractor="double meters = inches / 100.0;"
            hints={[
              "節奏是讀→算→印；先有 cm 才能算 meters。",
              "干擾行跳過公分直接除 100，單位就錯了：英吋要先乘 2.54 變公分。",
            ]}
            successText="正確。單位換算要一步一步來，每一步的單位都要想清楚——這是機器人程式的生存技能。"
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="小改寫：商與餘數不要混用" minutes="2 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                判題第三題要印平均（小數）、商、餘數。totalPoints = 17、games = 5，
                下列哪組寫法正確？
              </p>
            }
            options={[
              {
                text: "avg = (double) totalPoints / games; quotient = totalPoints / games; remainder = totalPoints % games;",
                feedback: "正確。平均用小數除法，商與餘數用整數的 / 與 %，三種不要混用。",
              },
              {
                text: "avg = totalPoints / games; quotient = avg; remainder = totalPoints % games;",
                feedback: "avg 先整數除法變 3.0，小數丟了；quotient 型別也對不上。",
              },
              {
                text: "avg = (double) (totalPoints / games); quotient = totalPoints % games; remainder = totalPoints / games;",
                feedback: "轉型太晚：括號裡先整數除法了。而且商與餘數寫反了（% 是餘數）。",
              },
            ]}
            answerIndex={0}
            hints={["先問每個結果要不要小數：平均要，商和餘數不要。"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "percent / 100.0", parts: "int / double", role: "一邊是小數就做小數除法" },
          { code: "7 % 2", parts: "% 取餘數", role: "結果 1；判題商餘數、之後角度正規化都用它" },
          { code: "(int) 2.9", parts: "(型別) 值", role: "強制轉型，截掉小數得 2，不四捨五入" },
          { code: "sc.nextInt() / sc.nextDouble()", parts: "物件.方法()", role: "依序讀整數／小數（範本，先照抄）" },
          { code: "System.out.printf(\"%.2f\\n\", v)", parts: "格式字串／值", role: "印小數 2 位加換行" },
          { code: "\"球數：\" + ballsStored", parts: "String + 變數", role: "文字拼接印出，除錯基本功" },
        ]}
        errors={[
          { message: "incompatible types", meaning: "把 double 存進 int，或型別對不上。" },
          { message: "cannot find symbol", meaning: "名字拼錯，或用了還沒宣告的變數。" },
          { message: "輸出少一個 0 被判錯", meaning: "printf 位數沒照題目要求，%.2f 不能寫成 println。" },
        ]}
      />

      <FinalChallengeSection title="正式驗收：三道判題">
        <p>
          三題分別練：馬達百分比換算（避開整數除法）、英吋換算公分與公尺（位數不同）、
          平均與商餘數（三種除法不要混用）。送出前先用範例輸入自己跑一次，
          確認輸出和範例逐字相同，包含小數位數與換行。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "5 / 2 和 5.0 / 2 差在哪？（整數除法 vs 小數除法）",
          "讀輸入的順序和型別為什麼不能錯？（後面全錯）",
          "%.2f 和 %.4f 分別印幾位小數？",
        ]}
        spiralNote="變數盒子（java-1a）在本課變成單位換算的載體；% 餘數之後會在 java-4 角度正規化、陀螺儀課螺旋重現；printf 印值除錯之後變成儀表板讀值。"
        nextLesson="java-2a 條件判斷——讓程式看情況做事：球滿就停、到速才射。"
      />
    </InteractiveShell>
  );
}

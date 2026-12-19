// java-3 建構子與封裝（綜合課，判題 rb-java-3-1~3 不動）。
import {
  AnnotatedExample,
  ChallengeShell,
  ChoiceChallenge,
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

export default function Java3Lesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  return (
    <InteractiveShell edition={edition} doneCount={doneCount} total={TOTAL}>
      <LessonHeader
        prerequisites={["類別、物件、field、method（java-3a）", "條件判斷與邊界值（java-2a）"]}
        newConcepts={["建構子：出生時跑一次的設定", "封裝：private field ＋ getter", "this：分清屬性與參數"]}
        terms={[
          { name: "建構子（constructor）", definition: "建立物件時自動跑一次的特殊方法，名字和類別相同、沒有回傳型別。" },
          { name: "封裝（encapsulation）", definition: "field 設 private，只留 public 方法當對外窗口，設定時能先檢查範圍。" },
          { name: "getter", definition: "讀取 private field 的方法，例如 getCount()。" },
          { name: "this", definition: "指「這個物件自己」；this.speed 是屬性，speed 是參數。" },
        ]}
        outcome="能寫出完整類別：private field、建構子、getter 與行為方法，通過 Motor / BallCounter / Shooter 三道判題。"
        minutes="約 20 分鐘。小關卡手機可做，綜合判題建議用電腦寫。"
        spiral={[
          { concept: "條件與邊界檢查", fromLessonId: "java-2a", fromLabel: "java-2a 條件判斷", how: "add() 先檢查未滿才加一、remove() 先檢查大於 0 才減一" },
          { concept: "計數器", fromLessonId: "java-2", fromLabel: "java-2 迴圈", how: "計數器搬進物件 field，變成 BallCounter 的球數狀態" },
        ]}
        pretest={
          <ChallengeShell title="開場問題＋螺旋複習" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  螺旋複習 java-3a：建立 Motor 物件後，name 和 powerPercent
                  一開始應該是什麼值？誰負責設定？
                </p>
              }
              options={[
                { text: "不用設定，Java 會猜", feedback: "Java 只給預設值（0、null），不一定合理。開機狀態要明確設定。" },
                { text: "建立物件時由建構子設定成合理初始狀態", feedback: "正確，這就是本課第一個新觀念：建構子。" },
                { text: "第一次呼叫方法時再設定就好", feedback: "等到第一次使用才初始化，容易忘記且狀態不一致。出生時就設定好。" },
              ]}
              answerIndex={1}
              hints={["機器人開機那一刻，每個狀態都該有明確起點（java-1a）。"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：建構子，出生設定">
          <p>
            建構子名字和類別相同、<strong>沒有回傳型別</strong>（連 void 都不寫），
            建立物件時自動跑一次。工作是把 field 設成合理初始狀態、建立硬體物件：
            例如底盤建構子建立左右馬達、設定反轉方向。
            寫了 void Shooter() 就變成普通方法，建立物件時不會自動執行——判題常見錯誤。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 2：封裝，private ＋ getter">
          <p>
            field 設 <code className="font-mono">private</code>（只有本類別能直接碰），
            只留 public 方法當窗口。如果 flywheelRpm 是 public，任何地方都能改成 -9999，
            出問題無從追查；改走 setTargetRpm()，方法裡先檢查範圍、限制在 0 到 5000 再存。
            讀值用 getter：getCount()、getName()。WPILib 子系統就是這個精神：
            硬體藏在子系統裡，外面只能透過方法指揮。
          </p>
        </ConceptCard>

        <ChallengeShell title="預測：封裝擋下壞值" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <p>
                把 flywheelRpm 設為 private、只開放 setTargetRpm()（內含範圍檢查），主要好處是？
              </p>
            }
            options={[
              { text: "程式比較短", feedback: "程式反而多幾行。好處在安全與可追查，不在長度。" },
              { text: "設定時能先檢查範圍，擋下不合理的轉速值", feedback: "正確。所有寫入都經過同一個窗口檢查，壞值進不來。" },
              { text: "別人看不到程式碼", feedback: "private 是存取控制，不是保密程式碼；隊友還是看得到原始碼。" },
            ]}
            answerIndex={1}
            hints={["如果 field 是 public，任何地方都能把它改成多少？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：this，分清屬性與參數">
          <p>
            建構子參數和 field 同名時，
            <code className="font-mono">this.speed = speed;</code>
            左邊是物件屬性、右邊是參數，靠 this 分清楚。
            看懂 this，之後讀 WPILib 範例就不會被滿滿的 this. 嚇到。
          </p>
          <p className="text-sm">
            判題約定：類別與 Main 寫在同一個檔案，只有 Main 可以是 public，
            其他類別不要加 public。狀態放 field、行為放 method、初始值放建構子、
            field 設 private 用 getter 讀——四件事就是真機器人程式骨架。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：BallCounter（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "class BallCounter {", note: "藍圖（判題：不要加 public）" },
            { code: "  private int count;", note: "field：目前球數，private 藏起來" },
            { code: "  private int capacity;", note: "field：容量上限" },
            { code: "  BallCounter(int capacity) {", note: "建構子：同名、無回傳型別" },
            { code: "    this.capacity = capacity;", note: "this.屬性 = 參數" },
            { code: "    this.count = 0;", note: "出生球數 0" },
            { code: "  }", note: "建構子結尾" },
            { code: "  void add() {", note: "行為：吸入一顆" },
            { code: "    if (count < capacity) { count = count + 1; }", note: "先檢查未滿（螺旋 java-2a）" },
            { code: "  }", note: "" },
            { code: "  void remove() {", note: "行為：射出一顆" },
            { code: "    if (count > 0) { count = count - 1; }", note: "先檢查大於 0，不讓球數變負" },
            { code: "  }", note: "" },
            { code: "  int getCount() { return count; }", note: "getter：讀球數" },
            { code: "  boolean isFull() { return count >= capacity; }", note: "是非題方法" },
            { code: "}", note: "藍圖結尾" },
          ]}
        />
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：判題前的暖身">
        <ChallengeShell title="填空：Motor 建構子與 getter（判題第一題）" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={<p>Motor 有 private field name 與 powerPercent。補上建構子名與 getter 回傳。</p>}
            template={`class Motor {
  private String name;
  private int powerPercent;
  ___(String name, int powerPercent) {
    this.name = name;
    this.powerPercent = powerPercent;
  }
  String getName() { return ___; }
}`}
            blanks={[
              { accept: ["Motor"], placeholder: "建構子名", wrongHint: "建構子名字和類別相同，且不寫回傳型別。" },
              { accept: ["name", "this.name"], placeholder: "回傳值", wrongHint: "getter 回傳對應的 field：getName 回傳 name。" },
            ]}
            hints={["建構子同名、無回傳型別；getter 回傳自己的 field。"]}
            successText="正確。判題第一題再加 direction() 依正負號回傳字串，就是完整 Motor。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：Shooter 到速判斷（判題第三題）" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>error() 回傳目標減目前轉速，isReady() 在誤差絕對值小於等於 tolerance 時回傳 true。移除干擾行。</p>}
            lines={[
              "int error() { return targetRpm - currentRpm; }",
              "boolean isReady() {",
              "  return Math.abs(error()) <= tolerance;",
              "}",
            ]}
            distractor="boolean isReady() { return error() == 0; }"
            hints={[
              "先有 error()，isReady() 才能用它判斷。",
              "干擾行要求誤差剛好 0——double/int 誤差判斷要用容忍值，剛好等於 tolerance 也算到速（<=）。",
            ]}
            successText="正確。誤差＋容忍值判斷之後會在飛輪課螺旋重現，變成真飛輪到速窗口。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="預測：this 左右兩邊" minutes="1 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={<p>建構子裡 <code className="font-mono">this.speed = speed;</code>，左右兩邊的 speed 分別是？</p>}
            options={[
              { text: "左邊是參數，右邊是屬性", feedback: "反了：this. 開頭的是物件屬性。" },
              { text: "左邊是物件屬性，右邊是建構子參數", feedback: "正確。把參數收到的值存進物件自己的 field。" },
              { text: "兩邊都是同一個變數，寫了等於沒寫", feedback: "同名但不同盒子：一個是 field、一個是參數，this 用來分清。" },
            ]}
            answerIndex={1}
            hints={["this 指「這個物件自己」，this.speed 是誰的 speed？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="小改寫：球數不超界" minutes="1 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                BallCounter 容量 5、目前 5 顆，又呼叫 add()。正確實作會怎樣？
              </p>
            }
            options={[
              { text: "球數變 6，超過容量", feedback: "add() 要先檢查未滿才加一，球數不能超出 0 到容量。" },
              { text: "球數維持 5，add() 檢查未滿才加一", feedback: "正確。邊界檢查（java-2a）在這裡保護狀態不超界。" },
              { text: "程式當機", feedback: "不會當機；檢查式讓它安靜地不加，這正是封裝的價值。" },
            ]}
            answerIndex={1}
            hints={["範例 add() 裡的 if 在檢查什麼？"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "BallCounter(int capacity) { }", parts: "同名／無回傳型別", role: "建構子，new 時自動跑一次" },
          { code: "private int count;", parts: "private／型別／名字", role: "field 藏起來，外面不能直接改" },
          { code: "int getCount() { return count; }", parts: "回傳型別／get 名", role: "getter 讀值窗口" },
          { code: "this.capacity = capacity;", parts: "this.屬性 = 參數", role: "同名時分清兩個盒子" },
          { code: "public class Main", parts: "public 只給 Main", role: "判題同檔案約定，其他類別不加 public" },
        ]}
        errors={[
          { message: "建構子寫了 void", meaning: "變成普通方法，new 時不會自動執行。" },
          { message: "field 全部 public", meaning: "任何地方都能亂改，封裝形同虛設。" },
        ]}
      />

      <FinalChallengeSection title="正式驗收：三道判題">
        <p>
          三題分別寫 Motor（field、建構子、direction）、BallCounter（有上限的計數狀態）、
          Shooter（誤差與到速判斷）。欄位都設 private、用 getter 讀取；
          類別與 Main 同一檔案，只有 Main 是 public。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "建構子的兩個特徵？（同名、無回傳型別）",
          "private＋getter 解決什麼問題？",
          "this.speed 和 speed 差在哪？",
        ]}
        spiralNote="條件邊界檢查（java-2a）在本課保護球數不超界；計數器（java-2）搬進物件。Shooter 的 error/isReady 之後在飛輪課螺旋重現為真轉速守恆。"
        nextLesson="java-4a 方法、參數與回傳——把重複計算包成可重用的工具。"
      />
    </InteractiveShell>
  );
}

// java-4 static、多載與傳參照（綜合課，判題 rb-java-4-1~3 不動）。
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

export default function Java4Lesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  return (
    <InteractiveShell edition={edition} doneCount={doneCount} total={TOTAL}>
      <LessonHeader
        prerequisites={["參數、回傳、void（java-4a）", "物件與 field（java-3a、java-3）", "% 餘數（java-1）"]}
        newConcepts={["static：屬於類別的工具方法", "方法多載：同名不同參數", "傳值 vs 傳參照"]}
        terms={[
          { name: "static", definition: "屬於類別本身、不依賴物件狀態的方法，純計算最適合。" },
          { name: "多載（overloading）", definition: "同一個名字、不同參數，Java 依呼叫時傳的參數自動選版本。" },
          { name: "傳參照", definition: "物件參數傳的是指向同一個物件的參照，方法裡改它會真的改到原物件。" },
          { name: "Math 工具類別", definition: "Java 內建數學工具：Math.abs 絕對值、Math.max 取大、Math.min 取小，都是 static。" },
        ]}
        outcome="能寫 static 工具方法（clamp、混控、角度正規化），分清傳值與傳參照，通過三道判題。"
        minutes="約 20 分鐘。小關卡手機可做，綜合判題建議用電腦寫。"
        spiral={[
          { concept: "clamp 方法", fromLessonId: "java-4a", fromLabel: "java-4a 方法、參數與回傳", how: "clamp 加上 static 變成不用物件就能呼叫的工具" },
          { concept: "% 餘數", fromLessonId: "java-1", fromLabel: "java-1 運算、輸入輸出", how: "餘數拿來把角度折回 (-180, 180]，之後陀螺儀課再重現" },
          { concept: "死區與限幅", fromLessonId: "java-2", fromLabel: "java-2 迴圈", how: "限幅邏輯包成 clamp，混控左右輸出都要經過它" },
        ]}
        pretest={
          <ChallengeShell title="開場問題＋螺旋複習" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  螺旋複習：java-4a 的 clamp 是物件方法，要先有物件才能呼叫。
                  但 clamp 只是純計算、不需要記住任何狀態。先猜：怎麼讓它不用物件就能呼叫？
                </p>
              }
              options={[
                { text: "加上 static，變成屬於類別的工具方法", feedback: "正確。Math.abs 就是這樣：不用建立 Math 物件，直接呼叫。" },
                { text: "把 clamp 複製到每個類別", feedback: "複製會讓邏輯散落各處，改一處漏一處。static 工具方法才是解法。" },
                { text: "用 final 宣告", feedback: "final 是常數/不可改，和不用物件呼叫是兩回事。" },
              ]}
              answerIndex={0}
              hints={["Math.abs() 你呼叫過——你有先 new Math() 嗎？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：static 工具方法">
          <p>
            實例方法屬於某個物件，要先有物件才能呼叫（shooter.setTargetRpm(3500)）。
            static 方法屬於類別本身，不依賴任何物件狀態，純計算最適合：
            Math.abs()、Math.max() 都是 static，你的 clamp 也可以寫成 static。
            static 方法裡不能直接用實例 field，因為它不知道自己在替哪個物件工作。
          </p>
          <CodeBlock
            label="最小範例（判題第一題形狀）"
            code={`static double clamp(double value, double min, double max) {
  if (value < min) { return min; }
  if (value > max) { return max; }
  return value;
}`}
          />
        </ConceptCard>

        <ConceptCard title="觀念 2：方法多載">
          <p>
            同一個名字、不同參數可以並存：
            setSpeed(double speed) 與 setSpeed(double speed, boolean squared)，
            Java 依呼叫時傳的參數自動選。WPILib 大量使用多載，
            例如 arcadeDrive 有兩個參數和三個參數的版本，讀文件時注意自己呼叫的是哪一個。
          </p>
        </ConceptCard>

        <ChallengeShell title="預測：多載選哪個" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <p>
                同時有 setSpeed(double) 與 setSpeed(double, boolean)，
                呼叫 setSpeed(0.5, true) 會選哪個？
              </p>
            }
            options={[
              { text: "第一個，Java 只看名字", feedback: "Java 會看參數個數與型別，兩個引數選兩個參數的版本。" },
              { text: "第二個，Java 依參數個數與型別自動選", feedback: "正確，這就是多載。" },
              { text: "編譯錯誤，同名方法不能並存", feedback: "同名不同參數正是多載，合法且常見。" },
            ]}
            answerIndex={1}
            hints={["呼叫時傳了幾個引數？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：傳值 vs 傳參照">
          <p>
            基本型別（int、double、boolean）傳的是<strong>值的副本</strong>：
            方法裡改參數，不影響外面的變數。物件傳的是<strong>參照</strong>
            （指向同一個物件）：方法裡呼叫物件的方法，會真的改變那個物件的狀態。
            這就是為什麼把子系統物件傳給指令後，指令能真的控制那個子系統。
          </p>
          <p className="text-sm">
            想改外面的基本型別變數，就用回傳值接回去：
            myPower = clamp(myPower, -1, 1);——這正是 clamp 設計成有回傳的原因。
          </p>
        </ConceptCard>

        <ChallengeShell title="預測：改參數影響外面嗎" minutes="1 分鐘" done={done[2]}>
          <ChoiceChallenge
            question={
              <div>
                <p>呼叫 boost(myPower) 後，myPower 會怎樣？</p>
                <CodeBlock code={`static void boost(double power) { power = 1.0; }
double myPower = 0.3;
boost(myPower);`} />
              </div>
            }
            options={[
              { text: "變成 1.0", feedback: "基本型別傳副本：方法裡改的是副本，外面的 myPower 不變。" },
              { text: "不變，還是 0.3", feedback: "正確。要改外面就用回傳值接回去，或傳物件參照。" },
              { text: "編譯錯誤", feedback: "合法寫法，只是沒有效果——這種「安靜地沒用」最難查。" },
            ]}
            answerIndex={1}
            hints={["double 是基本型別，傳的是值還是參照？"]}
            onDone={() => mark(2)}
          />
        </ChallengeShell>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：角度正規化（逐行看）">
        <p>
          陀螺儀角度可能累積到 721 度，控制程式要把它折回 (-180, 180]：
          180 保留 180，-180 也要變成 180。螺旋複習 java-1 的 % 餘數在這裡派上用場。
        </p>
        <AnnotatedExample
          lines={[
            { code: "static int normalizeAngle(int degrees) {", note: "static 工具方法" },
            { code: "  int result = degrees % 360;", note: "先折回一圈內（% 螺旋重現）" },
            { code: "  if (result > 180) { result = result - 360; }", note: "超過 180 折到負邊" },
            { code: "  if (result <= -180) { result = result + 360; }", note: "-180 要變成 180（邊界！）" },
            { code: "  return result;", note: "結果落在 (-180, 180]" },
            { code: "}", note: "" },
          ]}
        />
        <p className="text-sm">
          注意負數的 %：Java 裡 -190 % 360 = -190（餘數跟被除數同號），
          所以第二個 if 用 &lt;= -180 處理。這種邊界正是判題會測的。
        </p>
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：判題前的暖身">
        <ChallengeShell title="填空：Arcade 混控（判題第二題核心）" minutes="2 分鐘" done={done[3]}>
          <FillBlankChallenge
            intro={
              <p>
                本題 turn 正值代表右轉（右轉時左輪較快）：
                left = throttle + turn、right = throttle - turn，兩邊都要 clamp 到 -1.0 到 1.0。
              </p>
            }
            template={`double left = clamp(throttle ___ turn, -1.0, 1.0);
double right = clamp(throttle ___ turn, -1.0, 1.0);`}
            blanks={[
              { accept: ["+"], placeholder: "運算子", wrongHint: "右轉左輪較快：左邊是 throttle 加 turn。" },
              { accept: ["-"], placeholder: "運算子", wrongHint: "右輪較慢：右邊是 throttle 減 turn。" },
            ]}
            hints={["先想右轉時哪邊輪子快，再決定加減。注意 WPILib arcadeDrive 的正負定義與本題相反，搖桿課會對照。"]}
            successText="正確。混控＋限幅之後在搖桿課螺旋重現，變成真駕駛控制。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：組出 normalizeAngle" minutes="2 分鐘" done={done[4]}>
          <ParsonsChallenge
            intro={<p>把角度正規化方法排好順序，移除干擾行。</p>}
            lines={[
              "static int normalizeAngle(int degrees) {",
              "  int result = degrees % 360;",
              "  if (result > 180) { result = result - 360; }",
              "  if (result <= -180) { result = result + 360; }",
              "  return result;",
              "}",
            ]}
            distractor="if (result == 180) { result = -180; }"
            hints={[
              "先折回一圈，再處理兩邊邊界，最後回傳。",
              "干擾行把 180 變 -180，與題目範圍 (-180, 180] 相反。",
            ]}
            successText="正確。邊界 -180→180 是這題的關鍵，陀螺儀課會再遇到。"
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="預測：傳參照改物件" minutes="1 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                把子系統物件傳給指令後，指令能真的控制那個子系統，原因是？
              </p>
            }
            options={[
              { text: "物件傳的是參照，兩邊指向同一個物件實體", feedback: "正確。改參照指向的物件，就是改原物件本身。" },
              { text: "Java 會複製一份子系統給指令", feedback: "複製的話指令控制的是副本，真機器人不會動。傳參照才控制得到本體。" },
              { text: "指令比較優先", feedback: "和優先順序無關，是參照指向同一個實體。" },
            ]}
            answerIndex={0}
            hints={["基本型別傳副本，物件傳什麼？"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "static double clamp(...)", parts: "static／回傳型別／名", role: "工具方法，不用物件呼叫" },
          { code: "Math.abs(x) / Math.max(a, b)", parts: "Math.方法", role: "內建數學工具（static）" },
          { code: "setSpeed(double) / setSpeed(double, boolean)", parts: "同名不同參數", role: "多載，依引數選版本" },
          { code: "myPower = clamp(myPower, -1, 1);", parts: "回傳接回去", role: "改外面基本型別變數的正確方式" },
        ]}
        errors={[
          { message: "改參數外面沒變", meaning: "基本型別傳副本；用回傳值接回去。" },
          { message: "static 方法用 field 報錯", meaning: "static 不知道替哪個物件工作，不能直接用實例 field。" },
        ]}
      />

      <FinalChallengeSection title="正式驗收：三道判題">
        <p>
          三題分別寫 static clamp、Arcade 左右混控（注意本題 turn 正值右轉）、
          角度正規化到 (-180, 180]。主程式只負責讀輸入與印出回傳值，
          邏輯都包在方法裡——這些方法之後會原封不動出現在機器人程式裡。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "static 方法和實例方法差在哪？",
          "多載靠什麼選版本？（參數個數與型別）",
          "傳值與傳參照差在哪？各舉一例。",
        ]}
        spiralNote="clamp（java-4a）加上 static 變工具；% 餘數（java-1）變角度正規化，陀螺儀課再重現；傳參照之後是子系統傳給指令的基礎。"
        nextLesson="git-1a Git 入門——用 VS Code 圖形介面幫程式存版本，改壞了救得回來。"
      />
    </InteractiveShell>
  );
}

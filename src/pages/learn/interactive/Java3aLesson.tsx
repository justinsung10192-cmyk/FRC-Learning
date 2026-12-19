// java-3a 類別與物件（觀念課）。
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
  InteractiveShell,
  ReviewSection,
  useChallenges,
  type InteractiveLessonProps,
} from "./scaffold";

const TOTAL = 5;

export default function Java3aLesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  return (
    <InteractiveShell edition={edition} doneCount={doneCount} total={TOTAL} isConcept>
      <LessonHeader
        prerequisites={["變數與型別（java-1a）", "條件與迴圈（java-2a、java-2）"]}
        newConcepts={["類別是藍圖、物件是實體（new）", "field：物件記住的狀態", "method：物件的行為"]}
        terms={[
          { name: "類別（class）", definition: "藍圖：定義這類東西有哪些狀態與行為。" },
          { name: "物件（object）", definition: "照藍圖用 new 建立的實體，有自己的一份狀態。" },
          { name: "屬性（field）", definition: "物件記住的狀態，跟著物件一直存在。" },
          { name: "方法（method）", definition: "物件的行為，用物件.方法() 呼叫。" },
        ]}
        outcome="能分辨類別與物件，說出一個子系統該有哪些 field 與 method，並用 new 建立物件呼叫方法。"
        minutes="約 15 分鐘，手機就能做完所有小關卡。"
        spiral={[
          { concept: "變數盒子", fromLessonId: "java-1a", fromLabel: "java-1a 變數與型別入門", how: "盒子升級成物件：一組相關盒子＋行為收在一起；String 大寫的原因也在這裡揭曉" },
          { concept: "Scanner 範本", fromLessonId: "java-1", fromLabel: "java-1 運算、輸入輸出", how: "new Scanner(...) 原來是在建立物件，sc.nextInt() 是呼叫它的方法" },
        ]}
        pretest={
          <ChallengeShell title="開場問題＋螺旋複習" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  螺旋複習：java-1 照抄的 <code className="font-mono">Scanner sc = new Scanner(System.in);</code>
                  和 <code className="font-mono">sc.nextInt()</code>，現在猜猜它們是什麼？
                </p>
              }
              options={[
                { text: "new 是建立一個 Scanner 物件，sc.nextInt() 是呼叫這個物件的方法", feedback: "正確，範本揭曉了。這一課就學自己寫這種藍圖與物件。" },
                { text: "是判題系統專用咒語，機器人程式不會用到", feedback: "恰恰相反：機器人程式全是物件與方法呼叫，馬達、感測器都是物件。" },
                { text: "new 是宣告變數的意思", feedback: "宣告是左邊的 Scanner sc；new 是照藍圖做出實體物件。" },
              ]}
              answerIndex={0}
              hints={["sc 後面接小數點再接名字加括號——像在指揮誰做事？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：類別是藍圖，物件是實體">
          <p>
            真機器人有底盤、進球、輸送、射手，每個都有自己的狀態和行為，
            全部寫在一起很快沒人敢改。類別把相關狀態與行為收進同一個盒子；
            寫好 Shooter 類別後，用 <code className="font-mono">new Shooter()</code>
            建立一個射手物件來用。同一張藍圖可做多個物件：左右馬達各自狀態互不干擾。
          </p>
          <p className="text-sm">
            String 開頭大寫就是因為它是類別；int/double/boolean 是基本型別所以小寫。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 2：field 記住狀態">
          <p>
            飛輪目前轉速、輸送帶裡幾顆球、底盤朝向——會隨時間改變、需要跨週期記住的數字，
            就該是 field。方法裡的區域變數方法結束就消失；field 跟著物件一直存在。
            把球數寫成區域變數，每次呼叫都歸零，球數永遠數不上去——這是判題常見錯誤。
          </p>
        </ConceptCard>

        <ChallengeShell title="預測：兩個物件互不干擾" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <div>
                <p>用同一個 Motor 類別建立左右馬達，改左邊出力後右邊會怎樣？</p>
                <CodeBlock code={`Motor leftMotor = new Motor();
Motor rightMotor = new Motor();
leftMotor.power = 0.5;`} />
              </div>
            }
            options={[
              { text: "右邊也變 0.5，同一個類別共用狀態", feedback: "常見迷思：類別是藍圖，每個物件有自己的一份 field。" },
              { text: "右邊不受影響，各物件有自己的一份屬性", feedback: "正確。藍圖相同、實體獨立，就像兩台同型號馬達各轉各的。" },
              { text: "編譯錯誤，同一個類別只能建一個物件", feedback: "同一張藍圖可以做很多實體，左右馬達就是這樣來的。" },
            ]}
            answerIndex={1}
            hints={["藍圖和實體的關係：改一台實體，另一台會跟著變嗎？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：method 是行為">
          <p>
            setSpeed()、intakeBall()、stop()、getRpm() 是物件的行為。
            把行為寫在物件身上，程式讀起來像在指揮機器人：
            「射手，加速到 3500；輸送帶，送一顆球上去」，而不是操作一堆零散數字。
            設計類別先問兩個問題：<strong>它需要記住什麼狀態？它需要會做什麼事？</strong>
            兩個問題答完，類別的長相就出來了。方法的參數與回傳 java-4a 專門講。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：一個簡化馬達類別（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "class Motor {", note: "藍圖開始：定義 Motor 這類東西" },
            { code: "  String name;", note: "field：記住名字" },
            { code: "  int powerPercent;", note: "field：記住出力百分比" },
            { code: "  String direction() {", note: "method：行為，回報方向" },
            { code: "    if (powerPercent > 0) { return \"FORWARD\"; }", note: "條件判斷（螺旋 java-2a）" },
            { code: "    if (powerPercent < 0) { return \"REVERSE\"; }", note: "負值倒退" },
            { code: "    return \"STOP\";", note: "其餘情況停止" },
            { code: "  }", note: "method 結尾" },
            { code: "}", note: "藍圖結尾，還沒有實體" },
            { code: "Motor left = new Motor();", note: "照藍圖建立物件 left" },
          ]}
        />
        <p className="text-sm">
          注意：只宣告 <code className="font-mono">Motor left;</code> 沒有 new，
          盒子裡是空的（null），呼叫方法會得到 NullPointerException。
          宣告和建立物件是兩件事。
        </p>
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡">
        <ChallengeShell title="填空：建立物件並呼叫方法" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={<p>建立一個 Shooter 物件，並呼叫它的 stop 方法。補上關鍵字與方法名。</p>}
            template={`Shooter shooter = ___ Shooter();
shooter.___();`}
            blanks={[
              { accept: ["new"], placeholder: "關鍵字", wrongHint: "照藍圖建立實體的關鍵字是 new，Scanner 範本裡用過。" },
              { accept: ["stop"], placeholder: "方法名", wrongHint: "呼叫方法寫物件.方法名()，這裡要呼叫 stop。" },
            ]}
            hints={["回想 Scanner sc = new Scanner(...) 的形狀。"]}
            successText="正確。new 建立物件、物件.方法() 指揮它——之後每一課都是這個形狀。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：設計 Intake 類別" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>把 Intake 類別的部件排成合理順序：先 field、再 method。移除干擾行。</p>}
            lines={[
              "class Intake {",
              "  boolean hasBall;",
              "  double power;",
              "  void intakeBall() { power = 0.8; }",
              "  void stop() { power = 0.0; }",
              "}",
            ]}
            distractor="int hasBall = 0;"
            hints={[
              "狀態放 field、行為放 method；類別大括號包住全部。",
              "干擾行把是非題寫成 int，而且在類別外重複宣告——是非題用 boolean。",
            ]}
            successText="正確。先問記住什麼、再問會做什麼，類別就設計完了。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="預測：忘記 new" minutes="1 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                <code className="font-mono">Shooter shooter; shooter.stop();</code> 會怎樣？
              </p>
            }
            options={[
              { text: "正常停止", feedback: "只宣告沒 new，shooter 是空的（null），沒有真正的物件可指揮。" },
              { text: "NullPointerException，因為還沒有建立真正的物件", feedback: "正確。宣告只是做出標籤盒子，new 才做出實體。" },
              { text: "編譯錯誤", feedback: "編譯會通過，執行到呼叫時才爆 NullPointerException——所以更要養成宣告就 new 的習慣。" },
            ]}
            answerIndex={1}
            hints={["宣告和建立物件是同一件事嗎？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "class Motor { }", parts: "class 名稱 { }", role: "定義藍圖" },
          { code: "Motor left = new Motor();", parts: "型別 名字 = new 類別()", role: "照藍圖建立物件" },
          { code: "int powerPercent;", parts: "型別 名字（類別裡）", role: "field：物件的狀態" },
          { code: "left.direction()", parts: "物件.方法()", role: "指揮物件做事／問它狀態" },
        ]}
        errors={[
          { message: "NullPointerException", meaning: "只宣告沒 new 就呼叫方法。" },
          { message: "球數永遠數不上去", meaning: "狀態寫成區域變數，每次呼叫都歸零；要放 field。" },
        ]}
      />

      <ReviewSection
        checks={[
          "類別和物件差在哪？（藍圖 vs 實體）",
          "什麼該放 field、什麼該放 method？（狀態 vs 行為）",
          "只宣告沒 new 會發生什麼事？",
        ]}
        spiralNote="變數盒子（java-1a）在本課升級成物件；Scanner 範本（java-1）揭曉為物件建立與方法呼叫。之後每個子系統都是一個類別，橋接課的 DriveSubsystem 也是。"
        nextLesson="java-3 建構子與封裝——讓物件出生就有合理狀態，並把 field 藏起來只留方法窗口。"
      />
    </InteractiveShell>
  );
}

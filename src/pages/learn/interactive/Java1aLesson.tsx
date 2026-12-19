// java-1a 變數與型別入門（觀念課，零基礎第一課）。
// 不用 Scanner/new/import/printf——那些在 java-1 以範本教、java-3a/4a 解釋原理。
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

export default function Java1aLesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  return (
    <InteractiveShell edition={edition} doneCount={doneCount} total={TOTAL} isConcept>
      <LessonHeader
        prerequisites={["無。這是零基礎第一課，不需要任何程式經驗"]}
        newConcepts={["變數：有名字、有型別的盒子", "四種基本型別 int / double / boolean / String", "宣告、命名與 final 常數"]}
        terms={[
          { name: "變數", definition: "程式記錄數量用的盒子，有名字、有型別，值可以換。" },
          { name: "型別", definition: "盒子能裝什麼的規定：整數、小數、是非、文字各有型別。" },
          { name: "宣告", definition: "第一次把盒子做出來並取名字、給初始值的寫法。" },
          { name: "常數", definition: "寫好就不該再改的值，用 final 宣告，之後不能再賦值。" },
        ]}
        outcome="能依情境選對型別，寫出 int ballsStored = 0; 這類宣告，並分清變數與 final 常數。"
        minutes="約 15 分鐘，手機就能做完所有小關卡。"
        pretest={
          <ChallengeShell title="開場問題：程式是什麼？" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  我們要組裝一台打 2020 Infinite Recharge 的機器人：撿球、輸送、射球。
                  程式要指揮它，先得能「記住」車上有幾顆球。你覺得程式記住數量的方式最像？
                </p>
              }
              options={[
                {
                  text: "像一排有標籤的盒子：每個盒子有名字，裡面放一個值，要用時看盒子",
                  feedback: "正確，這就是變數。這一課就學怎麼做出盒子、選對盒子種類。",
                },
                {
                  text: "程式會自己記住所有數字，不用特別寫",
                  feedback: "常見誤解：電腦只記你明確叫它記的東西。沒宣告的數量，程式眼中不存在。",
                },
                {
                  text: "把數字寫在註解裡，程式會自己讀",
                  feedback: "註解是寫給人看的，程式執行時會跳過。數量要放進變數盒子裡。",
                },
              ]}
              answerIndex={0}
              hints={["想想倉庫貨架：標籤是名字，貨品是值。"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：變數是有名字、有型別的盒子">
          <p>
            電腦執行程式是<strong>由上往下、一行一行</strong>做的。
            變數就是執行過程中記住數量的盒子：<strong>值可以換，型別不能換</strong>。
            球數從 0 變 3 是換值；但裝球數的盒子永遠裝整數，不會突然裝進小數。
          </p>
          <CodeBlock
            label="最小範例"
            code={`int ballsStored = 0;   // 做出盒子 ballsStored，裡面放 0
ballsStored = 3;       // 把盒子裡的值換成 3（= 是「存進去」）`}
          />
          <p className="text-sm">
            注意 <code className="font-mono">=</code> 不是數學的「等於」，是「把右邊的值存進左邊的盒子」。
            比較相等是另一回事，java-2a 會教。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 2：四種型別，各裝各的東西">
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>int</strong> 整數：球數、得分。一次最多帶 5 顆球，用 int 剛剛好。</li>
            <li><strong>double</strong> 小數：馬達輸出 -1.0 到 1.0、距離（公尺）、飛輪轉速。機器人程式裡絕大多數的量是 double。</li>
            <li><strong>boolean</strong> 是非題：只有 true 和 false。hasBall（有沒有球）、atSpeed（到速了沒）。不要用 0 和 1 冒充。</li>
            <li><strong>String</strong> 文字：要用雙引號包起來，例如 "READY"。它開頭大寫的原因 java-3a 會解釋，現在先認得寫法。</li>
          </ul>
          <p className="text-sm">
            型別是編譯器（把程式翻譯成電腦能執行形式的工具）幫你檢查的合約：
            把小數誤存進整數盒子，編譯時就被擋下，不用等機器人在場上暴衝才發現。
          </p>
        </ConceptCard>

        <ChallengeShell title="預測：型別配對" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={<p>記錄「陀螺儀角度 37.5 度」，最適合的宣告是？</p>}
            options={[
              { text: "int headingDegrees = 37.5;", feedback: "int 盒子裝不下小數，編譯不會通過。角度有小數，要用 double。" },
              { text: "double headingDegrees = 37.5;", feedback: "正確。角度、距離、轉速這類感測器量幾乎都是 double。" },
              { text: "boolean headingDegrees = 37.5;", feedback: "boolean 只能裝 true/false，是非題專用。" },
              { text: "String headingDegrees = 37.5;", feedback: "String 裝文字且要雙引號；數字存成文字就不能拿來計算了。" },
            ]}
            answerIndex={1}
            hints={["先問：這個量會不會出現小數點？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：宣告寫法、命名與 final 常數">
          <p>
            宣告固定寫法：<code className="font-mono">型別 名字 = 初始值;</code>
            結尾分號不能漏。宣告時就給初始值是好習慣：開機那一刻每個狀態都有明確起點。
          </p>
          <p>
            命名用<strong>小駝峰</strong>（camelCase）：第一個字小寫、之後每個字首字母大寫，
            例如 leftPower、targetRpm。名字要看得出裝什麼、單位是什麼：
            distanceMeters 比 distance 好，單位混淆是機器人程式最常見的災難。
          </p>
          <p>
            寫好就不該再改的值（輪徑、齒輪比、目標轉速）用 <code className="font-mono">final</code>
            宣告成常數，習慣全大寫加底線。調參時只改一個地方，也不會有人在程式中段不小心改掉它。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：記錄機器人狀態（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "int ballsStored = 0;", note: "球數：整數，一開始 0 顆" },
            { code: "double flywheelRpm = 0.0;", note: "飛輪轉速：小數，開機靜止" },
            { code: "boolean hasBall = false;", note: "進球口有沒有球：是非題" },
            { code: "String status = \"READY\";", note: "狀態訊息：文字用雙引號" },
            { code: "final double WHEEL_DIAMETER_M = 0.1524;", note: "輪徑常數：final，之後不能改" },
            { code: "ballsStored = ballsStored + 1;", note: "吸進一顆：讀舊值 +1 再存回去" },
            { code: "hasBall = true;", note: "感測器說有球了，換值" },
          ]}
        />
        <p className="text-sm">
          第 6 行最值得看：右邊先算（舊球數 + 1），再把結果存進左邊盒子。
          這就是計數的基本動作，之後數球、數圈、數得分全是它。
        </p>
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：從預測到自己宣告">
        <ChallengeShell title="預測：盒子裡最後是多少" minutes="1 分鐘" done={done[2]}>
          <ChoiceChallenge
            question={
              <div>
                <p>依序執行這三行，ballsStored 最後是多少？</p>
                <CodeBlock code={`int ballsStored = 2;
ballsStored = ballsStored + 1;
ballsStored = 5;`} />
              </div>
            }
            options={[
              { text: "3", feedback: "你算到第二行就停了。第三行把值直接換成 5，盒子只記得最後一次存入的值。" },
              { text: "5", feedback: "正確。變數只記得最後存入的值，前面的值被覆蓋了。" },
              { text: "8", feedback: "常見迷思：= 不是「累加」，是「換值」。要累加要寫 ballsStored = ballsStored + 5。" },
              { text: "編譯錯誤，同一個變數不能賦值三次", feedback: "變數的值本來就可以一直換；不能改的是 final 常數。" },
            ]}
            answerIndex={1}
            hints={["一行一行追蹤盒子裡的值，最後一行做了什麼？"]}
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="填空：自己宣告三個盒子" minutes="2 分鐘" done={done[3]}>
          <FillBlankChallenge
            intro={<p>把型別補上：得分是整數、馬達出力是小數、是否到速是非題。</p>}
            template={`___ score = 0;
___ motorPower = 0.5;
___ atSpeed = false;`}
            blanks={[
              { accept: ["int"], placeholder: "型別", wrongHint: "得分不會有小數點，用整數型別。" },
              { accept: ["double"], placeholder: "型別", wrongHint: "0.5 有小數點，用小數型別。" },
              { accept: ["boolean"], placeholder: "型別", wrongHint: "false 是是非題的值，用是非型別。" },
            ]}
            hints={["對照觀念 2 的四種型別：整數／小數／是非／文字。"]}
            successText="正確。選型別先問三件事：會不會有小數？是不是是非題？是不是文字？"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：開機狀態設定" minutes="2 分鐘" done={done[4]}>
          <ParsonsChallenge
            intro={<p>把程式行排成合理順序：先宣告盒子，才能換值。有一行干擾行要移除。</p>}
            lines={[
              "int ballsStored = 0;",
              "boolean hasBall = false;",
              "ballsStored = ballsStored + 1;",
              "hasBall = true;",
            ]}
            distractor="final int ballsStored = 0;"
            hints={[
              "沒有宣告就換值，編譯器會說找不到這個名字。",
              "干擾行用了 final——球數會變，不能是常數，而且同名重複宣告也不行。",
            ]}
            successText="正確，而且你排除了 final 干擾行：會變的狀態用變數，不變的才用常數。"
            onDone={() => mark(4)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "int ballsStored = 0;", parts: "型別／名字／=／初始值／;", role: "宣告整數盒子並給起點" },
          { code: "ballsStored = 3;", parts: "名字／=／新值", role: "換值（不寫型別，盒子已存在）" },
          { code: "final double MAX_RPM = 5000;", parts: "final／型別／全大寫名", role: "常數，宣告後不能再賦值" },
          { code: '"READY"', parts: "雙引號＋文字", role: "String 字面值；單引號是另一回事" },
        ]}
        errors={[
          { message: "; expected", meaning: "某行結尾忘了分號。" },
          { message: "cannot find symbol", meaning: "名字拼錯，或用了還沒宣告的變數。" },
          { message: "incompatible types", meaning: "型別對不上，例如把 double 塞進 int。" },
        ]}
      />

      <ReviewSection
        checks={[
          "能說出四種型別各裝什麼嗎？（int 整數、double 小數、boolean 是非、String 文字）",
          "宣告和換值的寫法差在哪？（宣告寫型別，換值不寫）",
          "什麼值該用 final？（寫好就不該再改的常數）",
        ]}
        spiralNote="這一課的變數之後會螺旋重現：java-1 用它做單位換算、java-3a 變成物件的 field、馬達課變成 power 與誤差、編碼器課變成 Constants 常數、PID 課變成參數。現在把盒子概念弄懂，後面全部是它的變形。"
        nextLesson="java-1 運算、輸入輸出——用這些盒子算東西、讀輸入、印結果，並通過第一組判題。"
      />
    </InteractiveShell>
  );
}

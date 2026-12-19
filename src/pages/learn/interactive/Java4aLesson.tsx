// java-4a 方法、參數與回傳（觀念課）。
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

export default function Java4aLesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  return (
    <InteractiveShell edition={edition} doneCount={doneCount} total={TOTAL} isConcept>
      <LessonHeader
        prerequisites={["類別、物件與 method 概念（java-3a）", "條件判斷（java-2a）"]}
        newConcepts={["參數：交給方法的資料", "回傳值與 void", "方法簽名與命名習慣"]}
        terms={[
          { name: "參數（parameter）", definition: "定義方法時寫明的輸入盒子：型別＋名字。" },
          { name: "引數（argument）", definition: "呼叫時實際傳入的值，會進到參數盒子裡。" },
          { name: "回傳值（return value）", definition: "方法交還的結果，型別寫在方法名前面，用 return 交出。" },
          { name: "方法簽名", definition: "「回傳型別 名字(參數)」這一行，先訂好合約再寫內容。" },
        ]}
        outcome="能先寫方法簽名再寫內容，寫出有參數、有回傳值的方法，並分清 void 與有回傳的方法。"
        minutes="約 15 分鐘，手機就能做完所有小關卡。"
        spiral={[
          { concept: "物件方法呼叫", fromLessonId: "java-3a", fromLabel: "java-3a 類別與物件", how: "從呼叫別人的方法，進步到自己定義方法給別人呼叫" },
          { concept: "getter 回傳", fromLessonId: "java-3", fromLabel: "java-3 建構子與封裝", how: "getCount() 的 return 原來就是回傳值，本課把進出講清楚" },
        ]}
        pretest={
          <ChallengeShell title="開場問題＋螺旋複習" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  把輸出限制在 -1 到 1 的邏輯，底盤、進球、射手都要用。
                  螺旋複習 java-3 的 getter：<code className="font-mono">int getCount() {"{ return count; }"}</code>
                  裡的 return 在做什麼？
                </p>
              }
              options={[
                { text: "把 count 的值交還給呼叫它的地方", feedback: "正確。方法有進（參數）有出（回傳），本課把這條通道講清楚。" },
                { text: "把 count 印出來", feedback: "印出是 println 的工作；return 是把值交還，呼叫端決定怎麼用。" },
                { text: "結束整個程式", feedback: "return 只結束這個方法，程式回到呼叫處繼續。" },
              ]}
              answerIndex={0}
              hints={["呼叫 getCount() 的地方，拿到的是什麼？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：參數，交給方法的資料">
          <p>
            定義時寫明每個參數的型別與名字，呼叫時傳入真正的值：
            <code className="font-mono">clamp(1.4)</code> 的 1.4（引數）進到方法裡的參數變數。
            參數讓同一個方法能處理不同輸入，這是方法能重用的關鍵。
            呼叫時參數順序或型別對不上，編譯器會擋下。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 2：回傳值與 void">
          <p>
            回傳型別寫在方法名字前面：
            <code className="font-mono">double clamp(double value)</code>
            表示回傳 double，方法裡用 return 交出去，return 之後方法就結束。
            沒有結果要交還（stop()、printStatus()）寫 void。
            有回傳型別的方法<strong>每一條路徑都要 return</strong>，漏一條編譯器報錯。
          </p>
          <CodeBlock
            label="最小範例"
            code={`double clamp(double value) {
  if (value > 1.0) { return 1.0; }
  if (value < -1.0) { return -1.0; }
  return value;
}`}
          />
        </ConceptCard>

        <ChallengeShell title="預測：漏掉 return" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <p>
                <code className="font-mono">double clamp(double v) {"{ if (v > 1) return 1; }"}</code>
                的問題是？
              </p>
            }
            options={[
              { text: "沒有問題", feedback: "v <= 1 時方法沒有交還任何值，編譯器會報錯。" },
              { text: "v <= 1 的路徑沒有 return，編譯器會報錯", feedback: "正確。每一條路徑都要交還結果。" },
              { text: "return 不能寫在 if 裡", feedback: "可以；問題在另一條路徑漏了 return。" },
            ]}
            answerIndex={1}
            hints={["v 是 0.5 時，這個方法交還什麼？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：先寫簽名，名字說明意圖">
          <p>
            動手前先想三件事：需要什麼資料（參數）、交還什麼結果（回傳型別）、叫什麼名字。
            名字動詞開頭小駝峰：calculateTargetRpm、isAtSpeed、setIntakePower。
            is/has 開頭回傳 boolean，get 是讀取，set 是設定——看名字就知道用法。
            方法只做一件事；超過一個畫面通常代表該拆開。
            簽名訂好後，方法裡怎麼改都不影響呼叫端。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：好方法的樣子（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "double clamp(double value, double min, double max) {", note: "簽名：回傳 double，三個參數" },
            { code: "  if (value < min) { return min; }", note: "太小給下限" },
            { code: "  if (value > max) { return max; }", note: "太大給上限" },
            { code: "  return value;", note: "中間給原值；每條路徑都 return" },
            { code: "}", note: "方法結尾" },
            { code: "double power = clamp(1.4, -1.0, 1.0);", note: "呼叫：引數進參數，結果存進 power" },
          ]}
        />
        <p className="text-sm">power 最後是 1.0。這個 clamp 之後會原封不動出現在你的機器人程式裡。</p>
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡">
        <ChallengeShell title="填空：方法簽名" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={<p>寫一個判斷是否到速的方法：輸入目前轉速與目標轉速，回傳是非題。補上回傳型別與 return。</p>}
            template={`___ isAtSpeed(double rpm, double target) {
  ___ Math.abs(target - rpm) < 50;
}`}
            blanks={[
              { accept: ["boolean"], placeholder: "回傳型別", wrongHint: "is 開頭回傳是非題，型別是 boolean。" },
              { accept: ["return"], placeholder: "關鍵字", wrongHint: "把判斷結果交還出去的關鍵字是 return。" },
            ]}
            hints={["名字 isAtSpeed 透露回傳型別；交還結果用哪個關鍵字？"]}
            successText="正確。簽名先行：回傳型別、名字、參數，一行訂好合約。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：組出 clamp" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>把 clamp 方法的行排好順序，移除干擾行。</p>}
            lines={[
              "double clamp(double value, double min, double max) {",
              "  if (value < min) { return min; }",
              "  if (value > max) { return max; }",
              "  return value;",
              "}",
            ]}
            distractor="void clamp(double value) { value = 1.0; }"
            hints={[
              "簽名先行，檢查在前、原值回傳在後。",
              "干擾行是 void 不回傳——呼叫端拿不到限幅結果，等於沒做。",
            ]}
            successText="正確。有限幅結果要交還，就必須有回傳型別。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="預測：呼叫後拿到什麼" minutes="1 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                <code className="font-mono">double p = clamp(-2.5, -1.0, 1.0);</code> 之後 p 是？
              </p>
            }
            options={[
              { text: "-2.5", feedback: "-2.5 小於下限 -1.0，會被限幅到下限。" },
              { text: "-1.0", feedback: "正確。太小給下限，這正是 clamp 的工作。" },
              { text: "1.0", feedback: "那是超過上限的情況；-2.5 是低於下限。" },
            ]}
            answerIndex={1}
            hints={["-2.5 和下限 -1.0 比，誰比較小？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "double clamp(double value)", parts: "回傳型別 名（參數）", role: "方法簽名：進出合約" },
          { code: "return value;", parts: "return 值", role: "交還結果並結束方法" },
          { code: "void stop()", parts: "void 名（）", role: "只做動作、不交還" },
          { code: "clamp(1.4, -1.0, 1.0)", parts: "名（引數…）", role: "呼叫：引數依序進參數" },
        ]}
        errors={[
          { message: "missing return statement", meaning: "某條路徑忘了 return。" },
          { message: "參數型別對不上", meaning: "呼叫順序或型別與定義相反。" },
        ]}
      />

      <ReviewSection
        checks={[
          "參數和引數差在哪？（定義的盒子 vs 呼叫傳入的值）",
          "void 方法和有回傳方法差在哪？",
          "為什麼先寫簽名？（先訂合約，內容可改不影響呼叫端）",
        ]}
        spiralNote="getter 的 return（java-3）在本課變成完整的方法進出；clamp 之後在馬達課螺旋重現為輸出限幅、搖桿課變成混控限幅、吊掛課變成軟限位。"
        nextLesson="java-4 static、多載與傳參照——工具方法的三種進階形狀，並通過判題。"
      />
    </InteractiveShell>
  );
}

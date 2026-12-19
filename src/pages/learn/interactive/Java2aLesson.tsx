// java-2a 條件判斷（觀念課）。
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

export default function Java2aLesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  return (
    <InteractiveShell edition={edition} doneCount={doneCount} total={TOTAL} isConcept>
      <LessonHeader
        prerequisites={["變數與 boolean（java-1a）", "運算與 = 存值（java-1）"]}
        newConcepts={["比較運算子做是非題", "if / else if / else 與順序", "邏輯組合 && / || / !"]}
        terms={[
          { name: "條件", definition: "if 括號裡的是非題，結果只能是 true 或 false。" },
          { name: "比較運算子", definition: "> < >= <= == !=，把兩個值比出是非答案。" },
          { name: "邊界值", definition: "剛好等於門檻的值；>= 含邊界、> 不含，比賽最常出錯處。" },
          { name: "邏輯運算子", definition: "&& 而且、|| 或者、! 不是，用來組合是非題。" },
        ]}
        outcome="能寫出 if / else if / else 分級判斷與 && 組合條件，並在腦中跑邊界值檢查順序。"
        minutes="約 15 分鐘，手機就能做完所有小關卡。"
        spiral={[
          { concept: "boolean 是非題", fromLessonId: "java-1a", fromLabel: "java-1a 變數與型別入門", how: "boolean 不再只是存起來，而是拿來決定程式走哪條路" },
          { concept: "= 存值", fromLessonId: "java-1", fromLabel: "java-1 運算、輸入輸出", how: "與 == 比較分清，寫錯一個等號意思完全不同" },
        ]}
        pretest={
          <ChallengeShell title="開場問題＋螺旋複習" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  機器人不能只會照表操課：球滿 5 顆要停進球、飛輪沒到速不能射。
                  螺旋複習：java-1a 的 boolean 盒子 hasBall，在這裡應該怎麼用？
                </p>
              }
              options={[
                { text: "if (hasBall) 就射球——直接拿是非題當條件", feedback: "正確。boolean 本來就是是非題，if 括號裡放的就是是非題。" },
                { text: "if (hasBall = true) 就射球", feedback: "這是把 true 存進 hasBall，不是判斷。比較要用 ==，而 boolean 直接寫 if (hasBall) 就好。" },
                { text: "把 hasBall 印出來，駕駛員自己決定", feedback: "印出來是除錯手段；比賽中程式要自己依條件行動，這正是 if 的工作。" },
              ]}
              answerIndex={0}
              hints={["if 括號裡需要的是非題；hasBall 本身是什麼型別？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：比較運算子做是非題">
          <p>
            <code className="font-mono">ballsStored &gt;= 5</code> 是在問「球滿了嗎」，
            答案是 true 或 false。<code className="font-mono">==</code> 是比較相等，
            <code className="font-mono">=</code> 是存值——再次強調，寫錯一個等號意思完全不同，
            if (ballsStored = 5) 編譯不會通過（int 不能當 boolean）。
          </p>
          <p className="text-sm">
            邊界值要特別想：轉速剛好 3400 時 flywheelRpm &gt;= 3400 成立、可以射；
            寫 &gt; 就差這 1 RPM 不射。判題題目會特別測邊界。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 2：if / else if / else，順序就是邏輯">
          <p>
            程式由上往下問，問到第一個成立的就執行並跳過其餘。
            所以分級判斷要<strong>先問範圍大的</strong>：先問「還很遠嗎」再問「接近了嗎」，
            最後 else 接住「到了」。順序反了，後面的條件永遠輪不到。
          </p>
          <CodeBlock
            label="最小範例：電池電壓分級（判題第一題的形狀）"
            code={`if (voltage >= 12.4) {
  System.out.println("READY");
} else if (voltage >= 11.8) {
  System.out.println("OK");
} else if (voltage >= 11.0) {
  System.out.println("LOW");
} else {
  System.out.println("CHARGE");
}`}
          />
          <p className="text-sm">
            注意 if 後面不要多打分號：if (hasBall); 會讓大括號裡的程式永遠執行，跟條件無關。
          </p>
        </ConceptCard>

        <ChallengeShell title="預測：邊界值走哪一邊" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={<p>上面範例 voltage 剛好等於 11.8，會印出什麼？</p>}
            options={[
              { text: "READY", feedback: "11.8 沒有 >= 12.4，第一個條件不成立，繼續往下問。" },
              { text: "OK", feedback: "正確。11.8 >= 11.8 成立（>= 含邊界），印 OK 並跳過其餘。" },
              { text: "LOW", feedback: "程式問到第二個條件就成立了，不會再往下問到 LOW。" },
              { text: "什麼都不印", feedback: "else 會接住所有沒被問到的情況，這段程式一定會印一行。" },
            ]}
            answerIndex={1}
            hints={["由上往下逐個問：11.8 >= 12.4？11.8 >= 11.8？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：邏輯組合 && / || / !">
          <p>
            射球條件是典型組合：飛輪到速 <strong>&&</strong> 有球 <strong>&&</strong> 對準目標，
            三個都成立才能射。「或者」用 ||（球滿或感測器被擋就停進球），
            「不是」用 !（!hasBall 表示沒球）。寫複合條件用括號把分組寫清楚，不要靠優先順序猜。
          </p>
          <p className="text-sm">
            比較 double 不要用 ==：浮點數很少剛好相等。判斷到達要用誤差小於容忍值，
            例如 Math.abs(error) &lt; 0.05（Math.abs 是取絕對值，java-4 會再介紹 Math 工具）。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：射球條件（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "boolean atSpeed = flywheelRpm >= 3400;", note: "先把是非題算好存起來" },
            { code: "if (atSpeed && hasBall) {", note: "兩個條件都成立才進來" },
            { code: "  System.out.println(\"SHOOT\");", note: "射球" },
            { code: "} else if (!hasBall) {", note: "沒球：! 是「不是」" },
            { code: "  System.out.println(\"NO BALL\");", note: "提示先吸球" },
            { code: "} else {", note: "有球但還沒到速" },
            { code: "  System.out.println(\"WAIT\");", note: "等飛輪加速" },
            { code: "}", note: "三種情況只會走一條" },
          ]}
        />
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡">
        <ChallengeShell title="填空：停進球條件" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={<p>球滿 5 顆「或」入口感測器被擋住，就停 Intake。補上比較與邏輯運算子。</p>}
            template={`if (ballsStored ___ 5 ___ sensorBlocked) {
  System.out.println("STOP INTAKE");
}`}
            blanks={[
              { accept: [">="], placeholder: "比較", wrongHint: "剛好 5 顆也要停，邊界要包含，用 >=。" },
              { accept: ["||"], placeholder: "邏輯", wrongHint: "「或者」是 ||；&& 是「而且」，兩個都要成立才停就太晚了。" },
            ]}
            hints={["先想邊界：5 顆算不算滿？再想：兩個原因任一成立就停，是而且還是或者？"]}
            successText="正確。邊界值與邏輯詞，是條件判斷最常出錯的兩個地方，你都避開了。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：距離分級" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>依距離決定出力：還很遠全速、接近減速、到了停止。排好順序並移除干擾行。</p>}
            lines={[
              "if (distance > 2.0) { power = 0.8; }",
              "else if (distance > 0.2) { power = 0.3; }",
              "else { power = 0.0; }",
            ]}
            distractor="if (distance = 0) { power = 0.0; }"
            hints={[
              "範圍大的條件先問。",
              "干擾行用了 = 存值而不是 == 比較，而且順序也破壞分級。",
            ]}
            successText="正確。分級判斷的順序就是邏輯本身，之後電池分級、距離減速全是這個形狀。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="預測：門檻常數" minutes="1 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                把 3400 抽成 <code className="font-mono">final int MIN_SHOOT_RPM = 3400;</code>
                再寫 flywheelRpm &gt;= MIN_SHOOT_RPM，好處是？
              </p>
            }
            options={[
              { text: "程式跑比較快", feedback: "速度幾乎沒差。好處是可讀與好調參，不是效能。" },
              { text: "調參只改一處，讀程式的人也知道這個數字代表什麼", feedback: "正確。螺旋複習 java-1a 的 final：魔法數字抽成有名字的常數。" },
              { text: "編譯器要求", feedback: "編譯器不要求，是好習慣：門檻值先寫成常數。" },
            ]}
            answerIndex={1}
            hints={["回想 java-1a：final 常數解決什麼問題？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "ballsStored >= 5", parts: "值 比較運算子 值", role: "是非題：球滿了嗎（>= 含邊界）" },
          { code: "if (cond) { } else if (cond) { } else { }", parts: "if／else if／else", role: "由上往下問，只走一條" },
          { code: "atSpeed && hasBall", parts: "&& 而且", role: "兩邊都成立才成立" },
          { code: "full || blocked", parts: "|| 或者", role: "一邊成立就成立" },
          { code: "!hasBall", parts: "! 不是", role: "把是非反過來" },
          { code: "Math.abs(error) < 0.05", parts: "絕對值 < 容忍值", role: "double 到達判斷，不用 ==" },
        ]}
        errors={[
          { message: "if (x = 5) 編譯錯誤", meaning: "= 是存值，比較相等寫 ==。" },
          { message: "if (hasBall); 永遠執行", meaning: "if 後多打分號，大括號跟條件脫鉤。" },
        ]}
      />

      <ReviewSection
        checks={[
          "== 和 = 差在哪？",
          "分級判斷為什麼先問範圍大的？",
          "邊界值剛好等於門檻時，>= 和 > 結果差在哪？",
        ]}
        spiralNote="條件之後螺旋重現：java-2 變成迴圈繼續條件、java-3 變成 add/remove 邊界檢查、邊緣偵測課變成「剛剛變成 true」判斷、狀態機課變成轉移條件、按鈕綁定課變成 Trigger。"
        nextLesson="java-2 迴圈——把判斷重複做很多次，並建立機器人 periodic 的心智模型。"
      />
    </InteractiveShell>
  );
}

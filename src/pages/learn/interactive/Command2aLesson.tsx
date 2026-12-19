// command-2a 狀態機入門（觀念課，階段 3，新序 22）。
// 完成判定＝小關卡全過；下一課 command-2 機構協調正式驗收。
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
import { StateMachinePlayground } from "./playgrounds";

const TOTAL = 6;

export default function Command2aLesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  const is2027 = edition === "2027";
  const set = is2027 ? "setThrottle" : "set";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "Commands v3 以 coroutine 表達「等條件成立再往下」，狀態機邏輯仍是底層思維；v2 保留（alpha）。",
        "enum 狀態、switch 分派、轉移條件與驗收門檻和 2026 相同。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
      isConcept
    >
      <LessonHeader
        prerequisites={["輸送帶協調與存滿停機（command-1）", "periodic() 每圈檢查（wpilib-2）", "條件判斷（java-2a）"]}
        newConcepts={["狀態表示：enum 列死合法狀態", "轉移條件：感測器確認才換狀態", "switch 分派：每圈執行目前狀態"]}
        terms={[
          { name: "狀態機（State Machine）", definition: "系統同一時刻只處於一個狀態，每個狀態規定馬達行為與換狀態條件。" },
          { name: "enum（列舉）", definition: "把合法選項列死的型別：enum State { IDLE, INTAKING, INDEXING, FULL }，打錯字編譯器抓得到。" },
          { name: "轉移（transition）", definition: "條件成立時由一個狀態換到另一個，如球到定位：INTAKING → INDEXING。" },
          { name: "switch", definition: "依狀態值分派執行對應區塊，每個 case 結尾 break。" },
          { name: "不可能的組合", definition: "滿球還吸球這類不該發生的馬達組合；狀態表裡沒位置，自然不會發生。" },
        ]}
        outcome="用 enum＋switch 寫出進球協調狀態機的骨架，說得出四個狀態的馬達行為與轉移條件。"
        minutes="約 20 分鐘，含轉移圖試玩。手機可以全部做完。"
        spiral={[
          { concept: "periodic 每圈檢查", fromLessonId: "wpilib-2", fromLabel: "wpilib-2 馬達控制器", how: "迴圈心智模型升級：每圈執行目前狀態、檢查轉移條件" },
          { concept: "條件判斷", fromLessonId: "java-2a", fromLabel: "java-2a 條件判斷", how: "轉移條件就是 if：感測器成立才換狀態" },
          { concept: "field 狀態", fromLessonId: "java-3a", fromLabel: "java-3a 類別與物件", how: "目前狀態存 field 跨圈延續，同 prevSensor 的道理" },
          { concept: "滿球保護", fromLessonId: "command-1", fromLabel: "command-1 輸送帶與計數", how: "滿 5 顆停 Intake 變成 FULL 狀態，保護寫進狀態表" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  螺旋複習 command-1：上一課用兩個獨立 if 協調 Intake 與 Indexer 就通過了。
                  為什麼還需要狀態機？
                </p>
              }
              options={[
                {
                  text: "機構與條件變多時 if 會互相打架，狀態機把「現在誰控制誰」寫死在狀態裡",
                  feedback: "正確。看目前狀態就知道每個馬達該做什麼，除錯印出狀態一眼定位。",
                },
                {
                  text: "狀態機讓馬達轉速比較快",
                  feedback: "轉速由出力決定，與程式組織方式無關。",
                },
                {
                  text: "WPILib 規定必須用狀態機",
                  feedback: "沒有這種規定，是協調複雜度需要它。",
                },
                {
                  text: "if 在 periodic 裡不能用",
                  feedback: "上一課驗收就是用 if 通過的。",
                },
              ]}
              answerIndex={0}
              hints={["兩個機構各轉各的，卡球時怎麼知道卡在哪一步？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="opening" step="開場問題" title="先想一想：兩個機構各轉各的，為什麼會卡球？">
        <p>
          Intake 把球捲進來、Indexer 卻沒動，球堵在入口；Indexer 一直轉、
          Intake 還沒吸到球，輸送帶空轉擠壓已存的球。問題不在任何一顆馬達，
          在<strong>協調</strong>：誰該動、誰該停、什麼時候換手。
          狀態機就是把協調寫成一張表：現在是哪個狀態，每個馬達的行為就定了。
        </p>
      </LessonSection>

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：狀態表示——enum 列死合法狀態">
          <p>
            進球協調切成四個狀態：待命 IDLE（都停）、取球 INTAKING（Intake 開）、
            推進 INDEXING（Indexer 開把球送進倉庫）、滿球 FULL（都停等射球）。
            用
            <Term name="enum" definition="enum State { IDLE, INTAKING, INDEXING, FULL }：合法狀態只有這四個，打錯字編譯錯誤。" />
            表示，不用 String 或 int 冒充：String 打錯字（"intakng"）編譯器不會提醒，
            程式默默不執行；enum 打錯立刻報錯。目前狀態存成 field 跨圈延續（螺旋 java-3a）。
          </p>
          <CodeBlock
            label="最小範例"
            code={`enum State { IDLE, INTAKING, INDEXING, FULL }
private State state = State.IDLE;   // field：跨圈保留目前狀態`}
          />
        </ConceptCard>

        <StateMachinePlayground />

        <ChallengeShell title="預測：滿球狀態按開始取球" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <p>
                試玩裡走到 FULL（滿球）後按「開始取球」，狀態機不接受。
                這示範了狀態機的哪個特性？
              </p>
            }
            options={[
              {
                text: "不可能的組合（滿球還吸球）沒有對應轉移，自然不會發生",
                feedback: "正確。保護不是靠記得檢查，而是狀態表根本沒給這條路。",
              },
              {
                text: "按鈕壞了",
                feedback: "按鈕正常，是轉移條件不成立被擋下。",
              },
              {
                text: "狀態機只能往前走不能回頭",
                feedback: "射掉一顆就能 FULL → INTAKING 回頭，轉移圖有這條路。",
              },
              {
                text: "球數太多程式當機",
                feedback: "滿球是正常狀態，不是故障。",
              },
            ]}
            answerIndex={0}
            hints={["滿球保護在狀態表裡是怎麼實現的？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 2：轉移條件——感測器確認才換狀態">
          <p>
            每個狀態要回答：什麼條件成立時換到下一個狀態？
            INTAKING → INDEXING 的條件是球到 Intake 定位感測器；
            INDEXING → INTAKING 是球通過感測器、計數加一；
            INDEXING → FULL 是球數達到 5；FULL → INTAKING 是射掉球、球數小於 5。
            轉移靠
            <Term name="感測器確認" definition="用感測器證明事情真的發生，不靠計時猜。猜時間在球卡住時全錯。" />
            ，不靠「等 3 秒應該好了」計時猜——球卡住時時間到、球沒到，
            狀態卻往下走，後面全亂。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 3：switch 分派——periodic 每圈推進">
          <p>
            <code className="font-mono">switch (state)</code> 寫在 periodic() 裡：
            每 20 毫秒執行目前狀態的馬達行為、檢查轉移條件，成立就改 state
            （螺旋 wpilib-2 迴圈心智模型）。每個 case 結尾要 break，
            忘記 break 會掉進下一個 case 執行別的狀態行為——狀態機最常見的低級錯誤。
            除錯時印出 state，卡在哪一步一眼看出。
          </p>
          <CodeBlock
            label="最小範例"
            code={`switch (state) {
  case INTAKING:
    intakeMotor.${set}(0.8);
    indexerMotor.${set}(0);
    if (hasBallAtIntakeSensor.get()) {
      state = State.INDEXING;   // 轉移：球到定位
    }
    break;                      // 忘記 break 會掉進下一個 case
  case INDEXING:
    // ...
    break;
  default:
    break;
}`}
          />
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：四狀態骨架（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "enum State { IDLE, INTAKING, INDEXING, FULL }", note: "合法狀態列死" },
            { code: "private State state = State.INTAKING;", note: "field：目前狀態" },
            { code: "@Override", note: "骨架標籤" },
            { code: "public void periodic() {", note: "每 20ms 推進狀態機" },
            { code: "  switch (state) {", note: "依目前狀態分派" },
            { code: "    case INTAKING:", note: "取球：Intake 開、Indexer 停" },
            { code: `      intakeMotor.${set}(0.8);`, note: "" },
            { code: `      indexerMotor.${set}(0);`, note: "" },
            { code: "      if (hasBallAtIntakeSensor.get())", note: "轉移條件：球到定位" },
            { code: "        state = State.INDEXING;", note: "換狀態" },
            { code: "      break;", note: "別掉進下一個 case" },
            { code: "    case INDEXING:", note: "推進：Indexer 開、Intake 停" },
            { code: `      intakeMotor.${set}(0);`, note: "" },
            { code: `      indexerMotor.${set}(0.8);`, note: "及時把球接走防卡球" },
            { code: "      if (!hasBallAtIntakeSensor.get())", note: "球送走了" },
            { code: "        state = State.INTAKING;", note: "回取球吸下一顆" },
            { code: "      break;", note: "" },
            { code: "    default:", note: "IDLE/FULL：都停" },
            { code: `      intakeMotor.${set}(0);`, note: "" },
            { code: `      indexerMotor.${set}(0);`, note: "" },
            { code: "      break;", note: "" },
            { code: "  }", note: "" },
            { code: "}", note: "下一圈看新狀態" },
          ]}
        />
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：狀態、轉移與 switch">
        <ChallengeShell title="填空：狀態宣告與轉移" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：enum 關鍵字、狀態 field 型別、轉移賦值。</p>}
            template={`___ State { IDLE, INTAKING, INDEXING, FULL }
private ___ state = State.IDLE;
// 球到定位時：
state = State.___;`}
            blanks={[
              { accept: ["enum"], placeholder: "列舉關鍵字", wrongHint: "把合法選項列死的型別叫什麼？" },
              { accept: ["State"], placeholder: "型別名", wrongHint: "field 的型別就是剛宣告的列舉名。" },
              { accept: ["INDEXING"], placeholder: "下一個狀態", wrongHint: "球到定位後要推進，換到哪個狀態？" },
            ]}
            hints={["enum State；private State state；轉移到 INDEXING。"]}
            successText="正確。狀態宣告、field、轉移三件套齊了。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：狀態機每圈流程" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>把 periodic() 裡狀態機每圈的步驟排回順序。有一行干擾行要移除。</p>}
            lines={[
              "switch (state) 依目前狀態分派",
              "執行目前狀態的馬達行為（誰開誰停）",
              "檢查轉移條件（感測器成立才換狀態）",
              "break 結束這個 case，等下一圈",
            ]}
            distractor="每圈把 state 重置為 IDLE 重新開始"
            hints={[
              "先分派、做行為、查轉移、break。",
              "干擾行讓狀態永遠停在待命，什麼都不會發生。",
            ]}
            successText="正確。狀態跨圈延續，每圈只推進一步。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="診斷：忘記 break" minutes="1 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                INTAKING 的 case 結尾忘記 break，下一行就是 INDEXING 的 case。
                取球狀態時會發生什麼事？
              </p>
            }
            options={[
              {
                text: "掉進 INDEXING 區塊，Indexer 也被打開，兩個狀態行為混在一起",
                feedback: "正確。switch 沒 break 就繼續往下執行，狀態分工被破壞。",
              },
              {
                text: "編譯錯誤",
                feedback: "語法合法，編譯器不擋，是邏輯錯誤。",
              },
              {
                text: "自動跳出 switch",
                feedback: "Java switch 不會自動跳出，要自己 break。",
              },
              {
                text: "狀態自動換成 INDEXING",
                feedback: "state 變數沒被改，只是行為混雜；下一圈還是 INTAKING。",
              },
            ]}
            answerIndex={0}
            hints={["switch 的 case 執行完會自己停嗎？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="螺旋變形：轉移靠計時猜" minutes="1 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                🌀 螺旋變形（ir-3 感測觸發＋本課）：學員把 INTAKING → INDEXING
                的轉移寫成「等 2 秒就換」，不用感測器。球卡在入口沒進來時會怎樣？
              </p>
            }
            options={[
              {
                text: "時間到狀態照樣往下走，Indexer 空轉、後續流程全亂",
                feedback: "正確。轉移靠感測器確認，不靠計時猜——同 ir-3 吸到靠感測器的道理。",
              },
              {
                text: "沒事，2 秒通常夠球進來",
                feedback: "通常夠不等於保證；卡球正是要處理的例外。",
              },
              {
                text: "狀態機會自動等球",
                feedback: "狀態機只照你寫的條件走，不會自己等。",
              },
              {
                text: "編譯錯誤",
                feedback: "語法合法，是邏輯錯誤。",
              },
            ]}
            answerIndex={0}
            hints={["什麼訊號能證明球真的到定位了？"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "enum State { IDLE, INTAKING, INDEXING, FULL }", parts: "enum／狀態清單", role: "合法狀態列死，打錯字報錯" },
          { code: "private State state = State.IDLE;", parts: "field／初始狀態", role: "目前狀態跨圈保留" },
          { code: "switch (state) { case INTAKING: ... }", parts: "分派", role: "每圈執行目前狀態行為" },
          { code: "state = State.INDEXING;", parts: "賦值", role: "轉移：換到下一個狀態" },
          { code: "break;", parts: "跳出", role: "case 結尾必寫，防掉進下一個" },
          { code: "if (sensor.get()) state = ...;", parts: "轉移條件", role: "感測器確認才換，不靠計時" },
        ]}
        errors={[
          { message: "兩個狀態行為混在一起", meaning: "case 忘記 break，掉進下一個區塊。" },
          { message: "狀態永遠停在待命", meaning: "state 宣告成區域變數每圈重置，或轉移條件永遠不成立。" },
          { message: "球沒到流程卻往下走", meaning: "轉移靠計時猜，改感測器確認。" },
          { message: "狀態名打錯程式默默不動", meaning: "用 String 冒充狀態；改 enum 讓編譯器檢查。" },
        ]}
      />

      <ReviewSection
        checks={[
          "四個狀態各規定哪個馬達開、哪個停？",
          "每個轉移的條件是什麼？為什麼靠感測器不靠計時？",
          "enum 比 String 表示狀態好在哪？",
          "case 忘記 break 會怎樣？",
        ]}
        spiralNote="periodic（wpilib-2）變成狀態推進、條件（java-2a）變成轉移條件、滿球保護（command-1）變成 FULL 狀態。下一課正式協調連續進 5 球不卡，含階段三螺旋綜合關。"
        nextLesson="機構協調狀態機（command-2）——連續 5 球不卡球驗收。"
      />
    </InteractiveShell>
  );
}

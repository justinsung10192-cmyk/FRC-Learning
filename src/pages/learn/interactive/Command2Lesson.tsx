// command-2 機構協調狀態機（綜合課，階段 3 末，新序 23，
// 含階段三螺旋綜合關）。綜合挑戰＝同頁下方既有模擬驗收
// （連續 5 球不卡、40 秒、卡球判定停留 >2 秒且 indexer 未動）。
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

export default function Command2Lesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  const is2027 = edition === "2027";
  const set = is2027 ? "setThrottle" : "set";
  const dash = is2027 ? "Telemetry" : "SmartDashboard";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "Commands v3 coroutine 寫「等球到位再輸送」序列，v2 群組仍保留；防卡球邏輯不變（alpha）。",
        "馬達輸出 setThrottle()、儀表板 Telemetry；卡球判定與驗收門檻和 2026 相同。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
    >
      <LessonHeader
        prerequisites={["狀態機入門 enum／轉移（command-2a）", "輸送帶存滿停機（command-1）", "邊緣計數（command-1a）"]}
        newConcepts={["Intake／Indexer 協調：有球及時接走", "防卡球：停—退—再進的排卡狀態", "指令群組概念：Sequential／Parallel 怎麼選"]}
        terms={[
          { name: "hasBallAtIntakeSensor", definition: "球已吸到 Intake 定位等待輸送的感測器（通道 1）。它亮，Indexer 就要及時接走。" },
          { name: "卡球（jam）", definition: "球停在 Intake 入口、Indexer 沒把球往裡帶，後面的球擠上來堵死球路。" },
          { name: "排卡", definition: "偵測卡球後先停、短暫反轉約半秒退出、再正轉確認暢通；反轉太久會把球吐出去。" },
          { name: "SequentialCommandGroup", definition: "指令一個接一個執行：先吸球、再推進。有先後順序用它。" },
          { name: "ParallelCommandGroup", definition: "不同子系統的指令同時執行：邊開車邊吸球。搶同一子系統建構時就拋例外。" },
          { name: "sensorA 光電門", definition: "儲存槽入口感測器，球被 Indexer 送入途中短暫為 true——它是結果，不是啟動條件。" },
        ]}
        outcome="用狀態機協調 Intake 與 Indexer，連續進 5 顆球不卡、不重複計數、滿球自動停（40 秒內）。"
        minutes="約 25 分鐘。手機可以做完小關卡，綜合挑戰建議用電腦寫。"
        spiral={[
          { concept: "狀態機轉移", fromLessonId: "command-2a", fromLabel: "command-2a 狀態機入門", how: "四狀態骨架接上真感測器與卡球判定，正式驗收" },
          { concept: "存滿停機", fromLessonId: "command-1", fromLabel: "command-1 輸送帶與計數", how: "BallsStored >= 5 停 Intake，FULL 狀態的保護原樣保留" },
          { concept: "邊緣計數", fromLessonId: "command-1a", fromLabel: "command-1a 邊緣偵測", how: "sensorA 上升邊緣數進倉球數，不重複計數" },
          { concept: "periodic 狀態推進", fromLessonId: "wpilib-2", fromLabel: "wpilib-2 馬達控制器", how: "每圈檢查 hasBallAtIntake，及時換手防卡球" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  螺旋複習 command-2a：球到 Intake 定位（hasBallAtIntake 變 true），
                  狀態機應該立刻做什麼？
                </p>
              }
              options={[
                {
                  text: "轉移 INDEXING：停 Intake、開 Indexer 把球接走",
                  feedback: "正確。及時接走是防卡球核心；球停在定位超過 2 秒且 Indexer 沒動就判定卡球。",
                },
                {
                  text: "繼續開 Intake 把球壓緊",
                  feedback: "球已到定位，繼續壓只會擠壓卡死，Indexer 要接手。",
                },
                {
                  text: "等 sensorA 亮了再開 Indexer",
                  feedback: "sensorA 在儲存槽入口，球沒被送過去永遠不會亮——這是本課最大的陷阱。",
                },
                {
                  text: "停下所有馬達等駕駛員",
                  feedback: "協調是程式的工作，停著等就是卡球。",
                },
              ]}
              answerIndex={0}
              hints={["轉移圖試玩裡 INTAKING 的轉移條件是什麼？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="opening" step="開場問題" title="先想一想：等 sensorA 亮才開 Indexer，為什麼永遠等不到？">
        <p>
          本課驗收最大的陷阱先講破：sensorA 是儲存槽入口的光電門，
          球被 Indexer 送入途中才會短暫亮起。它是「球正在進倉庫」的<strong>結果</strong>，
          不是「該開 Indexer」的啟動條件。寫成等 sensorA 亮才開 Indexer，
          球永遠停在 Intake 定位、sensorA 永遠不亮，2 秒後判定卡球失敗。
          正確啟動條件是 hasBallAtIntake：球到定位，Indexer 立刻接走。
        </p>
      </LessonSection>

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：協調節奏——有球及時接走">
          <p>
            流程時間（驗收規則）：Intake 開約 0.4 秒球到定位
            （<code className="font-mono">hasBallAtIntakeSensor</code> 通道 1 變 true），
            Indexer 開約 0.8 秒球通過 sensorA 進儲存槽、球數加一。
            <Term name="卡球判定" definition="球在 Intake 定位停超過 2 秒且 Indexer 未開啟，判定卡死失敗。" />
            是硬門檻：球到定位那一圈就轉移 INDEXING 開 Indexer，不要等、不要猜時間。
            球每 2 秒到進球口一顆，限時 40 秒存滿 5 顆。
          </p>
          <CodeBlock
            label="最小範例（兩態就夠過驗收）"
            code={`if (hasBallAtIntakeSensor.get()) {
  intakeMotor.${set}(0);       // 有球：停 Intake
  indexerMotor.${set}(0.8);    // Indexer 及時接走
} else if (ballsStored < 5) {
  intakeMotor.${set}(0.8);     // 沒球未滿：吸下一顆
  indexerMotor.${set}(0);
} else {
  intakeMotor.${set}(0);       // 滿球：都停
  indexerMotor.${set}(0);
}`}
          />
          <p className="text-sm leading-relaxed">
            這段 if-else 就是 command-2a 狀態機的展開寫法：三個分支對應
            INDEXING／INTAKING／FULL。驗收寫 periodic()（同 command-1 的容器關係），
            實機可用 enum 狀態機或 Command 群組表達同一邏輯。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 2：防卡球——停、退、再進">
          <p>
            實機卡球要能自救：偵測「馬達在轉但感測器長時間沒有球通過」，
            先停下、短暫反轉約半秒把球退出來、再正轉確認球路暢通。
            反轉太久會把球直接吐出機器人外，所以時間要短。
            這套處理寫成狀態機的一個「排卡」狀態最清楚：
            INDEXING 超時沒通過 → 排卡（反轉 0.5 秒）→ 回 INTAKING 重試。
            硬推（出力開到最大）只會卡得更緊，繼續吸下一顆頂卡住的球更糟。
          </p>
        </ConceptCard>

        <ChallengeShell title="預測：卡球第一步" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <p>球卡在輸送帶裡，Indexer 在轉但感測器長時間沒球通過。第一步應該？</p>
            }
            options={[
              {
                text: "先停下，再短暫反轉約半秒把球退出來，然後正轉確認",
                feedback: "正確。停—退—再進是標準排卡流程，寫成狀態機的排卡狀態。",
              },
              {
                text: "Indexer 出力開到最大硬推",
                feedback: "硬推只會卡得更緊，還可能損壞機構與球。",
              },
              {
                text: "繼續吸下一顆把卡住的球頂進去",
                feedback: "後面的球擠上來，整條球路堵死。",
              },
              {
                text: "重開機器人電源",
                feedback: "比賽中重開等於放棄，排卡狀態就是為此設計。",
              },
            ]}
            answerIndex={0}
            hints={["硬推會讓卡球更緊還是更鬆？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：指令群組——Sequential 與 Parallel 怎麼選">
          <p>
            WPILib 用群組組流程：
            <Term name="SequentialCommandGroup" definition="指令依序執行：先吸球、再推進。有先後順序用它，每個小指令 isFinished 要明確。" />
            處理先後關係；
            <Term name="ParallelCommandGroup" definition="不同子系統同時執行：邊開車邊吸球。搶同一子系統建構時拋例外。" />
            處理本來就該同時的動作。平行群組裡的指令不能搶同一子系統，
            建構時檢查到需求衝突直接拋出例外——這是 command-1 addRequirements 的延伸保護。
            另外競速／截止群組誰先（或主指令）結束就收尾，常用來幫動作加時間上限防卡死。
          </p>
          <p className="text-sm leading-relaxed">
            選群組看動作關係：吸到球才推進 → Sequential；邊開邊吸 → Parallel；
            幫某步加逾時 → 競速／截止。
            {is2027
              ? "2027 Commands v3 用 coroutine 直線寫等待序列，v2 群組仍保留；協調邏輯不變。"
              : "驗收仍寫 periodic 狀態邏輯，群組是實機組織同一邏輯的容器。"}
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：協調驗收寫法（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "@Override", note: "骨架標籤" },
            { code: "public void periodic() {", note: "每 20ms 檢查換手" },
            { code: `  double ballsStored = ${dash}.getNumber("BallsStored", 0);`, note: "已存球數" },
            { code: "  if (hasBallAtIntakeSensor.get()) {", note: "球到定位（啟動條件）" },
            { code: `    intakeMotor.${set}(0);`, note: "停 Intake" },
            { code: `    indexerMotor.${set}(0.8);`, note: "Indexer 及時接走（約 0.8 秒）" },
            { code: "  } else if (ballsStored < 5) {", note: "沒球且未滿" },
            { code: `    intakeMotor.${set}(0.8);`, note: "吸下一顆（約 0.4 秒到定位）" },
            { code: `    indexerMotor.${set}(0);`, note: "Indexer 停，不空轉" },
            { code: "  } else {", note: "滿 5 顆" },
            { code: `    intakeMotor.${set}(0);`, note: "都停，滿球保護" },
            { code: `    indexerMotor.${set}(0);`, note: "" },
            { code: "  }", note: "" },
            { code: "}", note: "注意：不等 sensorA 亮才開 Indexer" },
          ]}
        />
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：換手條件與群組選擇">
        <ChallengeShell title="填空：協調三分支" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：有球時 Indexer 出力、未滿門檻、滿球時 Intake 出力。</p>}
            template={`if (hasBallAtIntakeSensor.get()) {
  intakeMotor.${set}(0);
  indexerMotor.${set}(___);    // 及時接走
} else if (ballsStored < ___) {
  intakeMotor.${set}(0.8);
  indexerMotor.${set}(0);
} else {
  intakeMotor.${set}(___);     // 滿球停機
  indexerMotor.${set}(0);
}`}
            blanks={[
              { accept: ["0.8"], placeholder: "Indexer 出力", wrongHint: "開啟門檻 > 0.3，範例給多少？" },
              { accept: ["5"], placeholder: "球數上限", wrongHint: "同時最多控制幾顆？" },
              { accept: ["0", "0.0"], placeholder: "滿球出力", wrongHint: "滿球保護：Intake 出力給多少？" },
            ]}
            hints={["接走 0.8、未滿 < 5、滿球 0。"]}
            successText="正確。三分支就是協調狀態機的展開，驗收直接用。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：連續進球一輪" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>把一顆球從進球口到倉庫的流程排回順序。有一行干擾行要移除。</p>}
            lines={[
              "INTAKING：Intake 開，約 0.4 秒球到定位",
              "hasBallAtIntake 變 true，轉移 INDEXING",
              "Indexer 開約 0.8 秒，球通過 sensorA 進儲存槽、計數加一",
              "回 INTAKING 吸下一顆，滿 5 顆轉 FULL 都停",
            ]}
            distractor="等 sensorA 亮了才開 Indexer 把球接走"
            hints={[
              "啟動條件是 hasBallAtIntake，sensorA 是通過的結果。",
              "干擾行就是開場問題的陷阱寫法。",
            ]}
            successText="正確。換手時機對了，連續 5 球不卡。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="診斷：Parallel 群組需求衝突" minutes="1 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                ParallelCommandGroup 裡兩個指令都 addRequirements(indexer)，
                建構群組時會發生什麼事？
              </p>
            }
            options={[
              {
                text: "需求衝突直接拋出例外，平行指令必須操作不同子系統",
                feedback: "正確。這是 addRequirements 的延伸保護，建構時就擋下。",
              },
              {
                text: "排程器自動輪流使用 Indexer",
                feedback: "平行執行不能輪流，衝突在建構時就被擋。",
              },
              {
                text: "兩個指令輸出相加，出力變兩倍",
                feedback: "不會相加，直接例外。",
              },
              {
                text: "後加入的指令被默默忽略",
                feedback: "不是默默忽略，是明確拋例外提醒你改設計。",
              },
            ]}
            answerIndex={0}
            hints={["平行執行的前提是什麼？（command-1 需求宣告）"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="階段三螺旋綜合關：進球輸送全套診斷" minutes="3 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                🌀 階段三綜合情境：新機器人測試連出四個狀況——
                ①Intake 開著球卻被推開 ②一顆球進倉庫計數變 38
                ③存滿 5 顆又吸入第六顆溢出 ④球到定位 Indexer 不動、2 秒後卡死。
                四個根因依序是？
              </p>
            }
            options={[
              {
                text: "①滾輪方向反了 ②數狀態不數邊緣 ③滿球檢查沒放最前面 ④等 sensorA 亮才開 Indexer",
                feedback: "全對！四課典型錯誤一次診斷完：方向、邊緣、滿球順序、換手條件——這就是階段三的完整除錯清單。",
              },
              {
                text: "①出力不夠大 ②感測器壞了 ③球太多 ④Indexer 出力不夠",
                feedback: "逐項想：推開是方向、38 是重複計數、溢出是滿球順序、卡死是換手條件寫反。",
              },
              {
                text: "①電池沒電 ②球數真的有 38 顆 ③規則改了 ④感測器通道錯",
                feedback: "上限 5 顆不可能 38；溢出與卡死都是邏輯問題不是硬體。",
              },
              {
                text: "四個都是 PID 增益沒調好",
                feedback: "本階段沒有 PID：方向、邊緣計數、滿球保護、狀態換手各屬一課。",
              },
            ]}
            answerIndex={0}
            hints={["每個狀況對應本階段一課的典型錯誤，逐項配對。"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "hasBallAtIntakeSensor.get()", parts: "DIO 1", role: "球到定位：Indexer 啟動條件" },
          { code: "sensorA.get()", parts: "DIO 0 光電門", role: "球通過進倉庫（結果，非啟動條件）" },
          { code: `indexerMotor.${set}(0.8)`, parts: "馬達.輸出", role: "約 0.8 秒把球送進儲存槽" },
          { code: "else if (ballsStored < 5)", parts: "條件鏈", role: "沒球未滿才吸，滿球都停" },
          { code: "new SequentialCommandGroup(a, b)", parts: "循序群組", role: "有先後順序：先吸再推" },
          { code: "new ParallelCommandGroup(a, b)", parts: "平行群組", role: "不同子系統同時：邊開邊吸" },
          { code: "排卡：停 → 反轉 0.5 秒 → 正轉", parts: "自救狀態", role: "卡球偵測後退出重試" },
        ]}
        errors={[
          { message: "卡球失敗（停留 > 2 秒）", meaning: "等 sensorA 亮才開 Indexer，或有球時 Indexer 沒及時接走。" },
          { message: "40 秒只存了 3/5 顆", meaning: "換手太慢或 Intake/Indexer 出力 ≤ 0.3 沒開啟。" },
          { message: "溢出／滿球還吸", meaning: "滿球分支沒停 Intake，或門檻寫錯。" },
          { message: "Parallel 群組建構例外", meaning: "平行指令搶同一子系統，改 Sequential 或拆子系統。" },
        ]}
      />

      <FinalChallengeSection title="正式驗收：連續 5 球不卡球">
        <p>
          球每 2 秒到進球口，限時 40 秒：Intake 吸到定位（約 0.4 秒）→
          hasBallAtIntake 亮就停 Intake、開 Indexer 接走（約 0.8 秒通過 sensorA）→
          回吸下一顆，存滿 5 顆都停即通過。球在定位停超過 2 秒且 Indexer 未動判定卡球失敗；
          記住 sensorA 是通過的結果、不是啟動條件。範例三分支就是完整解法。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "Indexer 的啟動條件是什麼？為什麼不能等 sensorA？",
          "卡球判定門檻是多少？排卡流程三步是什麼？",
          "Sequential 與 Parallel 怎麼選？平行衝突會怎樣？",
          "三分支 if-else 對應狀態機哪三個狀態？",
        ]}
        spiralNote="階段三完成：滾輪方向（ir-3）、邊緣計數（command-1a）、存滿停機（command-1）、狀態機（command-2a）合成可靠球路。狀態機之後螺旋重現於射球序列（command-3）、自動模式（wpilib-1a）、一鍵序列（git-2）。"
        nextLesson="飛輪與前饋（ir-1a）——肚子裡存滿 5 顆，開始組射手。"
      />
    </InteractiveShell>
  );
}

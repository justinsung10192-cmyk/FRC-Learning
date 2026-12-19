// command-1 輸送帶與計數（綜合課，階段 3，新序 21）。
// 綜合挑戰＝同頁下方既有模擬驗收（存滿 5 顆停 intake 維持 4 秒、
// 30 秒、溢出失敗）。明講 Command 生命週期與 periodic 驗收寫法的關係。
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

export default function Command1Lesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  const is2027 = edition === "2027";
  const set = is2027 ? "setThrottle" : "set";
  const dash = is2027 ? "Telemetry" : "SmartDashboard";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "Commands v3（coroutine 序列）新增、v2 仍保留；本課子系統 periodic 寫法在 2027 仍可用（alpha）。",
        "馬達輸出 setThrottle()、DigitalInput 套件 org.wpilib.hardware；存滿停機邏輯與門檻不變。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
    >
      <LessonHeader
        prerequisites={["邊緣偵測與計數（command-1a）", "Intake 吸球與感測觸發（ir-3）", "BallCounter 邊界檢查（java-3）"]}
        newConcepts={["Indexer 協調：有球才推進", "存滿停機：滿 5 顆先停 Intake", "Subsystem／Command 分工與 periodic 驗收寫法"]}
        terms={[
          { name: "Indexer（輸送帶）", definition: "皮帶或滾輪把球一顆顆往射手方向推，同時是存球的倉庫（上限 5 顆）。" },
          { name: "sensorA / incomingSensor", definition: "輸送帶入口感測器（通道 0，有球等待推進）／進球口感測器（通道 2，有球排隊）。" },
          { name: "BallsStored", definition: "儀表板讀值：已存球數 0~5。模擬幫你數好，實機用 command-1a 邊緣計數自己數。" },
          { name: "Command", definition: "有開始、進行、完成、收尾的動作：initialize/execute/isFinished/end 四個生命週期方法。" },
          { name: "addRequirements", definition: "Command 宣告需要哪些子系統，排程器保證同一子系統同時只被一個 Command 使用。" },
          { name: "溢出（overflow）", definition: "存滿 5 顆還吸入第六顆：犯規且可能卡在入口。驗收直接失敗。" },
        ]}
        outcome="控制 Intake 與 Indexer 把陸續進來的球存滿 5 顆，滿球自動停 Intake 維持 4 秒不溢出（30 秒內）。"
        minutes="約 25 分鐘。手機可以做完小關卡，綜合挑戰建議用電腦寫。"
        spiral={[
          { concept: "邊緣計數", fromLessonId: "command-1a", fromLabel: "command-1a 邊緣偵測", how: "實機自己數球靠上升邊緣；模擬的 BallsStored 是同一計數的結果" },
          { concept: "BallCounter 邊界檢查", fromLessonId: "java-3", fromLabel: "java-3 建構子與封裝", how: "add 前檢查未滿，變成滿 5 顆停 Intake 的硬規則" },
          { concept: "感測觸發", fromLessonId: "ir-3", fromLabel: "ir-3 進球機構", how: "sensorA 有球才開 Indexer，和 hasBall 吸到就停同一種判斷" },
          { concept: "條件順序", fromLessonId: "java-2a", fromLabel: "java-2a 條件判斷", how: "滿球檢查放最前面，順序寫反就可能多吸一顆" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  螺旋複習 command-1a＋java-3：已存 5 顆、進球口又有一顆球排隊，
                  程式應該怎麼做？
                </p>
              }
              options={[
                {
                  text: "停下 Intake 不再吸入，等射掉幾顆再恢復",
                  feedback: "正確。最多同時控制 5 顆，第六顆犯規又可能卡入口。滿球先停是硬規則。",
                },
                {
                  text: "加速 Intake 把它擠進去",
                  feedback: "擠進去就是溢出：犯規＋卡球，驗收直接失敗。",
                },
                {
                  text: "反轉 Indexer 把球推出去",
                  feedback: "不用吐球，停 Intake 等射球即可。",
                },
                {
                  text: "不理它，規則只算射出去的球",
                  feedback: "規則算同時控制的球數，吸入第六顆就犯規。",
                },
              ]}
              answerIndex={0}
              hints={["BallCounter 的 add() 在滿的時候做什麼？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="opening" step="開場問題" title="先想一想：教的是 Command，驗收為什麼寫 periodic？">
        <p>
          這一課會教你 WPILib 的 Command 架構，但綜合挑戰的驗收程式是寫在
          IntakeSubsystem.periodic() 裡——這不是矛盾，先講清楚關係：
          <strong>邏輯相同，容器不同</strong>。Command 的 execute() 每 20 毫秒被排程器呼叫一次，
          和 periodic() 每 20 毫秒被呼叫一次，節奏完全一樣；差別只在誰負責
          「開始／結束／搶子系統」的管理。驗收為了讓你專心練協調邏輯，
          把邏輯直接放 periodic()；實機上同一段邏輯搬進 Command 的 execute() 即可。
          本課兩個容器都教，驗收寫法教到位。
        </p>
      </LessonSection>

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：Indexer 協調——有球才推進">
          <p>
            <Term name="Indexer" definition="輸送帶把球往射手方向推並存球。一直轉會擠壓球、把球提前擠進飛輪。" />
            的節奏：sensorA（通道 0）看到球等待推進才開 Indexer，
            把球送進儲存槽就停。流程時間（驗收規則）：Intake 開約 0.4 秒球進 sensorA 位置，
            Indexer 開約 0.6 秒球進儲存槽、球數加一。出力 &gt; 0.3 視為開啟（同 ir-3 門檻）。
            Indexer 整場一直轉的下場：球互相擠壓摩擦，最前面那顆被提前擠進還沒就緒的飛輪。
          </p>
          <CodeBlock
            label="最小範例"
            code={`if (sensorA.get()) {
  indexerMotor.${set}(0.8);   // 有球等待：推進
} else {
  indexerMotor.${set}(0);     // 沒球：停，不要空轉擠球
}`}
          />
        </ConceptCard>

        <ConceptCard title="觀念 2：存滿停機——滿球檢查放最前面">
          <p>
            球數讀 <code className="font-mono">{dash}.getNumber("BallsStored", 0)</code>
            （0~5；模擬幫你數好，實機就是 command-1a 邊緣計數的 ballsStored field）。
            控制順序是硬規則：<strong>先看滿了沒</strong>——BallsStored &gt;= 5 就停 Intake，
            沒滿才開 Intake 吸球。順序寫反（先開 Intake 再檢查），滿球那一圈就可能
            又捲進一顆造成
            <Term name="溢出" definition="存滿還吸入第六顆：犯規＋卡入口，驗收直接失敗。" />
            。驗收要求存滿後停下 Intake 維持 4 秒確認，期間再吸入直接失敗，限時 30 秒。
          </p>
          <p className="text-sm leading-relaxed">
            計數錯誤的兩個下場都實際：少數（實際 5 顆顯示 4）會繼續吸第六顆犯規卡球；
            多數（實際 4 顆顯示 5）會誤以為滿了停下，白白浪費得分機會。
            這就是 command-1a 邊緣計數要練準的原因。
          </p>
        </ConceptCard>

        <ChallengeShell title="預測：滿球檢查順序寫反" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <p>
                程式每圈先 intakeMotor.{set}(0.8)，再檢查 BallsStored &gt;= 5 才停。
                存滿第 5 顆的那一圈會發生什麼事？
              </p>
            }
            options={[
              {
                text: "可能又把排隊的第六顆捲進入口，溢出失敗",
                feedback: "正確。先開再檢查，滿球那一圈 Intake 已經在轉。滿球檢查必須放最前面。",
              },
              {
                text: "沒事，檢查到滿了就會停",
                feedback: "停是停了，但那一圈已經吸入的動作可能完成溢出。順序就是保護。",
              },
              {
                text: "Indexer 會自動把第六顆送回去",
                feedback: "Indexer 只往倉庫推，不會退球。",
              },
              {
                text: "編譯錯誤",
                feedback: "語法合法，是邏輯順序問題。",
              },
            ]}
            answerIndex={0}
            hints={["同一圈裡先開馬達、後檢查，會多發生什麼事？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：Subsystem／Command 分工——與 periodic 的關係">
          <p>
            Subsystem 持有硬體、提供小方法（Indexer.setPower()／stop()），不判斷流程；
            <Term name="Command" definition="initialize 開始一次、execute 每 20ms、isFinished 判斷完成、end 收尾停馬達。" />
            描述一個有開始有結束的動作。建構子裡
            <code className="font-mono"> addRequirements(indexer)</code> 宣告需要哪個子系統，
            排程器（CommandScheduler）保證同一子系統同時只被一個 Command 使用，
            新指令搶子系統時先取消舊指令的 end() 收尾。不宣告，兩個 Command 可能同時寫同一顆馬達。
          </p>
          <CodeBlock
            label="同一段邏輯，兩個容器（實機 Command 版）"
            code={`public class IndexBall extends Command {
  public IndexBall(Indexer indexer) {
    addRequirements(indexer);        // 宣告需要 Indexer
  }
  @Override public void execute() {  // 每 20ms，= periodic 的節奏
    indexer.setPower(0.8);
  }
  @Override public boolean isFinished() {
    return !sensorA.get();           // 球送走了就完成
  }
  @Override public void end(boolean interrupted) {
    indexer.stop();                  // 結束或被中斷都停馬達
  }
}`}
          />
          <p className="text-sm leading-relaxed">
            對照表記牢：execute() ↔ periodic()（每 20ms 邏輯）、isFinished() ↔
            你在 periodic 裡寫的完成檢查、end() ↔ 完成時停馬達那幾行。
            {is2027
              ? "2027 Commands v3 用 coroutine 寫序列、v2 仍保留；本課 periodic 寫法在 2027 仍可用，邏輯不重寫。"
              : "驗收寫 periodic 不是偷懶：先把協調邏輯練對，搬進 Command 只是換容器。"}
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：輸送計數驗收寫法（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "@Override", note: "骨架標籤" },
            { code: "public void periodic() {", note: "驗收容器：每 20ms（= execute 節奏）" },
            { code: `  double ballsStored = ${dash}.getNumber("BallsStored", 0);`, note: "讀已存球數 0~5" },
            { code: "  if (sensorA.get()) {", note: "輸送帶入口有球等待" },
            { code: `    indexerMotor.${set}(0.8);`, note: "推進約 0.6 秒進儲存槽" },
            { code: "  } else {", note: "" },
            { code: `    indexerMotor.${set}(0);`, note: "沒球就停，不空轉擠球" },
            { code: "  }", note: "" },
            { code: "  if (ballsStored < 5) {", note: "滿球檢查：未滿才吸" },
            { code: `    intakeMotor.${set}(0.8);`, note: "吸入約 0.4 秒進 sensorA" },
            { code: "  } else {", note: "存滿 5 顆" },
            { code: `    intakeMotor.${set}(0);`, note: "停 Intake，維持 4 秒不溢出" },
            { code: "  }", note: "" },
            { code: "}", note: "兩個獨立判斷就夠" },
          ]}
        />
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：協調判斷與分工">
        <ChallengeShell title="填空：存滿停機判斷" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：滿球門檻、未滿時 Intake 出力、存滿時 Intake 出力。</p>}
            template={`if (ballsStored < ___) {
  intakeMotor.${set}(___);   // 未滿：吸球（> 0.3 開啟）
} else {
  intakeMotor.${set}(___);   // 存滿：停下，防溢出
}`}
            blanks={[
              { accept: ["5"], placeholder: "上限球數", wrongHint: "同時最多控制幾顆球？" },
              { accept: ["0.8"], placeholder: "吸球出力", wrongHint: "範例的開啟出力，大於 0.3。" },
              { accept: ["0", "0.0"], placeholder: "存滿出力", wrongHint: "存滿必須停下，出力給多少？" },
            ]}
            hints={["上限 5 顆；未滿 0.8 吸球；存滿 0 停機。"]}
            successText="正確。這個判斷就是滿球保護，順序與門檻都對。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：Command 生命週期" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>把 Command 四個生命週期方法排回執行時機順序。有一行干擾行要移除。</p>}
            lines={[
              "initialize()：開始時跑一次（歸零計時、預轉）",
              "execute()：每 20ms 跑一次（協調邏輯放這裡）",
              "isFinished()：每圈被問是否完成（感測器確認）",
              "end(interrupted)：完成或被中斷時收尾停馬達",
            ]}
            distractor="四個方法每圈全部依序執行一次"
            hints={[
              "哪個是「開始一次」、哪個是「每一圈」？",
              "干擾行把 initialize 也變成每圈跑，計時永遠歸零。",
            ]}
            successText="正確。execute 的節奏和 periodic 相同，邏輯可直接搬移。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="診斷：Indexer 整場一直轉" minutes="1 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                學員把 indexerMotor.{set}(0.8) 寫死在 periodic() 不判斷 sensorA。
                最可能的後果是？
              </p>
            }
            options={[
              {
                text: "球互相擠壓摩擦，最前面的球被提前擠進未就緒的飛輪",
                feedback: "正確。有球才推進、送進倉庫就停，是 Indexer 的節奏。",
              },
              {
                text: "球數自動增加，計數變錯誤",
                feedback: "計數由感測器邊緣決定，一直轉不會自己加球數。",
              },
              {
                text: "編碼器讀值不準",
                feedback: "Indexer 轉動不影響底盤編碼器。",
              },
              {
                text: "規則規定輸送帶每場只能轉固定秒數",
                feedback: "沒有這種規則，問題是擠球與提前送球。",
              },
            ]}
            answerIndex={0}
            hints={["最前面那顆球被持續往前擠，最後擠到哪裡？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="螺旋變形：addRequirements 的保護" minutes="1 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                🌀 螺旋變形（本課分工）：兩個 Command 都要控制 Indexer，
                但都沒寫 addRequirements(indexer)。排程器會怎樣？
              </p>
            }
            options={[
              {
                text: "不知道兩者衝突，可能同時寫同一顆馬達，行為無法預測",
                feedback: "正確。需求宣告是排程器管理硬體所有權的依據，不宣告就沒保護。",
              },
              {
                text: "自動讓兩個 Command 輪流使用",
                feedback: "沒有宣告，排程器無從判斷衝突，不會自動輪流。",
              },
              {
                text: "編譯錯誤",
                feedback: "語法合法，是執行期協調問題。",
              },
              {
                text: "後啟動的自動取消先啟動的",
                feedback: "那正是宣告了需求才有的保護行為。",
              },
            ]}
            answerIndex={0}
            hints={["排程器靠什麼資訊判斷兩個指令搶同一組硬體？"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "sensorA.get() / incomingSensor.get()", parts: "DIO 0 / DIO 2", role: "入口有球等待／進球口有球排隊" },
          { code: `${dash}.getNumber("BallsStored", 0)`, parts: "key, 預設值", role: "已存球數 0~5" },
          { code: `indexerMotor.${set}(0.8)`, parts: "馬達.輸出", role: "> 0.3 開啟推進（約 0.6 秒進槽）" },
          { code: "if (ballsStored < 5)", parts: "條件", role: "未滿才開 Intake，滿球停機" },
          { code: "addRequirements(indexer)", parts: "宣告需求", role: "排程器避免兩 Command 搶硬體" },
          { code: "initialize/execute/isFinished/end", parts: "生命週期", role: "開始一次／每圈／判斷／收尾" },
          { code: "execute() ↔ periodic()", parts: "容器對照", role: "同為每 20ms 邏輯，驗收寫 periodic" },
        ]}
        errors={[
          { message: "溢出失敗", meaning: "存滿 5 顆還吸入：滿球檢查順序或門檻寫錯。" },
          { message: "30 秒只存了 3/5 顆", meaning: "Indexer 沒依 sensorA 推進，或 Intake 出力 ≤ 0.3 沒開啟。" },
          { message: "存滿了但驗收沒通過", meaning: "存滿後 Intake 沒停滿 4 秒確認期，期間又吸入或抖動。" },
          { message: "球擠成一團", meaning: "Indexer 一直轉沒停：有球才推進。" },
        ]}
      />

      <FinalChallengeSection title="正式驗收：存滿 5 顆自動停機">
        <p>
          球陸續到進球口排隊，限時 30 秒：sensorA 有球開 Indexer 推進、
          BallsStored 未滿開 Intake 吸球、存滿 5 顆停下 Intake 維持 4 秒不溢出即通過。
          驗收寫在 IntakeSubsystem.periodic()——範例的兩個獨立判斷就是完整解法；
          實機搬進 Command 時，邏輯原樣放 execute()、完成條件放 isFinished()、
          停馬達放 end()。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "Indexer 為什麼有球才轉？一直轉的後果是什麼？",
          "滿球檢查為什麼放最前面？門檻與確認時間各是多少？",
          "Command 四個生命週期方法各在何時跑？",
          "execute() 與 periodic() 的關係是什麼？驗收為什麼寫 periodic？",
        ]}
        spiralNote="邊緣計數（command-1a）與 BallCounter（java-3）合成滿球保護。下一課狀態機把 Intake／Indexer 兩個獨立判斷升級成協調流程，防卡球。"
        nextLesson="狀態機入門（command-2a）——同一時刻只有一個狀態。"
      />
    </InteractiveShell>
  );
}

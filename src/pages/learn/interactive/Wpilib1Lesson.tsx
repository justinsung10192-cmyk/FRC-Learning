// wpilib-1 自動模式（綜合課，階段 5，新序 31）。
// 綜合挑戰＝下方模擬驗收：15 秒開出起始區（+5）→ 射 3 球（每球 +4）
// → 撿 2 球（每球 +2 練習計分），達標 19/21。教考對齊：WaypointIndex
// 分段、HeadingError 與 zRotation 同號、飛輪預轉、到速才 feed、intake 撿球。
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

export default function Wpilib1Lesson({ edition }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL);
  const is2027 = edition === "2027";
  const set = is2027 ? "setThrottle" : "set";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "2027 自動改 OpMode / Commands v3 coroutine 序列（alpha，v2 仍保留）；WaypointIndex 分段邏輯與計分門檻相同。",
        "2027 選擇器 Selectable（Tunables）取代 SendableChooser（示意）；馬達輸出 setThrottle（示意）、套件 org.wpilib.*。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
    >
      <LessonHeader
        prerequisites={["自動模式結構（wpilib-1a）", "飛輪 PID 守速（ir-1）", "進球機構（ir-3）"]}
        newConcepts={["依 WaypointIndex 分段輸出", "開車段 throttle/HeadingError 符號", "射球段預轉＋到速守門、撿球段 intake"]}
        terms={[
          { name: "WaypointIndex", definition: "SmartDashboard 值，模擬告訴你流程進行到哪一段：0 開車、1 射球、2 撿球、3 完成。" },
          { name: "HeadingError", definition: "與目標點的夾角（度），正值目標在左邊，與 arcadeDrive zRotation 同號——開車段直接同號給。" },
          { name: "Distance", definition: "到目前目標點的距離（公尺），油門依它比例減速，進 0.35 內步驟 0 完成。" },
          { name: "BallsStored", definition: "車上目前球數，判斷射完沒、撿滿沒。" },
          { name: "預轉", definition: "開車段就讓飛輪加速到 3500，進射球段不用原地等。" },
        ]}
        outcome="在 15 秒內跑完開出起始區、射 3 球、撿 2 球，總分達標 19/21。"
        minutes="約 25 分鐘，含下方模擬驗收。"
        spiral={[
          { concept: "底盤比例控制", fromLessonId: "wpilib-2", fromLabel: "wpilib-2 馬達控制器", how: "throttle 依 Distance 比例、夾角大先減速轉向" },
          { concept: "飛輪守速", fromLessonId: "ir-1", fromLabel: "ir-1 飛輪 PID 守速", how: "前饋＋P 全程預轉，到速才 feed" },
          { concept: "進球機構", fromLessonId: "ir-3", fromLabel: "ir-3 進球機構", how: "撿球段 intake 開、0.65 公尺內累計吸入" },
          { concept: "狀態機", fromLessonId: "command-2a", fromLabel: "command-2a 狀態機入門", how: "WaypointIndex 就是狀態，每段輸出組合不同" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  🌀 螺旋複習 wpilib-1a：開出起始區 +5、射進每球 +4、撿到每球 +2，
                  滿分與達標各是多少？漏進 1 球還達標嗎？
                </p>
              }
              options={[
                {
                  text: "滿分 21、達標 19；漏進 1 球剩 17 分，不達標",
                  feedback: "正確。5 + 3×4 + 2×2 = 21，漏一球扣 4 分變 17——到速才 feed 是命門。",
                },
                {
                  text: "滿分 25、達標 21；漏一球還達標",
                  feedback: "那是下一階段完整比賽（ir-4）的分數，這課滿分 21。",
                },
                {
                  text: "滿分 21、達標 15；漏兩球也達標",
                  feedback: "達標 19 只容許小失誤，漏進一球就不夠。",
                },
                {
                  text: "撿球正式比賽也計分，所以滿分更高",
                  feedback: "正式比賽撿球不計分，這課 +2 是練習計分獎勵完成撿球段。",
                },
              ]}
              answerIndex={0}
              hints={["5 + 12 + 4 = ? 達標線在滿分下方幾分？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="opening" step="開場問題" title="先想一想：四個機構同時在車上，每一段誰該動、誰該停？">
        <p>
          底盤、進球、輸送、射手都做完了，自動模式就是把它們排成順序。
          機構搶電、搶時間是最常見失敗：開車撿球時 intake 要開、飛輪可以預轉；
          射球時底盤停穩、到速才 feed。先想清楚<strong>每段的輸出組合</strong>，
          程式就成功一半。模擬用 WaypointIndex 推進階段，你依段給輸出。
        </p>
      </LessonSection>

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：讀儀表板、依段分派">
          <p>
            periodic() 每圈先讀四個值：WaypointIndex（哪一段）、Distance（多遠）、
            HeadingError（偏幾度）、BallsStored（幾顆球），飛輪轉速讀
            flywheelMotor.getEncoder().getVelocity()，目標 TargetRpm = 3500。
            然後用 if / else if 依段分派——這就是狀態機，
            只是狀態由模擬推進（實機自己維護，ir-4a 匯出清單會提醒換掉）。
          </p>
          <CodeBlock
            label="最小範例"
            code={`double waypoint = SmartDashboard.getNumber("WaypointIndex", 0);
double distance = SmartDashboard.getNumber("Distance", 0);
double headingError = SmartDashboard.getNumber("HeadingError", 0);
double balls = SmartDashboard.getNumber("BallsStored", 0);`}
          />
        </ConceptCard>

        <ChallengeShell title="填空：讀四個儀表板值" minutes="2 分鐘" done={done[1]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：階段、距離、球數的 key 名稱（大小寫要對）。</p>}
            template={`double waypoint = SmartDashboard.getNumber("___", 0);
double distance = SmartDashboard.getNumber("___", 0);
double balls = SmartDashboard.getNumber("___", 0);`}
            blanks={[
              { accept: ["WaypointIndex"], placeholder: "階段 key", wrongHint: "路徑點索引的英文，W 開頭。" },
              { accept: ["Distance"], placeholder: "距離 key", wrongHint: "距離的英文，D 開頭。" },
              { accept: ["BallsStored"], placeholder: "球數 key", wrongHint: "已存球數，Balls + Stored。" },
            ]}
            hints={["WaypointIndex、Distance、BallsStored。"]}
            successText="正確。key 打錯讀到的永遠是預設值 0，流程會原地不動。"
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 2：開車段——油門依距離、轉向同號、夾角大先減速">
          <p>
            步驟 0 與 2 是開車段：throttle 依 Distance 比例（遠快近慢、夾上限），
            zRotation 依 HeadingError——注意符號：
            <Term name="HeadingError 同號" definition="正值目標在左邊，arcadeDrive zRotation 正值向左，兩者同號直接給。跟瞄準 tx 相反（tx 正值目標在右、z 要給負），下一課 git-2 會對照。" />
            。夾角大時先放慢前進、先轉向，不然會繞大圈甚至開過頭。
            步驟 0 進路徑點 0.35 公尺內 +5 分自動進射球段；
            步驟 2 開到球堆 0.65 公尺內且 intake 開著，每 0.5 秒撿 1 球。
          </p>
          <CodeBlock
            label="最小範例"
            code={`double throttle = MathUtil.clamp(distance * 0.45, 0, 0.75);
if (Math.abs(headingError) > 25) throttle = Math.min(throttle, 0.15);
double turn = MathUtil.clamp(headingError * 0.02, -0.6, 0.6);
drive.arcadeDrive(throttle, turn, false);`}
          />
        </ConceptCard>

        <ChallengeShell title="診斷：轉向符號寫反" minutes="1 分鐘" done={done[2]}>
          <ChoiceChallenge
            question={
              <p>
                學員開車段寫 turn = -headingError * 0.02，機器人越轉越偏、
                15 秒到還沒開出起始區。為什麼？瞄準 tx 時又是哪個符號？
              </p>
            }
            options={[
              {
                text: "HeadingError 與 zRotation 同號要給正；tx 正值目標在右、z 要給負，兩者相反",
                feedback: "正確。開車看 HeadingError 同號、瞄準看 tx 反號——本階段最容易混的符號對照。",
              },
              {
                text: "兩個都要給負",
                feedback: "tx 給負對，HeadingError 給負就越轉越偏。",
              },
              {
                text: "兩個都要給正",
                feedback: "HeadingError 給正對，tx 給正會越瞄越偏（sensors-4 練過）。",
              },
              {
                text: "符號不重要，增益夠大就好",
                feedback: "符號反是正回授，增益越大偏越快。",
              },
            ]}
            answerIndex={0}
            hints={["目標在左邊時 HeadingError 正、z 正向左；目標在右邊時 tx 正、要向右轉 z 負。"]}
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：射球段預轉＋守門、撿球段開 intake">
          <p>
            飛輪<strong>全程預轉</strong>：不管哪一段都用前饋＋P 守 3500
            （voltage = 3500/473 + 誤差×0.004，夾 0–12），進射球段不用等加速。
            步驟 1 底盤停穩，|誤差| ≤ 50 且有球才開 indexer feed（indexer &gt; 0.5 送球），
            每射一球掉速 450 要等回速，3 球全進才進撿球段。
            步驟 2 開車同時 intakeMotor 開 0.8，忘了開 intake 站在球堆旁也撿不到。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：15 秒自動分段（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "double waypoint = SmartDashboard.getNumber(\"WaypointIndex\", 0);", note: "現在哪一段" },
            { code: "double distance = SmartDashboard.getNumber(\"Distance\", 0);", note: "到目標多遠" },
            { code: "double headingError = SmartDashboard.getNumber(\"HeadingError\", 0);", note: "夾角，正=目標在左" },
            { code: "double balls = SmartDashboard.getNumber(\"BallsStored\", 0);", note: "車上球數" },
            { code: "double error = 3500 - flywheelMotor.getEncoder().getVelocity();", note: "飛輪誤差" },
            { code: "flywheelMotor.setVoltage(MathUtil.clamp(3500 / 473 + error * 0.004, 0, 12));", note: "全程預轉守速" },
            { code: "if (waypoint == 0 || waypoint == 2) {", note: "開車段" },
            { code: "  double throttle = MathUtil.clamp(distance * 0.45, 0, 0.75);", note: "油門依距離" },
            { code: "  if (Math.abs(headingError) > 25) throttle = Math.min(throttle, 0.15);", note: "夾角大先減速" },
            { code: "  drive.arcadeDrive(throttle, MathUtil.clamp(headingError * 0.02, -0.6, 0.6), false);", note: "轉向同號" },
            { code: `  intakeMotor.${set}(waypoint == 2 ? 0.8 : 0);`, note: "撿球段開 intake" },
            { code: `  indexerMotor.${set}(0);`, note: "開車段不 feed" },
            { code: "} else if (waypoint == 1) {", note: "射球段" },
            { code: "  drive.arcadeDrive(0, 0, false);", note: "停穩" },
            { code: `  indexerMotor.${set}(Math.abs(error) <= 50 && balls > 0 ? 0.8 : 0);`, note: "到速才 feed" },
            { code: "} else { drive.arcadeDrive(0, 0, false); }", note: "完成段停車" },
          ]}
        />
        {is2027 && (
          <p className="text-sm leading-relaxed">
            2027 版（alpha）：OpMode / coroutine 序列寫法不同，
            分段條件與符號慣例不變，馬達輸出 setThrottle（示意）。
          </p>
        )}
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡">
        <ChallengeShell title="排序：自動三段的輸出組合" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>把自動流程三段排回順序。有一行干擾行要移除。</p>}
            lines={[
              "步驟 0：開向路徑點（Distance/HeadingError），飛輪同時預轉",
              "進 0.35 公尺內 +5 分，自動進步驟 1",
              "步驟 1：停穩射球，到速才 feed，3 球全進每球 +4",
              "步驟 2：開到球堆，intake 開，0.65 公尺內撿滿 2 球",
              "步驟 3：完成停車，15 秒內總分達標 19/21",
            ]}
            distractor="先撿 2 球再射預裝 3 球，車上 5 顆一起射"
            hints={["先射騰空間再撿，不超過 5 顆上限。", "干擾行違反球數進出帳。"]}
            successText="正確。開車→射球→撿球，每段輸出組合先想清楚。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="填空：射球段守門" minutes="2 分鐘" done={done[4]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：誤差門檻、球數條件、feed 輸出。</p>}
            template={`// 步驟 1：到速且有球才 feed（indexer > 0.5 送球）
indexerMotor.${set}(Math.abs(error) <= ___ && balls > ___ ? ___ : 0);`}
            blanks={[
              { accept: ["50"], placeholder: "誤差門檻 RPM", wrongHint: "就緒窗口 ±50，命中容忍 ±100，守門用嚴的那個。" },
              { accept: ["0"], placeholder: "球數大於", wrongHint: "沒球還 feed 是空轉。" },
              { accept: ["0.8", "1", "1.0"], placeholder: "feed 輸出", wrongHint: "要大於 0.5 才送球，0.8 是範例值。" },
            ]}
            hints={["50、0、0.8。"]}
            successText="正確。到速守門＋有球檢查，漏進一球就不達標。"
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="診斷：站在球堆旁撿不到球" minutes="1 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                學員流程開到球堆旁停住，15 秒到撿到 0 球，得分 17 未達標。
                開車段程式只給了 arcadeDrive，漏了什麼？
              </p>
            }
            options={[
              {
                text: "步驟 2 沒開 intakeMotor：要在 0.65 公尺內且 intake > 0.3 才累計撿球",
                feedback: "正確。每段輸出組合要齊：撿球段開車＋intake 同時開。",
              },
              {
                text: "飛輪沒預轉",
                feedback: "預轉影響射球段速度，不影響撿球。",
              },
              {
                text: "throttle 太小開不到",
                feedback: "已經開到球堆旁停住，位置沒問題，是 intake 沒開。",
              },
              {
                text: "BallsStored 讀錯",
                feedback: "讀值不影響模擬撿球判定，intake 輸出才影響。",
              },
            ]}
            answerIndex={0}
            hints={["撿球判定看哪兩個條件？距離與什麼輸出？"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "getNumber(\"WaypointIndex\", 0)", parts: "目前階段", role: "0 開車／1 射球／2 撿球／3 完成" },
          { code: "clamp(distance * 0.45, 0, 0.75)", parts: "油門依距離", role: "遠快近慢" },
          { code: "clamp(headingError * 0.02, -0.6, 0.6)", parts: "轉向同號", role: "HeadingError 正=目標在左=z 正" },
          { code: "3500 / 473 + error * 0.004", parts: "飛輪預轉", role: "全程守速，進射球段免等" },
          { code: "|error| <= 50 && balls > 0", parts: "feed 守門", role: "到速才送球" },
        ]}
        errors={[
          { message: "越轉越偏開不出起始區", meaning: "HeadingError 符號給反；開車同號、瞄準 tx 反號。" },
          { message: "射進 2 球總分 17 未達標", meaning: "feed 沒守門或沒等回速，漏進一球就不達標。" },
          { message: "站在球堆旁撿不到", meaning: "步驟 2 沒開 intake，或距離沒進 0.65 公尺內。" },
          { message: "15 秒到停在射球段", meaning: "飛輪沒預轉原地等加速，或開車太慢；算預算、平行預轉。" },
        ]}
      />

      <FinalChallengeSection title="綜合挑戰：15 秒自動達標 19/21">
        <p>
          在 RobotProgram.periodic() 依 WaypointIndex 分段：開車段油門依 Distance、
          轉向依 HeadingError（同號、夾角大減速）；飛輪全程預轉守 3500；
          射球段停穩、|誤差| ≤ 50 才 feed；撿球段開車同時開 intake。
          15 秒內開出起始區 +5、射進 3 球、撿 2 球，達標 19/21。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "三段各自的輸出組合是什麼？哪一段要開 intake、哪一段停穩？",
          "HeadingError 與 tx 的符號為什麼相反？各給 z 什麼號？",
          "飛輪為什麼全程預轉？漏進一球為什麼不達標？",
        ]}
        spiralNote="底盤比例（wpilib-2）、飛輪守速（ir-1）、進球（ir-3）、狀態機（command-2a）全部組裝成一條自動流程。下一課把同樣的序列交給操作員按鈕一鍵啟動。"
        nextLesson="按鈕綁定與指令組合（git-2）——A 一鍵吸球、B 一鍵瞄準射球。"
      />
    </InteractiveShell>
  );
}

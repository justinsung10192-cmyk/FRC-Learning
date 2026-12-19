// ir-4 完整比賽與匯出（綜合課，階段 5，新序 34，含階段五螺旋綜合關）。
// 綜合挑戰＝下方模擬驗收：自動 15 秒接手動兩輪射球，達標 21/25（限時 45 秒），
// 通過後匯出完整 WPILib 專案。教考對齊：Phase/WaypointIndex 0-6 分段、
// latch 換段重置、手動等 B 鈕、tx 各段起始值、匯出全流程與誠實驗證範圍。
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

export default function Ir4Lesson({ edition }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL);
  const is2027 = edition === "2027";
  const set = is2027 ? "setThrottle" : "set";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "2027 匯出為 alpha 結構（GradleRIO 2027.0.0-alpha-8 示意、Systemcore），vendordeps 換 REVLib 2027 / LimelightLib 2；alpha 未正式發布前不以正式 2027 GradleRIO 編譯驗證。",
        "2027 Commands v3 coroutine、套件 org.wpilib.*、馬達輸出 setThrottle（示意）；比賽分段與門檻相同。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
    >
      <LessonHeader
        prerequisites={["專案結構與匯出（ir-4a）", "自動模式（wpilib-1）", "按鈕綁定與指令組合（git-2）"]}
        newConcepts={["完整比賽分段：Phase 與 WaypointIndex 0–6", "交接狀態連續與 latch 換段重置", "匯出全流程與上機 bring-up"]}
        terms={[
          { name: "Phase", definition: "SmartDashboard 值：0 自動（前 15 秒）、1 手動。控制權換手，機器人狀態連續。" },
          { name: "交接", definition: "自動結束收尾到已知狀態，手動讀感測器確認現況再開始，不假設車上沒球。" },
          { name: "shootLatch", definition: "手動射球段記住 B 鈕已觸發的 field；換段時重置，每段都要重新等按鈕。" },
          { name: "bring-up", definition: "匯出程式接上真機的逐一驗證過程：逐子系統接上、逐一測試。" },
        ]}
        outcome="跑完自動＋手動完整比賽達標 21/25，並匯出你的完整 WPILib 專案。"
        minutes="約 30 分鐘，含螺旋綜合關、下方驗收與匯出。"
        spiral={[
          { concept: "自動分段", fromLessonId: "wpilib-1", fromLabel: "wpilib-1 自動模式", how: "階段 0–2 就是自動流程，15 秒到未完直接跳手動段" },
          { concept: "latch 一鍵序列", fromLessonId: "git-2", fromLabel: "git-2 按鈕綁定", how: "手動射球段等 B 鈕 latch，換段重置" },
          { concept: "匯出檢查清單", fromLessonId: "ir-4a", fromLabel: "ir-4a 專案結構與匯出", how: "通過後照清單 build、核對、逐一測試" },
          { concept: "全課程零件", fromLessonId: "ir-2", fromLabel: "ir-2 距離與角度計算", how: "底盤/進球/射手/瞄準全部在同一場比賽連續運作" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  🌀 螺旋複習 wpilib-1＋git-2：完整比賽計分——開出起始區 +5、
                  自動射進每球 +4（3 球）、手動射進每球 +2（兩輪各 2 球）、撿球不計分。
                  滿分與達標？
                </p>
              }
              options={[
                {
                  text: "滿分 25、達標 21；自動漏進 1 球就只剩 21，剛好達標不能再失誤",
                  feedback: "正確。5 + 12 + 8 = 25，達標 21 只容許小失誤。",
                },
                {
                  text: "滿分 21、達標 19",
                  feedback: "那是 wpilib-1 自動課的分數；完整比賽加手動兩輪是 25/21。",
                },
                {
                  text: "滿分 29、達標 25，撿球每球 +2",
                  feedback: "完整比賽撿球不計分（與正式比賽相同），練習計分只在 wpilib-1。",
                },
                {
                  text: "手動每球也 +4，滿分 33",
                  feedback: "自動外圈 +4、手動 +2，這是 2020 計分差異。",
                },
              ]}
              answerIndex={0}
              hints={["5 + 3×4 + 4×2 = ?"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="opening" step="開場問題" title="先想一想：單一動作都對，串成一場比賽為什麼還會出錯？">
        <p>
          答案多半在<strong>交接</strong>：自動結束那一刻，車上還剩幾顆球、
          飛輪還在不在轉、底盤停在哪，全部延續到手動。手動程式假設車上沒球，
          就會吸到溢出卡球；feed 還開著，手動一開始就誤送。
          本課模擬：自動 15 秒（階段 0–2）接手動兩輪射球（階段 3–5），
          總限時 45 秒，達標 21/25。通過後匯出完整專案——你的畢業作品。
        </p>
      </LessonSection>

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：比賽地圖——Phase 與 WaypointIndex 0–6">
          <p>
            <Term name="Phase" definition="0 自動、1 手動，15 秒自動到未做完直接跳階段 3，沒拿到的分數補不回來。" />
            與 WaypointIndex 分段：0 開出起始區（+5）→ 1 自動射 3 球
            （tx 起始 +7，每球 +4）→ 2 撿 2 球（intake+indexer 都開，不計分）
            → 3 手動射球（等 B 鈕，tx −11，每球 +2）→ 4 再撿 2 球
            → 5 手動再射（tx +10）→ 6 完成。開車段（0/2/4）同 wpilib-1：
            油門依 Distance、轉向依 HeadingError 同號、撿球段雙開；
            射球段（1/3/5）同 git-2：瞄準 z 給負、守速、雙條件 feed。
            飛輪全程預轉省時間。
          </p>
          <CodeBlock
            label="最小範例：分段骨架"
            code={`boolean driveStage = waypoint == 0 || waypoint == 2 || waypoint == 4;
boolean shootStage = waypoint == 1 || waypoint == 3 || waypoint == 5;`}
          />
        </ConceptCard>

        <ChallengeShell title="填空：分段判斷" minutes="2 分鐘" done={done[1]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：開車段、射球段、手動第一射球段的編號。</p>}
            template={`// 開車段 0、2、4；射球段 1、___、5
boolean shootStage = waypoint == 1 || waypoint == ___ || waypoint == 5;
// 手動射球段（等 B 鈕、tx -11）是階段 ___`}
            blanks={[
              { accept: ["3"], placeholder: "射球段中間編號", wrongHint: "射球段是奇數段 1、3、5。" },
              { accept: ["3"], placeholder: "同上", wrongHint: "同一個編號。" },
              { accept: ["3"], placeholder: "手動射球段", wrongHint: "自動 0–2 之後第一個手動段。" },
            ]}
            hints={["三個空格都是 3——階段 3 是交接後第一段。"]}
            successText="正確。開車偶數段、射球奇數段，階段 3 是交接點。"
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 2：交接與 latch 換段重置">
          <p>
            手動射球段要等 B 鈕觸發才射（按 0.5 秒，
            <Term name="shootLatch" definition="記住 B 已按的 field。關鍵：換段時重置——lastWaypoint 記錄上一段，waypoint 變了就 shootLatch = false，每段重新等按鈕。" />
            ）。自動射球段（1）不需按鈕直接射；手動段（3/5）沒 latch 不准 feed。
            兩階段狀態變數分開管理，自動進度不污染手動判斷；
            交接瞬間關掉不該延續的輸出，手動讀 BallsStored 確認現況。
            2020 結束階段最後 30 秒可攀爬（掛上 25、停區域 5、水平 15），
            程式要預留移動時間——本課模擬只跑自動加手動腳本，心裡要有整場時鐘。
          </p>
          <CodeBlock
            label="最小範例：latch 換段重置"
            code={`if (waypoint != lastWaypoint) {
  shootLatch = false;      // 換段重置，每段重新等 B
  lastWaypoint = waypoint;
}
if (controller.getBButton()) shootLatch = true;`}
          />
        </ConceptCard>

        <ChallengeShell title="診斷：latch 沒換段重置" minutes="1 分鐘" done={done[2]}>
          <ChoiceChallenge
            question={
              <p>
                學員 shootLatch 按一次 B 後永遠 true。階段 5 一開始，
                駕駛還沒按 B，機器人就自己瞄準射球。問題在哪？修法？
              </p>
            }
            options={[
              {
                text: "latch 沒在換段時重置；用 lastWaypoint 偵測 waypoint 變化就 shootLatch = false",
                feedback: "正確。每段手動射球都要重新等 B 觸發，這是交接紀律。",
              },
              {
                text: "B 鈕壞了",
                feedback: "按鈕正常，是程式記住了舊狀態沒清。",
              },
              {
                text: "tx 起始值 +10 太大",
                feedback: "tx 大小影響瞄準時間，不影響沒按鈕就射。",
              },
              {
                text: "飛輪預轉太快",
                feedback: "預轉是好事；問題是 feed 守門少了 latch 條件。",
              },
            ]}
            answerIndex={0}
            hints={["狀態跨段延續了什麼不該延續的東西？"]}
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：匯出全流程——從通過到上機">
          <p>
            通過後在課程頁匯出 zip：build.gradle、settings.gradle、vendordeps、
            gradlew、src/main/java/frc/robot/（Main、Robot、RobotContainer、
            subsystems/*）、README-實機調整.md、組裝清單。
            你每課 passed_code 嵌入（同名取最後一課、舊版存 student-history），
            沒寫的給骨架。誠實範圍再說一次：組裝專案以真 WPILib/REVLib jar
            <strong>javac 編譯驗證通過</strong>，
            <strong>GradleRIO 完整 build/部署未在課程環境驗證</strong>——
            第一次用 WPILib VS Code 開啟 build，依 README 核對 CAN ID/方向/接線，
            逐一子系統 bring-up，先 commit 再部署。
            場上故障排查順序：電源接線 → 感測器讀值 → 程式邏輯；
            賽前檢查表逐項勾（電池、接線、感測器、飛輪空轉、通訊）。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：完整比賽分段（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "double waypoint = SmartDashboard.getNumber(\"WaypointIndex\", 0);", note: "0–6 階段" },
            { code: "if (waypoint != lastWaypoint) { shootLatch = false; lastWaypoint = waypoint; }", note: "換段重置 latch" },
            { code: "if (controller.getBButton()) shootLatch = true;", note: "B 按下 latch" },
            { code: "double tx = limelight.getEntry(\"tx\").getDouble(0);", note: "射球段瞄準" },
            { code: "double error = 3500 - flywheelMotor.getEncoder().getVelocity();", note: "飛輪誤差" },
            { code: "flywheelMotor.setVoltage(MathUtil.clamp(3500 / 473 + error * 0.004, 0, 12));", note: "全程預轉" },
            { code: "if (waypoint == 0 || waypoint == 2 || waypoint == 4) {", note: "開車段" },
            { code: "  double throttle = MathUtil.clamp(distance * 0.45, 0, 0.75);", note: "油門依距離" },
            { code: "  drive.arcadeDrive(throttle, MathUtil.clamp(headingError * 0.02, -0.6, 0.6), false);", note: "轉向同號" },
            { code: `  boolean collect = waypoint == 2 || waypoint == 4;`, note: "撿球段" },
            { code: `  intakeMotor.${set}(collect ? 0.8 : 0); indexerMotor.${set}(collect ? 0.8 : 0);`, note: "雙開撿球" },
            { code: "} else if (waypoint == 1 || waypoint == 3 || waypoint == 5) {", note: "射球段" },
            { code: "  drive.arcadeDrive(0, MathUtil.clamp(-tx * 0.04, -0.6, 0.6), false);", note: "瞄準 z 給負" },
            { code: "  boolean allowed = waypoint == 1 || shootLatch;", note: "自動免鈕、手動等 B" },
            { code: `  indexerMotor.${set}(allowed && Math.abs(tx) < 0.7 && Math.abs(error) <= 50 ? 0.8 : 0);`, note: "三條件 feed" },
            { code: "}", note: "45 秒內達標 21/25" },
          ]}
        />
        {is2027 && (
          <p className="text-sm leading-relaxed">
            2027 版（alpha）：匯出附 README-2027-alpha.md，
            正式 GradleRIO 編譯驗證等 alpha 套件正式發布後再做。
          </p>
        )}
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡＋階段五螺旋綜合關">
        <ChallengeShell title="🌀 階段五螺旋綜合關：完整比賽全流程排序" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={
              <p>
                階段五螺旋綜合關：把完整比賽排回順序
                （自動結構 wpilib-1a → 自動 wpilib-1 → latch git-2 → 匯出清單 ir-4a）。
                有一行干擾行要移除。
              </p>
            }
            lines={[
              "階段 0–1：開出起始區 +5、自動射 3 球（預轉、到速 feed）",
              "階段 2：撿 2 球（intake+indexer 雙開），自動收尾到已知狀態",
              "交接：Phase 切手動，latch 重置，讀 BallsStored 確認現況",
              "階段 3–5：等 B 一鍵射 2 球、再撿 2 球、再等 B 射 2 球",
              "達標 21/25 後匯出：build、核對 README 清單、逐一 bring-up",
            ]}
            distractor="手動段不用等 B 鈕，自動射完直接連續射到結束"
            hints={["自動→撿球→交接重置→手動兩輪→匯出清單。", "干擾行違反 latch 換段重置。"]}
            successText="正確。階段五全串：自動、交接、手動一鍵、匯出上機。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="填空：匯出與上機" minutes="2 分鐘" done={done[4]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：左底盤 CAN ID、匯出清單檔名、編譯驗證方式。</p>}
            template={`// 左底盤 SparkMax CAN ID = ___，右 2、intake 3、indexer 4、flywheel 5
// 上機前照 README-___.md 逐項核對
// 組裝專案以真 WPILib jar 用 ___ 編譯驗證；GradleRIO build 未在課程環境驗證`}
            blanks={[
              { accept: ["1"], placeholder: "左底盤 CAN ID", wrongHint: "課程假設左 1 右 2。" },
              { accept: ["實機調整"], placeholder: "清單檔名", wrongHint: "README-實機調整.md。" },
              { accept: ["javac"], placeholder: "編譯器", wrongHint: "Java 編譯器 javac 對真 jar 編譯。" },
            ]}
            hints={["1、實機調整、javac。"]}
            successText="正確。匯出清單與驗證範圍都記住了。"
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="診斷：自動沒做完就跳手動" minutes="1 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                學員自動段開車太慢，15 秒到時還在階段 1 射球，
                模擬直接跳階段 3，總分不到 21。根本原因與改法？
              </p>
            }
            options={[
              {
                text: "自動預算沒算好：油門太保守又沒預轉；加大開車增益、全程預轉、射球不等原地加速",
                feedback: "正確。15 秒硬上限，預算與平行預轉是 wpilib-1a 的功課。",
              },
              {
                text: "Phase 讀錯",
                feedback: "跳段是模擬規則（15 秒到切手動），不是讀值錯誤。",
              },
              {
                text: "手動段 B 鈕沒按",
                feedback: "分數丟在自動段沒做完，手動按鈕救不回來。",
              },
              {
                text: "tx 起始 +7 太偏",
                feedback: "瞄準要時間但不是主因；開車與加速等待才是預算大頭。",
              },
            ]}
            answerIndex={0}
            hints={["15 秒到未完直接跳段，丟的分補不回來。哪段最耗時間？"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "Phase 0 自動 / 1 手動", parts: "比賽階段", role: "15 秒切換、狀態連續" },
          { code: "WaypointIndex 0–6", parts: "分段地圖", role: "開車偶數、射球奇數" },
          { code: "waypoint != lastWaypoint → shootLatch = false", parts: "換段重置", role: "每段重新等 B" },
          { code: "waypoint == 1 || shootLatch", parts: "feed 許可", role: "自動免鈕、手動等 B" },
          { code: "匯出 zip + README-實機調整.md", parts: "畢業作品", role: "build、核對、bring-up" },
        ]}
        errors={[
          { message: "沒按 B 就自己射", meaning: "shootLatch 沒換段重置。" },
          { message: "自動分丟光", meaning: "15 秒預算沒算、沒預轉；跳段後補不回來。" },
          { message: "手動吸到溢出卡球", meaning: "交接假設車上沒球；讀 BallsStored 確認現況。" },
          { message: "匯出直接上機比賽", meaning: "先 build、核對清單、逐一測試；GradleRIO 未在課程環境驗證。" },
        ]}
      />

      <FinalChallengeSection title="綜合挑戰：完整比賽達標 21/25（限時 45 秒）＋匯出">
        <p>
          在 RobotProgram.periodic() 依 WaypointIndex 分段：開車段（0/2/4）
          油門依 Distance、轉向同號、撿球雙開；射球段（1/3/5）瞄準 z 給負、
          守速、三條件 feed（自動免鈕、手動等 shootLatch、換段重置）；
          飛輪全程預轉。達標 21/25 後，在課程頁匯出完整 WPILib 專案，
          照 README-實機調整.md 核對上機。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "七個階段各做什麼？哪段等 B、哪段免鈕？tx 起始值各是多少？",
          "交接三件事：自動收尾、手動確認現況、狀態分開管理，各防什麼 bug？",
          "匯出後上機順序？編譯驗證的誠實範圍？",
        ]}
        spiralNote="全課程螺旋總複習：變數→條件→狀態機→PID→飛輪→瞄準→自動→一鍵序列→匯出，每一課的零件都在這場比賽裡。下一階段部件進階：Router、Climber、Vision、Turret。"
        nextLesson="控制盤轉盤 Router（router-1）——階段六部件進階。"
      />
    </InteractiveShell>
  );
}

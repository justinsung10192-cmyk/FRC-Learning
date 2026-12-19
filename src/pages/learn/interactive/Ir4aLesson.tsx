// ir-4a 專案結構與匯出（觀念課，階段 5，新序 33）。
// 只講一點：Gradle 專案結構、vendordeps、匯出組裝規則、實機調整清單。
// 匯出檢查清單關卡在本課；下一課 ir-4 完整比賽＋真的匯出。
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

const TOTAL = 6;

export default function Ir4aLesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  const is2027 = edition === "2027";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "2027 匯出為 alpha 結構（GradleRIO 2027.0.0-alpha-8 示意、Systemcore 部署目標），正式版以 WPILib 2027 文件為準，不編造未公布細節。",
        "2027 vendordeps 需換 REVLib 2027 與 LimelightLib 2（alpha）；2026 版僅供對照。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
      isConcept
    >
      <LessonHeader
        prerequisites={["按鈕綁定與指令組合（git-2）", "Git 圖形操作（git-1a/git-1b）", "橋接 starter（wpilib-2a）"]}
        newConcepts={["Gradle 專案結構：每個檔案的用途", "vendordeps 廠商函式庫", "匯出組裝規則與實機調整清單"]}
        terms={[
          { name: "Gradle", definition: "Java 專案建置工具：依 build.gradle 下載依賴、編譯、部署到 roboRIO。" },
          { name: "GradleRIO", definition: "WPILib 的 Gradle 外掛，負責機器人程式的編譯與部署。" },
          { name: "vendordep", definition: "廠商函式庫描述檔（JSON），告訴 Gradle 去哪下載 SparkMax 等廠商 API。" },
          { name: "gradlew", definition: "官方 Gradle wrapper，專案自帶，不用自己安裝 Gradle。" },
          { name: "passed_code", definition: "你每課通過驗收存下的程式，匯出時組裝進專案。" },
        ]}
        outcome="看懂匯出專案每個檔案、組裝規則，並能照檢查清單做上實機前核對。"
        minutes="約 20 分鐘，含匯出檢查清單關卡。"
        spiral={[
          { concept: "package 與資料夾", fromLessonId: "wpilib-2a", fromLabel: "wpilib-2a 橋接 starter", how: "package frc.robot.subsystems 對應 src/main/java/frc/robot/subsystems/" },
          { concept: "Git 版控", fromLessonId: "git-1a", fromLabel: "git-1a Git 入門", how: "匯出專案先 commit 再部署，出問題能回復上一版" },
          { concept: "String 檢查", fromLessonId: "git-1", fromLabel: "git-1 格式約定", how: "全專案搜尋 getNumber( 逐一核對情境注入值來源" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  🌀 螺旋複習 wpilib-2a：檔案在 src/main/java/frc/robot/subsystems/DriveSubsystem.java，
                  它的 package 應該寫什麼？
                </p>
              }
              options={[
                {
                  text: "package frc.robot.subsystems;（和資料夾路徑對應）",
                  feedback: "正確。package 是檔案地址，匯出組裝會正規化它。",
                },
                {
                  text: "package subsystems;",
                  feedback: "少了 frc.robot 前綴，和路徑對不上編譯會錯。",
                },
                {
                  text: "不用寫 package",
                  feedback: "WPILib 專案的類別都要有 package。",
                },
                {
                  text: "package frc.robot;",
                  feedback: "那是 Main/Robot/RobotContainer 的位置，子系統在 subsystems 子套件。",
                },
              ]}
              answerIndex={0}
              hints={["回想橋接課：package 必須跟資料夾對應。"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="opening" step="開場問題" title="先想一想：匯出 zip 解壓後一堆檔案，哪些是你的程式、哪些是工具？">
        <p>
          下一課通過完整比賽就能匯出完整 WPILib 專案。先看懂結構，
          才知道 build 失敗要查哪、CAN ID 改哪、上機前核對什麼。
          這課只講<strong>專案結構與匯出</strong>一件事，含檢查清單關卡。
        </p>
      </LessonSection>

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：Gradle 專案結構">
          <p>
            <strong>build.gradle</strong> 宣告
            <Term name="GradleRIO" definition="WPILib 的 Gradle 外掛（2026 版 2026.2.1），負責編譯與部署到 roboRIO。" />
            外掛與依賴；<strong>settings.gradle</strong> 宣告套件來源（frcmaven）；
            <strong>gradlew / gradlew.bat</strong> 是官方 wrapper（8.14.3，專案自帶）；
            <strong>.wpilib/wpilib_preferences.json</strong> 存隊號 7526 與專案年份；
            <strong>src/main/java/frc/robot/</strong> 是你的程式：Main 啟動、
            Robot（TimedRobot，每圈跑 CommandScheduler）、RobotContainer
            （建立子系統、預設指令、按鈕綁定）、Constants、subsystems/ 各子系統。
          </p>
          <CodeBlock
            label="專案樹（節錄）"
            code={`build.gradle / settings.gradle / gradlew
vendordeps/REVLib.json、WPILibNewCommands.json
src/main/java/frc/robot/Main.java、Robot.java、RobotContainer.java
src/main/java/frc/robot/subsystems/DriveSubsystem.java …`}
          />
        </ConceptCard>

        <ChallengeShell title="配對：檔案用途" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={<p>想改隊號、想看按鈕綁定、想加廠商函式庫，分別去哪個檔案？</p>}
            options={[
              {
                text: "隊號 .wpilib/wpilib_preferences.json、綁定 RobotContainer.java、廠商函式庫 vendordeps/",
                feedback: "正確。三個位置分清楚，build 失敗也知道查哪。",
              },
              {
                text: "全部在 build.gradle",
                feedback: "build.gradle 管建置設定，不管隊號與綁定。",
              },
              {
                text: "隊號 Robot.java、綁定 Main.java、函式庫 settings.gradle",
                feedback: "Main 只啟動、Robot 只排程，綁定集中在 RobotContainer。",
              },
              {
                text: "不用改，匯出就是成品",
                feedback: "匯出要核對隊號、CAN ID、接線，下一觀念講清單。",
              },
            ]}
            answerIndex={0}
            hints={["綁定集中管理是 git-2 講過的 RobotContainer。"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 2：vendordeps——廠商 API 從哪來">
          <p>
            SparkMax 不是 WPILib 本體的類別，是 REV 廠商的。
            <Term name="vendordep" definition="vendordeps/ 下的 JSON 描述檔：名稱、版本、maven 下載網址。Gradle 依它下載 REVLib、WPILibNewCommands 等函式庫。" />
            告訴 Gradle 去哪下載。少了 REVLib.json，import com.revrobotics.spark.SparkMax
            直接編譯失敗。第一次 build 需連網下載 Gradle 與依賴，之後有快取可離線。
            用 WPILib VS Code 開啟資料夾即可 Build，或終端機 ./gradlew build。
          </p>
        </ConceptCard>

        <ChallengeShell title="填空：匯出專案關鍵檔" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：建置設定檔、廠商函式庫資料夾、子系統資料夾。</p>}
            template={`___.gradle          // GradleRIO 外掛與依賴
___/REVLib.json    // 廠商函式庫描述檔
src/main/java/frc/robot/___/DriveSubsystem.java`}
            blanks={[
              { accept: ["build"], placeholder: "建置設定檔名", wrongHint: "build.gradle 管建置、settings.gradle 管來源。" },
              { accept: ["vendordeps"], placeholder: "廠商函式庫資料夾", wrongHint: "vendor + deps，廠商依賴。" },
              { accept: ["subsystems"], placeholder: "子系統資料夾", wrongHint: "package frc.robot.subsystems 對應的資料夾。" },
            ]}
            hints={["build、vendordeps、subsystems。"]}
            successText="正確。專案結構三個關鍵位置記住了。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：組裝規則與實機調整清單">
          <p>
            組裝：每課 passed_code 嵌入，同名類別取<strong>最後一課</strong>版本為正式檔，
            較早版本存 docs/student-history/（.txt 不編譯）；
            沒寫的核心子系統給 TODO 骨架；有 RobotProgram 時 RobotContainer
            只建立它（避免重複 CAN ID）；觀念課不進匯出。
            誠實說明：課程驗收用 harness stub，組裝專案已用真 WPILib 2026.2.2 +
            REVLib 2026.0.5 jar 以 <strong>javac 編譯驗證</strong>；
            <strong>GradleRIO 完整 build 與部署未在課程環境驗證</strong>，
            第一次用 WPILib VS Code build 確認。上機前依 README-實機調整.md 核對：
            CAN ID（左 1 右 2 intake 3 indexer 4 flywheel 5）與馬達型號/方向、
            感測器接線與 DIO 通道不重複、陀螺儀型號、Limelight 名稱、
            PID/前饋重新調校、情境注入值（WaypointIndex/Phase/BallsStored 等）
            換成真感測或自己維護的狀態機。逐一子系統接上測試，先 commit 再部署。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="範例：匯出組裝對照（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "DriveSubsystem ← sensors-2（最後一課版本為正式檔）", note: "同名去重" },
            { code: "docs/student-history/wpilib-2-DriveSubsystem.java.txt", note: "較早版本保留" },
            { code: "RobotProgram ← ir-4（完整比賽整合程式）", note: "整合模式" },
            { code: "RobotContainer 只建立 RobotProgram，不建三子系統", note: "防重複 CAN ID" },
            { code: "README-實機調整.md / README-組裝清單.md", note: "核對清單隨附" },
            { code: "javac 真 jar 編譯驗證通過；GradleRIO build 未驗證", note: "誠實標示範圍" },
          ]}
        />
        {is2027 && (
          <p className="text-sm leading-relaxed">
            2027 版（alpha）：匯出附 README-2027-alpha.md，
            GradleRIO 版本與 Systemcore 部署以正式文件為準。
          </p>
        )}
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡">
        <ChallengeShell title="🗂️ 匯出檢查清單關卡：上機前順序" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>匯出檢查清單：把上實機前的正確順序排好。有一行干擾行要移除。</p>}
            lines={[
              "解壓 zip，用 WPILib VS Code 開啟，先 Build Robot Code 修完編譯錯誤",
              "依 README-實機調整.md 核對 CAN ID、馬達型號與方向、接線與 DIO 通道",
              "全專案搜尋 getNumber(，把情境注入值換成真感測或狀態機",
              "commit 到 Git，再部署；Driver Station 確認 Robot Code 綠燈、無 CAN 錯誤",
              "架高機器人、機構淨空，逐一子系統低速測試，方向錯立刻 Disable",
            ]}
            distractor="全部機構一次接完直接 Enable 全速測試，省時間"
            hints={["先編譯、再核對、再換注入值、commit 後部署、逐一測試。", "干擾行是安全大忌。"]}
            successText="正確。檢查清單照順序走，匯出才變成能上機的程式。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="診斷：CAN ID 重複" minutes="1 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                學員匯出後自己在 RobotContainer 又建立 DriveSubsystem，
                同時 RobotProgram 也在，實機報 CAN 錯誤、馬達亂動。為什麼？
              </p>
            }
            options={[
              {
                text: "兩邊重複建立相同 CAN ID 馬達與 DIO 通道，periodic 互相搶輸出",
                feedback: "正確。整合模式只建立 RobotProgram；想用子系統架構要移除它再建三子系統。",
              },
              {
                text: "電池沒充飽",
                feedback: "CAN 錯誤指向裝置重複建立，不是電量。",
              },
              {
                text: "Gradle 版本太舊",
                feedback: "編譯能過、實機報 CAN 錯，是硬體建立重複。",
              },
              {
                text: "隊號寫錯",
                feedback: "隊號錯是連不上 roboRIO，不是 CAN 衝突。",
              },
            ]}
            answerIndex={0}
            hints={["同一顆 SparkMax(1) 被建立兩次會怎樣？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="🌀 螺旋變形題：Git 與匯出" minutes="1 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                🌀 螺旋複習 git-1a：匯出專案改完 CAN ID 準備部署，
                部署前先做什麼？為什麼？
              </p>
            }
            options={[
              {
                text: "先 commit 到 Git 再部署，出問題能回復上一版",
                feedback: "正確。小步 commit 的紀律搬到實機部署，README 安全提醒也這樣寫。",
              },
              {
                text: "先刪掉舊版本避免混淆",
                feedback: "刪舊版就沒得回復，版本控制就是為了保留歷史。",
              },
              {
                text: "直接部署，改錯再說",
                feedback: "場上改錯沒紀錄，回復成本最高。",
              },
              {
                text: "把金鑰一起 commit 備份",
                feedback: "金鑰絕不進 Git，git-1a 講過推上就等於公開。",
              },
            ]}
            answerIndex={0}
            hints={["回想小步 commit 的好處：定位與回復。"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "build.gradle / settings.gradle", parts: "建置設定／套件來源", role: "GradleRIO 外掛、frcmaven" },
          { code: "vendordeps/REVLib.json", parts: "廠商函式庫", role: "SparkMax API 下載來源" },
          { code: "gradlew build / deploy", parts: "wrapper 指令", role: "編譯／部署到 roboRIO" },
          { code: "docs/student-history/*.java.txt", parts: "較早同名版本", role: "保留不編譯，可搬回邏輯" },
          { code: "README-實機調整.md", parts: "上機檢查清單", role: "CAN ID/方向/接線/參數核對" },
        ]}
        errors={[
          { message: "import SparkMax 編譯失敗", meaning: "vendordeps/REVLib.json 缺失或首次 build 沒連網下載。" },
          { message: "實機 CAN 錯誤、馬達亂動", meaning: "RobotProgram 與子系統重複建立相同 CAN ID。" },
          { message: "程式讀到的值永遠是 0", meaning: "情境注入值（WaypointIndex 等）實機不存在，換真感測/狀態機。" },
          { message: "以為匯出就能比賽", meaning: "先 build、核對清單、逐一子系統測試；GradleRIO 未在課程環境驗證。" },
        ]}
      />

      <ReviewSection
        checks={[
          "build.gradle、vendordeps、RobotContainer 各管什麼？",
          "同名類別組裝規則？RobotProgram 模式為什麼只建立它？",
          "編譯驗證的誠實範圍是什麼？上機前清單前三項？",
        ]}
        spiralNote="package（wpilib-2a）對應專案資料夾、Git（git-1a）先 commit 再部署、String 搜尋（git-1）核對注入值。下一課跑完整比賽，通過後真的匯出你的專案。"
        nextLesson="完整比賽與匯出（ir-4）——自動＋手動整合，達標 21/25 後匯出。"
      />
    </InteractiveShell>
  );
}

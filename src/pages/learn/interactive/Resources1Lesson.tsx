// resources-1 網路資源怎麼找：官方文件與範例地圖（觀念課）。
import {
  AnnotatedExample,
  ChallengeShell,
  ChoiceChallenge,
  ConceptCard,
  LessonHeader,
  LessonSection,
  ParsonsChallenge,
  ResourceLinks,
  SyntaxTable,
} from "@/components/interactive-lesson";
import {
  InteractiveShell,
  ReviewSection,
  useChallenges,
  type InteractiveLessonProps,
} from "./scaffold";

const TOTAL = 6;

export default function Resources1Lesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "2027 版查文件改看 WPILib 文件的 latest（2027 alpha）與 Java API 的 beta 版；2026 賽季用 stable／release，別混用。",
        "找範例時確認專案的 WPILib 年份與你用的版本相同（下一課 resources-3 教怎麼看）。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
      isConcept
    >
      <LessonHeader
        prerequisites={["Git 與 GitHub 基本概念（git-1a／git-1b）", "知道自己用的是哪家馬達控制器（REV SPARK 或 CTRE Talon）"]}
        newConcepts={["官方文件優先順序", "文件版本：stable 與 latest 的差別", "範例程式與 API 文件怎麼配合查"]}
        terms={[
          { name: "WPILib", definition: "FRC 官方程式函式庫與工具，文件在 docs.wpilib.org。" },
          { name: "vendordep", definition: "廠商函式庫描述檔（vendordeps 資料夾裡的 JSON），告訴專案去哪下載 REVLib、Phoenix 等 API。" },
          { name: "API 文件", definition: "逐類別、逐方法列出簽名與說明的參考文件，查「這個方法怎麼呼叫」用。" },
          { name: "stable / latest", definition: "文件版本：stable 是當季正式版，latest 可能是下一季 alpha，API 還會變。" },
        ]}
        outcome="遇到不會寫的功能，知道先去哪查：官方文件、官方範例、廠商文件、社群討論的順序與各自用途。"
        minutes="約 15 分鐘。連結都可點開新分頁，建議邊做邊打開看一眼長什麼樣。"
        spiral={[
          { concept: "GitHub 儲存庫", fromLessonId: "git-1b", fromLabel: "git-1b 分支、合併與同步", how: "從推自己的程式，升級成讀官方與別隊公開的程式" },
        ]}
        pretest={
          <ChallengeShell title="開場問題：馬達不會轉，先查哪裡？" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={<p>你用 REV SPARK MAX，想知道怎麼設定電流上限。最可靠的第一站是？</p>}
              options={[
                { text: "隨便找一篇部落格，照抄裡面的數字", feedback: "部落格可能用舊版 API 或別的硬體，數字不一定適合你的機器人。" },
                { text: "REV 官方文件與 REVLib 範例", feedback: "正確。廠商自己的文件與範例最準，版本也對得上。" },
                { text: "先在社群發文等別人回答", feedback: "社群適合官方文件查不到的問題；先查官方文件通常更快也更準。" },
              ]}
              answerIndex={1}
              hints={["誰做的硬體，誰的文件最準？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：查資源的優先順序">
          <ol className="list-decimal space-y-1 pl-5">
            <li><strong>官方文件</strong>：WPILib 文件講控制系統與程式架構；硬體問題看廠商文件（REV、CTRE、Limelight）。</li>
            <li><strong>官方範例程式</strong>：文件講觀念，範例給能跑的完整專案。WPILib、REV、CTRE 都有官方範例庫。</li>
            <li><strong>API 文件</strong>：查某個類別有哪些方法、參數是什麼。</li>
            <li><strong>社群與開源隊伍</strong>：Chief Delphi 討論、GitHub 上別隊的程式，學架構與解法（resources-3 細講）。</li>
            <li><strong>賽事資料</strong>：The Blue Alliance 查隊伍與成績，FIRST 官網查規則手冊。</li>
          </ol>
          <ResourceLinks
            items={[
              { label: "WPILib 官方文件（stable）", url: "https://docs.wpilib.org/en/stable/", note: "控制系統、安裝、Command-Based 教學" },
              { label: "WPILib 範例程式索引", url: "https://docs.wpilib.org/en/latest/docs/software/examples-tutorials/wpilib-examples.html", note: "官方 Java 範例清單" },
              { label: "WPILib Java API 文件", url: "https://github.wpilib.org/allwpilib/docs/release/java/", note: "查類別與方法簽名（release 版）" },
              { label: "REV 官方文件", url: "https://docs.revrobotics.com/", note: "SPARK MAX/Flex、REVLib" },
              { label: "CTRE Phoenix 6 文件", url: "https://v6.docs.ctr-electronics.com/en/stable/", note: "Talon FX、CANcoder、Pigeon 2" },
              { label: "Limelight 文件", url: "https://docs.limelightvision.io/", note: "視覺定位與 NetworkTables API" },
              { label: "PhotonVision 文件", url: "https://docs.photonvision.org/", note: "免費視覺方案與 PhotonLib" },
              { label: "FIRST 賽季資料", url: "https://www.firstinspires.org/resources/library/frc/season-materials", note: "Game Manual、Team Updates、場地圖" },
            ]}
          />
        </ConceptCard>

        <ConceptCard title="觀念 2：文件版本別看錯（stable vs latest）">
          <p>
            WPILib 文件網址裡的 <strong>stable</strong> 是當季正式版，<strong>latest</strong> 常常已經是下一季的
            alpha，API 名稱與套件位置還會變。2026 賽季寫程式看 stable 與 API 的 release 版；
            看到 latest 的新寫法先別抄進比賽程式。廠商文件同理：先確認頁面對應的函式庫年份。
          </p>
          <p className="text-sm">
            判斷方法：看網址或頁面標示的版本；範例專案看它宣告的 WPILib 年份（resources-3 教）。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 3：文件、範例、API 配合查">
          <p>
            三者分工：文件回答「觀念與步驟」，範例回答「完整專案長什麼樣」，API 文件回答「這個方法怎麼呼叫」。
            典型流程：先在文件找主題 → 開對應範例看結構 → 寫的時候用 API 文件查方法簽名。
            VS Code 裡也能直接產生官方範例：命令面板「WPILib: Create a new project」選 example。
          </p>
          <ResourceLinks
            items={[
              { label: "WPILib 範例程式庫（GitHub）", url: "https://github.com/wpilibsuite/allwpilib/tree/main/wpilibjExamples", note: "Java 官方範例原始碼" },
              { label: "REVLib Examples（GitHub）", url: "https://github.com/REVrobotics/REVLib-Examples", note: "SPARK 開/閉迴路、限位開關範例" },
              { label: "Phoenix6 Examples（GitHub）", url: "https://github.com/CrossTheRoadElec/Phoenix6-Examples", note: "Talon FX、Motion Magic、Swerve 範例" },
              { label: "PathPlanner 文件", url: "https://pathplanner.dev", note: "自動路徑規劃 GUI 與 PathPlannerLib" },
              { label: "Chief Delphi", url: "https://www.chiefdelphi.com/", note: "FRC 社群論壇，技術討論與 build blog" },
              { label: "The Blue Alliance", url: "https://www.thebluealliance.com/", note: "查隊伍、賽事、成績與影片" },
            ]}
          />
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例" title="範例：查一個不會的功能">
        <AnnotatedExample
          lines={[
            { code: "// 問題：SPARK MAX 怎麼設電流上限？", note: "先把問題講清楚：哪家硬體、想做什麼" },
            { code: "// 1. REV 官方文件搜尋 current limit", note: "官方文件先行，確認觀念與步驟" },
            { code: "// 2. REVLib-Examples 找對應範例專案", note: "看完整專案怎麼組裝" },
            { code: "// 3. API 文件查方法簽名再寫進自己程式", note: "參數順序以 API 文件為準" },
          ]}
        />
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：選對資源">
        <ChallengeShell title="情境判斷 1：查方法簽名" minutes="2 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={<p>你想確認 DifferentialDrive 的 arcadeDrive 有哪些參數、順序是什麼。查哪裡最快？</p>}
            options={[
              { text: "WPILib Java API 文件查 DifferentialDrive 類別", feedback: "正確。API 文件逐方法列簽名，正是查參數的地方。" },
              { text: "The Blue Alliance 查隊伍成績", feedback: "TBA 是賽事資料，不講程式 API。" },
              { text: "FIRST 賽季資料找 Game Manual", feedback: "手冊講比賽規則，不講方法參數。" },
            ]}
            answerIndex={0}
            hints={["哪種文件逐類別列方法？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ChallengeShell title="情境判斷 2：版本陷阱" minutes="2 分鐘" done={done[2]}>
          <ChoiceChallenge
            question={<p>2026 賽季，你在 WPILib 文件 latest 版看到一個新類別寫法，stable 版沒有。該怎麼做？</p>}
            options={[
              { text: "馬上抄進比賽程式，新的比較好", feedback: "latest 常是下一季 alpha，API 還會變，你的 2026 專案可能根本沒有這個類別。" },
              { text: "先確認它屬於哪一版；2026 專案用 stable 的寫法", feedback: "正確。版本對不上是範例抄不動的常見原因。" },
              { text: "把整個專案升級到 alpha 版", feedback: "比賽程式不要用 alpha 工具鏈，風險太高。" },
            ]}
            answerIndex={1}
            hints={["stable 與 latest 差在哪？"]}
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="排序：查問題的順序" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>把查資源的優先順序排好，移除干擾行。</p>}
            lines={[
              "先看官方文件（WPILib／廠商）",
              "開官方範例看完整結構",
              "用 API 文件查方法簽名",
              "查不到再上 Chief Delphi 搜尋討論",
              "參考開源隊伍程式學架構",
            ]}
            distractor="先隨便抄一篇部落格的程式碼上車"
            hints={["官方優先，社群與別隊程式在後面。"]}
            successText="正確。官方文件與範例先行，社群和開源程式補洞與學架構。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="情境判斷 3：規則問題" minutes="2 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={<p>想確認今年機器人尺寸限制與自動模式規則，查哪裡？</p>}
            options={[
              { text: "REV 官方文件", feedback: "廠商文件講硬體，不講比賽規則。" },
              { text: "FIRST 賽季資料的 Game Manual", feedback: "正確。規則以當季 Game Manual 與 Team Updates 為準。" },
              { text: "PathPlanner 文件", feedback: "PathPlanner 講路徑規劃，不講規則。" },
            ]}
            answerIndex={1}
            hints={["規則是誰發布的？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="情境判斷 4：找完整專案" minutes="2 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={<p>你想看一個能跑的完整機器人專案長什麼樣（檔案怎麼分、子系統怎麼組），去哪找？</p>}
            options={[
              { text: "WPILib 官方範例，或 VS Code 的 WPILib: Create a new project 選 example", feedback: "正確。官方範例是完整專案，結構可直接對照自己的程式。" },
              { text: "API 文件逐頁看完", feedback: "API 文件是查簽名的字典，看不出專案結構。" },
              { text: "The Blue Alliance 看比賽影片", feedback: "影片看得到機器人動作，看不到程式結構。" },
            ]}
            answerIndex={0}
            hints={["哪種資源是完整專案？"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "docs.wpilib.org/en/stable/", parts: "WPILib 文件", role: "2026 賽季看 stable；latest 可能是下一季 alpha" },
          { code: "github.wpilib.org/.../docs/release/java/", parts: "Java API 文件", role: "查類別與方法簽名用 release 版" },
          { code: "WPILib: Create a new project", parts: "VS Code 命令", role: "直接產生官方範例專案" },
          { code: "vendordeps/*.json", parts: "廠商函式庫描述檔", role: "REVLib、Phoenix 等 API 從這裡引入，版本也寫在這" },
        ]}
        errors={[
          { message: "範例程式編譯不過、找不到類別", meaning: "多半是版本對不上：範例的 WPILib 年份或 vendordep 版本與你的專案不同。" },
          { message: "照文件寫卻沒有這個方法", meaning: "可能看了 latest（alpha）文件；換回 stable 版對照。" },
        ]}
      />

      <ReviewSection
        checks={[
          "查資源的優先順序是什麼？",
          "stable 與 latest 差在哪？2026 賽季看哪個？",
          "文件、範例、API 文件各回答什麼問題？",
        ]}
        spiralNote="GitHub（git-1b）從推自己的程式升級成讀官方範例；下一課專講底盤範例去哪找。"
        nextLesson="wpilib-2a 橋接：看懂 starter 骨架——之後寫馬達程式時，隨時回來用這課的地圖查文件。"
      />
    </InteractiveShell>
  );
}

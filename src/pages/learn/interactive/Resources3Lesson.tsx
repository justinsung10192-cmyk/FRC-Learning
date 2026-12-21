// resources-3 讀開源隊伍程式：版本、授權與改成自己的（觀念課）。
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

export default function Resources3Lesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "2027 版讀別隊程式時，確認對方專案的 WPILib 年份：2027 alpha 專案的套件是 org.wpilib，與 2026 的 edu.wpi.first 不同，不能直接混抄。",
        "版本判斷、授權與引用原則不分版。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
      isConcept
    >
      <LessonHeader
        prerequisites={["GitHub 儲存庫與分支（git-1b）", "vendordep 概念（resources-1）", "網路資源地圖與底盤範例（resources-1／2）"]}
        newConcepts={["在 GitHub 找開源隊伍程式", "判斷範例的 WPILib 年份與相容性", "授權、引用與抄襲界線"]}
        terms={[
          { name: "開源（Open Source）", definition: "作者公開原始碼並附授權條款，允許在條款範圍內使用與修改。" },
          { name: "授權（License）", definition: "repo 裡的 LICENSE 檔，寫明能怎麼用：MIT／BSD 較寬鬆，GPL 有傳染性要求，沒有 LICENSE 不等於可以隨便用。" },
          { name: "build.gradle", definition: "專案建置設定，宣告 GradleRIO 與 WPILib 年份；判斷範例年份先看這裡。" },
          { name: "vendordep 版本", definition: "vendordeps/*.json 裡的函式庫版本，年份要與 WPILib 對應。" },
        ]}
        outcome="能在 GitHub 找到開源隊伍程式，判斷年份是否相容，合法引用並改成自己隊的寫法。"
        minutes="約 15 分鐘。建議打開一個開源隊伍的 repo 對照練習。"
        spiral={[
          { concept: "vendordep 與文件版本", fromLessonId: "resources-1", fromLabel: "resources-1 網路資源怎麼找", how: "從分清 stable/latest，升級成判斷別隊專案的年份與相容性" },
          { concept: "commit 與分支", fromLessonId: "git-1b", fromLabel: "git-1b 分支、合併與同步", how: "引用別隊程式時用分支小步搬移、commit 註明來源" },
        ]}
        pretest={
          <ChallengeShell title="開場問題：別隊程式直接複製？" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={<p>你在 GitHub 找到強隊的完整機器人程式。下列哪種用法正確？</p>}
              options={[
                { text: "整包複製改隊名，比賽直接用", feedback: "硬體、CAN ID、參數全不同，跑不起來；整包複製也跨過學習與授權界線。" },
                { text: "先看授權與年份，讀懂架構後挑需要的部分改寫成自己隊的，並註明來源", feedback: "正確。開源是拿來學與合法引用的，不是整包搬。" },
                { text: "把隊名換掉就算是自己的程式", feedback: "換名不改變來源，授權與誠信問題都在。" },
              ]}
              answerIndex={1}
              hints={["開源的目的是分享學習，不是代寫。"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：在 GitHub 找開源隊伍程式">
          <p>
            許多強隊賽後公開程式，學架構、狀態機、自動流程都很有價值。找法：
            直接看已知隊伍的 GitHub 組織；或用 GitHub 搜尋加關鍵字與語言篩選
            （例如搜尋 FRC 加年份、篩選 Java）；Chief Delphi 搜尋「code release」看隊伍發布文。
          </p>
          <ResourceLinks
            items={[
              { label: "Team 254（GitHub）", url: "https://github.com/Team254", note: "歷年公開機器人程式，如 FRC-2025-Public" },
              { label: "Team 1678 Citrus Circuits（GitHub）", url: "https://github.com/frc1678", note: "歷年機器人與 scouting 程式，GPL 授權" },
              { label: "Team 6328 Mechanical Advantage（GitHub）", url: "https://github.com/Mechanical-Advantage", note: "AdvantageKit／AdvantageScope 與範本專案" },
              { label: "AdvantageKit 文件", url: "https://docs.advantagekit.org/", note: "日誌、遙測與 log replay 框架" },
              { label: "Team 2910 Jack in the Bot（GitHub）", url: "https://github.com/FRCTeam2910", note: "歷年公開程式，Swerve 與狀態機架構可參考" },
              { label: "Chief Delphi", url: "https://www.chiefdelphi.com/", note: "搜尋 code release、build blog 與技術討論" },
            ]}
          />
        </ConceptCard>

        <ConceptCard title="觀念 2：判斷年份與相容性">
          <ol className="list-decimal space-y-1 pl-5">
            <li>看 repo 名稱與 README：常直接寫年份（例如 FRC-2025-Public）。</li>
            <li>看 build.gradle：GradleRIO／WPILib 版本宣告年份。</li>
            <li>看 vendordeps/*.json：REVLib、Phoenix 等函式庫版本要與 WPILib 年份對應。</li>
            <li>看 import 套件：2026 是 edu.wpi.first，2027 alpha 改 org.wpilib，混抄會編譯不過。</li>
            <li>年份差一兩年通常觀念可學、API 要對照文件調整；差太多年的程式只看架構，不要搬程式碼。</li>
          </ol>
        </ConceptCard>

        <ConceptCard title="觀念 3：授權、引用與抄襲界線">
          <ul className="list-disc space-y-1 pl-5">
            <li>先找 LICENSE：MIT／BSD 通常可用但要保留版權聲明；GPL 有傳染性（衍生作品也要 GPL）；沒有 LICENSE 不等於免費可用，先問幹部或作者。</li>
            <li>引用一小段並註明來源（commit 訊息或程式註解寫出處）是正常學習；整包複製、換名冒充是抄襲。</li>
            <li>學架構、自己重寫：看懂別隊怎麼分工（子系統、狀態機、常數管理），用自己隊的硬體與參數寫出來，這是最有價值的用法。</li>
            <li>比賽規則與誠信：程式要能解釋得出來；被問到說不出原理的程式，不要上車。</li>
          </ul>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例" title="範例：從專案檔判斷年份">
        <AnnotatedExample
          lines={[
            { code: "// build.gradle: GradleRIO 2026.x", note: "宣告 WPILib 年份，先看這裡" },
            { code: "// vendordeps/REVLib.json: version 2026.x", note: "廠商函式庫版本要與年份對應" },
            { code: "import edu.wpi.first.wpilibj.TimedRobot;", note: "2026 套件；2027 alpha 改 org.wpilib" },
            { code: "// LICENSE: MIT", note: "授權允許使用，保留版權聲明並註明來源" },
          ]}
        />
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：判斷能不能用、怎麼用">
        <ChallengeShell title="情境判斷 1：判斷年份" minutes="2 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={<p>想知道一個 GitHub 範例專案是哪一年的 WPILib，最可靠的看法是？</p>}
            options={[
              { text: "看 repo 星星數", feedback: "星星數是人氣，不是版本。" },
              { text: "看 build.gradle 的 GradleRIO 版本與 vendordeps 版本", feedback: "正確。建置設定直接宣告年份，README 也常寫明。" },
              { text: "看檔案數量", feedback: "檔案多寡與年份無關。" },
            ]}
            answerIndex={1}
            hints={["resources-1 學過 vendordep，哪個檔案宣告版本？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ChallengeShell title="情境判斷 2：沒有 LICENSE" minutes="2 分鐘" done={done[2]}>
          <ChoiceChallenge
            question={<p>一個公開 repo 沒有 LICENSE 檔。代表什麼？</p>}
            options={[
              { text: "可以隨便複製使用", feedback: "沒有授權不等於放棄權利；預設是保留所有權利。" },
              { text: "不確定能否使用，先問幹部或作者，至少不要整段複製", feedback: "正確。可以讀來學習觀念，複製使用前先確認授權。" },
              { text: "代表這是官方範例", feedback: "官方範例通常有明確授權標示。" },
            ]}
            answerIndex={1}
            hints={["公開看得到，和授權你使用，是兩回事。"]}
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="排序：合法引用流程" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>把引用開源程式的正確流程排好，移除干擾行。</p>}
            lines={[
              "確認 LICENSE 授權允許使用",
              "確認 WPILib 年份與自己專案相容",
              "讀懂架構與原理",
              "挑需要的部分改寫成自己隊的硬體與參數",
              "commit 註明來源並實測",
            ]}
            distractor="先複製上車，能跑再說"
            hints={["授權與版本先確認，理解後才改寫。"]}
            successText="正確。授權→版本→理解→改寫→註明來源，這是開源學習的正規流程。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="情境判斷 3：年份差太多" minutes="2 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={<p>找到 2019 年的強隊程式，架構很漂亮。較好的用法是？</p>}
            options={[
              { text: "整段搬進 2026 專案", feedback: "API 已大改，搬進來編譯不過，硬修的時間比自己寫還多。" },
              { text: "學架構與分工方式，用 2026 API 自己重寫", feedback: "正確。舊程式的價值在觀念與架構，不在程式碼本身。" },
              { text: "把專案降級成 2019 版配合它", feedback: "比賽工具鏈要用當季版本。" },
            ]}
            answerIndex={1}
            hints={["年份差很多時，什麼還能學？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="情境判斷 4：GPL 授權" minutes="2 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={<p>1678 的程式是 GPL 授權。你引用了其中一段進隊上程式，要注意什麼？</p>}
            options={[
              { text: "GPL 有傳染性，衍生作品也要以 GPL 公開；引用前先和幹部確認", feedback: "正確。GPL 不是不能用，但有公開衍生作品的要求，要先想清楚。" },
              { text: "GPL 就是免費，什麼都不用管", feedback: "GPL 有明確條件，忽略它就是違反授權。" },
              { text: "把授權檔刪掉就沒事", feedback: "刪授權檔改變不了授權條件，還更糟。" },
            ]}
            answerIndex={0}
            hints={["MIT／BSD 與 GPL 的差別是什麼？"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "LICENSE", parts: "授權檔", role: "先看它：MIT／BSD 保留聲明，GPL 有傳染性，無授權先確認" },
          { code: "build.gradle", parts: "建置設定", role: "GradleRIO 版本宣告 WPILib 年份" },
          { code: "vendordeps/*.json", parts: "廠商函式庫", role: "版本要與 WPILib 年份對應" },
          { code: "edu.wpi.first / org.wpilib", parts: "import 套件", role: "2026 與 2027 alpha 的分界，混抄編譯不過" },
        ]}
        errors={[
          { message: "搬來的程式找不到類別", meaning: "年份或 vendordep 版本不對；先對照 build.gradle 與 vendordeps。" },
          { message: "程式能跑但說不出原理", meaning: "還沒讀懂就上車；先理解再用，否則比賽出問題修不了。" },
        ]}
      />

      <ReviewSection
        checks={[
          "去哪找開源隊伍程式？舉兩個隊伍的 GitHub。",
          "怎麼判斷範例的 WPILib 年份？",
          "MIT、GPL、無 LICENSE 分別要注意什麼？",
        ]}
        spiralNote="資源地圖（resources-1）與 Git（git-1b）合起來，就是讀懂並合法引用別隊程式的能力。"
        nextLesson="git-2 按鈕綁定與指令組合——之後寫整合程式時，隨時可用這三課方法查資源、找範例。"
      />
    </InteractiveShell>
  );
}

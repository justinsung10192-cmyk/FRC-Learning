// resources-2 底盤程式去哪找範例：差速、麥克納姆與 Swerve（觀念課）。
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

export default function Resources2Lesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "2027 版底盤範例看 WPILib latest 文件與對應年份範例；YAGSL 等社群函式庫文件已先行 2027 版，2026 專案要用舊版文件與對應 vendordep。",
        "底盤種類與讀範例的方法不分版，差別只在 API 名稱與函式庫版本。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
      isConcept
    >
      <LessonHeader
        prerequisites={["底盤階段完成：馬達、搖桿混控、編碼器、陀螺儀、PID（wpilib-2 到 sensors-2）", "網路資源地圖（resources-1）"]}
        newConcepts={["三種底盤的官方範例位置", "讀範例專案的順序", "把範例改成自己隊的檢查清單"]}
        terms={[
          { name: "差速底盤（Differential）", definition: "左右兩側輪子速度差轉向，本課程底盤就是這種。" },
          { name: "麥克納姆（Mecanum）", definition: "四顆斜滾輪輪子，可橫移；WPILib 有 MecanumDrive 類別。" },
          { name: "Swerve", definition: "每顆輪子可獨立轉向＋驅動，能任意方向移動；結構與程式都最複雜。" },
          { name: "運動學（Kinematics）", definition: "把「車要怎麼動」換算成「每顆輪子轉多快、朝哪」的數學，WPILib 有對應類別。" },
        ]}
        outcome="知道差速、麥克納姆、Swerve 的範例各去哪找，並能把範例讀懂、改成自己隊的參數與硬體。"
        minutes="約 15 分鐘。連結可點開對照，建議打開一個範例專案邊看邊做。"
        spiral={[
          { concept: "Arcade Drive 混控", fromLessonId: "wpilib-3", fromLabel: "wpilib-3 搖桿與 Arcade Drive", how: "你手寫的混控，在官方範例裡是 DifferentialDrive 一行呼叫" },
          { concept: "PID 與里程計", fromLessonId: "sensors-2", fromLabel: "sensors-2 PID 入門完整版", how: "範例 DifferentialDriveBot 把編碼器＋陀螺儀＋PID 組成完整底盤" },
        ]}
        pretest={
          <ChallengeShell title="開場問題：想看 Swerve 範例" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={<p>隊上考慮明年換 Swerve 底盤，想先看程式長什麼樣。最該先看哪個？</p>}
              options={[
                { text: "隨便找一支 YouTube 影片看機器人跑", feedback: "影片看不到程式結構，也不知道用的函式庫版本。" },
                { text: "依你們的硬體選：REV 模組看 MAXSwerve 範本，CTRE 硬體看 Phoenix 範例或 Tuner 產生器", feedback: "正確。Swerve 範例與硬體綁很緊，先對硬體再讀程式。" },
                { text: "把差速底盤程式改幾個數字就好", feedback: "Swerve 每顆輪子要轉向控制與運動學換算，結構完全不同。" },
              ]}
              answerIndex={1}
              hints={["Swerve 模組是哪家硬體，範例就看哪家。"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：三種底盤的範例位置">
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>差速</strong>：WPILib 範例 ArcadeDrive／TankDrive（基本混控）、DifferentialDriveBot（編碼器＋陀螺儀里程計＋PID）。CTRE 硬體另有 Phoenix 範例 ArcadeDrive、CommandBasedDrive。</li>
            <li><strong>麥克納姆</strong>：WPILib 範例 MecanumDrive（基本）、GyroMecanum（場地定向）、MecanumBot（里程計＋PID）。</li>
            <li><strong>Swerve</strong>：WPILib 範例 SwerveBot（自己組運動學＋每模組 PID，沒有現成 SwerveDrive 類別）；REV 模組用 MAXSwerve Java 範本；CTRE 硬體用 Phoenix Tuner X 的 Swerve Project Generator 產生專案；社群函式庫 YAGSL 用 JSON 描述硬體產生 SwerveDrive。</li>
            <li><strong>自動路徑</strong>：底盤能跑之後，PathPlanner 做路徑規劃與自動程序，文件與範例整合說明齊全。</li>
          </ul>
          <ResourceLinks
            items={[
              { label: "WPILib 範例程式庫", url: "https://github.com/wpilibsuite/allwpilib/tree/main/wpilibjExamples", note: "找 ArcadeDrive、DifferentialDriveBot、MecanumDrive、SwerveBot" },
              { label: "REV MAXSwerve Java 範本", url: "https://github.com/REVrobotics/MAXSwerve-Java-Template", note: "四顆 MAXSwerve 模組官方範本" },
              { label: "CTRE Phoenix6 範例", url: "https://github.com/CrossTheRoadElec/Phoenix6-Examples", note: "ArcadeDrive、SwerveWithPathPlanner 等" },
              { label: "CTRE Tuner Swerve 產生器文件", url: "https://v6.docs.ctr-electronics.com/en/stable/docs/tuner/tuner-swerve/index.html", note: "用 Phoenix Tuner X 產生 Swerve 專案" },
              { label: "YAGSL 文件", url: "https://docs.yagsl.com/", note: "社群 Swerve 函式庫，注意文件版本年份" },
              { label: "PathPlanner 文件", url: "https://pathplanner.dev", note: "路徑規劃與自動程序整合" },
            ]}
          />
        </ConceptCard>

        <ConceptCard title="觀念 2：讀範例專案的順序">
          <ol className="list-decimal space-y-1 pl-5">
            <li>先看 README：範例需要什麼硬體、哪個 WPILib 年份、怎麼部署。</li>
            <li>看 Constants：CAN ID、尺寸、PID、齒比等參數集中在哪，先知道哪些要改。</li>
            <li>看 RobotContainer：子系統怎麼建立、按鈕怎麼綁、預設指令是什麼。</li>
            <li>看底盤子系統：馬達怎麼建、periodic 做什麼、混控或運動學在哪算。</li>
            <li>最後看指令：自動與手動操作怎麼呼叫子系統。</li>
          </ol>
          <p className="text-sm">不要從第一個檔案逐行讀到尾；先抓結構，再鑽細節。看不懂的類別用 API 文件查（resources-1）。</p>
        </ConceptCard>

        <ConceptCard title="觀念 3：改成自己隊的檢查清單">
          <ul className="list-disc space-y-1 pl-5">
            <li>CAN ID 改成自己接線的編號，馬達型號與控制器對不對。</li>
            <li>馬達方向（inverted）與編碼器方向逐顆確認，架高輪子低速測試。</li>
            <li>底盤尺寸、輪徑、齒比、模組位置換成自己量測值。</li>
            <li>PID／前饋是範例示範值，不可直接上車；依自己機器人重新調（sensors-2 的調參紀律）。</li>
            <li>函式庫版本：WPILib 年份與 vendordep 版本與自己專案一致（resources-3）。</li>
            <li>先在範例專案原樣部署測試，再逐段搬進隊上程式，每搬一段 commit 一次（git-1a）。</li>
          </ul>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例" title="範例：範例 Constants 要改什麼">
        <AnnotatedExample
          lines={[
            { code: "public static final int kLeftMotorId = 1;", note: "CAN ID：改成自己接線編號" },
            { code: "public static final double kWheelDiameterMeters = 0.1524;", note: "輪徑：換自己量測值" },
            { code: "public static final double kDriveKp = 0.5;", note: "PID 是示範值，依自己機器人重調" },
            { code: "public static final boolean kRightInverted = true;", note: "馬達方向：架高低速逐顆確認" },
          ]}
        />
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：找對範例、改對參數">
        <ChallengeShell title="情境判斷 1：差速進階" minutes="2 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={<p>你的差速底盤已能手動開，想學編碼器＋陀螺儀里程計與 PID 速度控制。看哪個範例？</p>}
            options={[
              { text: "WPILib 範例 DifferentialDriveBot", feedback: "正確。它正是差速底盤加里程計與 PID 的完整範例。" },
              { text: "REV MAXSwerve 範本", feedback: "那是 Swerve 模組範本，底盤種類不同。" },
              { text: "MecanumDrive 範例", feedback: "麥克納姆的混控與運動學和差速不同。" },
            ]}
            answerIndex={0}
            hints={["範例名字裡有底盤種類。"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ChallengeShell title="情境判斷 2：Swerve 沒有現成類別" minutes="2 分鐘" done={done[2]}>
          <ChoiceChallenge
            question={<p>關於 WPILib 的 Swerve 支援，下列何者正確？</p>}
            options={[
              { text: "有 SwerveDrive 類別，一行就能開", feedback: "沒有。WPILib 提供運動學與里程計類別，模組控制要自己組，或用廠商/社群函式庫。" },
              { text: "WPILib 提供 SwerveDriveKinematics 等零件，模組 PID 與整合要自己組（SwerveBot 範例示範）", feedback: "正確。所以實務上多用 MAXSwerve 範本、CTRE 產生器或 YAGSL 起步。" },
              { text: "WPILib 完全不支援 Swerve", feedback: "有運動學、里程計與範例，只是沒有一鍵類別。" },
            ]}
            answerIndex={1}
            hints={["差速有 DifferentialDrive，Swerve 有對應的一鍵類別嗎？"]}
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="排序：讀範例的順序" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>把讀一個底盤範例專案的順序排好，移除干擾行。</p>}
            lines={[
              "看 README：硬體需求與 WPILib 年份",
              "看 Constants：CAN ID、尺寸、PID 在哪",
              "看 RobotContainer：子系統與按鈕綁定",
              "看底盤子系統：混控或運動學怎麼算",
              "看指令：手動與自動怎麼呼叫",
            ]}
            distractor="從第一個檔案逐行讀到最後一個檔案"
            hints={["先抓結構，再鑽細節。"]}
            successText="正確。README→Constants→RobotContainer→子系統→指令，先地圖後細節。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="情境判斷 3：範例 PID 直接上車？" minutes="2 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={<p>範例裡的 PID 與前饋數字，能直接用在你們的機器人上嗎？</p>}
            options={[
              { text: "可以，官方範例的數字最準", feedback: "範例常數是示範值，對應的是範例的硬體與重量，你們的機器人不同。" },
              { text: "不行，要依自己底盤尺寸、齒比與重量重新量測與調參", feedback: "正確。CAN ID、方向、尺寸、PID 都要換成自己隊的並實測。" },
              { text: "把數字全部乘以二就好", feedback: "沒有這種換算；要照調參流程逐項測。" },
            ]}
            answerIndex={1}
            hints={["範例的機器人和你們的機器人一樣重嗎？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="情境判斷 4：搬程式的節奏" minutes="2 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={<p>想把範例的底盤功能搬進隊上程式，較好的做法是？</p>}
            options={[
              { text: "整個範例專案複製過來，改隊名就上場", feedback: "CAN ID、尺寸、PID 全是範例的，上車很危險，也學不到東西。" },
              { text: "先原樣部署範例確認能跑，再逐段搬、每段測試並 commit", feedback: "正確。小步搬移加版本紀錄，出問題知道是哪一段。" },
              { text: "只抄 periodic 裡的幾行，其他不用看", feedback: "Constants 與建立方式沒對齊，抄幾行通常編譯不過或行為不對。" },
            ]}
            answerIndex={1}
            hints={["回想 git-1a 的小步 commit。"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "DifferentialDrive / MecanumDrive", parts: "WPILib 混控類別", role: "差速與麥克納姆有現成混控；Swerve 沒有一鍵類別" },
          { code: "SwerveDriveKinematics", parts: "WPILib 運動學", role: "車體速度換算成每模組的輪速與角度" },
          { code: "Constants.java", parts: "範例參數檔", role: "CAN ID、尺寸、PID 集中處，改範例先改這裡" },
          { code: "TunerConstants.java", parts: "CTRE 產生器輸出", role: "Tuner 量測產生的 Swerve 硬體常數，換進範例專案" },
        ]}
        errors={[
          { message: "範例部署後輪子方向亂轉", meaning: "馬達 inverted、編碼器方向或模組角度偏移沒改成自己隊的；架高低速逐顆確認。" },
          { message: "里程計數字差很多", meaning: "輪徑、齒比或底盤尺寸還是範例值；換成自己量測值。" },
        ]}
      />

      <ReviewSection
        checks={[
          "三種底盤的範例各去哪找？",
          "讀範例專案的順序是什麼？",
          "把範例改成自己隊的，至少要改哪五項？",
        ]}
        spiralNote="你手寫的 Arcade 混控與 PID（wpilib-3、sensors-2）在範例裡組裝成完整底盤；下一階段進球機構同樣可以找範例對照。"
        nextLesson="ir-3 進球機構——把地上的球吸進來，之後機構程式也能用這課方法找範例。"
      />
    </InteractiveShell>
  );
}

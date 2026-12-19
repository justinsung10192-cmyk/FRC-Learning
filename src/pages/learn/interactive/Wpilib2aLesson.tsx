// wpilib-2a 橋接：看懂 starter 骨架（觀念課，修課5→6 斷崖）。
import {
  AnnotatedExample,
  ChallengeShell,
  ChoiceChallenge,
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

const TOTAL = 5;

export default function Wpilib2aLesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  const is2027 = edition === "2027";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "套件由 edu.wpi.first.* 改為 org.wpilib.*：SubsystemBase 在 org.wpilib.command2。",
        "控制器由 roboRIO 換成 Systemcore；馬達建立要指明 CAN 匯流排：new SparkMax(CANPort.CAN_S0, 1, MotorType.kBrushless)（埠名示意）。",
        "SmartDashboard 改 Telemetry（方法名暫沿用 getNumber/putNumber，示意）。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
      isConcept
    >
      <LessonHeader
        prerequisites={["類別、建構子、方法（java-3a～java-4）", "Git 存版本（git-1a～git-1）"]}
        newConcepts={["package / import：檔案地址與借用類別", "extends / @Override：繼承與覆寫標籤", "CAN ID 與 final 骨架欄位"]}
        terms={[
          { name: "package", definition: "檔案的地址（套件），必須跟資料夾對應，骨架不用改。" },
          { name: "import", definition: "借用別人寫好的類別，例如廠商的馬達類別。" },
          { name: "extends（繼承）", definition: "「是一種」關係：DriveSubsystem 是一種 SubsystemBase，自動擁有被排程呼叫的能力。" },
          { name: "CAN", definition: "機器人內部裝置共用的通訊線，每台裝置有編號（CAN ID）。" },
          { name: "starter", definition: "每課給你的起始程式骨架，你只填指定的方法內容。" },
        ]}
        outcome="能逐行說出 starter 哪些是骨架、哪裡要自己寫，並認得 package/import/extends/@Override/CAN ID。"
        minutes="約 15 分鐘，手機就能做完所有小關卡。"
        spiral={[
          { concept: "類別與建構子", fromLessonId: "java-3a", fromLabel: "java-3a 類別與物件", how: "DriveSubsystem 就是一個類別，建構子做出生設定" },
          { concept: "方法呼叫", fromLessonId: "java-4a", fromLabel: "java-4a 方法、參數與回傳", how: "periodic() 是框架呼叫你的方法，和你呼叫別人相反" },
          { concept: "final 常數", fromLessonId: "java-1a", fromLabel: "java-1a 變數與型別入門", how: "馬達 field 用 final：指定後不再更換" },
        ]}
        pretest={
          <ChallengeShell title="開場問題＋螺旋複習" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  螺旋複習 java-4：框架呼叫你的方法（teleopPeriodic）當時只提了一句。
                  現在正式跨到機器人程式，先猜：starter 一整頁程式，你要寫的是哪部分？
                </p>
              }
              options={[
                { text: "全部都要自己寫，骨架只是範例", feedback: "不用。大部分是骨架，你只填 periodic() 裡的邏輯——本課逐行分清。" },
                { text: "只有 periodic() 裡面的邏輯，其餘是骨架", feedback: "正確。認得骨架就不會被一整頁程式嚇到。" },
                { text: "什麼都不用寫，機器人自己會動", feedback: "骨架只給形狀，控制邏輯要你寫，下一課就寫馬達控制。" },
              ]}
              answerIndex={1}
              hints={["回想 java-3：狀態、行為、建構子——starter 裡哪個方法是行為入口？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：package 是地址，import 是借用">
          <p>
            <code className="font-mono">package frc.robot.subsystems;</code>
            是檔案的地址，必須跟資料夾對應，骨架不用改。
            <code className="font-mono">import</code> 是借用別人寫好的類別：
            SparkMax 是 REV 公司寫的馬達控制器類別，
            {is2027 ? "SubsystemBase 在 org.wpilib.command2" : "SubsystemBase 是 WPILib 寫的子系統基底類別"}
            ——你不用自己寫馬達驅動。java-1 照抄的 import java.util.* 也是同一個意思。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 2：extends 繼承，@Override 標籤">
          <p>
            <code className="font-mono">class DriveSubsystem extends SubsystemBase</code>
            表示 DriveSubsystem「是一種」SubsystemBase，自動擁有被排程器每 20ms
            呼叫 periodic() 的能力。你只負責填 periodic() 內容。
            <code className="font-mono">@Override</code> 是貼在方法上的標籤，
            告訴編譯器「我要覆寫基底類別的 periodic()」，寫錯字編譯器會提醒。骨架，不用改。
          </p>
        </ConceptCard>

        <ChallengeShell title="預測：@Override 抓錯字" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <p>
                把 periodic 誤寫成 periodc，上面有 @Override。會發生什麼事？
              </p>
            }
            options={[
              { text: "編譯錯誤，提醒你方法名跟基底類別對不上", feedback: "正確。@Override 就是讓編譯器幫你抓這種錯字。" },
              { text: "程式正常跑，只是 periodic 永遠不被呼叫", feedback: "沒有 @Override 時會這樣安靜地失效；有標籤編譯器會擋下。" },
              { text: "馬達會反轉", feedback: "和馬達方向無關，是方法名對不上的編譯檢查。" },
            ]}
            answerIndex={0}
            hints={["@Override 在向編譯器宣告什麼？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：CAN ID 與 final 骨架欄位">
          <p>
            <Term name="CAN ID" definition="每台裝置在 CAN 通訊線上的編號，程式靠編號找到對的馬達，就像教室座號。" />
            ：左馬達 1 號、右馬達 2 號。
            <code className="font-mono">private final SparkMax leftMotor</code>
            裡 final 表示指定後不再更換（左馬達永遠是那顆），private 是封裝（螺旋 java-3）。
            建構子裡的右馬達反轉設定也是骨架，下一課觀念卡會講為什麼。
          </p>
          <p className="text-sm">
            硬體詞彙先認得：roboRIO{is2027 ? "（2027 換 Systemcore）" : ""}是機器人主控制器、
            Driver Station 是駕駛站軟體、SmartDashboard{is2027 ? "（2027 改 Telemetry）" : ""}
            是儀表板。之後每課首次出現都會再解釋。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整 starter 逐行解剖">
        <AnnotatedExample
          lines={[
            { code: "package frc.robot.subsystems;", note: "檔案地址，骨架" },
            { code: "" },
            { code: "import com.revrobotics.spark.SparkMax;", note: "借用廠商馬達類別，骨架" },
            {
              code: is2027
                ? "import org.wpilib.command2.SubsystemBase;"
                : "import edu.wpi.first.wpilibj2.command.SubsystemBase;",
              note: is2027 ? "2027 套件 org.wpilib（alpha）" : "借用 WPILib 子系統基底類別",
            },
            { code: "" },
            { code: "public class DriveSubsystem extends SubsystemBase {", note: "宣告類別＋繼承" },
            {
              code: is2027
                ? "  private final SparkMax leftMotor = new SparkMax(CANPort.CAN_S0, 1, MotorType.kBrushless);"
                : "  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);",
              note: is2027 ? "左馬達，CAN 匯流排＋ID 1（埠名示意）" : "左馬達物件，CAN ID 1",
            },
            {
              code: is2027
                ? "  private final SparkMax rightMotor = new SparkMax(CANPort.CAN_S0, 2, MotorType.kBrushless);"
                : "  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);",
              note: "右馬達物件，CAN ID 2",
            },
            { code: "" },
            { code: "  public DriveSubsystem() {", note: "建構子：出生設定（螺旋 java-3）" },
            { code: "    // 右馬達反轉設定（骨架，已幫你寫好）", note: "為什麼反轉，下一課講" },
            { code: "  }" },
            { code: "" },
            { code: "  @Override", note: "覆寫標籤，骨架" },
            { code: "  public void periodic() {", note: "★ 你要寫的地方：每 20ms 執行" },
            { code: "    // TODO：讀誤差 → 算 power → 給左右馬達" },
            { code: "  }" },
            { code: "}" },
          ]}
        />
        <p className="rounded-xl bg-muted p-3 text-sm">
          一句話總結：<strong>你只需要寫 periodic() 裡面的邏輯</strong>，
          其他都是骨架。之後每一課都是同一個形狀，認得一次就好。
        </p>
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡">
        <ChallengeShell title="填空：認得骨架部件" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={<p>補上繼承關鍵字與覆寫標籤。</p>}
            template={`public class DriveSubsystem ___ SubsystemBase {
  ___
  public void periodic() { }
}`}
            blanks={[
              { accept: ["extends"], placeholder: "關鍵字", wrongHint: "「是一種」繼承關係的關鍵字是 extends。" },
              { accept: ["@Override", "Override"], placeholder: "標籤", wrongHint: "覆寫標籤是 @Override，貼在方法上面一行。" },
            ]}
            hints={["繼承用 extends；標籤以 @ 開頭。"]}
            successText="正確。extends 繼承能力、@Override 讓編譯器抓錯字。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：組出 starter 形狀" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>把 starter 的段落排成正確順序，移除干擾行。</p>}
            lines={[
              "package frc.robot.subsystems;",
              "import com.revrobotics.spark.SparkMax;",
              "public class DriveSubsystem extends SubsystemBase {",
              "  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);",
              "  @Override public void periodic() { }",
              "}",
            ]}
            distractor="public static void main(String[] args) { }"
            hints={[
              "地址→借用→類別→欄位→方法。",
              "干擾行是判題小程式的 main；機器人子系統沒有 main，框架呼叫 periodic。",
            ]}
            successText="正確。機器人程式沒有 main 入口，排程器呼叫 periodic——和判題小程式最大的不同。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="預測：CAN ID 寫錯" minutes="1 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                左馬達實際接在 CAN ID 1，程式寫 new SparkMax(3, …)。會發生什麼事？
              </p>
            }
            options={[
              { text: "左馬達不動，程式在跟 3 號裝置說話", feedback: "正確。CAN ID 就像座號，叫錯號碼對方不會回應。實機調整第一檢查項。" },
              { text: "馬達自動改編號配合程式", feedback: "硬體編號是設定好的，不會自動配合程式。" },
              { text: "編譯錯誤", feedback: "編譯會通過；這是接線/設定問題，要上實機才發現——所以匯出 README 要逐項核對。" },
            ]}
            answerIndex={0}
            hints={["程式靠什麼找到對的馬達？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "package frc.robot.subsystems;", parts: "package 地址", role: "檔案住哪個資料夾，骨架" },
          { code: "import ...SparkMax;", parts: "import 類別全名", role: "借用別人寫好的類別" },
          { code: "extends SubsystemBase", parts: "extends 基底類別", role: "繼承被排程呼叫的能力" },
          { code: "@Override", parts: "標籤", role: "宣告覆寫，寫錯字編譯器抓" },
          { code: "private final SparkMax leftMotor", parts: "private／final／型別／名", role: "封裝＋指定後不更換的馬達欄位" },
          { code: "new SparkMax(1, MotorType.kBrushless)", parts: "new／建構子／CAN ID／種類", role: "建立馬達物件" },
        ]}
        errors={[
          { message: "method does not override", meaning: "@Override 下方法名拼錯，跟基底類別對不上。" },
          { message: "馬達不動", meaning: "先查 CAN ID 與接線，再懷疑程式邏輯。" },
        ]}
      />

      <ReviewSection
        checks={[
          "starter 哪些是骨架、哪裡要你寫？",
          "package、import、extends、@Override 各是什麼？",
          "CAN ID 寫錯會怎樣？",
        ]}
        spiralNote="類別/建構子（java-3a/3）、方法呼叫（java-4a）、final（java-1a）全部在 starter 螺旋重現。下一課開始寫 periodic 裡的真控制邏輯。"
        nextLesson="wpilib-2 馬達控制器——讓機器人直行 3 公尺停在定點。"
      />
    </InteractiveShell>
  );
}

// sensors-4a Limelight 入門（觀念課，階段 4，新序 27）。
// 完成判定＝小關卡全過（含 tv 閃斷練習，修原教考落差：tv 只讀不練）。
// 下一課 sensors-4 tx 比例瞄準正式驗收。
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
import { LimelightAimPlayground } from "./playgrounds";

const TOTAL = 6;

export default function Sensors4aLesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  const is2027 = edition === "2027";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "2027 視覺改 LimelightLib 2（alpha），讀值 API 以正式版為準；tv/tx/ty 概念與符號慣例相同。",
        "NetworkTables 概念兩版相同，2027 套件 org.wpilib.*。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
      isConcept
    >
      <LessonHeader
        prerequisites={["射球序列（command-3）", "感測器讀值（sensors-1）", "boolean 判斷（java-1a/2a）"]}
        newConcepts={["tv/tx/ty 三個數值的分工與符號", "NetworkTables 讀值寫法", "tv 檢查：先確認資料有效再使用"]}
        terms={[
          { name: "Limelight", definition: "機器人視覺感測器：辨識目標反光膠帶，經 NetworkTables 交出 tv/tx/ty。" },
          { name: "tv", definition: "有沒有看到目標：1 看到、0 沒看到。沒看到時 tx/ty 不可信。" },
          { name: "tx", definition: "水平偏移角（度）：目標在右邊為正、左邊為負，接近 0 代表正前方。" },
          { name: "ty", definition: "垂直偏移角（度）：目標在光軸上方為正，用來推算距離（ir-2）。" },
          { name: "NetworkTables", definition: "WPILib 資料交換機制，像全機器人共用公告欄：表格→欄位 key→數值。" },
        ]}
        outcome="讀出 tv/tx/ty 並寫對 tv 檢查：沒看到目標就不瞄準、不射球。"
        minutes="約 18 分鐘，含瞄準試玩。手機可以全部做完。"
        spiral={[
          { concept: "感測器讀值", fromLessonId: "sensors-1", fromLabel: "sensors-1 編碼器", how: "讀值從編碼器換成視覺，通則不變：先確認有效再使用" },
          { concept: "boolean 守門", fromLessonId: "java-2a", fromLabel: "java-2a 條件判斷", how: "tv 檢查就是 if 守門，同 feed 到速條件" },
          { concept: "String key", fromLessonId: "git-1", fromLabel: "git-1 格式約定與 String", how: "getEntry(\"tx\") 的字串 key 打錯就讀不到值" },
          { concept: "符號慣例", fromLessonId: "sensors-3", fromLabel: "sensors-3 陀螺儀", how: "tx 正負與陀螺儀角度同樣要先驗證方向" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  🌀 螺旋複習 sensors-1：編碼器讀值要先換算才有意義。
                  Limelight 讀值使用前，第一件事是什麼？
                </p>
              }
              options={[
                {
                  text: "先檢查 tv 是否看到目標，確認 tx/ty 是有效資料",
                  feedback: "正確。先確認資料有效，再使用資料——所有感測器的通則。",
                },
                {
                  text: "直接拿 tx 算轉向，越快越好",
                  feedback: "tv=0 時 tx 是舊值或 0，拿來轉會亂轉或誤判對準。",
                },
                {
                  text: "先把飛輪加速到滿",
                  feedback: "飛輪是射球的事，瞄準資料有效性要先確認。",
                },
                {
                  text: "把 tx 乘以 473",
                  feedback: "473 是飛輪每伏特轉速，與視覺角度無關。",
                },
              ]}
              answerIndex={0}
              hints={["沒看到目標時，tx 還可信嗎？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="opening" step="開場問題" title="先想一想：機器人停的位置每次不同，怎麼對準目標？">
        <p>
          射手能射了，但目標很少剛好在正前方。這課給機器人裝眼睛：
          Limelight 看到目標後告訴程式「目標在右邊 14 度」，
          程式轉向把這個角度變小到接近 0，就是對準。
          但眼睛也有看不到的時候——先學會分辨「看到」與「沒看到」。
        </p>
      </LessonSection>

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：tv/tx/ty 分工與符號">
          <p>
            <Term name="tv" definition="1=看到目標、0=沒看到。第一個檢查永遠是它。" />
            管有沒有看到；
            <Term name="tx" definition="水平偏移角：右正左負，接近 0 對準。驗收起始 +14 度。" />
            管左右瞄準；
            <Term name="ty" definition="垂直偏移角：用來估距離，ir-2 正式用。" />
            管上下估距。本課驗收 ty 固定 6.2（距離固定），
            下一階段 ir-2 用 ty 算距離選轉速——三個數值各有分工，別混用。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 2：NetworkTables 讀值寫法">
          <p>
            先拿到表格，再用 key 名稱讀欄位：
          </p>
          <CodeBlock
            label="最小範例"
            code={`private final NetworkTable limelight =
    NetworkTableInstance.getDefault().getTable("limelight");

double tv = limelight.getEntry("tv").getDouble(0);
double tx = limelight.getEntry("tx").getDouble(0);
double ty = limelight.getEntry("ty").getDouble(0);`}
          />
          <p>
            <code className="font-mono">getDouble(0)</code> 的 0 是讀不到時的預設值
            （同 SmartDashboard.getNumber 第二參數）。
            key 字串打錯（"TX"、"txx"）不會報錯，只會永遠讀到預設值 0——
            螺旋 git-1 String 精確比對，key 要逐字對。
          </p>
        </ConceptCard>

        <LimelightAimPlayground />

        <ConceptCard title="觀念 3：tv 檢查——閃斷時怎麼辦">
          <p>
            瞄準中目標可能短暫消失（被擋住、反光角度變了），tv 變 0。
            這時 tx 可能是舊值或 0：正確反應是<strong>轉向歸零、暫停射球</strong>，
            等目標重新出現再繼續，不能用消失前的 tx 硬轉硬射。
            試玩裡切 tv=0 看輸出歸零，就是這個守門。
            誠實說明：下方 sensors-4 模擬驗收以 tx 與轉速判定（tv 固定看到），
            tv 檢查在本課小關卡練到，實機上場必查——沒檢查 tv 是實戰最常見的瞄準 bug。
          </p>
          <CodeBlock
            label="最小範例"
            code={`if (tv == 0) {
  drive.arcadeDrive(0, 0, false);  // 沒看到：停轉向
  indexerMotor.${is2027 ? "setThrottle" : "set"}(0);          // 不射球
} else {
  // 看到目標：用 tx 比例瞄準（下一課）
}`}
          />
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：讀值＋tv 守門（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "double tv = limelight.getEntry(\"tv\").getDouble(0);", note: "先讀有沒有看到" },
            { code: "double tx = limelight.getEntry(\"tx\").getDouble(0);", note: "水平偏移角" },
            { code: "double ty = limelight.getEntry(\"ty\").getDouble(0);", note: "垂直偏移角（估距用）" },
            { code: "if (tv == 0) {", note: "沒看到目標" },
            { code: "  drive.arcadeDrive(0, 0, false);", note: "停轉向，不亂轉" },
            { code: `  indexerMotor.${is2027 ? "setThrottle" : "set"}(0);`, note: "不射球" },
            { code: "  return;", note: "這一圈到此為止" },
            { code: "}", note: "看到目標才往下用 tx" },
            { code: "// 下一課：z = -tx * 增益 比例瞄準", note: "符號下課拆解" },
          ]}
        />
        {is2027 && (
          <p className="text-sm leading-relaxed">
            2027 版（alpha）：LimelightLib 2 提供讀值 API，tv/tx/ty 概念與守門邏輯相同。
          </p>
        )}
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：讀值與 tv 守門">
        <ChallengeShell title="填空：NetworkTables 讀值" minutes="2 分鐘" done={done[1]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：表格名、tx 的 key、預設值。</p>}
            template={`NetworkTable limelight =
    NetworkTableInstance.getDefault().getTable("___");
double tx = limelight.getEntry("___").getDouble(___);`}
            blanks={[
              { accept: ["limelight"], placeholder: "表格名", wrongHint: "Limelight 預設表格名就是裝置名。" },
              { accept: ["tx"], placeholder: "欄位 key", wrongHint: "水平偏移角的 key，小寫。" },
              { accept: ["0"], placeholder: "預設值", wrongHint: "讀不到時回傳什麼最安全？" },
            ]}
            hints={["limelight、tx、0。"]}
            successText="正確。表格→key→預設值三件套。"
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ChallengeShell title="情境：tv 閃斷" minutes="1 分鐘" done={done[2]}>
          <ChoiceChallenge
            question={
              <p>
                瞄準到 tx = 0.5°、飛輪已就緒，正要射球時 tv 變 0（目標被擋住）。
                程式該怎麼做？
              </p>
            }
            options={[
              {
                text: "暫停射球、轉向歸零，等 tv 回到 1 重新確認對準再射",
                feedback: "正確。tv=0 時 tx 不可信，0.5° 可能是舊值；硬射就是賭運氣。",
              },
              {
                text: "立刻射，剛才已經對準了",
                feedback: "目標消失代表位置資訊失效，機器人可能已被推偏。",
              },
              {
                text: "用 tx = 0.5 繼續轉向並射球",
                feedback: "舊 tx 繼續用正是 tv 檢查要防的 bug。",
              },
              {
                text: "把增益開最大掃描",
                feedback: "掃描尋找可以慢慢來，開最大會亂轉失去方向感。",
              },
            ]}
            answerIndex={0}
            hints={["先確認資料有效——現在資料有效嗎？"]}
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="診斷：key 打錯字" minutes="1 分鐘" done={done[3]}>
          <ChoiceChallenge
            question={
              <p>
                學員寫 <code className="font-mono">getEntry("TX")</code>（大寫），
                tx 永遠讀到 0，程式以為已對準直接射球。為什麼沒報錯？
              </p>
            }
            options={[
              {
                text: "NetworkTables key 區分大小寫，找不到欄位就回傳預設值 0，不報錯",
                feedback: "正確。字串 key 逐字比對（螺旋 git-1），打錯默默讀預設值最難查。",
              },
              {
                text: "Java 自動把大寫轉小寫",
                feedback: "不會自動轉，key 是普通字串精確比對。",
              },
              {
                text: "Limelight 壞了",
                feedback: "裝置正常，是程式讀錯欄位名。",
              },
              {
                text: "tx 本來就該是 0",
                feedback: "起始 tx = +14，讀到 0 代表沒讀到真值。",
              },
            ]}
            answerIndex={0}
            hints={["getDouble(0) 的預設值什麼時候會被回傳？"]}
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：瞄準前檢查流程" minutes="2 分鐘" done={done[4]}>
          <ParsonsChallenge
            intro={<p>把每圈瞄準前的檢查排回順序。有一行干擾行要移除。</p>}
            lines={[
              "讀 tv：確認有沒有看到目標",
              "tv = 0 就停轉向、不射球，這一圈結束",
              "讀 tx：確認水平偏移角",
              "用 tx 算比例轉向（下一課）",
            ]}
            distractor="先射球再看 tv，射完再說"
            hints={["先有效性、再使用。", "干擾行違反先確認再動作。"]}
            successText="正確。tv 永遠第一個檢查。"
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="螺旋變形：tx 符號判讀" minutes="1 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                🌀 螺旋變形（sensors-3 符號慣例＋本課）：讀到 tx = −8°、tv = 1。
                目標在哪邊？機器人該往哪轉？
              </p>
            }
            options={[
              {
                text: "目標在左邊 8 度，往左轉讓 tx 回到 0 附近",
                feedback: "正確。tx 右正左負，瞄準就是把 tx 趨近 0。",
              },
              {
                text: "目標在右邊，往右轉",
                feedback: "符號反了：負值是左邊，往右轉 tx 只會更負、越偏越遠。",
              },
              {
                text: "已對準，直接射球",
                feedback: "|tx| = 8 遠大於對準門檻 1 度。",
              },
              {
                text: "距離 8 公尺，先加速飛輪",
                feedback: "tx 是角度不是距離，距離看 ty。",
              },
            ]}
            answerIndex={0}
            hints={["tx 正負慣例：右正左負。"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "NetworkTableInstance.getDefault().getTable(\"limelight\")", parts: "拿表格", role: "連到 Limelight 公告欄" },
          { code: "limelight.getEntry(\"tv\").getDouble(0)", parts: "讀 tv", role: "有沒有看到目標，先檢查" },
          { code: "limelight.getEntry(\"tx\").getDouble(0)", parts: "讀 tx", role: "水平偏移角，瞄準誤差" },
          { code: "limelight.getEntry(\"ty\").getDouble(0)", parts: "讀 ty", role: "垂直偏移角，估距用" },
          { code: "if (tv == 0) { 停轉向、不射球 }", parts: "tv 守門", role: "資料無效不使用" },
        ]}
        errors={[
          { message: "沒看到目標還亂轉", meaning: "沒檢查 tv，拿舊 tx 算轉向。" },
          { message: "tx 永遠是 0 以為已對準", meaning: "key 打錯字讀到預設值，逐字核對 \"tx\"。" },
          { message: "目標消失還硬射", meaning: "tv 閃斷沒暫停射球。" },
          { message: "越轉越偏", meaning: "tx 符號判讀反了（右正左負），下一課拆 zRotation 符號。" },
        ]}
      />

      <ReviewSection
        checks={[
          "tv/tx/ty 各管什麼？符號慣例？",
          "讀值三件套（表格、key、預設值）怎麼寫？key 打錯會怎樣？",
          "tv 閃斷時程式該做什麼？",
        ]}
        spiralNote="感測器讀值（sensors-1）升級視覺、boolean 守門（java-2a）變 tv 檢查。下一課用 tx 比例轉向正式瞄準射球。"
        nextLesson="Limelight 瞄準（sensors-4）——|tx| &lt; 1°、2 球全進驗收。"
      />
    </InteractiveShell>
  );
}

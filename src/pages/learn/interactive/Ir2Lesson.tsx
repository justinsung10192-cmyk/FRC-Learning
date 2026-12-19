// ir-2 距離與角度計算（綜合課，階段 4，新序 29，含階段四螺旋綜合關）。
// 綜合挑戰＝下方模擬驗收：3 距離（2.0/3.5/5.0m）各 1 球全進（限 40 秒）。
// ty 估距 tan 公式與查表內插在本課教透練到（修原教考落差：ty 只讀不練；
// 模擬驗收直接給 DistanceM，ty 公式以小關卡＋計算器驗證，實機用 ty 估距）。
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
import { TyDistancePlayground } from "./playgrounds";

const TOTAL = 6;

export default function Ir2Lesson({ edition }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL);
  const is2027 = edition === "2027";
  const set = is2027 ? "setThrottle" : "set";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "2027 LimelightLib 2 讀 ty（alpha）；tan 估距公式、查表內插與驗收門檻相同。",
        "馬達輸出 setThrottle（示意）、套件 org.wpilib.*。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
    >
      <LessonHeader
        prerequisites={["Limelight 瞄準（sensors-4）", "飛輪守速（ir-1）", "單位換算（java-1）"]}
        newConcepts={["ty 估距：tan 公式與弧度、校準", "查表／內插：距離換目標轉速", "距離變就重算 targetRpm"]}
        terms={[
          { name: "tan（正切）", definition: "直角三角形對邊÷鄰邊。距離 = 高度差 ÷ tan(仰角+ty)。" },
          { name: "弧度（radian）", definition: "Java Math.tan 吃的單位：180° = π 弧度，角度先 Math.toRadians 轉換。" },
          { name: "查表內插", definition: "實測幾點（距離→轉速），中間距離用兩點直線比例估算。" },
          { name: "校準", definition: "用捲尺量真距離，反推修正高度/仰角常數，讓公式算得準。" },
          { name: "外推", definition: "查表範圍外用公式延伸估算，最容易失準，寧可開近再射。" },
        ]}
        outcome="用 ty 公式算距離、查表內插得 targetRpm，三個距離各射進 1 球。"
        minutes="約 25 分鐘，含估距計算器、螺旋綜合關與下方驗收。"
        spiral={[
          { concept: "單位換算", fromLessonId: "java-1", fromLabel: "java-1 運算與輸入輸出", how: "角度↔弧度換算，同 ticks↔公尺的單位紀律" },
          { concept: "飛輪轉速", fromLessonId: "ir-1", fromLabel: "ir-1 飛輪 PID 守速", how: "目標轉速不再固定 3500，依距離選 3000/3600/4200" },
          { concept: "tx 瞄準", fromLessonId: "sensors-4", fromLabel: "sensors-4 Limelight 瞄準", how: "瞄準＋到速雙條件，目標轉速換成距離算出的值" },
          { concept: "clamp 範圍", fromLessonId: "java-4", fromLabel: "java-4 static 與多載", how: "targetRpm 夾 2000–5000，防外推離譜值" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  🌀 螺旋複習 ir-1＋sensors-4：站遠一點射球，
                  飛輪目標轉速與瞄準條件要怎麼變？
                </p>
              }
              options={[
                {
                  text: "目標轉速提高（球要飛更遠），瞄準 |tx| < 1° 條件不變",
                  feedback: "正確。距離決定轉速、tx 決定方向，兩件事分開處理。",
                },
                {
                  text: "目標轉速不變，瞄準更嚴就好",
                  feedback: "方向再準，球速不夠還是掉在目標前。",
                },
                {
                  text: "目標轉速降低，遠距離球會自己加速",
                  feedback: "球飛行只會被空氣阻力減速，不會加速。",
                },
                {
                  text: "不用瞄準，轉速夠大就進",
                  feedback: "方向偏了轉速再大也射偏，雙條件缺一不可。",
                },
              ]}
              answerIndex={0}
              hints={["距離影響球速需求還是方向？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="opening" step="開場問題" title="先想一想：站 2 公尺和 5 公尺，用同一個轉速射行不行？">
        <p>
          不行：5 公尺用 3000 RPM 球掉在目標前，2 公尺用 4200 RPM 飛過頭。
          這課補最後一塊：<strong>距離 → 目標轉速</strong>。
          實機距離從 ty 估算，轉速從實測查表；模擬驗收直接給 DistanceM
          （2.0、3.5、5.0 公尺依序出現，每距離只有 1 球，打偏直接失敗），
          ty 公式在本課小關卡與計算器練到，上實機就能接上。
        </p>
      </LessonSection>

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：ty 估距——tan 公式、弧度與校準">
          <p>
            已知目標高度、鏡頭高度、鏡頭仰角，ty 是目標相對光軸的垂直偏移：
            <strong>距離 =（目標高 − 鏡頭高）÷ tan（仰角 + ty）</strong>。
            Java 的
            <Term name="Math.tan" definition="吃弧度不吃角度：Math.tan(Math.toRadians(deg))。忘記轉換是三角計算第一大 bug。" />
            要先 toRadians。常數要
            <Term name="校準" definition="捲尺量真距離→反推修正高度/仰角→再對照。量錯 1 度距離差一截。" />
            ：安裝後實測對照，算出值與捲尺差太多先查常數與單位。
          </p>
          <CodeBlock
            label="最小範例"
            code={`double angleDeg = mountAngleDeg + ty;
double distanceM = (targetHeightM - cameraHeightM)
    / Math.tan(Math.toRadians(angleDeg));`}
          />
        </ConceptCard>

        <TyDistancePlayground />

        <ChallengeShell title="填空：ty 估距公式" minutes="2 分鐘" done={done[1]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：高度差、tan 函數、角度轉弧度。</p>}
            template={`double distanceM = (targetHeightM - ___)
    / Math.___(Math.___(mountAngleDeg + ty));`}
            blanks={[
              { accept: ["cameraHeightM"], placeholder: "鏡頭高度變數", wrongHint: "高度差＝目標高減什麼？" },
              { accept: ["tan"], placeholder: "三角函數", wrongHint: "對邊÷鄰邊是哪個函數？" },
              { accept: ["toRadians"], placeholder: "轉弧度方法", wrongHint: "Math.tan 吃弧度，角度先轉換。" },
            ]}
            hints={["cameraHeightM、tan、toRadians。"]}
            successText="正確。ty 估距公式寫對了，實機就能用。"
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 2：查表／內插——距離換轉速">
          <p>
            空氣阻力、球壓縮、飛輪打滑難建模，實務用實測對照表：
            2.0m→3000、3.5m→3600、5.0m→4200 RPM，中間距離
            <Term name="內插" definition="兩實測點之間直線比例估算：r = r1 + (d−d1)/(d2−d1) × (r2−r1)。" />
            。本課模擬關係簡化成公式 targetRpm = 2200 + 400 × distanceM
            （代三距離正好得 3000/3600/4200），與查表內插等價。
            算完 clamp 2000–5000 防外推離譜值。
          </p>
          <CodeBlock
            label="最小範例"
            code={`double targetRpm = 2200 + 400 * distanceM;
targetRpm = MathUtil.clamp(targetRpm, 2000, 5000);`}
          />
        </ConceptCard>

        <ChallengeShell title="計算：查表內插" minutes="2 分鐘" done={done[2]}>
          <ChoiceChallenge
            question={
              <p>
                實測表 2.0m→3000、3.5m→3600。距離 2.75m（正中間）內插轉速是多少？
                用公式 2200 + 400 × 2.75 驗算呢？
              </p>
            }
            options={[
              {
                text: "內插 3300 RPM，公式也得 3300，兩者一致",
                feedback: "正確。中點取平均 (3000+3600)/2 = 3300；公式 2200+1100 = 3300。",
              },
              {
                text: "內插 3000 RPM，查最近的點",
                feedback: "那是查表不內插，2.75 用 3000 球會短一截。",
              },
              {
                text: "內插 3600 RPM，寧高勿低",
                feedback: "太高飛過頭；內插就是取比例中間值。",
              },
              {
                text: "算不出來，要實測每個距離",
                feedback: "內插正是為了不用測每個距離，兩點之間直線估算。",
              },
            ]}
            answerIndex={0}
            hints={["2.75 在 2.0 與 3.5 的哪個位置？轉速取同比例。"]}
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：距離變就重算——每 tick 重算 targetRpm">
          <p>
            射球三條件：對準、到速、<strong>目標轉速本身算對</strong>。
            第三個最容易漏：飛輪穩穩守住錯誤轉速照樣射偏。
            驗收射進一球後距離與 tx 重置到下一段，所以 periodic 每 tick
            都要由 DistanceM 重算 targetRpm，飛輪重新加速到新目標才 feed。
            把 targetRpm 算一次存起來用到底，是這課最常見失敗。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：距離→轉速→瞄準射球（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "double distanceM = SmartDashboard.getNumber(\"DistanceM\", 0);", note: "目前距離（實機由 ty 估距）" },
            { code: "double targetRpm = 2200 + 400 * distanceM;", note: "查表公式：2m→3000、5m→4200" },
            { code: "targetRpm = MathUtil.clamp(targetRpm, 2000, 5000);", note: "防外推離譜值" },
            { code: "double tx = limelight.getEntry(\"tx\").getDouble(0);", note: "讀瞄準誤差" },
            { code: "drive.arcadeDrive(0, MathUtil.clamp(-tx * 0.04, -0.6, 0.6), false);", note: "sensors-4 瞄準" },
            { code: "double error = targetRpm - flywheelMotor.getEncoder().getVelocity();", note: "誤差對新目標算" },
            { code: "double voltage = targetRpm / 473 + error * 0.004;", note: "前饋隨目標變" },
            { code: "flywheelMotor.setVoltage(MathUtil.clamp(voltage, 0, 12));", note: "飛輪輸出" },
            { code: "if (Math.abs(tx) < 0.7 && Math.abs(error) <= 50) {", note: "雙條件守門" },
            { code: `  indexerMotor.${set}(0.8);`, note: "feed" },
            { code: "} else {", note: "" },
            { code: `  indexerMotor.${set}(0);`, note: "等對準＋到新轉速" },
            { code: "}", note: "每 tick 重算，距離變自動跟上" },
          ]}
        />
        {is2027 && (
          <p className="text-sm leading-relaxed">
            2027 版（alpha）：LimelightLib 2 讀 ty/tx，公式與門檻不變。
          </p>
        )}
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡＋階段四螺旋綜合關">
        <ChallengeShell title="填空：距離換轉速" minutes="2 分鐘" done={done[3]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：公式起點、每公尺增量、5.0m 的目標轉速。</p>}
            template={`double targetRpm = ___ + ___ * distanceM;
// 2.0m → 3000、3.5m → 3600、5.0m → ___ RPM`}
            blanks={[
              { accept: ["2200"], placeholder: "公式起點", wrongHint: "距離 0 時的基準轉速。" },
              { accept: ["400"], placeholder: "每公尺增量", wrongHint: "距離每多 1m 轉速多多少？" },
              { accept: ["4200"], placeholder: "5.0m 轉速", wrongHint: "2200 + 400 × 5。" },
            ]}
            hints={["2200、400、4200。"]}
            successText="正確。三距離轉速都算得出來。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="診斷：距離變了還用舊轉速" minutes="1 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                學員在建構子算一次 targetRpm 存 field，periodic 直接用。
                第一距離 2.0m 命中，換 5.0m 後球全掉在目標前。為什麼？
              </p>
            }
            options={[
              {
                text: "targetRpm 停在 3000 沒重算，5.0m 需要 4200，守住錯誤轉速照樣射偏",
                feedback: "正確。距離會變，targetRpm 每 tick 重算——第三條件最容易漏。",
              },
              {
                text: "飛輪增益太小",
                feedback: "飛輪守得很穩，問題是守的目標錯了。",
              },
              {
                text: "tx 瞄準壞了",
                feedback: "方向沒問題，球是太短不是偏左右。",
              },
              {
                text: "電池沒電",
                feedback: "第一球正常，換距離才失敗，指向轉速沒重算。",
              },
            ]}
            answerIndex={0}
            hints={["球太短代表轉速不足，目標轉速有跟著距離變嗎？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="🌀 階段四螺旋綜合關：全流程排序" minutes="2 分鐘" done={done[5]}>
          <ParsonsChallenge
            intro={
              <p>
                階段四螺旋綜合關：把完整射球流程排回順序
                （tv 檢查 sensors-4a → ty 估距本課 → 查表本課 → 守速 ir-1 → 瞄準 sensors-4 → feed command-3）。
                有一行干擾行要移除。
              </p>
            }
            lines={[
              "檢查 tv：看到目標才用 tx/ty（sensors-4a）",
              "ty 估距：距離 = 高度差 ÷ tan(仰角+ty)（本課）",
              "查表內插得 targetRpm，clamp 2000–5000（本課）",
              "前饋＋回授守速，同時 tx 比例瞄準（ir-1＋sensors-4）",
              "雙條件成立（|tx|<0.7 且 |誤差|≤50）才 feed（command-3）",
            ]}
            distractor="先 feed 射球，再慢慢瞄準與加速"
            hints={["先確認看到、算距離、選轉速、守速瞄準、最後 feed。", "干擾行違反所有守門紀律。"]}
            successText="正確。階段四全流程串起來了：看見→估距→選速→守速瞄準→射球。"
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "(targetH - cameraH) / Math.tan(Math.toRadians(mount + ty))", parts: "ty 估距", role: "實機距離來源" },
          { code: "2200 + 400 * distanceM", parts: "距離換轉速", role: "查表公式版（2m→3000、5m→4200）" },
          { code: "r1 + (d-d1)/(d2-d1) * (r2-r1)", parts: "內插", role: "兩實測點之間估算" },
          { code: "MathUtil.clamp(targetRpm, 2000, 5000)", parts: "轉速限幅", role: "防外推離譜值" },
          { code: "Math.abs(tx) < 0.7 && Math.abs(error) <= 50", parts: "雙條件", role: "對準＋到新目標才 feed" },
        ]}
        errors={[
          { message: "距離算出來離譜（負的或上百公尺）", meaning: "角度沒轉弧度就丟 Math.tan，或高度常數沒校準。" },
          { message: "近距離命中、遠距離全短", meaning: "targetRpm 沒隨距離重算。" },
          { message: "轉速守得很穩球卻偏", meaning: "守住錯誤目標：查距離→轉速公式。" },
          { message: "超出查表距離硬射", meaning: "外推失準，開近一點或 clamp 後保守射。" },
        ]}
      />

      <FinalChallengeSection title="綜合挑戰：3 距離各 1 球全進（限 40 秒）">
        <p>
          在 RobotProgram.periodic() 每 tick 讀 DistanceM 重算
          targetRpm = 2200 + 400 × distanceM，tx 比例瞄準，
          雙條件（|tx| &lt; 0.7 且 |誤差| ≤ 50）才 feed。
          2.0／3.5／5.0 公尺各只有 1 球，打偏直接失敗，40 秒內三球全進。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "ty 估距公式三個常數是什麼？為什麼要 toRadians？校準怎麼做？",
          "查表內插怎麼算？公式版與內插為什麼一致？",
          "射球三條件是什麼？哪個最容易漏？",
        ]}
        spiralNote="單位換算（java-1）變弧度、飛輪轉速（ir-1）依距離選、瞄準（sensors-4）＋守門（command-3）全串。階段四完成：機器人會吸球、存球、瞄準、依距離射球。下一階段自動模式與整合匯出。"
        nextLesson="自動模式結構（wpilib-1a）——階段五觀念課。"
      />
    </InteractiveShell>
  );
}

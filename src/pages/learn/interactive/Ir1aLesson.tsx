// ir-1a 飛輪與前饋（觀念課，階段 4，新序 24）。
// 完成判定＝小關卡全過；下一課 ir-1 前饋＋PID 守速正式驗收（3500±50）。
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
import { FlywheelPlayground } from "./playgrounds";

const TOTAL = 6;

export default function Ir1aLesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  const is2027 = edition === "2027";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "2027 馬達輸出改 setThrottle（示意）、套件 org.wpilib.*（alpha）；飛輪物理與就緒窗口和 2026 相同。",
        "前饋公式（目標 RPM ÷ 每伏特轉速）兩版相同，差別只在 API 名稱。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
      isConcept
    >
      <LessonHeader
        prerequisites={["機構協調狀態機（command-2）", "PID 誤差與比例（sensors-2a/2）", "馬達輸出比例（wpilib-2）"]}
        newConcepts={["轉速 RPM 與飛輪射球原理", "前饋：用物理估算先給大致電壓", "就緒窗口 ±50 RPM 與連續穩定"]}
        terms={[
          { name: "飛輪（Flywheel）", definition: "高速旋轉的輪子：球被推進來加速後射出，飛輪轉速決定球速。" },
          { name: "RPM", definition: "每分鐘轉幾圈（revolutions per minute）。本階段目標 3500 RPM。" },
          { name: "前饋（Feedforward）", definition: "不等誤差出現，先用物理關係估算需要的輸出直接給出去。" },
          { name: "就緒窗口", definition: "轉速落在目標 ±50 RPM 內（3450–3550）且連續穩定，才算到速可射。" },
          { name: "負載損失", definition: "摩擦與負載吃掉的轉速，本模擬約 90 RPM：穩態約電壓 × 473 − 90。" },
        ]}
        outcome="算出 3500 RPM 的前饋電壓，說得出為什麼只靠前饋進不了 ±50 就緒窗口。"
        minutes="約 18 分鐘，含飛輪試玩。手機可以全部做完。"
        spiral={[
          { concept: "PID 誤差", fromLessonId: "sensors-2a", fromLabel: "sensors-2a PID 直覺", how: "誤差從位置差變成轉速差：3500 − 目前 RPM" },
          { concept: "馬達輸出", fromLessonId: "wpilib-2", fromLabel: "wpilib-2 馬達控制器", how: "輸出從 -1~1 比例升級成電壓 setVoltage，量級更精確" },
          { concept: "變數與窗口判斷", fromLessonId: "java-1a", fromLabel: "java-1a 變數與型別", how: "targetRpm 變數＋|誤差| ≤ 50 的條件判斷" },
          { concept: "感測觸發才動作", fromLessonId: "ir-3", fromLabel: "ir-3 進球機構", how: "吸到靠感測器、射球靠到速確認，都是先證明再動作" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  🌀 螺旋複習 sensors-2a：PID 的「誤差」在飛輪課變成什麼？
                </p>
              }
              options={[
                {
                  text: "目標轉速 − 目前轉速（例如 3500 − 3410 = 90 RPM）",
                  feedback: "正確。控制對象從位置換成轉速，誤差定義方式不變。",
                },
                {
                  text: "目標位置 − 目前位置（公尺）",
                  feedback: "那是底盤 PID；飛輪守的是轉速不是位置。",
                },
                {
                  text: "電壓 − 電池電壓",
                  feedback: "電壓是輸出手段，不是誤差本身。",
                },
                {
                  text: "球數 − 5",
                  feedback: "球數是 command-1 的計數，與飛輪轉速無關。",
                },
              ]}
              answerIndex={0}
              hints={["誤差永遠是「想要的 − 實際的」，想要的是什麼？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="opening" step="開場問題" title="先想一想：飛輪給滿 12 伏特射球，行不行？">
        <p>
          階段四開始組射手。球速由飛輪轉速決定：轉太慢球掉在目標前，
          轉太快飛過頭。給滿電壓轉最快，但每顆球落點都飛過目標——
          射手的功課不是「轉越快越好」，是<strong>穩穩守住目標轉速 3500 RPM</strong>。
          這一課先學守速的第一招：前饋。
        </p>
      </LessonSection>

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：轉速 RPM——飛輪守的是速度不是位置">
          <p>
            <Term name="RPM" definition="每分鐘轉幾圈。3500 RPM ≈ 每秒轉 58 圈。" />
            是飛輪的狀態量，編碼器讀得到：
            <code className="font-mono">flywheelMotor.getEncoder().getVelocity()</code>
            回傳目前 RPM（螺旋 sensors-1 感測器讀值）。
            飛輪不是一通電就到速：從靜止加速有慣性（模擬時間常數約 0.35 秒），
            每射一球還被拖慢約 450 RPM。程式要主動把轉速拉上去並守住。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 2：前饋——先用物理估算給大致電壓">
          <p>
            NEO 馬達約每伏特 473 轉，所以維持 3500 RPM 約需
            3500 ÷ 473 ≈ <strong>7.4 伏特</strong>。這就是
            <Term name="前饋" definition="不等誤差累積，先估算需要的輸出直接給。飛輪一開始就接近目標。" />
            ：不等看到誤差才反應，先給對大致電壓。
            但估算不含負載：穩態轉速約電壓 × 473 − 90，
            純前饋 7.4 V 會停在約 3410 RPM，差目標 90 RPM。
          </p>
          <CodeBlock
            label="最小範例"
            code={`double targetRpm = 3500;
double feedforwardVolts = targetRpm / 473;  // ≈ 7.4 V
flywheelMotor.setVoltage(feedforwardVolts);`}
          />
        </ConceptCard>

        <FlywheelPlayground />

        <ChallengeShell title="預測：純前饋停在哪裡" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <p>
                試玩裡電壓設 7.40 V（純前饋），轉速停在約 3410 RPM，
                誤差 90 RPM。為什麼進不了 ±50 就緒窗口？
              </p>
            }
            options={[
              {
                text: "負載損失約 90 RPM 不在前饋估算裡，要靠回授（PID）補這一截",
                feedback: "正確。前饋給起點、回授修誤差，下一課把兩者相加。",
              },
              {
                text: "電壓算錯，應該給 12 V",
                feedback: "12 V 會衝到約 5586 RPM 遠超目標，球全飛過頭。",
              },
              {
                text: "飛輪還沒加速完，再等就到 3500",
                feedback: "穩態就是停在 3410，等再久也不會自己上去——電壓不夠補負載。",
              },
              {
                text: "編碼器讀值不準",
                feedback: "讀值正確，是實際轉速真的差 90 RPM。",
              },
            ]}
            answerIndex={0}
            hints={["穩態公式：電壓 × 473 − 90，代 7.4 算算看。"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：就緒窗口——±50 且連續穩定才算到速">
          <p>
            「到速」要定義清楚：轉速落在 3450–3550（3500 ±50）內，
            而且<strong>連續穩定</strong>（下一課驗收要求穩定 1 秒）才就緒。
            只看一次達標就射很危險：感測器有雜訊，單次讀值可能剛好跳進窗口，
            實際還沒穩。判斷式就是
            <code className="font-mono">Math.abs(error) &lt;= 50</code>
            （螺旋 java-2a 條件＋java-4 Math）。
            注意射球命中容差是 ±100 RPM，但就緒窗口用更嚴的 ±50 留邊際。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：前饋＋就緒判斷（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "double targetRpm = SmartDashboard.getNumber(\"TargetRpm\", 3500);", note: "目標轉速（儀表板可調）" },
            { code: "double currentRpm = flywheelMotor.getEncoder().getVelocity();", note: "編碼器讀目前 RPM" },
            { code: "double error = targetRpm - currentRpm;", note: "誤差：想要 − 實際" },
            { code: "double feedforward = targetRpm / 473;", note: "前饋 ≈ 7.4 V" },
            { code: "flywheelMotor.setVoltage(feedforward);", note: "先給大致電壓" },
            { code: "boolean ready = Math.abs(error) <= 50;", note: "就緒窗口 ±50" },
            { code: "// ready 連續成立 1 秒才真的就緒（下一課驗收）", note: "防單次雜訊跳進窗口" },
          ]}
        />
        {is2027 && (
          <p className="text-sm leading-relaxed">
            2027 版（alpha）：儀表板讀值改 Telemetry（方法名暫沿用，示意），
            套件 org.wpilib.*；前饋公式與 ±50 窗口不變。
          </p>
        )}
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：前饋計算與就緒判斷">
        <ChallengeShell title="填空：前饋電壓公式" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：前饋公式、就緒窗口門檻、命中容差。</p>}
            template={`double feedforward = targetRpm / ___;   // 每伏特轉速
boolean ready = Math.abs(error) <= ___;  // 就緒窗口（驗收門檻）
// 射球命中容差是誤差 <= ___ RPM，就緒用更嚴的門檻留邊際`}
            blanks={[
              { accept: ["473"], placeholder: "每伏特轉速", wrongHint: "NEO 約每伏特幾轉？" },
              { accept: ["50"], placeholder: "就緒窗口", wrongHint: "3500 ± ? 驗收要求穩定 1 秒。" },
              { accept: ["100"], placeholder: "命中容差", wrongHint: "射出瞬間誤差超過多少打偏？" },
            ]}
            hints={["473、50、100——三個數字下一課驗收全用得到。"]}
            successText="正確。前饋除數、就緒窗口、命中容差都記住了。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="計算：不同目標轉速的前饋" minutes="1 分鐘" done={done[3]}>
          <ChoiceChallenge
            question={<p>目標改成 3000 RPM，前饋電壓約是多少？穩態會停在哪？</p>}
            options={[
              {
                text: "約 6.34 V，穩態約 2910 RPM（差 90）",
                feedback: "正確。3000 ÷ 473 ≈ 6.34 V，穩態 6.34 × 473 − 90 ≈ 2910。",
              },
              {
                text: "約 7.4 V，穩態 3000 RPM",
                feedback: "7.4 V 是 3500 的前饋；目標變了前饋要重算。",
              },
              {
                text: "約 3.0 V，穩態 3000 RPM",
                feedback: "3 V 只有約 1329 RPM，差很遠——前饋是除以 473 不是除以 1000。",
              },
              {
                text: "約 6.34 V，穩態剛好 3000 RPM",
                feedback: "忘了負載損失 90 RPM，純前饋永遠差一截。",
              },
            ]}
            answerIndex={0}
            hints={["先算 3000 ÷ 473，再代穩態公式減 90。"]}
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：飛輪就緒檢查流程" minutes="2 分鐘" done={done[4]}>
          <ParsonsChallenge
            intro={<p>把 periodic() 每圈守速檢查的步驟排回順序。有一行干擾行要移除。</p>}
            lines={[
              "讀目標轉速 TargetRpm 與目前轉速 currentRpm",
              "算誤差 error = targetRpm − currentRpm",
              "給前饋電壓 targetRpm / 473（下一課再加回授）",
              "檢查 |error| ≤ 50 是否連續成立，成立才就緒",
            ]}
            distractor="不管轉速多少，先 feed 送一球再說"
            hints={["先讀值、算誤差、給電壓、查就緒。", "干擾行違反到速才送球鐵律。"]}
            successText="正確。到速確認永遠在送球之前。"
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="螺旋變形：就緒判斷的邊界" minutes="1 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                🌀 螺旋變形（java-2a 條件＋本課）：目前轉速 3560 RPM，
                <code className="font-mono">Math.abs(error) &lt;= 50</code> 成立嗎？
                這時 feed 會命中嗎？
              </p>
            }
            options={[
              {
                text: "不成立（誤差 60 &gt; 50）未就緒；但誤差在 ±100 命中容差內，射出仍可能命中",
                feedback: "正確。就緒窗口 ±50 比命中容差 ±100 嚴，是故意留的邊際。",
              },
              {
                text: "成立，3560 在窗口內",
                feedback: "窗口是 3450–3550，3560 超出上界 10 RPM。",
              },
              {
                text: "不成立，而且射出一定打偏",
                feedback: "打偏門檻是誤差 &gt; 100；60 還在命中範圍，只是未達就緒標準。",
              },
              {
                text: "成立，因為誤差是負的",
                feedback: "Math.abs 取絕對值，正負都算距離。",
              },
            ]}
            answerIndex={0}
            hints={["先算誤差絕對值，再分別跟 50 和 100 比。"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "flywheelMotor.getEncoder().getVelocity()", parts: "編碼器讀值", role: "目前轉速 RPM" },
          { code: "targetRpm / 473", parts: "前饋公式", role: "估算維持目標轉速的電壓" },
          { code: "flywheelMotor.setVoltage(v)", parts: "電壓輸出 0~12", role: "比 -1~1 比例更精確的控制" },
          { code: "Math.abs(error) <= 50", parts: "就緒判斷", role: "誤差進 ±50 窗口" },
          { code: "SmartDashboard.getNumber(\"TargetRpm\", 3500)", parts: "儀表板讀值", role: "目標轉速，預設 3500" },
        ]}
        errors={[
          { message: "轉速停在目標下方約 90 RPM 不動", meaning: "只有前饋沒有回授，負載損失沒人補（下一課修）。" },
          { message: "球全部飛過目標", meaning: "電壓給太多（如 12 V），守速不是全速。" },
          { message: "第一顆球射偏，後面正常", meaning: "單次達標就射，轉速還沒連續穩定。" },
          { message: "前饋算出 7.4 卻給 set(7.4)", meaning: "set 吃 -1~1 比例，電壓要用 setVoltage。" },
        ]}
      />

      <ReviewSection
        checks={[
          "3500 RPM 前饋電壓怎麼算？為什麼停在 3410？",
          "就緒窗口 ±50 與命中容差 ±100 差在哪？為什麼就緒更嚴？",
          "射一球掉速 450 RPM 後，下一步該做什麼？",
        ]}
        spiralNote="PID 誤差（sensors-2a）從位置變轉速、馬達輸出（wpilib-2）從比例變電壓。下一課把前饋＋PID 相加，正式守住 3500±50 穩定 1 秒。"
        nextLesson="飛輪 PID 守速（ir-1）——3500±50 RPM 模擬驗收。"
      />
    </InteractiveShell>
  );
}

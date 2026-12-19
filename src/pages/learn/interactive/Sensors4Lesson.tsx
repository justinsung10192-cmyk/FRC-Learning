// sensors-4 Limelight 瞄準（綜合課，階段 4，新序 28）。
// 綜合挑戰＝下方模擬驗收：|tx| < 1° 對準＋到速射球，2 球全進（限 25 秒）。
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
import { LimelightAimPlayground } from "./playgrounds";

const TOTAL = 6;

export default function Sensors4Lesson({ edition }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL);
  const is2027 = edition === "2027";
  const set = is2027 ? "setThrottle" : "set";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "2027 視覺改 LimelightLib 2（alpha）；tx 符號、比例瞄準與 |tx| < 1° 門檻相同。",
        "馬達輸出 setThrottle（示意）、套件 org.wpilib.*。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
    >
      <LessonHeader
        prerequisites={["Limelight 入門 tv/tx/ty（sensors-4a）", "射球序列（command-3）", "比例控制（sensors-2a）"]}
        newConcepts={["tx 比例轉向與 zRotation 符號", "瞄準增益與死區 |tx| < 1°", "對準＋到速雙條件射球"]}
        terms={[
          { name: "zRotation", definition: "arcadeDrive 第二參數：正值逆時針（向左），負值向右。1 約 90 度/秒。" },
          { name: "瞄準增益", definition: "每 1 度 tx 給多少轉向輸出，參考值約 0.04，輸出夾 ±0.6。" },
          { name: "死區（瞄準）", definition: "|tx| < 1 度視為對準、轉向歸零，避免為零點幾度抖動。" },
          { name: "雙條件射球", definition: "對準（|tx| < 1°）且到速（|誤差| ≤ 50）都成立才 feed，缺一不可。" },
        ]}
        outcome="用 tx 比例轉向把 |tx| 轉到 1 度內，雙條件成立才射，2 球全進。"
        minutes="約 22 分鐘，含試玩與下方模擬驗收。"
        spiral={[
          { concept: "比例控制", fromLessonId: "sensors-2a", fromLabel: "sensors-2a PID 直覺", how: "誤差 × 增益從底盤位置變 tx 角度，越接近輸出越小" },
          { concept: "符號慣例", fromLessonId: "sensors-3", fromLabel: "sensors-3 陀螺儀", how: "tx 右正、zRotation 左正，符號相反要取負" },
          { concept: "死區", fromLessonId: "wpilib-3", fromLabel: "wpilib-3 搖桿與 Arcade", how: "搖桿死區搬到瞄準：|tx| < 1° 不再微調" },
          { concept: "feed 守門", fromLessonId: "command-3", fromLabel: "command-3 射球序列", how: "守門條件從一個（到速）變兩個（對準＋到速）" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  🌀 螺旋複習 sensors-4a＋wpilib-3：起始 tx = +14°（目標在右邊），
                  arcadeDrive 的 zRotation 正值向左。瞄準輸出該給正還是負？
                </p>
              }
              options={[
                {
                  text: "負值：目標在右邊要向右轉，zRotation 負值才是向右",
                  feedback: "正確。tx 右正、z 左正，符號相反所以 z = −tx × 增益。",
                },
                {
                  text: "正值：tx 正就給正",
                  feedback: "那會向左轉、tx 越來越大，越轉越偏——符號寫反是最常見瞄準 bug。",
                },
                {
                  text: "給 0，先射球",
                  feedback: "tx = 14 度沒對準，射出去必偏。",
                },
                {
                  text: "給滿 1.0 全速轉",
                  feedback: "全速轉會衝過頭震盪，比例輸出隨誤差縮小才停得下來。",
                },
              ]}
              answerIndex={0}
              hints={["兩個符號慣例方向相反，想清楚誰正誰負。"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="opening" step="開場問題" title="先想一想：tx 就是誤差，瞄準和 PID 有什麼不同？">
        <p>
          幾乎沒不同：tx 是誤差、增益乘誤差是輸出、目標是誤差歸零——
          和 sensors-2a 比例控制同一招，只是誤差來源從編碼器換成眼睛。
          這課的難點只有一個：<strong>符號</strong>。tx 正值目標在右邊，
          zRotation 正值向左，兩個慣例相反，輸出要取負。
        </p>
      </LessonSection>

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：tx 比例轉向與符號">
          <p>
            <code className="font-mono">z = −tx × 增益</code>，增益參考 0.04，
            輸出夾 ±0.6（螺旋 java-4 clamp）。tx = 14 時 z = −0.56 向右轉；
            tx 剩 2 度 z = −0.08 自動收小，越接近越慢不易衝過頭。
            右側馬達鏡像安裝要反轉（starter 已用 SparkMaxConfig.inverted(true)
            處理），DifferentialDrive 不會自動反轉——這是 starter 骨架的一部分，
            不要刪。
          </p>
          <CodeBlock
            label="最小範例"
            code={`double z = MathUtil.clamp(-tx * 0.04, -0.6, 0.6);
drive.arcadeDrive(0, z, false);  // 只轉向不前進`}
          />
        </ConceptCard>

        <LimelightAimPlayground />

        <ChallengeShell title="預測：增益太大左右搖擺" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <p>
                試玩把增益拉到 0.1，tx = 14 時 z 夾在 −0.6。
                實機上增益太大最常見的現象是？
              </p>
            }
            options={[
              {
                text: "衝過正前方、tx 變號又反向衝回，左右搖擺停不下來",
                feedback: "正確。和 PID kP 太大同理：修正過頭震盪，降增益或加 D 煞車。",
              },
              {
                text: "轉得太慢耗時間",
                feedback: "那是增益太小的問題；太大是過衝搖擺。",
              },
              {
                text: "飛輪轉速下降",
                feedback: "瞄準增益只影響底盤轉向，不影響飛輪。",
              },
              {
                text: "Limelight 看不到目標",
                feedback: "tv 與增益無關；搖擺太兇才可能甩出視野，那是後果不是主因。",
              },
            ]}
            answerIndex={0}
            hints={["回想 sensors-2a：kP 太大會怎樣？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 2：死區 |tx| &lt; 1° 視為對準">
          <p>
            驗收門檻 |tx| &lt; 1 度才命中。實作上 feed 條件用更嚴的
            |tx| &lt; 0.7 留邊際（同就緒窗口 ±50 對命中 ±100 的道理）。
            沒有
            <Term name="死區" definition="誤差小到門檻內就當 0，不再微調。螺旋 wpilib-3 搖桿死區。" />
            ，機器人為零點幾度一直抖，進不了射球步；
            死區太大（5 度就射）又射偏。1 度是本課取捨點。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 3：雙條件射球——對準＋到速">
          <p>
            射球條件從 command-3 的一個變兩個：
            |tx| &lt; 0.7 <code className="font-mono">&amp;&amp;</code> |誤差| ≤ 50
            才 feed。瞄準與飛輪加速同時進行（互不干擾），
            兩者都就緒才送球；tv 閃斷（sensors-4a 練過）則暫停。
            誠實說明：本課模擬驗收以 tx 與轉速判定、ty 固定 6.2，
            tv 檢查已在 sensors-4a 小關卡練到，實機必加。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：瞄準＋射球 periodic（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "double tx = limelight.getEntry(\"tx\").getDouble(0);", note: "讀水平偏移角" },
            { code: "double z = MathUtil.clamp(-tx * 0.04, -0.6, 0.6);", note: "比例瞄準，符號取負" },
            { code: "drive.arcadeDrive(0, z, false);", note: "只轉向對準" },
            { code: "double error = 3500 - flywheelMotor.getEncoder().getVelocity();", note: "飛輪誤差" },
            { code: "double voltage = 3500 / 473 + error * 0.004;", note: "ir-1 守速" },
            { code: "flywheelMotor.setVoltage(MathUtil.clamp(voltage, 0, 12));", note: "飛輪輸出" },
            { code: "if (Math.abs(tx) < 0.7 && Math.abs(error) <= 50) {", note: "雙條件：對準＋到速" },
            { code: `  indexerMotor.${set}(0.8);`, note: "feed 射球" },
            { code: "} else {", note: "任一未就緒" },
            { code: `  indexerMotor.${set}(0);`, note: "等" },
            { code: "}", note: "射後掉速，雙條件自動關門" },
          ]}
        />
        {is2027 && (
          <p className="text-sm leading-relaxed">
            2027 版（alpha）：LimelightLib 2 讀 tx，符號與增益量級不變。
          </p>
        )}
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：符號、增益與雙條件">
        <ChallengeShell title="填空：瞄準輸出公式" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：符號、增益、對準門檻（feed 用留邊際版）。</p>}
            template={`double z = MathUtil.clamp(___tx * ___, -0.6, 0.6);
drive.arcadeDrive(0, z, false);
if (Math.abs(tx) < ___ && Math.abs(error) <= 50) feed();`}
            blanks={[
              { accept: ["-"], placeholder: "符號", wrongHint: "tx 右正、z 左正，輸出要取什麼號？" },
              { accept: ["0.04"], placeholder: "增益", wrongHint: "tx=14 時 z 約 −0.56，增益多少？" },
              { accept: ["0.7"], placeholder: "對準門檻", wrongHint: "驗收 |tx|<1，feed 用更嚴的多少？" },
            ]}
            hints={["負號、0.04、0.7。"]}
            successText="正確。符號、增益、邊際門檻齊了。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="計算：不同 tx 的轉向輸出" minutes="1 分鐘" done={done[3]}>
          <ChoiceChallenge
            question={<p>增益 0.04，tx = −5° 時 z 是多少？往哪轉？</p>}
            options={[
              {
                text: "z = +0.2 向左轉，tx 回向 0",
                feedback: "正確。−(−5) × 0.04 = +0.2，z 正值向左，目標在左邊就往左。",
              },
              {
                text: "z = −0.2 向右轉",
                feedback: "符號算錯：−tx = +5，乘增益得正值向左。",
              },
              {
                text: "z = 0.04，固定輸出",
                feedback: "輸出隨誤差大小變，5 × 0.04 = 0.2 不是 0.04。",
              },
              {
                text: "z = −5，全速轉",
                feedback: "忘了乘增益與 clamp，輸出範圍是 ±0.6。",
              },
            ]}
            answerIndex={0}
            hints={["先算 −tx，再乘增益，最後判方向。"]}
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="診斷：越轉越偏" minutes="1 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                機器人瞄準時 tx 從 +14 一路變大到 +29.8（視野邊緣）。
                最可能的原因是？
              </p>
            }
            options={[
              {
                text: "z 符號寫反：tx 正值給了正 z 向左轉，離目標越來越遠",
                feedback: "正確。第一次實測先低速驗證符號，比調增益重要得多。",
              },
              {
                text: "增益太小",
                feedback: "增益小是轉太慢，tx 會慢慢變小不是變大。",
              },
              {
                text: "飛輪沒到速",
                feedback: "飛輪不影響 tx 變化方向。",
              },
              {
                text: "ty 固定 6.2 造成的",
                feedback: "ty 是垂直角，與水平瞄準方向無關。",
              },
            ]}
            answerIndex={0}
            hints={["tx 變大代表轉向方向與目標相反。"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="螺旋變形：雙條件缺一" minutes="1 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                🌀 螺旋變形（command-3 守門＋本課）：已對準 |tx| = 0.3°，
                但飛輪誤差 200 RPM。現在 feed 會怎樣？
              </p>
            }
            options={[
              {
                text: "方向對但球速不足，誤差 200 超過命中容差 ±100，打偏浪費一球",
                feedback: "正確。雙條件缺一不可：對準管方向、到速管球速。",
              },
              {
                text: "命中，對準最重要",
                feedback: "方向對球速不夠一樣掉在目標前。",
              },
              {
                text: "等飛輪到速後自動命中這一球",
                feedback: "球已經送出去了，等不到回速。",
              },
              {
                text: "indexer 不會動",
                feedback: "條件寫對的話 indexer 不動；題目是手動 feed 的後果。",
              },
            ]}
            answerIndex={0}
            hints={["兩個條件各管什麼？誤差 200 跟容差 100 比。"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "MathUtil.clamp(-tx * 0.04, -0.6, 0.6)", parts: "瞄準輸出", role: "比例轉向，符號取負" },
          { code: "drive.arcadeDrive(0, z, false)", parts: "只轉向", role: "前進 0、轉向 z" },
          { code: "Math.abs(tx) < 0.7", parts: "對準判斷", role: "驗收 <1，feed 留邊際" },
          { code: "Math.abs(tx) < 0.7 && Math.abs(error) <= 50", parts: "雙條件", role: "對準＋到速才 feed" },
          { code: "rightConfig.inverted(true)", parts: "右馬達反轉", role: "鏡像安裝，starter 骨架勿刪" },
        ]}
        errors={[
          { message: "tx 越轉越大", meaning: "z 符號寫反，取負。" },
          { message: "左右搖擺停不下來", meaning: "增益太大，降回 0.04 量級。" },
          { message: "對準了球卻射偏（太短）", meaning: "只查對準沒查到速，雙條件缺一。" },
          { message: "底盤轉向怪異、原地打轉", meaning: "右馬達反轉設定被刪，檢查 starter 骨架。" },
        ]}
      />

      <FinalChallengeSection title="綜合挑戰：|tx| < 1° 對準＋到速，2 球全進（限 25 秒）">
        <p>
          在 RobotProgram.periodic() 讀 tx，z = clamp(−tx × 0.04, ±0.6) 比例瞄準
          （起始 tx = +14），同時 ir-1 公式守速 3500；
          |tx| &lt; 0.7 且 |誤差| ≤ 50 才 feed。符號反了越轉越偏，25 秒內 2 球全進。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "z 為什麼要取負號？tx = +14 時 z 多少往哪轉？",
          "增益太大、太小各有什麼現象？",
          "雙條件各管什麼？feed 門檻為什麼比驗收嚴？",
        ]}
        spiralNote="比例控制（sensors-2a）變 tx 瞄準、死區（wpilib-3）變對準門檻。下一課補距離：ty 估距＋查表選轉速，階段四收尾。"
        nextLesson="距離與角度計算（ir-2）——3 距離各 1 球＋階段四螺旋綜合關。"
      />
    </InteractiveShell>
  );
}

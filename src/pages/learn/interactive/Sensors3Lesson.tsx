// sensors-3 陀螺儀（綜合課，階段 2）。
// 綜合挑戰＝同頁下方既有模擬驗收（170°→-170° ±2°、總轉角 ≤60°、10 秒）。
// 符號與 harness 一致：gyro.getAngle() 逆時針為正、-180~180；
// arcadeDrive zRotation 正值向左。真機感測器慣例差異在課文標明。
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
import { AngleNormalizePlayground } from "./playgrounds";

const TOTAL = 6;

export default function Sensors3Lesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  const is2027 = edition === "2027";
  const dash = is2027 ? "Telemetry" : "SmartDashboard";
  const gyroClass = is2027 ? "OnboardIMU" : "ADIS16470_IMU";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "Systemcore 無 SPI，ADIS16470 等 SPI IMU 移除，改用板載 IMU（OnboardIMU 為示意名）。",
        "板載 IMU 要設定安裝方向（mount orientation），方向錯角度全錯；符號仍要手轉驗證。",
        "角度正規化、轉向邏輯與驗收門檻和 2026 相同。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
    >
      <LessonHeader
        prerequisites={["編碼器距離控制（sensors-1）", "角度正規化與 % 餘數（java-4、java-1）", "arcadeDrive 符號（wpilib-3）"]}
        newConcepts={["陀螺儀量朝向，符號慣例要驗證", "角度正規化：誤差折回 -180~180", "轉到還要穩住：容忍＋角速度判斷"]}
        terms={[
          { name: "陀螺儀（gyro / IMU）", definition: "量測朝向角度變化的感測器。開機或 reset() 時把當下朝向定為 0 度。" },
          { name: "正規化角度", definition: "限制在 -180~180 度的角度表示法；連續角度則可累積到 720 度。" },
          { name: "角度正規化", definition: "把誤差折回 -180~180，確保轉向永遠走最短路。" },
          { name: "漂移（drift）", definition: "靜止不動讀值也慢慢爬的現象，一場比賽累積幾度很常見。" },
          { name: "角速度", definition: "角度變化快慢（度/秒），gyro.getRate() 讀取；判斷「穩住」要看它夠小。" },
        ]}
        outcome="寫出陀螺儀轉向控制：正規化誤差、比例給 zRotation，從 170 度走最短路轉到 -170 度 ±2 度並穩住。"
        minutes="約 20 分鐘。手機可以做完小關卡，綜合挑戰建議用電腦寫。"
        spiral={[
          { concept: "角度正規化", fromLessonId: "java-4", fromLabel: "java-4 static、多載與傳參照", how: "判題寫過的 normalizeDeg，現在用在真陀螺儀誤差上" },
          { concept: "% 餘數", fromLessonId: "java-1", fromLabel: "java-1 運算、輸入輸出", how: "餘數折回範圍的思維，換成 while 加減 360" },
          { concept: "感測器讀值先驗證", fromLessonId: "sensors-1", fromLabel: "sensors-1 編碼器", how: "編碼器先手推驗方向，陀螺儀先手轉驗符號，同一習慣" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  螺旋複習角度正規化（java-4）：把 270 度正規化到 -180~180，結果是？
                </p>
              }
              options={[
                {
                  text: "270 度，角度可以超過 180",
                  feedback: "正規化範圍是 -180~180。270 超過 180 要減 360。",
                },
                {
                  text: "-90 度（270 − 360）",
                  feedback: "正確。超過 180 減 360、小於 -180 加 360，就是本課誤差正規化的全部招式。",
                },
                {
                  text: "90 度（270 − 180）",
                  feedback: "折回要加減一整圈 360，不是 180。減 180 會指向相反方向。",
                },
              ]}
              answerIndex={1}
              hints={["回想 java-4 判題：while 迴圈加減多少？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：陀螺儀量朝向，符號先驗證">
          <p>
            編碼器量距離，
            <Term name="陀螺儀" definition="量朝向角度：開機或 reset() 把當下朝向定為 0，之後轉動角度跟著增減。比賽前把機器人擺正再歸零，否則全場基準都是歪的。" />
            量朝向：對準射球、壕溝直行、自動轉向撿球都要知道「我朝哪」。
            左右輪速小偏差會讓機器人慢慢偏航，陀螺儀就是抓這個偏差的感測器。
          </p>
          <p className="text-sm leading-relaxed">
            本課模擬定義：<code className="font-mono">gyro.getAngle()</code>（{gyroClass}）
            <strong>逆時針為正</strong>、範圍 -180~180（轉過 180 跳到 -180），
            與 arcadeDrive 的 zRotation 正值向左一致，誤差為正就給正 zRotation。
            ⚠️ 上實機注意：真 WPILib Gyro 與 navX 原始讀值是<strong>順時針為正</strong>，
            要取負號或改用 getRotation2d()。接新感測器第一件事：手轉機器人確認符號
            （螺旋 sensors-1 的習慣），符號反了越轉越遠。
            {is2027 && " 2027 板載 IMU 還要先設安裝方向。"}
          </p>
          <CodeBlock
            label="最小範例：讀朝向"
            code={`double heading = gyro.getAngle();  // -180~180，逆時針為正（本課定義）
double rate = gyro.getRate();      // 角速度 度/秒，逆時針為正`}
          />
        </ConceptCard>

        <ConceptCard title="觀念 2：角度正規化——永遠走最短路">
          <p>
            角度兩種表示：連續角度可累積到 720 度，
            <Term name="正規化角度" definition="限制在 -180~180。navX getYaw() 給正規化角度，WPILib Gyro getAngle() 原始給連續角度；混用會在跨邊界時算錯。" />
            限制在 -180~180。陷阱在跨邊界：目前 170 度、目標 -170 度，
            直接相減誤差 = -340 度，但實際只差 20 度（逆時針跨過 180）。
            不正規化，機器人繞一大圈——驗收總轉角超過 60 度直接失敗。
          </p>
          <CodeBlock
            label="最小範例：正規化誤差（螺旋 java-4）"
            code={`double error = target - gyro.getAngle();
while (error > 180) error -= 360;
while (error < -180) error += 360;
// 之後 error 在 -180~180：符號＝轉向、絕對值＝要轉多少`}
          />
          <p className="text-sm">
            也可以一行 <code className="font-mono">MathUtil.inputModulus(error, -180, 180)</code>，
            或 PIDController 的 enableContinuousInput(-180, 180)（PID 課會遇到）。
            觀念只有一個：轉向走最短路。
          </p>
        </ConceptCard>

        <AngleNormalizePlayground />

        <ChallengeShell title="預測：驗收情境的誤差" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <p>
                綜合挑戰：起始 170 度、目標 -170 度。正規化誤差與該給的 zRotation 符號是？
              </p>
            }
            options={[
              {
                text: "誤差 -340 度，給負 zRotation 順時針轉一大圈",
                feedback: "這是沒正規化的答案，總轉角 340 度超過 60 度上限直接失敗。-340 加 360 折回來。",
              },
              {
                text: "誤差 +20 度，給正 zRotation 逆時針轉 20 度",
                feedback: "正確。-170 − 170 = -340，加 360 得 +20；正值逆時針向左，走最短路跨過 180 邊界。",
              },
              {
                text: "誤差 -20 度，順時針轉 20 度",
                feedback: "大小對、方向反：從 170 往 -170 是逆時針跨邊界（170→180→-180→-170），誤差應為 +20。",
              },
              {
                text: "誤差 0 度，170 和 -170 是同一個方向",
                feedback: "170 與 -170 差 20 度，不是同一方向（180 與 -180 才是）。",
              },
            ]}
            answerIndex={1}
            hints={["先相減，再想誤差小於 -180 要怎麼折。"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：轉到還要穩住">
          <p>
            轉向控制與距離控制同構：誤差（正規化後）乘比例係數給 zRotation，
            誤差大轉快、接近轉慢。係數太小摩擦力吃掉小出力、停在差幾度處；
            太大衝過頭來回搖擺——和 wpilib-2 減速問題一模一樣，只是換成角度。
            參考量級：<code className="font-mono">zRotation = clamp(error * 0.03, -0.7, 0.7)</code>，
            誤差 20 度給 0.6、剩 2 度只給 0.06 溫柔收尾。
          </p>
          <p className="text-sm leading-relaxed">
            「轉到」和「穩住」是兩件事：驗收要求 ±2 度內持續 0.5 秒，
            衝過去又晃回來不算過。判斷到位要 |誤差| &lt; 2 且角速度夠小。
            陀螺儀還會
            <Term name="漂移" definition="靜止讀值慢慢爬，一場比賽幾度。對策：開機校正時保持靜止、關鍵時刻用視覺等已知參照修正。" />
            ：開機校正數秒內碰機器人，基準就歪了。
            直行也要陀螺儀：把朝向誤差乘小係數加減到左右輸出修正偏航，自動長距離靠它走直。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：轉到 90 度（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "@Override", note: "骨架標籤" },
            { code: "public void periodic() {", note: "每 20ms 進來一次" },
            { code: "  double error = 90 - gyro.getAngle();", note: "誤差＝目標 − 目前" },
            { code: "  while (error > 180) error -= 360;", note: "正規化：太大減一圈" },
            { code: "  while (error < -180) error += 360;", note: "太小加一圈，走最短路" },
            { code: "  double turn = MathUtil.clamp(error * 0.03, -0.7, 0.7);", note: "比例轉向並限幅" },
            { code: "  drive.arcadeDrive(0, turn, false);", note: "不前進、只轉向；正值向左" },
            { code: "}", note: "返回，20ms 後再算" },
          ]}
        />
        <p className="text-sm leading-relaxed">
          綜合挑戰把 90 換成 {dash} 讀的 TargetAngle（模擬給 -170，起始 170），骨架相同。
        </p>
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：正規化練到反射">
        <ChallengeShell title="填空：正規化迴圈" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={<p>補上正規化三個空格：門檻與加減的圈數。</p>}
            template={`double error = target - gyro.getAngle();
while (error > ___) error -= ___;
while (error < -180) error += 360;`}
            blanks={[
              { accept: ["180", "180.0"], placeholder: "門檻", wrongHint: "正規化範圍上限是幾度？" },
              { accept: ["360", "360.0"], placeholder: "加減量", wrongHint: "折回要加減一整圈，不是半圈。" },
            ]}
            hints={["範圍 -180~180，折回加減 360。"]}
            successText="正確。這兩行 while 是所有角度控制的標配，之後瞄準與砲塔還會再用。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="預測：連續 vs 正規化" minutes="1 分鐘" done={done[3]}>
          <ChoiceChallenge
            question={
              <p>
                機器人原地逆時針轉兩整圈後，連續角度與正規化角度各讀到多少？
              </p>
            }
            options={[
              {
                text: "連續 720 度、正規化 0 度（回到原朝向）",
                feedback: "正確。連續角度累積圈數、正規化只看朝向；混用兩種表示法會在跨邊界時算錯誤差。",
              },
              {
                text: "兩者都是 720 度",
                feedback: "正規化限制在 -180~180，轉回原朝向讀 0。",
              },
              {
                text: "連續 0 度、正規化 720 度",
                feedback: "反了：累積的是連續角度。",
              },
              {
                text: "兩者都是 0 度",
                feedback: "正規化是 0，但連續角度記得轉過兩圈，讀 720。",
              },
            ]}
            answerIndex={0}
            hints={["哪種表示法會累積圈數？"]}
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：轉向控制" minutes="2 分鐘" done={done[4]}>
          <ParsonsChallenge
            intro={<p>把 periodic() 排回正確順序。有一行干擾行要移除。</p>}
            lines={[
              `double target = ${dash}.getNumber("TargetAngle", -170);`,
              "double error = target - gyro.getAngle();",
              "while (error > 180) error -= 360;",
              "while (error < -180) error += 360;",
              "double turn = MathUtil.clamp(error * 0.03, -0.7, 0.7);",
              "drive.arcadeDrive(0, turn, false);",
            ]}
            distractor="double turn = MathUtil.clamp((target - gyro.getAngle()) * 0.03, -0.7, 0.7);"
            hints={[
              "順序：讀目標 → 算誤差 → 正規化 → 比例 → 輸出。",
              "干擾行跳過正規化，跨邊界會繞 340 度。",
            ]}
            successText="正確，而且排除了沒正規化的干擾行——那行在驗收情境會繞遠路直接失敗。"
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="小改寫：穩不住怎麼辦" minutes="2 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                轉向程式用 turn = clamp(error * 0.08, -0.7, 0.7)，機器人衝過目標來回搖擺，
                穩不住 0.5 秒。最合理的調整？
              </p>
            }
            options={[
              {
                text: "係數調小（例如 0.03）：接近目標出力更溫柔，慣性過衝變小",
                feedback: "正確。係數太大接近目標還給大出力，必然過衝搖擺；調小讓收尾溫柔。太小則停不到位，要找平衡。",
              },
              {
                text: "係數調大到 0.15，轉快一點一次到位",
                feedback: "更快只會衝更遠、搖更久。過衝問題要減力不是加力。",
              },
              {
                text: "把正規化拿掉，誤差變大出力更穩",
                feedback: "正規化與搖擺無關，拿掉只會跨邊界繞遠路。",
              },
              {
                text: "每圈呼叫 gyro.reset() 重新歸零",
                feedback: "歸零會讓朝向基準每圈亂跳，誤差永遠算不對。",
              },
            ]}
            answerIndex={0}
            hints={["誤差剩 2 度時，0.08 係數給多少出力？推得過頭嗎？"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: `new ${gyroClass}()`, parts: "new／類別", role: is2027 ? "板載 IMU（示意名），先設安裝方向" : "SPI 陀螺儀，建構時自動校正（保持靜止）" },
          { code: "gyro.getAngle()", parts: "物件.方法()", role: "目前朝向 -180~180，逆時針為正（本課）" },
          { code: "gyro.getRate()", parts: "物件.方法()", role: "角速度 度/秒，判斷穩住用" },
          { code: "gyro.reset()", parts: "物件.方法()", role: "目前朝向定為 0 度基準" },
          { code: "MathUtil.inputModulus(e, -180, 180)", parts: "工具類別／模數折回", role: "一行版角度正規化" },
          { code: "drive.arcadeDrive(0, turn, false)", parts: "前進 0／zRotation", role: "原地轉向，正值向左" },
        ]}
        errors={[
          { message: "繞 340 度才到", meaning: "誤差沒正規化，跨 ±180 邊界走遠路。" },
          { message: "越轉越遠", meaning: "感測器符號與程式定義相反，先手轉驗證。" },
          { message: "衝過頭搖擺穩不住", meaning: "比例係數太大，接近目標出力不夠溫柔。" },
          { message: "角度基準整場歪掉", meaning: "開機校正時移動機器人，或擺正前就歸零。" },
        ]}
      />

      <FinalChallengeSection title="正式驗收：走最短路轉到 -170 度">
        <p>
          起始 170 度，轉到 TargetAngle（-170 度）±2 度並穩定 0.5 秒，限時 10 秒；
          總轉角超過 60 度（繞遠路）直接失敗。正規化做對，只要逆時針轉 20 度。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "目前 170、目標 -170，正規化誤差多少？往哪轉？",
          "本課 getAngle() 正方向是什麼？真機 navX 有何不同？",
          "判斷「穩住」要看哪兩個條件？",
          "陀螺儀漂移是什麼？怎麼應對？",
        ]}
        spiralNote="java-4 角度正規化、java-1 餘數、sensors-1 先驗證符號的習慣在本課合成真轉向控制。下一課 PID 直覺把比例控制做完整，底盤精準定位收尾。"
        nextLesson="PID 直覺：誤差與 P——先用滑桿體會過衝與停不到位。"
      />
    </InteractiveShell>
  );
}

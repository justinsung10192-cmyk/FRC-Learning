// turret-1 旋轉砲塔 Turret（綜合課，階段 6，新序 38，含階段六螺旋綜合關）。
// 綜合挑戰＝下方模擬驗收：砲塔追蹤 +40°、-55° 兩方向各進 1 球，
// 限時 35 秒；命中需 |tx| < 1.5°、轉速誤差 ≤ 100 RPM（目標 3500）；
// 軟限位 ±120°，|角度| ≥ 120 且 |power| > 0.3 硬推直接失敗。
// 教考對齊：tx 追蹤符號（砲塔正號追右，與 arcade z 相反）、
// power = clamp(tx×0.05, ±0.7)、112° 起切斷往外出力、固定版取捨。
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
import { TurretTrackingPlayground } from "./playgrounds";

const TOTAL = 6;

export default function Turret1Lesson({ edition }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL);
  const is2027 = edition === "2027";
  const set = is2027 ? "setThrottle" : "set";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "砲塔馬達建立多 CANPort 匯流排指定：new SparkMax(CANPort.CAN_S0, 9, type)（埠名示意，alpha），可與底盤分流。",
        "砲塔角度遙測走 Telemetry（唯讀），可調參數走 Tunables（alpha）；追蹤與限位邏輯不變。",
        "馬達輸出 setThrottle（示意）、套件 org.wpilib.*。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
    >
      <LessonHeader
        prerequisites={["飛輪守速（ir-1）", "Limelight 瞄準（sensors-4）", "視覺辨識擴充（vision-2）"]}
        newConcepts={["tx 追蹤：砲塔比例控制與符號", "軟限位 ±120°：保護線纜", "固定版 vs 砲塔版取捨"]}
        terms={[
          { name: "旋轉砲塔（turret）", definition: "射手裝在可旋轉平台上，車身不動就能追蹤目標，瞄準與底盤解耦。" },
          { name: "軟限位", definition: "程式在角度接近 ±120° 時主動切斷往外出力，不靠機械硬擋，防線纜纏繞。" },
          { name: "角度閉迴路", definition: "用 tx（或角度編碼器）回授控制砲塔角度，接近對準自動減速。" },
          { name: "歸零校正", definition: "開機時角度感測器對齊機械零點；沒歸零，限位與瞄準全偏。" },
          { name: "拖鏈/滑環", definition: "讓線纜跟著砲塔旋轉不斷裂的機構；沒有它就必須靠軟限位保護。" },
        ]}
        outcome="車身不動用砲塔追蹤 tx 對準、飛輪到速射球，兩方向各進 1 球且不撞限位。"
        minutes="約 25 分鐘，含追蹤試玩、階段六螺旋綜合關與下方驗收。"
        spiral={[
          { concept: "tx 瞄準", fromLessonId: "sensors-4a", fromLabel: "sensors-4a Limelight 入門", how: "tx 從底盤轉向誤差，升級為砲塔追蹤誤差（符號翻面）" },
          { concept: "PID/比例控制", fromLessonId: "sensors-2", fromLabel: "sensors-2 PID 入門完整版", how: "power = tx × 0.05 就是 P 控制，接近對準減速" },
          { concept: "clamp 軟限位", fromLessonId: "climber-1", fromLabel: "climber-1 吊掛", how: "吊掛高度軟限位→砲塔角度軟限位，同一安全形狀" },
          { concept: "飛輪守速", fromLessonId: "ir-1", fromLabel: "ir-1 飛輪 PID 守速", how: "飛輪控制與固定版相同，3500 RPM 前饋+回授" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  🌀 螺旋複習 sensors-4：固定版瞄準 tx = +13（目標在右）時
                  arcadeDrive 的 z 給負。換成砲塔馬達，tx = +40 時 power 給？
                </p>
              }
              options={[
                {
                  text: "正 power：砲塔要向右追，power = clamp(40 × 0.05) = +0.7（限幅）",
                  feedback: "正確。砲塔符號與 arcade z 相反——這課第一個坑，先分清控制的是哪顆馬達。",
                },
                {
                  text: "負 power，跟 arcadeDrive 一樣給負號",
                  feedback: "那是底盤 z 的慣例。砲塔給負會向左轉，越追越偏。",
                },
                {
                  text: "0，等底盤轉向",
                  feedback: "砲塔的價值就是車身不動也能瞄準。",
                },
                {
                  text: "+2.0，tx 越大 power 越大不用限幅",
                  feedback: "power 上限 1，且要 clamp ±0.7 防震盪追過頭。",
                },
              ]}
              answerIndex={0}
              hints={["砲塔 power 正＝向右轉，tx 正＝目標在右。"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="opening" step="開場問題" title="先想一想：瞄準一定要轉車身嗎？">
        <p>
          固定版靠底盤轉向瞄準，簡單可靠；旋轉砲塔把射手裝在可旋轉平台，
          車身不動就能追蹤、還能邊移動邊瞄。代價：多一組馬達與編碼器、
          角度閉迴路、線纜纏繞要軟限位。驗收：砲塔追蹤 +40°、-55° 兩方向
          各進 1 球（飛輪 3500 RPM），撞 ±120° 軟限位硬推直接失敗。
          這是全課程最後一課，含階段六螺旋綜合關。
        </p>
      </LessonSection>

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：tx 追蹤——比例控制，符號跟底盤相反">
          <p>
            tx 是目標相對砲塔瞄準線的偏移：tx 正＝目標在右，砲塔
            <strong>向右轉給正 power</strong>，power = clamp(tx × 0.05, −0.7, 0.7)。
            這就是 sensors-2 的 P 控制：誤差大出力大（限幅 0.7，
            約 63°/秒），接近對準出力自動變小。增益太大會在目標兩側
            <Term name="震盪" definition="追過頭→反向追→再過頭，|tx| 永遠進不了射球門檻；解法是增益適中＋限幅。" />
            。飛輪全程預轉守 3500，|tx| &lt; 1.0 且轉速誤差 &lt; 70 才 feed
            （驗收門檻 |tx| &lt; 1.5°、誤差 ≤ 100，守門比門檻嚴一點）。
          </p>
          <CodeBlock
            label="最小範例"
            code={`double power = MathUtil.clamp(tx * 0.05, -0.7, 0.7);
turretMotor.${set}(power); // tx 正 → 向右追
// 對照固定版：drive.arcadeDrive(0, -tx * 0.04, false);`}
          />
        </ConceptCard>

        <TurretTrackingPlayground />

        <ChallengeShell title="填空：砲塔追蹤出力" minutes="2 分鐘" done={done[1]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：增益、限幅、tx = −55 時的 power（限幅後）。</p>}
            template={`double power = MathUtil.clamp(tx * ___, -___, 0.7);
// tx = +40 → power = 0.7（限幅）；tx = -55 → power = ___`}
            blanks={[
              { accept: ["0.05"], placeholder: "比例增益", wrongHint: "tx 14° 時 power 約 0.7 的增益。" },
              { accept: ["0.7"], placeholder: "限幅下限絕對值", wrongHint: "與上限對稱的限幅。" },
              { accept: ["-0.7"], placeholder: "-55 的 power", wrongHint: "-55 × 0.05 = -2.75，限幅後是多少？" },
            ]}
            hints={["0.05、0.7、-0.7。"]}
            successText="正確。追蹤增益與限幅都對上了。"
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 2：軟限位 ±120°——接近就切斷往外出力">
          <p>
            砲塔角度 TurretAngle 接近 ±120° 時，往限位方向的出力直接歸零
            （參考寫法 112° 起切斷，留慣性滑行餘裕）；往回轉的出力不受影響。
            驗收判定：|角度| ≥ 120 且 |power| &gt; 0.3 硬推直接失敗——
            真機那是撞硬擋、纏線、扯斷線纜。開機還要
            <Term name="歸零" definition="角度感測器讀值對齊機械零點（砲塔朝正前 = 0°）；沒歸零，軟限位位置全錯。" />
            ，限位才有意義。climber-1 的高度軟限位是同一形狀：感測值＋方向判斷＋切斷。
          </p>
          <CodeBlock
            label="最小範例"
            code={`double angle = SmartDashboard.getNumber("TurretAngle", 0);
if (angle > 112 && power > 0) power = 0;  // 右限位
if (angle < -112 && power < 0) power = 0; // 左限位`}
          />
        </ConceptCard>

        <ChallengeShell title="診斷：砲塔越轉越偏、撞限位" minutes="1 分鐘" done={done[2]}>
          <ChoiceChallenge
            question={
              <p>
                學員把固定版寫法抄來：power = clamp(−tx × 0.05, ±0.7)，
                目標在 +40°，砲塔卻向左轉到 −120° 撞限位失敗。為什麼？
              </p>
            }
            options={[
              {
                text: "符號抄錯層：arcade z 要負號，砲塔 power 要正號追右；負號讓誤差越追越大",
                feedback: "正確。tx 正給負 power 向左轉，tx 變更大，正回授一路撞限位。",
              },
              {
                text: "增益 0.05 太大",
                feedback: "增益沒問題，方向反了才是主因；增益小只會慢慢撞。",
              },
              {
                text: "軟限位沒寫",
                feedback: "軟限位能擋最後一下，但根源是追蹤符號反了。",
              },
              {
                text: "飛輪沒到速",
                feedback: "失敗是撞限位硬推，跟飛輪無關。",
              },
            ]}
            answerIndex={0}
            hints={["固定版 z 負號、砲塔 power 正號——抄的是哪一層？"]}
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：固定版 vs 砲塔版——取捨與匯出擇一">
          <p>
            固定版：底盤瞄準、複雜度低、故障點少，適合定點射球求可靠。
            砲塔版：車身不動追蹤、可邊移動邊瞄，但多馬達/編碼器/限位/線纜管理，
            故障點多。比賽策略需要邊跑邊射選砲塔，定點射球固定版夠用。
            匯出組裝時<strong>兩版只能選一版</strong>（同一射手位置，
            硬體與指令會衝突），積木式匯出勾選決定採用哪版 passed_code。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：追蹤＋限位＋射球（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "double tx = limelight.getEntry(\"tx\").getDouble(0);", note: "目標相對砲塔偏移" },
            { code: "double angle = SmartDashboard.getNumber(\"TurretAngle\", 0);", note: "目前砲塔角度" },
            { code: "double power = MathUtil.clamp(tx * 0.05, -0.7, 0.7);", note: "P 追蹤，正號追右" },
            { code: "if (angle > 112 && power > 0) power = 0;", note: "右軟限位切斷" },
            { code: "if (angle < -112 && power < 0) power = 0;", note: "左軟限位切斷" },
            { code: `turretMotor.${set}(power);`, note: "砲塔輸出" },
            { code: "double error = 3500 - flywheelMotor.getEncoder().getVelocity();", note: "飛輪誤差" },
            { code: "flywheelMotor.setVoltage(MathUtil.clamp(3500 / 473 + error * 0.004, 0, 12));", note: "前饋+回授守速" },
            { code: `indexerMotor.${set}(Math.abs(tx) < 1.0 && Math.abs(error) < 70 ? 0.8 : 0);`, note: "對準+到速才 feed" },
          ]}
        />
        {is2027 && (
          <p className="text-sm leading-relaxed">
            2027 版（alpha）：砲塔馬達多 CANPort 匯流排指定（示意），
            角度遙測走 Telemetry；追蹤增益與軟限位不變。
          </p>
        )}
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡＋階段六螺旋綜合關">
        <ChallengeShell title="填空：軟限位切斷" minutes="2 分鐘" done={done[3]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：切斷角度、右限位方向、硬推失敗門檻。</p>}
            template={`if (angle > ___ && power ___ 0) power = 0;
if (angle < -112 && power < 0) power = 0;
// 驗收：|angle| >= 120 且 |power| > ___ 硬推失敗`}
            blanks={[
              { accept: ["112"], placeholder: "切斷角度", wrongHint: "比 120 提早 8° 切斷留滑行。" },
              { accept: [">"], placeholder: "右限位方向", wrongHint: "往右（正方向）推才切斷。" },
              { accept: ["0.3"], placeholder: "硬推門檻", wrongHint: "撞限位出力超過多少算硬推？" },
            ]}
            hints={["112、>、0.3。"]}
            successText="正確。軟限位三個數字都記住了。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="觀念檢查：匯出選哪版射手" minutes="1 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                隊伍策略是定點射球、求可靠，固定版與砲塔版都通過驗收。
                匯出時怎麼選？
              </p>
            }
            options={[
              {
                text: "選固定版：定點射球夠用，複雜度低、故障點少；兩版只能擇一",
                feedback: "正確。取捨看策略不是看炫不炫；匯出勾選一版避免硬體衝突。",
              },
              {
                text: "兩版都裝，瞄準更快",
                feedback: "同一射手位置只能一版，硬體與指令會衝突。",
              },
              {
                text: "選砲塔版，因為比較進階",
                feedback: "進階不等於適合；定點策略下多出的故障點是淨負擔。",
              },
              {
                text: "都不選，射手不要了",
                feedback: "射球是主要得分手段，固定版已通過驗收就該採用。",
              },
            ]}
            answerIndex={0}
            hints={["策略決定取捨，匯出只能擇一。"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="🌀 階段六螺旋綜合關：部件進階全串連" minutes="2 分鐘" done={done[5]}>
          <ParsonsChallenge
            intro={
              <p>
                階段六螺旋綜合關：把四個進階部件的安全紀律排成檢查順序
                （判距 router-1 → 電流 climber-1 → tv vision-2 → 限位本課）。
                有一行干擾行要移除。
              </p>
            }
            lines={[
              "Router：現場校正判距，旋轉 3–5 圈停穩再對 FMS 顏色",
              "Climber：勾桿確認才拉升，電流防線＋雙側同步＋holding",
              "Vision：tv=1 才估距射球，閃斷保留 lastTarget 停手",
              "Turret：tx 正號追蹤，112° 起切斷往外出力守 ±120°",
              "匯出：固定版/砲塔版擇一，部件 passed_code 勾選組裝",
            ]}
            distractor="部件都裝上、全功率一起跑，速度最快"
            hints={["四部件各守一條安全紀律，最後匯出擇一。", "干擾行違反全部電流與限位紀律。"]}
            successText="正確。階段六完成：41 課全串——從變數到完整機器人，匯出你的版本上實機調整吧 🎉"
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "clamp(tx * 0.05, -0.7, 0.7)", parts: "砲塔 P 追蹤", role: "tx 正給正 power 向右追" },
          { code: "arcadeDrive(0, -tx * 0.04, false)", parts: "固定版對照", role: "底盤 z 符號與砲塔相反" },
          { code: "angle > 112 && power > 0 → power = 0", parts: "右軟限位", role: "守 ±120° 防纏線" },
          { code: "getNumber(\"TurretAngle\", 0)", parts: "砲塔角度", role: "限位判斷依據，先歸零" },
          { code: "3500 / 473 + error * 0.004", parts: "飛輪守速", role: "與固定版相同" },
          { code: "|tx| < 1.0 && |error| < 70", parts: "feed 守門", role: "驗收 |tx|<1.5、誤差≤100" },
        ]}
        errors={[
          { message: "砲塔越轉越偏撞限位", meaning: "符號抄了 arcade z 的負號；砲塔要正號追右。" },
          { message: "撞軟限位硬推失敗", meaning: "沒寫 112° 切斷，或角度沒歸零限位位置錯。" },
          { message: "對準附近震盪進不了門檻", meaning: "增益太大或沒限幅；0.05 增益＋±0.7 限幅。" },
          { message: "匯出兩版射手衝突", meaning: "固定版與砲塔版只能勾選一版組裝。" },
        ]}
      />

      <FinalChallengeSection title="綜合挑戰：砲塔追蹤兩方向各 1 球（限時 35 秒）">
        <p>
          在 TurretSubsystem.periodic()：power = clamp(tx × 0.05, ±0.7)
          追蹤（正號追右），112° 起切斷往外出力守 ±120° 軟限位，
          飛輪預轉守 3500，|tx| &lt; 1.0 且轉速誤差 &lt; 70 才 feed。
          +40° 與 -55° 兩方向各進 1 球，撞限位硬推（|power| &gt; 0.3）失敗。
          通過後匯出可勾選旋轉砲塔版（與固定版擇一）。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "砲塔 power 符號為什麼跟 arcade z 相反？增益與限幅各是多少？",
          "軟限位切斷角度與硬推失敗門檻各是多少？歸零為什麼重要？",
          "固定版與砲塔版怎麼取捨？匯出為什麼只能選一版？",
        ]}
        spiralNote="tx（sensors-4a）變砲塔追蹤、P 控制（sensors-2）變角度閉迴路、軟限位（climber-1）變角度限位。41 課全完成：變數→底盤→進球→射手→自動→部件進階，匯出完整 WPILib 專案，依 README-實機調整上機校準。"
        nextLesson="課程完成 🎉 回到匯出頁組裝你的完整機器人程式，實機調整 CAN ID、方向與 PID。"
      />
    </InteractiveShell>
  );
}

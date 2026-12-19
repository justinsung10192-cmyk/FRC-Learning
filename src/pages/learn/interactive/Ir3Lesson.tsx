// ir-3 進球機構 Intake（綜合課，階段 3 首課，新序 19）。
// 綜合挑戰＝同頁下方既有模擬驗收（吸 1 球、15 秒、intake > 0.3、
// 吸入範圍 0.65m、推球出 5.5m 失敗）。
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

const TOTAL = 6;

export default function Ir3Lesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  const is2027 = edition === "2027";
  const set = is2027 ? "setThrottle" : "set";
  const dash = is2027 ? "Telemetry" : "SmartDashboard";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "Intake 馬達輸出改 setThrottle()、儀表板讀值走 Telemetry（alpha，方法名暫沿用）。",
        "滾輪方向驗證、接近收油門、吸到就停的邏輯與驗收門檻和 2026 相同。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
    >
      <LessonHeader
        prerequisites={["馬達輸出比例 -1~1 與 periodic()（wpilib-2）", "比例減速／clamp（sensors-2a、java-4）", "boolean 是非題（java-1a）"]}
        newConcepts={["滾輪方向：正負號先驗證再談速度", "感測觸發：hasBallSensor 判斷吸到", "吸到就停：底盤與 Intake 同時收尾"]}
        terms={[
          { name: "Intake（進球機構）", definition: "橫置滾輪把地上的球往機器人肚子裡捲。方向轉反球只會被推開。" },
          { name: "DigitalInput", definition: "讀數位感測器的類別：new DigitalInput(1) 的 1 是 DIO 通道，get() 回傳 true/false。" },
          { name: "hasBallSensor", definition: "本課感測器：吸到球時 get() 變 true。判斷吸到靠感測器，不靠猜時間。" },
          { name: "BallDistance", definition: "儀表板讀值：球在車頭前方幾公尺（起始 2.2）。用它決定接近速度。" },
          { name: "預轉", definition: "接觸球之前先讓滾輪轉起來，球一碰到就被捲入，而不是撞上才開。" },
        ]}
        outcome="開向 2.2 公尺外的球、滾輪預轉、接近收油門，15 秒內吸到 1 顆球並停下。"
        minutes="約 20 分鐘。手機可以做完小關卡，綜合挑戰建議用電腦寫。"
        spiral={[
          { concept: "馬達輸出比例", fromLessonId: "wpilib-2", fromLabel: "wpilib-2 馬達控制器", how: "滾輪出力同樣是 -1~1，正負號決定往內捲還是往外吐" },
          { concept: "比例控制", fromLessonId: "sensors-2a", fromLabel: "sensors-2a PID 直覺", how: "drivePower 依球距比例收小，越接近越慢，像停車" },
          { concept: "boolean 感測", fromLessonId: "java-1a", fromLabel: "java-1a 變數與型別", how: "hasBallSensor.get() 是是非題：吸到沒，true/false" },
          { concept: "clamp 限幅", fromLessonId: "java-4", fromLabel: "java-4 static 與多載", how: "兩個出力都夾在 -1~1 再給馬達" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  螺旋複習 wpilib-2＋sensors-2a：機器人要開向球並停在球邊吸球，
                  drivePower 隨球距怎麼給最合理？
                </p>
              }
              options={[
                {
                  text: "依球距比例給：遠給大、近給小，並 clamp 上限",
                  feedback: "正確。比例減速就是 sensors-2a 的誤差×增益，目標從定點換成一顆球。",
                },
                {
                  text: "全程給 1.0，衝到球邊再急停",
                  feedback: "全速撞球會把球撞開或推走，慣性也停不住。接近要收油門。",
                },
                {
                  text: "全程給 0.1 慢慢爬",
                  feedback: "太慢會超時（驗收 15 秒），遠距離該快、近距離才慢。",
                },
                {
                  text: "給負值倒車接近",
                  feedback: "球在車頭前方，arcadeDrive 正值才是前進。",
                },
              ]}
              answerIndex={0}
              hints={["誤差大出力大、誤差小出力小——哪一課的口訣？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="opening" step="開場問題" title="先想一想：滾輪開了，球為什麼越吸越遠？">
        <p>
          比賽中 Intake 滾輪明明在轉，球卻被推著跑、怎麼都吸不進來。
          駕駛把出力從 0.5 加到 1.0，球被推得更遠。這一課先回答這個問題：
          進球的第一件事不是速度，是<strong>方向</strong>。方向對了，
          再談接近節奏與吸到就停——三件事就是本課全部新觀念。
        </p>
      </LessonSection>

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：滾輪方向——正負號先驗證">
          <p>
            <Term name="Intake" definition="橫置滾輪往內捲把球帶進肚子；往外轉只會把球推開、彈走。" />
            給正輸出時滾輪往內捲還是往外吐，取決於馬達安裝方向與接線，
            程式裡看不出來，必須低速實測一次（模擬裡正值 &gt; 0.3 視為開啟吸入）。
            方向反了，出力越大球被推得越遠——先確認符號，再談速度大小，
            這是所有機構課的共同紀律（螺旋 wpilib-2 的符號慣例）。
          </p>
          <CodeBlock
            label="最小範例"
            code={`intakeMotor.${set}(0.8);   // 正值往內捲（先低速驗證過方向）
intakeMotor.${set}(0);     // 停`}
          />
        </ConceptCard>

        <ConceptCard title="觀念 2：感測觸發——吸到靠感測器，不靠猜時間">
          <p>
            判斷「吸到球」用
            <Term name="DigitalInput" definition="new DigitalInput(1)：1 是 DIO 通道編號；get() 回傳感測器目前 true/false。" />
            讀光電感測器：球進到定位，<code className="font-mono">hasBallSensor.get()</code> 變 true。
            靠「吸了 2 秒應該進來了」猜時間，球卡住時時間到球卻沒進來，後續流程全錯。
            球距則讀儀表板：
            <code className="font-mono"> {dash}.getNumber("BallDistance", 0)</code>
            （起始 2.2 公尺）。實機上球距來自視覺或駕駛判斷，模擬直接給你這個讀值練節奏。
          </p>
          <p className="text-sm leading-relaxed">
            吸入條件（驗收規則，先講清楚）：Intake 開啟（出力 &gt; 0.3）且球在車頭前方
            0.65 公尺內，滾輪才把球捲進來。Intake 沒開就撞上球，球被車頭推著走；
            把球推出 5.5 公尺直接失敗。所以滾輪要<strong>預轉</strong>：
            接近球之前就開著，接觸瞬間已經在捲。
          </p>
        </ConceptCard>

        <ChallengeShell title="預測：沒開 Intake 撞上球" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <p>
                程式只寫 drive.arcadeDrive(0.8, 0, false) 全速開向球，
                intakeMotor 從頭到尾沒給出力。結果是？
              </p>
            }
            options={[
              {
                text: "球被車頭推著走，推出 5.5 公尺直接失敗",
                feedback: "正確。吸入條件是 Intake 開啟（> 0.3）且球距 0.65 公尺內；沒開就只是推球。",
              },
              {
                text: "球會自己滾進機器人",
                feedback: "沒有滾輪捲動，球只會被車頭推開。",
              },
              {
                text: "撞到球的瞬間 hasBallSensor 變 true 通過",
                feedback: "hasBall 要滾輪把球捲到定位才成立，撞上不算吸到。",
              },
              {
                text: "底盤會自動停下",
                feedback: "程式沒寫停車邏輯，機器人不會自己停。",
              },
            ]}
            answerIndex={0}
            hints={["吸入的兩個條件：Intake 出力門檻與球距範圍各是多少？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：吸到就停——兩個出力一起收尾">
          <p>
            hasBall 變 true 的那一圈，行為立刻改變：Intake 停下（或低速壓住球）、
            drivePower 歸零，不要繼續往前推。順序寫法是把「吸到了沒」放最前面檢查，
            吸到就停並結束這一圈；沒吸到才談開向球。這種「先檢查完成條件」
            的順序，之後滿球保護、狀態機轉移都會重複出現。
          </p>
          <p className="text-sm leading-relaxed">
            接近節奏：drivePower = clamp(球距 × 0.55, -0.4, 0.65)——遠快近慢
            （螺旋比例控制），上限 0.65 避免衝太快把球撞飛。
            先記住上限數字：Infinite Recharge 同時最多控制 5 顆球，
            本課只吸 1 顆，下一課計數滿 5 就停 Intake 會變成硬規則。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：吸一顆球（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "@Override", note: "骨架標籤（wpilib-2a）" },
            { code: "public void periodic() {", note: "每 20ms 讀→算→給" },
            { code: "  if (hasBallSensor.get()) {", note: "先檢查：吸到了沒" },
            { code: `    intakeMotor.${set}(0);`, note: "吸到：滾輪停" },
            { code: "    drive.arcadeDrive(0, 0, false);", note: "底盤也停" },
            { code: "    return;", note: "這一圈結束" },
            { code: "  }", note: "" },
            { code: `  double ballDistance = ${dash}.getNumber("BallDistance", 0);`, note: "讀球距（起始 2.2）" },
            { code: `  intakeMotor.${set}(0.8);`, note: "滾輪預轉（> 0.3 開啟）" },
            { code: "  double drivePower = MathUtil.clamp(ballDistance * 0.55, -0.4, 0.65);", note: "比例減速＋限幅" },
            { code: "  drive.arcadeDrive(drivePower, 0, false);", note: "開向球" },
            { code: "}", note: "下一圈重新量測" },
          ]}
        />
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：方向、門檻與收尾">
        <ChallengeShell title="填空：吸入門檻與比例減速" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：Intake 開啟門檻、球距增益、drivePower 上限。</p>}
            template={`// 驗收規則：intake 出力 > ___ 才算開啟吸入，球距 0.65m 內才捲得進來
double drivePower = MathUtil.clamp(ballDistance * ___, -0.4, ___);`}
            blanks={[
              { accept: ["0.3"], placeholder: "開啟門檻", wrongHint: "範例給 0.8，門檻是出力大於多少算開啟？" },
              { accept: ["0.55"], placeholder: "增益", wrongHint: "範例的球距增益，遠快近慢。" },
              { accept: ["0.65"], placeholder: "上限", wrongHint: "避免衝太快撞飛球，drivePower 上限多少？" },
            ]}
            hints={["門檻 0.3、增益 0.55、上限 0.65——都寫在觀念卡與範例裡。"]}
            successText="正確。這三個數字就是綜合挑戰的節奏：預轉、比例接近、不衝過頭。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：吸一顆球的節奏" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>把 periodic() 裡的判斷排回正確順序。有一行干擾行要移除。</p>}
            lines={[
              "先檢查 hasBallSensor.get()：吸到就停 Intake 與底盤並 return",
              "讀 BallDistance，知道球還有多遠",
              "intakeMotor 給 0.8 預轉，接近前就轉起來",
              "drivePower 依球距比例 clamp 後 arcadeDrive 開向球",
            ]}
            distractor="先全速衝到球邊，撞到球再開啟 Intake"
            hints={[
              "完成條件檢查放最前面，這是本課觀念 3。",
              "干擾行正是推走球的失敗寫法。",
            ]}
            successText="正確。先檢查完成、預轉、比例接近——順序就是節奏。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="診斷：球越吸越遠" minutes="1 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                實機測試：Intake 給 0.5 球被慢慢推開，駕駛加到 1.0 球被推得更遠。
                最應該先檢查什麼？
              </p>
            }
            options={[
              {
                text: "滾輪方向（輸出正負號）是否往內捲，先低速驗證",
                feedback: "正確。方向反了出力越大推越遠。先驗證符號，再談速度。",
              },
              {
                text: "電池電壓不夠",
                feedback: "電壓不足只會無力，不會把球往外推。",
              },
              {
                text: "底盤開太慢",
                feedback: "球是被滾輪推開的，與底盤速度無關。",
              },
              {
                text: "球太舊摩擦力不足",
                feedback: "摩擦不足是吸不動，不是越吸越遠。",
              },
            ]}
            answerIndex={0}
            hints={["力量方向錯了的時候，加大力量會發生什麼事？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="螺旋變形：吸到之後呢" minutes="1 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                🌀 螺旋變形（java-2a 條件＋本課）：hasBallSensor.get() 變 true 後，
                程式卻繼續 arcadeDrive(0.65, 0, false) 往前推，會怎樣？
              </p>
            }
            options={[
              {
                text: "把球擠過頭或撞上其他東西，吸到就該停下兩個出力",
                feedback: "正確。目標達成後行為要改變：停 Intake、停底盤。先檢查完成條件就是為此。",
              },
              {
                text: "球會吸得更牢，沒問題",
                feedback: "繼續往前推只會擠壓球與機構，不是更牢。",
              },
              {
                text: "hasBallSensor 會自動把馬達停下",
                feedback: "感測器只回報狀態，停馬達是你的程式要寫的。",
              },
              {
                text: "編譯錯誤",
                feedback: "這是執行期行為問題，編譯器看不出來。",
              },
            ]}
            answerIndex={0}
            hints={["感測器負責「知道」，誰負責「停下」？"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "new DigitalInput(1)", parts: "new／DIO 通道", role: "建立感測器讀取物件" },
          { code: "hasBallSensor.get()", parts: "物件.方法", role: "吸到球回傳 true（是非題）" },
          { code: `${dash}.getNumber("BallDistance", 0)`, parts: "key, 預設值", role: "讀球距（公尺）" },
          { code: `intakeMotor.${set}(0.8)`, parts: "馬達.輸出", role: "> 0.3 視為開啟吸入" },
          { code: "MathUtil.clamp(x, -0.4, 0.65)", parts: "限幅", role: "drivePower 比例減速上限" },
          { code: "drive.arcadeDrive(power, 0, false)", parts: "前進, 轉向, 平方", role: "開向球（wpilib-3）" },
          { code: "return;", parts: "結束本圈", role: "吸到就停，不再往下執行" },
        ]}
        errors={[
          { message: "球被推著走、推出 5.5m 失敗", meaning: "Intake 沒開啟（出力 ≤ 0.3）就撞上球，或方向反了。" },
          { message: "15 秒到還沒吸到球", meaning: "drivePower 太小爬太慢，或 arcadeDrive 方向反了。" },
          { message: "球在 0.65m 外就停下", meaning: "drivePower 增益太小，球距還沒進吸入範圍就沒力前進。" },
          { message: "吸到後還往前衝", meaning: "hasBall 檢查沒放最前面，或停了 Intake 沒停底盤。" },
        ]}
      />

      <FinalChallengeSection title="正式驗收：吸入 1 顆球">
        <p>
          球在車頭前方 2.2 公尺，限時 15 秒：Intake 預轉（&gt; 0.3）、
          drivePower 依 BallDistance 比例減速接近、球進 0.65 公尺內被捲入、
          hasBallSensor 變 true 即通過。Intake 沒開撞上球會把球推走，
          推出 5.5 公尺直接失敗——範例的寫法就是驗收寫法，逐行對照即可。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "滾輪方向為什麼先驗證再談速度？",
          "吸入的兩個條件（出力門檻、球距範圍）各是多少？",
          "判斷吸到為什麼靠感測器不靠時間？",
          "hasBall 檢查為什麼放 periodic() 最前面？",
        ]}
        spiralNote="馬達輸出（wpilib-2）變成滾輪、比例控制（sensors-2a）變成接近減速、boolean（java-1a）變成 hasBall 感測。下一課邊緣偵測把「有沒有球」升級成「數幾顆球」。"
        nextLesson="邊緣偵測與計數（command-1a）——一顆球只數一次的祕密。"
      />
    </InteractiveShell>
  );
}

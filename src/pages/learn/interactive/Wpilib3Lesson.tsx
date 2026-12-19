// wpilib-3 搖桿與 Arcade Drive（綜合課，階段 2）。
// 綜合挑戰＝同頁下方既有模擬驗收（3 路徑點、25 秒），starter/passed_code 不動。
// 符號慣例與 harness starter 一致：getLeftY 上推為負、getRightX 右推為正、
// arcadeDrive 的 zRotation 正值向左（逆時針）。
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
import { DeadbandCurvePlayground } from "./playgrounds";

const TOTAL = 6;

export default function Wpilib3Lesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  const is2027 = edition === "2027";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "XboxController 套件移到 org.wpilib.driverstation（alpha）。",
        "2027 alpha 手把有內建預設死區；仍建議自己 applyDeadband 明確控制手感，不要依賴預設值。",
        "混控邏輯、符號慣例與驗收門檻和 2026 相同。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
    >
      <LessonHeader
        prerequisites={["馬達輸出 -1~1 與 periodic()（wpilib-2）", "條件判斷與 clamp 限幅（java-2a、java-4）"]}
        newConcepts={["搖桿符號慣例：上推是負值", "死區：小抖動當作 0", "Arcade 混控：前進＋轉向合成左右輸出"]}
        terms={[
          { name: "XboxController", definition: "讀 Xbox 手把的類別；getLeftY() 讀左搖桿前後、getRightX() 讀右搖桿左右，範圍 -1~1。" },
          { name: "死區（deadband）", definition: "絕對值小於門檻（常用 0.05~0.1）的輸入當作 0，擋掉放開搖桿後的小抖動。" },
          { name: "Arcade Drive 混控", definition: "把「前進量」和「轉向量」兩個數字合成左右馬達輸出，一支搖桿同時管前進與轉向。" },
          { name: "DifferentialDrive", definition: "WPILib 的差速底盤工具類別，arcadeDrive() 幫你做混控與限幅。" },
          { name: "平方曲線", definition: "輸出 = 輸入 × |輸入|，小推力更細膩、推到底仍全速的手感工具。" },
        ]}
        outcome="寫出 periodic() 的搖桿管線（讀值→修符號→死區→混控），帶機器人依序通過 3 個路徑點。"
        minutes="約 20 分鐘。手機可以做完小關卡，綜合挑戰建議用電腦寫。"
        spiral={[
          { concept: "死區判斷", fromLessonId: "java-2", fromLabel: "java-2 迴圈", how: "判題寫過的 if (|x| < 0.08) x = 0，現在用在真搖桿抖動上" },
          { concept: "混控與 clamp", fromLessonId: "java-4", fromLabel: "java-4 static、多載與傳參照", how: "left = forward + turn 練過的公式，現在交給 arcadeDrive 並理解它的符號" },
          { concept: "馬達比例輸出", fromLessonId: "wpilib-2", fromLabel: "wpilib-2 馬達控制器", how: "power 來源從距離誤差換成駕駛員的手，輸出語意不變" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  螺旋複習混控（java-4）：forward = 0.5（前進）、turn = 0.8（右轉為正）時，
                  left = forward + turn、right = forward − turn，左右輸出是？
                </p>
              }
              options={[
                {
                  text: "left = 1.3 直接送馬達，right = -0.3",
                  feedback: "left 超出 1 了：混控後一定要限制範圍（clamp 或等比例縮放），1.3 交給馬達行為不可預測。",
                },
                {
                  text: "left 需限制到 1.0 以內，right = -0.3；右轉時左輪比右輪快",
                  feedback: "正確。右轉＝左輪快、右輪慢甚至倒轉；超出範圍要處理，arcadeDrive 內部會等比例縮放。",
                },
                {
                  text: "left = -0.3、right = 1.3，右轉時右輪比較快",
                  feedback: "方向反了：想右轉，左邊要推得比右邊多，車頭才會往右偏。騎腳踏車右轉時左腳出力比較大也是同理。",
                },
              ]}
              answerIndex={1}
              hints={["右轉時哪一邊輪子要比較快？先算兩邊再檢查範圍。"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：搖桿符號慣例——上推是負值">
          <p>
            比賽手動階段 2 分 15 秒是駕駛員在開。這一課把
            <Term name="XboxController" definition="讀 Xbox 手把的類別。new XboxController(0) 的 0 是 Driver Station 裡的埠號。" />
            接上底盤。第一個坑就是符號：<code className="font-mono">getLeftY()</code>{" "}
            <strong>往前推回傳負值</strong>（-1），往後拉才是正值——沿用早期飛行模擬的座標慣例。
            所以前進量要取負號：<code className="font-mono">forward = -controller.getLeftY()</code>，
            推前進、拉後退才符合直覺。
            <code className="font-mono">getRightX()</code> 則符合直覺：右推為正、左推為負。
          </p>
          <CodeBlock
            label="最小範例：先把符號修成直覺"
            code={`double forward = -controller.getLeftY();  // 上推 -1 → forward = 1（前進）
double turnRight = controller.getRightX(); // 右推為正 → 想右轉`}
          />
          <p className="text-sm">
            變數命名就是文件：叫 forward / turnRight，後面的人不用再猜正負號。
            每個 FRC 隊伍都踩過忘記取負、推搖桿機器人往後退的坑。
          </p>
        </ConceptCard>

        <ChallengeShell title="預測：兩個負號各為什麼" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <p>
                綜合挑戰的正確寫法是{" "}
                <code className="font-mono">drive.arcadeDrive(-getLeftY(), -getRightX(), false)</code>。
                第二個負號（-getRightX）的原因是？
              </p>
            }
            options={[
              {
                text: "getRightX() 右推是負值，和 Y 軸慣例相同，所以取負",
                feedback: "X 軸右推是正值，符合直覺。負號的原因在 arcadeDrive 那一邊，不在搖桿。",
              },
              {
                text: "arcadeDrive 的 zRotation 正值代表向左轉，右推想右轉所以取負",
                feedback: "正確。zRotation 正值＝逆時針向左；getRightX 右推為正，想右轉要傳負值。兩個負號原因不同，不要死背。",
              },
              {
                text: "WPILib 規定兩個參數都要取負，純格式",
                feedback: "不是格式規定：第一個負號修搖桿慣例、第二個負號修 arcadeDrive 的 zRotation 定義。理解了就不會寫反。",
              },
              {
                text: "取負可以讓轉向變慢，避免轉過頭",
                feedback: "取負只改方向不改大小。想降低轉向靈敏度是乘 0.6~0.8 係數，那是另一回事。",
              },
            ]}
            answerIndex={1}
            hints={["對照：搖桿右推的正負號，與 zRotation 正值代表的轉向。"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 2：死區——放開搖桿要真的停">
          <p>
            搖桿放開不一定剛好回 0，常停在 0.03、-0.04，機器人就慢慢蠕動，
            駕駛員還以為底盤壞了。解法是
            <Term name="死區（deadband）" definition="絕對值小於門檻就當作 0。MathUtil.applyDeadband(value, 0.05) 一行搞定，還會把死區外範圍重縮放回 0~1。" />
            ：絕對值小於門檻（常用 0.05~0.1）當作 0。模擬搖桿有約 ±0.04 抖動，
            沒死區永遠停不穩。門檻太大（0.3）小幅度操作沒反應、微調遲鈍，要依搖桿狀況調。
          </p>
          <CodeBlock
            label="最小範例"
            code={`forward = MathUtil.applyDeadband(forward, 0.05);
turnRight = MathUtil.applyDeadband(turnRight, 0.05);`}
          />
        </ConceptCard>

        <DeadbandCurvePlayground />

        <ConceptCard title="觀念 3：Arcade 混控與手感管線">
          <p>
            混控公式你已練過（螺旋 java-4）：右轉為正時 left = forward + turn、right = forward − turn。
            <code className="font-mono">DifferentialDrive.arcadeDrive(xSpeed, zRotation, squareInputs)</code>{" "}
            做的就是這件事，差別只在 zRotation 正值向左。混控後可能超出 -1~1
            （forward=1、turn=1 → left=2）：arcadeDrive 內部等比例縮放（左右同除以最大值），
            保留前進與轉向比例；自己寫混控若只 clamp 一邊，轉向比例會被改變。
          </p>
          <p className="text-sm leading-relaxed">
            固定管線記下來：<strong>讀值 → 修符號 → 死區 → 平方曲線 → 轉向係數 → 混控</strong>。
            平方曲線（squareInputs）讓壕溝裡微調細膩、衝刺仍全速；兩參數版本預設開啟，
            綜合挑戰 starter 用三參數版本傳 false——因為模擬駕駛的推力已調好，你專心處理符號與死區。
            轉向靈敏度通常乘 0.6~0.8 係數，抽成常數讓駕駛員現場調。
            {is2027 && " 2027 alpha 手把有預設死區，但管線照寫才可控。"}
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：搖桿管線（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "@Override", note: "骨架標籤，不用改" },
            { code: "public void periodic() {", note: "每 20ms 讀一次搖桿（螺旋 wpilib-2）" },
            { code: "  double forward = -controller.getLeftY();", note: "上推為負，取負修成前進為正" },
            { code: "  double turnRight = controller.getRightX();", note: "右推為正，想右轉" },
            { code: "  forward = MathUtil.applyDeadband(forward, 0.05);", note: "死區擋 ±0.04 抖動" },
            { code: "  turnRight = MathUtil.applyDeadband(turnRight, 0.05);", note: "兩軸都要死區" },
            { code: "  drive.arcadeDrive(forward, -turnRight, false);", note: "zRotation 正值向左，右轉傳負" },
            { code: "}", note: "返回，20ms 後再讀" },
          ]}
        />
        <p className="text-sm leading-relaxed">
          這就是綜合挑戰的完整邏輯。注意右馬達反轉已在建構子骨架設定
          （DifferentialDrive 不會自動反轉右側），你不用再處理左右符號。
        </p>
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：符號、死區、混控各練一次">
        <ChallengeShell title="填空：組出管線" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：修 Y 軸符號、死區方法、zRotation 符號。</p>}
            template={`double forward = ___controller.getLeftY();
forward = MathUtil.___(forward, 0.05);
drive.arcadeDrive(forward, ___controller.getRightX(), false);`}
            blanks={[
              { accept: ["-"], placeholder: "符號", wrongHint: "上推是負值，前進量要取負號。" },
              { accept: ["applyDeadband"], placeholder: "方法名", wrongHint: "MathUtil 的死區方法，apply 開頭。" },
              { accept: ["-"], placeholder: "符號", wrongHint: "zRotation 正值向左；getRightX 右推為正，想右轉要取負。" },
            ]}
            hints={["兩個負號原因不同：一個修搖桿慣例、一個修 arcadeDrive 定義。"]}
            successText="正確。arcadeDrive(-getLeftY(), -getRightX(), false) 加死區，就是綜合挑戰答案骨架。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="預測：只給轉向會怎樣" minutes="1 分鐘" done={done[3]}>
          <ChoiceChallenge
            question={
              <p>
                forward = 0、turnRight = 0.5（只往右推右搖桿），機器人會？
              </p>
            }
            options={[
              {
                text: "往前直行，速度 0.5",
                feedback: "forward=0 沒有前進量。混控 left=0.5、right=-0.5，左右相反是原地旋轉。",
              },
              {
                text: "原地右轉（左輪前進、右輪倒退）",
                feedback: "正確。left = 0 + 0.5、right = 0 − 0.5，左右相反原地旋轉，方向向右。",
              },
              {
                text: "原地左轉",
                feedback: "turnRight 為正代表想右轉，左輪快。符號檢查：arcadeDrive 收到 zRotation = -0.5，負值向右。",
              },
              {
                text: "繞著左輪轉，右輪動、左輪停",
                feedback: "那是 left=0、right≠0 的情況。混控給的是左右相反、大小相等。",
              },
            ]}
            answerIndex={1}
            hints={["把數值代入 left = forward + turn、right = forward − turn。"]}
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：管線順序" minutes="2 分鐘" done={done[4]}>
          <ParsonsChallenge
            intro={<p>把搖桿管線排回正確順序。有一行干擾行要移除。</p>}
            lines={[
              "double forward = -controller.getLeftY();",
              "double turnRight = controller.getRightX();",
              "forward = MathUtil.applyDeadband(forward, 0.05);",
              "turnRight = MathUtil.applyDeadband(turnRight, 0.05);",
              "drive.arcadeDrive(forward, -turnRight, false);",
            ]}
            distractor="drive.arcadeDrive(controller.getLeftY(), controller.getRightX(), false);"
            hints={[
              "順序：讀值修符號 → 死區 → 混控輸出。",
              "干擾行沒修符號也沒死區，推搖桿會倒退又蠕動。",
            ]}
            successText="正確，而且排除了沒修符號的干擾行——那行會讓機器人倒退、右轉變左轉。"
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="小改寫：死區門檻怎麼選" minutes="2 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                駕駛員抱怨：放開搖桿機器人還慢慢蠕動，但微調位置時小推又沒反應。
                你檢查程式發現死區門檻寫 0.3。最合理的修正？
              </p>
            }
            options={[
              {
                text: "門檻改回 0.05~0.1：0.3 吃掉小幅度操作；蠕動若還在，再檢查是不是某一軸漏了死區",
                feedback: "正確。死區常用 0.05~0.1；0.3 讓微調遲鈍。兩軸都要套，漏一軸那軸就會蠕動。",
              },
              {
                text: "門檻改成 0，完全不用死區最靈敏",
                feedback: "沒有死區，±0.04 抖動直接變輸出，蠕動更嚴重。",
              },
              {
                text: "把平方曲線打開就能取代死區",
                feedback: "平方只壓低小輸入（0.04²=0.0016）不歸零，蠕動還在；死區與曲線是兩個工具。",
              },
              {
                text: "左右馬達出力調低，蠕動就不明顯了",
                feedback: "治標不治本，還犧牲全速。問題在輸入端沒清乾淨。",
              },
            ]}
            answerIndex={0}
            hints={["死區太大和太小各有什麼症狀？兩個症狀同時出現代表什麼？"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "new XboxController(0)", parts: "new／類別／埠號", role: is2027 ? "2027 套件 org.wpilib.driverstation（alpha）" : "0 是 Driver Station 手把埠號" },
          { code: "-controller.getLeftY()", parts: "負號／物件.方法()", role: "上推為負，取負得前進量" },
          { code: "controller.getRightX()", parts: "物件.方法()", role: "右推為正的轉向量" },
          { code: "MathUtil.applyDeadband(v, 0.05)", parts: "工具類別／死區／門檻", role: "小於門檻歸零並重縮放" },
          { code: "drive.arcadeDrive(fwd, -turn, false)", parts: "前進／zRotation／平方開關", role: "zRotation 正值向左，右轉傳負" },
        ]}
        errors={[
          { message: "推搖桿機器人倒退", meaning: "getLeftY 忘記取負號。" },
          { message: "想右轉卻左轉", meaning: "zRotation 符號沒取負，或 turn 定義搞反。" },
          { message: "放開搖桿還蠕動", meaning: "漏了死區，或只套一軸。" },
          { message: "cannot find symbol: getLeftY", meaning: "方法名拼錯，或 controller 變數名與骨架不一致。" },
        ]}
      />

      <FinalChallengeSection title="正式驗收：通過 3 個路徑點">
        <p>
          模擬駕駛會推搖桿依序前往 3 個路徑點（搖桿帶 ±0.04 抖動），
          你寫的混控要帶機器人依序進入每個路徑點 0.35 公尺內，限時 25 秒。
          管線就是範例那五行；方向反了先查兩個負號，停不穩先查死區。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "getLeftY() 上推回傳正還是負？前進量怎麼寫？",
          "arcadeDrive 的 zRotation 正值向哪邊？右推為什麼傳負？",
          "死區門檻常用多少？太大、太小各有什麼症狀？",
        ]}
        spiralNote="java-2 的死區判斷、java-4 的混控公式、wpilib-2 的比例輸出在本課合成真駕駛管線。下一課編碼器把「走了多遠」量出來，底盤開始知道自己在哪。"
        nextLesson="編碼器——ticks 換算成公尺，精準開到定點。"
      />
    </InteractiveShell>
  );
}

// sensors-2a PID 直覺：誤差與 P（觀念課，階段 2）。
// 完成判定＝小關卡全過寫進度；下一課 sensors-2 補 I/D 並做模擬驗收。
import {
  AnnotatedExample,
  ChallengeShell,
  ChoiceChallenge,
  CodeBlock,
  ConceptCard,
  FillBlankChallenge,
  LessonHeader,
  LessonSection,
  SyntaxTable,
  Term,
} from "@/components/interactive-lesson";
import {
  InteractiveShell,
  ReviewSection,
  useChallenges,
  type InteractiveLessonProps,
} from "./scaffold";
import { PidPlayground } from "./playgrounds";

const TOTAL = 6;

export default function Sensors2aLesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  const is2027 = edition === "2027";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "PID 增益等可調參數在 2027 改用 Tunables 發布到儀表板（SmartDashboard 已被 Telemetry/Tunables 取代）。",
        "誤差與比例控制邏輯、滑桿試玩情境和 2026 相同。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
      isConcept
    >
      <LessonHeader
        prerequisites={["比例減速停車（wpilib-2）", "編碼器/陀螺儀讀值（sensors-1、sensors-3）"]}
        newConcepts={["閉迴路：量測→誤差→出力→再量測", "比例項 P：出力 = kP × 誤差", "kP 太小停不到、太大過衝搖擺"]}
        terms={[
          { name: "誤差（error）", definition: "目標 − 目前值。符號代表方向、大小代表還差多少，是所有控制的起點。" },
          { name: "閉迴路控制", definition: "邊做邊量測、自己修正的控制；相對地寫死出力跑幾秒不看結果叫開迴路。" },
          { name: "kP（比例增益）", definition: "誤差換成出力的倍率。kP=0.3、誤差 0.2m 時出力 0.06。" },
          { name: "過衝（overshoot）", definition: "衝過目標的距離。慣性造成，驗收要求小於 0.3 公尺。" },
          { name: "穩態誤差", definition: "停下來後仍存在的殘差：出力太小推不動摩擦力/斜坡，停在目標外。" },
        ]}
        outcome="用滑桿體會 kP 的取捨，並能算出任一誤差下的比例出力、預測停不到位與過衝的成因。"
        minutes="約 15 分鐘，手機可完成。下一課補 I/D 並正式驗收。"
        spiral={[
          { concept: "比例減速", fromLessonId: "wpilib-2", fromLabel: "wpilib-2 馬達控制器", how: "power = error × 0.5 原來就是 P 控制，本課給它名字與調參觀念" },
          { concept: "變數當參數", fromLessonId: "java-1a", fromLabel: "java-1a 變數與型別入門", how: "kP 是 double 盒子，抽成常數方便現場調整" },
          { concept: "感測器回授", fromLessonId: "sensors-1", fromLabel: "sensors-1 編碼器", how: "每圈讀編碼器算誤差，就是閉迴路的量測端" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  螺旋複習比例減速（wpilib-2）：power = error × 0.5，
                  誤差剩 0.4 公尺時 power 是多少？為什麼這樣設計？
                </p>
              }
              options={[
                {
                  text: "0.2；越接近目標出力越小，自動減速防過衝",
                  feedback: "正確。這就是比例控制：出力與誤差成比例，本課把 0.5 命名為 kP 並學怎麼調。",
                },
                {
                  text: "0.9；誤差加係數",
                  feedback: "是相乘不是相加：0.4 × 0.5 = 0.2。",
                },
                {
                  text: "0.5；係數就是固定出力",
                  feedback: "係數是倍率不是出力本身；誤差變小出力跟著變小。",
                },
              ]}
              answerIndex={0}
              hints={["回想 wpilib-2 範例：剩 0.4 公尺自動降到多少？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：閉迴路——邊做邊看、自己修正">
          <p>
            回顧：wpilib-2 用「出力與距離成比例」停車、sensors-3 用同樣方法轉向。
            這種只看誤差的控制叫比例控制。先把迴路講清楚：每 20ms
            <strong>量測現況 → 算誤差（目標 − 目前）→ 決定出力 → 執行</strong>，然後再量一次。
            這叫
            <Term name="閉迴路控制" definition="量測結果回授回來修正自己。電池掉電、地板摩擦改變，它自動補償。" />
            。相對地寫死「0.5 出力跑 2 秒」不看結果叫開迴路，電池或摩擦一變結果就跑掉，
            自動模式用開迴路等於賭運氣。
          </p>
          <p className="text-sm">
            誤差方向千萬別算反：error = 目標 − 目前。寫成目前 − 目標，
            控制器越修正越遠、直接暴衝——這是 PID 最常見的低級錯誤。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 2：比例項 P——出力 = kP × 誤差">
          <p>
            <Term name="kP" definition="比例增益：把誤差（公尺/度/RPM）換成出力比例的倍率。單位不同 kP 量級不同，距離控制常用 0.3~0.8。" />
            是第一個要調的參數。誤差 4 公尺、kP = 0.3，出力 1.2 被 clamp 到 1.0 全速；
            誤差剩 0.2 公尺，出力自動降到 0.06 溫柔接近。出力永遠記得 clamp 在 -1~1
            （螺旋 java-4），誤差大時算出 3.0 交給馬達行為不可預測。
          </p>
          <CodeBlock
            label="最小範例"
            code={`double error = target - encoder.getDistance();
double power = MathUtil.clamp(KP * error, -1, 1);  // KP 是抽出來的常數`}
          />
        </ConceptCard>

        <ChallengeShell title="預測：算比例出力" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={<p>kP = 0.3、誤差剩 0.2 公尺，比例項出力（未限幅）是？誤差 4 公尺時呢？</p>}
            options={[
              {
                text: "0.06；誤差 4 公尺時 1.2 需 clamp 到 1.0",
                feedback: "正確。0.3×0.2=0.06 溫柔接近；0.3×4=1.2 超出範圍要限幅。同一公式自動處理遠近。",
              },
              {
                text: "0.6；誤差 4 公尺時也是 0.6",
                feedback: "0.3×0.2=0.06 不是 0.6（小數點）。出力隨誤差縮小而縮小，不是固定值。",
              },
              {
                text: "1.0；只要還有誤差就全速",
                feedback: "那是開關式控制，會衝過頭。比例控制的重點就是出力隨誤差連續變化。",
              },
              {
                text: "0；誤差小於 1 公尺視為到達",
                feedback: "驗收容忍 ±0.03 公尺，0.2 公尺誤差還很遠，出力 0.06 繼續爬。",
              },
            ]}
            answerIndex={0}
            hints={["出力 = kP × 誤差，兩個情境各算一次。"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：kP 的天生取捨——停不到 vs 過衝">
          <p>
            純 P 有兩個天生毛病，滑桿試玩會親手遇到：
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>kP 太小停不到位</strong>：接近目標出力太小，推不動摩擦力（或斜坡往後滑的力量），
              停在離目標一段距離處——<Term name="穩態誤差" definition="停穩後仍存在的殘差。下一課 I 項/前饋專門收這個尾。" /></li>
            <li><strong>kP 太大過衝搖擺</strong>：接近目標還給大出力，慣性衝過頭、來回修正，
              <Term name="過衝" definition="衝過目標的距離。下一課 D 項提前煞車壓住它。" />超標且穩不住。</li>
          </ul>
          <p className="text-sm">
            調參起點：只調 kP，由小加大到反應快、開始有一點過衝為止。
            下一課加 D 壓搖擺、加 I 收殘差——PID 三項各補一塊短板。
            {is2027 && " 2027 把 kP 放 Tunables 就能現場即時調。"}
          </p>
        </ConceptCard>

        <PidPlayground showID={false} />

        <ChallengeShell title="預測：滑桿結果判讀" minutes="1 分鐘" done={done[2]}>
          <ChoiceChallenge
            question={
              <p>
                滑桿試玩中 kP = 0.3 停在約 3.72 公尺不動（目標 4 公尺、斜坡地面）。
                把 kP 加大到 0.6 後停在約 3.86，還是不到。這個現象叫什麼、為什麼？
              </p>
            }
            options={[
              {
                text: "穩態誤差：誤差越小出力越小，小到推不贏斜坡就停住；加大 kP 殘差變小但不會消失",
                feedback: "正確。斜坡需要固定出力才站得住，純 P 在誤差 0 時出力 0，必然留殘差。I 項/前饋下一課解決。",
              },
              {
                text: "過衝：衝過頭又退回來",
                feedback: "曲線沒有衝過 4 公尺，是停在目標前。過衝是衝過頭，方向相反。",
              },
              {
                text: "編碼器壞了，讀值不準",
                feedback: "讀值沒問題，是控制律的天生限制：誤差小→出力小→推不動。",
              },
              {
                text: "kP 還不夠大，開到最大就能精準停在 4.00",
                feedback: "kP 過大會過衝搖擺、穩不住；而且誤差趨近 0 出力趨近 0，斜坡殘差永遠存在。需要 I 項。",
              },
            ]}
            answerIndex={0}
            hints={["停住時誤差不為零、出力也不為零，兩者平衡在哪？"]}
            onDone={() => mark(2)}
          />
        </ChallengeShell>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：P 控制骨架（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "private static final double KP = 0.5;", note: "增益抽成常數，現場好調" },
            { code: "@Override", note: "骨架標籤" },
            { code: "public void periodic() {", note: "閉迴路每 20ms 跑一圈" },
            { code: "  double error = target - encoder.getDistance();", note: "誤差＝目標 − 目前，方向別反" },
            { code: "  double power = MathUtil.clamp(KP * error, -1, 1);", note: "比例出力並限幅" },
            { code: `  leftMotor.${is2027 ? "setThrottle" : "set"}(power);`, note: "左右同出力" },
            { code: `  rightMotor.${is2027 ? "setThrottle" : "set"}(power);` },
            { code: "}", note: "下一圈重新量測修正" },
          ]}
        />
        <p className="text-sm leading-relaxed">
          這支骨架在平地停得不錯，但斜坡驗收（下一課）純 P 停在 ±0.03 外——
          先理解為什麼，下一課的 I/D 才不是背公式。
        </p>
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：誤差方向與 kP 取捨">
        <ChallengeShell title="填空：誤差與出力" minutes="2 分鐘" done={done[3]}>
          <FillBlankChallenge
            intro={<p>補上誤差方向與比例出力兩個空格。</p>}
            template={`double error = ___ - encoder.getDistance();
double power = MathUtil.clamp(___ * error, -1, 1);`}
            blanks={[
              { accept: ["target", "TargetDistance"], placeholder: "目標變數", wrongHint: "誤差 = 目標 − 目前。寫反會暴衝。" },
              { accept: ["KP", "kP", "0.5", "0.6", "0.3"], placeholder: "增益", wrongHint: "比例增益常數的名字。" },
            ]}
            hints={["error = target − 目前；power = kP × error 再 clamp。"]}
            successText="正確。誤差方向對了，控制器才會往目標修正而不是暴衝。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="預測：開迴路 vs 閉迴路" minutes="1 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                自動模式寫死「0.5 出力跑 2 秒停」，練習時剛好停在射球點，
                比賽電池掉到 11V 卻停太短。這段程式的問題是？
              </p>
            }
            options={[
              {
                text: "開迴路不量測結果，電池/摩擦一變距離就跑掉；應改閉迴路用編碼器誤差控制",
                feedback: "正確。閉迴路每圈量測修正，條件變了自動補償；開迴路等於賭條件不變。",
              },
              {
                text: "0.5 出力太小，改 1.0 跑 1 秒就好",
                feedback: "換一組寫死數字還是開迴路，條件一變照樣跑掉。",
              },
              {
                text: "應該跑 2.5 秒補償電池",
                feedback: "補償值本身也會隨電池狀態變。量測修正才是解法。",
              },
              {
                text: "馬達壞了",
                feedback: "馬達沒壞，是控制方式不看結果。",
              },
            ]}
            answerIndex={0}
            hints={["這段程式執行中有讀感測器修正自己嗎？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="小改寫：kP 調參方向" minutes="2 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                平地測試：kP = 0.2 反應慢、停在離目標 0.1 公尺處；隊友建議直接 kP = 2.0
                「一次到位」。你該怎麼做？
              </p>
            }
            options={[
              {
                text: "由小逐步加大（0.2→0.4→0.6…）逐次測試記錄，調到快但開始微過衝為止",
                feedback: "正確。一次跳到 2.0 幾乎必然大幅過衝搖擺；逐步加大＋記錄才知道每個值的效果，這是調參紀律。",
              },
              {
                text: "照建議開 2.0，越快越好",
                feedback: "誤差 0.5 時出力就 clamp 滿格，接近目標還全速，過衝搖擺穩不住。",
              },
              {
                text: "kP 改小到 0.1 更溫柔",
                feedback: "已經停不到位了，改小殘差更大。",
              },
              {
                text: "不用調，0.1 公尺誤差可以接受",
                feedback: "驗收 ±0.03 公尺，0.1 不過。而且斜坡情境殘差更大。",
              },
            ]}
            answerIndex={0}
            hints={["調參紀律：一次動多少？要不要記錄？"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "double error = target - current;", parts: "目標 − 目前", role: "誤差方向：正值要往前修正" },
          { code: "KP * error", parts: "增益 × 誤差", role: "比例項出力" },
          { code: "MathUtil.clamp(power, -1, 1)", parts: "限幅三引數", role: "出力交給馬達前必做" },
          { code: "private static final double KP = 0.5;", parts: "常數宣告", role: "增益抽常數，現場好調" },
        ]}
        errors={[
          { message: "越修正越遠暴衝", meaning: "誤差方向算反（目前 − 目標）。" },
          { message: "停在目標外不動", meaning: "穩態誤差：kP 太小或缺 I 項/前饋。" },
          { message: "衝過頭來回搖擺", meaning: "kP 太大，缺 D 項煞車。" },
        ]}
      />

      <LessonSection id="final" step="觀念課完成" title="下一課正式驗收">
        <p>
          本課是觀念課：小關卡全過即完成。下一課 sensors-2 補上 I（收殘差）與 D（壓過衝），
          在斜坡情境正式驗收：開 4 公尺停在 ±0.03 公尺、過衝 &lt; 0.3 公尺。
          先想好：純 P 為什麼過不了那關？
        </p>
      </LessonSection>

      <ReviewSection
        checks={[
          "誤差怎麼算？方向反了會怎樣？",
          "kP = 0.3、誤差 0.2，出力多少？",
          "kP 太小、太大各有什麼症狀？",
          "開迴路和閉迴路差在哪？",
        ]}
        spiralNote="wpilib-2 的比例減速在本課命名為 P 控制；sensors-1 編碼器成為閉迴路量測端。下一課 I/D 補齊，之後飛輪守速、瞄準轉向、砲塔追蹤全是同一套 PID 螺旋重現。"
        nextLesson="PID 入門完整版——I 收殘差、D 壓過衝，斜坡精準停定點。"
      />
    </InteractiveShell>
  );
}

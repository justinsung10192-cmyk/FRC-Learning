// wpilib-1a 自動模式結構（觀念課，階段 5，新序 30）。
// 只講一點：自動序列的時間管理——每步動作＋結束條件＋逾時保險、
// 15 秒預算、平行預轉、感測器回饋 vs 開迴路計時。下一課 wpilib-1 正式驗收。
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
import { AutoTimelinePlayground } from "./playgrounds";

const TOTAL = 6;

export default function Wpilib1aLesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  const is2027 = edition === "2027";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "2027 自動模式改 OpMode / Commands v3（coroutine 序列，v2 仍保留，alpha）；每步動作＋結束條件＋逾時保險的結構不變。",
        "2027 選擇器 Selectable（Tunables）取代 SendableChooser（alpha 示意）；控制器 Systemcore、套件 org.wpilib.*。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
      isConcept
    >
      <LessonHeader
        prerequisites={["狀態機入門（command-2a）", "射球序列（command-3）", "距離與角度計算（ir-2）"]}
        newConcepts={["自動序列：每步動作＋結束條件＋逾時保險", "15 秒時間預算與平行預轉", "感測器回饋推進 vs 開迴路計時"]}
        terms={[
          { name: "自動模式（Autonomous）", definition: "比賽開場 15 秒操作員不能碰搖桿，機器人照程式自己得分。" },
          { name: "路徑點（Waypoint）", definition: "流程要依序到達的目標位置；WaypointIndex 表示現在進行到哪一段。" },
          { name: "結束條件", definition: "怎樣算這一步做完，來自感測器：距離夠近、球射完、吸到指定顆數。" },
          { name: "逾時保險（timeout）", definition: "這一步跑太久就跳下一步，保住後面的部分分數，不卡死整段自動。" },
          { name: "開迴路計時", definition: "寫死開幾秒就停、不看感測器；起始位置或打滑一變整條路線偏掉。" },
        ]}
        outcome="把一條自動流程拆成有結束條件與逾時保險的步驟，並算得出 15 秒預算。"
        minutes="約 20 分鐘，含自動步驟時間軸試玩。"
        spiral={[
          { concept: "狀態機", fromLessonId: "command-2a", fromLabel: "command-2a 狀態機入門", how: "自動步驟就是狀態：每圈依目前步驟輸出、檢查轉移條件" },
          { concept: "periodic 心智模型", fromLessonId: "java-2", fromLabel: "java-2 迴圈", how: "每 20ms 被問一次現在輸出多少，不是執行一次的腳本" },
          { concept: "條件守門", fromLessonId: "command-3", fromLabel: "command-3 射球序列", how: "到速才 feed 的紀律搬進自動射球段" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  🌀 螺旋複習 command-2a：自動流程「開出起始區 → 射 3 球 → 撿 2 球」
                  用狀態機寫時，同一時刻機器人處於幾個步驟？
                </p>
              }
              options={[
                {
                  text: "一個：狀態變數記住目前步驟，每圈只執行該步驟的行為並檢查轉移",
                  feedback: "正確。自動序列就是狀態機，WaypointIndex 就是狀態。",
                },
                {
                  text: "三個同時，靠馬達自己協調",
                  feedback: "同時開車又射球會互相干擾；平行只用在互不干擾的動作（如飛輪預轉）。",
                },
                {
                  text: "零個，自動模式不用寫程式",
                  feedback: "自動模式全靠程式，操作員不能碰搖桿。",
                },
                {
                  text: "看裁判決定",
                  feedback: "流程順序由你的程式決定，裁判只計時 15 秒。",
                },
              ]}
              answerIndex={0}
              hints={["回想狀態機：同一時刻只有一個狀態。"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="opening" step="開場問題" title="先想一想：15 秒沒人能救場，流程卡在第一步會怎樣？">
        <p>
          2020 Infinite Recharge 開場自動只有 15 秒，操作員完全不能碰搖桿：
          程式寫成什麼樣，機器人就跑成什麼樣。球滾走、輪子打滑、感測器讀不到值，
          任何一步都可能做不完。這課只講一件事：<strong>怎麼把流程拆成不會卡死的步驟，
          並把 15 秒預算算清楚</strong>。下一課你要在模擬裡真的跑完
          開出起始區（+5）→ 射 3 球（每球 +4）→ 撿 2 球（每球 +2 練習計分），
          滿分 21、達標 19。
        </p>
      </LessonSection>

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：每一步 = 動作＋結束條件＋逾時保險">
          <p>
            一條好的自動流程，每一步先在紙上列三樣：<strong>做什麼</strong>（馬達輸出組合）、
            <strong>怎樣算做完</strong>（
            <Term name="結束條件" definition="來自感測器回饋：距離進容忍值內、球數射完、吸到指定顆數。用範圍判斷（小於容忍值），不要要求剛好等於 0。" />
            ）、<strong>跑太久怎麼辦</strong>（
            <Term name="逾時保險" definition="這一步超過預估時間就放棄進下一步。拿得到的部分分數永遠比卡死在第一步好。" />
            ）。只有動作沒有結束條件，程式永遠卡在那一步；
            結束條件太寬鬆，還沒到位就判定完成，分數一樣飛掉。
          </p>
          <CodeBlock
            label="最小範例：一步的骨架"
            code={`// 步驟 0：開出起始區
// 動作：throttle 依 Distance、zRotation 依 HeadingError
// 結束條件：Distance <= 0.35（進路徑點 0.35 公尺內）
// 逾時保險：這步超過 4 秒還沒到，跳步驟 1 保住射球分數`}
          />
        </ConceptCard>

        <ChallengeShell title="診斷：用等待卡住週期" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={
              <p>
                學員在 autonomousPeriodic 裡寫迴圈「等 2 秒再下一步」排流程，
                機器人被判定失聯停機。為什麼？
              </p>
            }
            options={[
              {
                text: "TimedRobot 每 20ms 要跑一個週期，卡住會讓感測器、馬達與看門狗全部停擺",
                feedback: "正確。每圈只做一次判斷就回傳，進度用狀態變數記——這是 periodic 心智模型。",
              },
              {
                text: "迴圈寫太長",
                feedback: "長短不是問題，卡住週期才是。",
              },
              {
                text: "自動模式只有 15 秒，等 2 秒太浪費",
                feedback: "浪費是其次；失聯停機是因為週期被卡住。",
              },
              {
                text: "馬達會自動反轉",
                feedback: "不會；問題是整個週期停擺。",
              },
            ]}
            answerIndex={0}
            hints={["periodic 多久被呼叫一次？卡住時誰在等？"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 2：15 秒預算——先算帳、重疊能重疊的">
          <p>
            射 3 球要等飛輪加速與每球回速（掉速 450 RPM，command-3 練過），
            撿 2 球要開車、對準、吸入。先估每步秒數，總和必須小於 15 秒並留緩衝。
            互不干擾的事<strong>平行</strong>做：開車前往射球位置的同時飛輪
            <Term name="預轉" definition="提前把飛輪加速到目標轉速，到位置時剛好到速馬上能射，不用原地等。" />
            ，到位置馬上射；必須等條件的（到速才 feed）用條件守門，不能平行亂開。
            WPILib 指令組合的 ParallelCommandGroup / Commands.parallel 就是這個概念。
          </p>
        </ConceptCard>

        <AutoTimelinePlayground />

        <ChallengeShell title="填空：三步的結束條件" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：開出起始區的距離容忍、射球段結束的球數、撿球段的距離範圍。</p>}
            template={`// 步驟 0 結束：Distance <= ___ 公尺（進路徑點範圍，+5 分）
// 步驟 1 結束：BallsStored == ___（預裝球全射完）
// 步驟 2 結束：撿滿 2 球；撿球要在球堆 ___ 公尺內且 intake 開著`}
            blanks={[
              { accept: ["0.35"], placeholder: "路徑點容忍（公尺）", wrongHint: "驗收進 0.35 公尺內才算開出起始區。" },
              { accept: ["0"], placeholder: "射完後球數", wrongHint: "3 顆全射完，車上剩幾顆？" },
              { accept: ["0.65"], placeholder: "撿球範圍（公尺）", wrongHint: "球堆 0.65 公尺內、intake > 0.3 才累計撿球。" },
            ]}
            hints={["0.35、0、0.65——下一課驗收的真門檻。"]}
            successText="正確。三步的結束條件都來自感測器，不是計時。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：回饋推進、計時只當保險">
          <p>
            起始位置每場差幾公分、朝向偏幾度、輪子會打滑。
            流程完全靠「開 2 秒、轉 1 秒」的
            <Term name="開迴路計時" definition="不看感測器寫死時間。條件一變結果就跑掉，PID 課（sensors-2a）已經見過同樣的毛病。" />
            ，整條路線全偏。正確做法：編碼器距離決定停在哪、陀螺儀 HeadingError
            修正方向、球數決定射完沒——<strong>感測器回饋收尾</strong>；
            計時只用來當逾時保險。模擬給你的 Distance / HeadingError / BallsStored
            就是練習用回饋推進。先射再撿也有帳要算：預裝 3 顆先射掉騰出空間，
            再撿 2 顆才不會超過 5 顆上限卡球。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="範例：自動流程設計表（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "步驟 0 開出起始區：throttle 依 Distance、z 依 HeadingError", note: "動作" },
            { code: "  結束：Distance <= 0.35 → +5 分；逾時 4 秒跳下一步", note: "結束條件＋保險" },
            { code: "  同時：飛輪全程預轉 3500 RPM（平行，省加速等待）", note: "時間重疊" },
            { code: "步驟 1 原地射 3 球：底盤停穩、到速（|誤差| <= 50）才 feed", note: "條件守門" },
            { code: "  結束：BallsStored == 0；每進 1 球 +4 分", note: "球數回饋" },
            { code: "步驟 2 開到球堆撿 2 球：開車＋intake 開，0.65m 內累計", note: "動作組合" },
            { code: "  結束：撿滿 2 球（每球 +2 練習分）；15 秒到未完就停", note: "總預算 15 秒" },
          ]}
        />
        {is2027 && (
          <p className="text-sm leading-relaxed">
            2027 版（alpha）：自動改 OpMode / Commands v3 coroutine 序列，
            設計表三欄（動作／結束條件／逾時）照樣先列再寫。
          </p>
        )}
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡">
        <ChallengeShell title="排序：設計一條自動流程" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>把設計自動流程的步驟排回順序。有一行干擾行要移除。</p>}
            lines={[
              "列得分目標與順序，估每步秒數，總和 < 15 秒留緩衝",
              "為每步寫結束條件（感測器回饋，不只靠計時）",
              "決定每步輸出組合，互不干擾的平行（如飛輪預轉）",
              "為每步加逾時保險，跑太久跳下一步",
              "分段測試：先只跑第一步，確認再逐步加上後面步驟",
            ]}
            distractor="整條流程一次寫完，跑完整場再一起找問題"
            hints={["先算帳、再條件、再輸出、再保險、最後分段驗證。", "干擾行是除錯大忌。"]}
            successText="正確。先設計表、後寫程式，分段測試定位問題。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="計算：時間預算與預轉" minutes="1 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                開車 4 秒、射球 6 秒（含原地等加速 1.2 秒）、撿球 5 秒，
                不預轉總共 15 秒剛好用滿。改成開車同時飛輪預轉，總時間變多少？
                為什麼剛好 15 秒還是不好？
              </p>
            }
            options={[
              {
                text: "13.8 秒；剛好用滿沒緩衝，打滑或起始位置誤差就超時丟分",
                feedback: "正確。平行預轉省下等待，緩衝是給真實世界誤差的。",
              },
              {
                text: "15 秒不變，預轉不省時間",
                feedback: "加速與開車重疊，原地等待的那段就省下來了。",
              },
              {
                text: "12 秒；剛好用滿最好，分數最高",
                feedback: "省的是 1.2 秒等待不是 3 秒；沒緩衝的流程一打滑就全丟。",
              },
              {
                text: "16.2 秒，預轉更慢",
                feedback: "平行是重疊不是串聯，不會變慢。",
              },
            ]}
            answerIndex={0}
            hints={["15 − 1.2 = ? 緩衝留給什麼？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="🌀 螺旋變形題：狀態機搬進自動" minutes="1 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                🌀 螺旋複習 command-2a＋java-2：自動步驟 1（射球）的轉移條件
                「BallsStored == 0 就進步驟 2」，應該寫在哪裡、多久檢查一次？
              </p>
            }
            options={[
              {
                text: "periodic() 每圈檢查目前步驟的轉移條件，成立就改狀態",
                feedback: "正確。狀態機每圈推進，自動序列和進球協調同一個骨架。",
              },
              {
                text: "autonomousInit 檢查一次就好",
                feedback: "Init 只跑一次，那時球還沒射，條件永遠不成立。",
              },
              {
                text: "寫一個 while 迴圈等到球射完",
                feedback: "卡住週期失聯停機，剛才診斷過的錯誤。",
              },
              {
                text: "不用檢查，射球段固定跑 5 秒",
                feedback: "開迴路計時：回速慢一拍就少射一球，球數回饋才準。",
              },
            ]}
            answerIndex={0}
            hints={["狀態機轉移在哪裡檢查？periodic 多久一圈？"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "autonomousInit() 一次 / autonomousPeriodic() 每 20ms", parts: "自動入口分工", role: "歸零準備 vs 每圈判斷" },
          { code: "WaypointIndex 0/1/2/3", parts: "目前步驟（狀態）", role: "開車／射球／撿球／完成" },
          { code: "Distance <= 0.35", parts: "步驟 0 結束條件", role: "進路徑點範圍 +5 分" },
          { code: "BallsStored == 0", parts: "步驟 1 結束條件", role: "預裝 3 球射完" },
          { code: "逾時跳下一步", parts: "保險", role: "保住部分分數不卡死" },
        ]}
        errors={[
          { message: "機器人失聯停機", meaning: "週期被迴圈/等待卡住；每圈只判斷一次就回傳。" },
          { message: "流程卡在某一步不動", meaning: "沒有結束條件或條件永遠不成立；用範圍判斷＋逾時保險。" },
          { message: "每場路線都偏一點", meaning: "開迴路計時；改感測器回饋收尾，計時只當保險。" },
          { message: "15 秒到還沒撿完球", meaning: "預算沒算或沒預轉重疊；先算帳、平行能平行的。" },
        ]}
      />

      <ReviewSection
        checks={[
          "每一步的三樣東西是什麼？結束條件為什麼要用範圍判斷？",
          "飛輪預轉省的是哪段時間？為什麼剛好 15 秒還是不好？",
          "回饋推進與開迴路計時的差別？計時在自動裡的正確角色？",
        ]}
        spiralNote="狀態機（command-2a）變自動步驟、periodic（java-2）每圈檢查轉移、到速守門（command-3）搬進射球段。下一課把設計表寫成程式，在 15 秒模擬正式驗收。"
        nextLesson="自動模式（wpilib-1）——開出起始區、射 3 球、撿 2 球，達標 19/21。"
      />
    </InteractiveShell>
  );
}

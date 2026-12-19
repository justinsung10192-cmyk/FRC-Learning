// git-2 按鈕綁定與指令組合（綜合課，階段 5，新序 32）。
// 綜合挑戰＝下方模擬驗收：A 按一下一鍵吸球、B 按一下一鍵瞄準射球
// （按鈕只按 0.5 秒、限時 40 秒、只有 1 球、tx 起始 +13）。
// 教考對齊：Trigger 綁法、latch 狀態機寫法教到位、indexer 吸到停、
// 瞄準 z 給負、雙條件 feed、指令組合與仲裁。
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
import { ButtonBindingPlayground } from "./playgrounds";

const TOTAL = 6;

export default function Git2Lesson({ edition }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL);
  const is2027 = edition === "2027";
  const set = is2027 ? "setThrottle" : "set";
  return (
    <InteractiveShell
      edition={edition}
      editionDifferences={[
        "2027 Commands v3（coroutine 序列，v2 仍保留，alpha）；Trigger 綁法與 latch 概念相同。",
        "2027 套件 org.wpilib.*、馬達輸出 setThrottle（示意）；驗收門檻相同。",
      ]}
      doneCount={doneCount}
      total={TOTAL}
    >
      <LessonHeader
        prerequisites={["自動模式（wpilib-1）", "邊緣偵測與計數（command-1a）", "Limelight 瞄準（sensors-4）"]}
        newConcepts={["Trigger 綁法 onTrue/whileTrue/toggleOnTrue", "latch 狀態機：一鍵序列自己跑完", "指令組合與子系統仲裁"]}
        terms={[
          { name: "Trigger", definition: "WPILib 表示按鈕條件的類別，綁定方式決定指令生命週期。" },
          { name: "onTrue", definition: "按下的瞬間啟動指令，之後自己跑到完成，適合一鍵射球序列。" },
          { name: "whileTrue", definition: "按住期間執行、放開立刻取消，適合吸球這種持續控制。" },
          { name: "latch（鎖存）", definition: "用 field 記住「序列進行中」，按鈕只負責啟動，放開不中斷。" },
          { name: "子系統需求（requirements）", definition: "指令宣告要用哪個子系統；衝突時舊指令被中斷，避免搶同一機構。" },
        ]}
        outcome="A 按一下自動吸球、B 按一下自動瞄準到速射進 1 球，序列自己跑完。"
        minutes="約 25 分鐘，含按鈕綁定模擬與下方驗收。"
        spiral={[
          { concept: "邊緣偵測", fromLessonId: "command-1a", fromLabel: "command-1a 邊緣偵測與計數", how: "onTrue 就是按鈕的上升邊緣：按下那一圈啟動一次" },
          { concept: "狀態機", fromLessonId: "command-2a", fromLabel: "command-2a 狀態機入門", how: "latch 序列拆待命/吸球/等B/射球，每段感測器條件切換" },
          { concept: "tx 瞄準符號", fromLessonId: "sensors-4", fromLabel: "sensors-4 Limelight 瞄準", how: "tx 正值目標在右、z 給負；與開車 HeadingError 同號相反" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習（答錯不擋路）" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  🌀 螺旋複習 command-1a：onTrue 綁定「按下的瞬間啟動」，
                  和邊緣偵測的哪個概念相同？
                </p>
              }
              options={[
                {
                  text: "上升邊緣：訊號由 false 跳 true 的那一圈只觸發一次",
                  feedback: "正確。按住不放也只啟動一次，序列靠 latch 自己跑完。",
                },
                {
                  text: "每圈 true 都觸發一次",
                  feedback: "那是數狀態不數邊緣，一顆球被數 50 次的錯誤。",
                },
                {
                  text: "下降邊緣：放開才觸發",
                  feedback: "那是 onFalse；onTrue 是按下瞬間。",
                },
                {
                  text: "計時觸發",
                  feedback: "Trigger 看的是按鈕狀態跳變，不是計時。",
                },
              ]}
              answerIndex={0}
              hints={["回想上升邊緣的判斷：now && !prev。"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="opening" step="開場問題" title="先想一想：操作員要按四顆鈕還要抓時機，比賽壓力下會怎樣？">
        <p>
          手動階段 2 分 15 秒，問題不是能不能動，而是操作員忙不忙得過來。
          吸球、輸送、飛輪、瞄準、送球各按一顆鈕，一定按錯順序。
          好的手動程式把固定動作包成<strong>一鍵序列</strong>：按一下「射球」，
          程式自己對準、等到速、送球；操作員只負責開車與決定時機。
          本課驗收腳本：A 按 0.5 秒吸球、吸到 1 秒後 B 按 0.5 秒射球，
          只有 1 球，射偏直接失敗。
        </p>
      </LessonSection>

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：Trigger 綁法——選對生命週期">
          <p>
            WPILib 用
            <Term name="Trigger" definition="按鈕條件物件。CommandXboxController 的 pad.a() 回傳 Trigger，再用 onTrue/whileTrue 綁指令，集中寫在 RobotContainer。" />
            把按鈕事件連到指令：
            <strong>onTrue</strong> 按下啟動、自己跑完（一鍵射球）；
            <strong>whileTrue</strong> 按住執行、放開取消（吸球）；
            <strong>onFalse</strong> 放開啟動；
            <strong>toggleOnTrue</strong> 按一下開、再按一下關（飛輪預轉開關）。
            綁法符合操作直覺，操作員不用看手把就摸得到常用鈕。
            底盤預設指令（default command）是搖桿駕駛，瞄準指令接管轉向、
            序列結束自動回到駕駛。
          </p>
          <CodeBlock
            label="最小範例：RobotContainer 綁定（真機寫法）"
            code={`CommandXboxController pad = new CommandXboxController(0);
pad.a().whileTrue(intakeCommand);        // 按住吸球
pad.b().onTrue(aimAndShootCommand);      // 按一下跑完整套
pad.x().toggleOnTrue(flywheelPreSpin);   // 切換預轉`}
          />
        </ConceptCard>

        <ChallengeShell title="配對：綁法選哪個" minutes="1 分鐘" done={done[1]}>
          <ChoiceChallenge
            question={<p>「按住吸球、放開停止」與「按一下跑完整套射球序列」分別用哪種綁法？</p>}
            options={[
              {
                text: "吸球 whileTrue、射球 onTrue",
                feedback: "正確。持續控制用 whileTrue、一次性流程用 onTrue。",
              },
              {
                text: "吸球 onTrue、射球 whileTrue",
                feedback: "反了：射球用 whileTrue 操作員要一直按住，序列還沒跑完放開就取消。",
              },
              {
                text: "兩者都 onTrue",
                feedback: "吸球用 onTrue 放開不停，吸滿還繼續轉卡球。",
              },
              {
                text: "兩者都 onFalse",
                feedback: "onFalse 是放開才啟動，兩個都不合。",
              },
            ]}
            answerIndex={0}
            hints={["一個按住才有效、一個按一下跑完整套。"]}
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 2：latch 狀態機——驗收的寫法教到位">
          <p>
            模擬給的是按鈕狀態（getAButton / getBButton），你要自己實現 onTrue：
            用 <strong>state field latch 住序列</strong>。四段：
            0 待命 →（A 按下）1 吸球：intake 與 indexer <strong>同時開</strong>
            累計 1 秒才吸到（只開一個吸不到）→（hasBallSensor）2 等 B：
            <strong>indexer 立刻停</strong>（它兼 feed，不停球直接射偏）
            →（B 按下）3 射球：瞄準 tx（起始 +13°，z 給<strong>負值</strong>向右轉）、
            飛輪守 3500，|tx| &lt; 0.7 且 |誤差| ≤ 50 才開 indexer feed。
            按鈕只按 0.5 秒，每圈只看按鈕當下狀態，序列永遠做不完。
          </p>
        </ConceptCard>

        <ButtonBindingPlayground />

        <ChallengeShell title="填空：latch 狀態切換" minutes="2 分鐘" done={done[2]}>
          <FillBlankChallenge
            intro={<p>補上三個空格：A 啟動吸球、吸到切等 B、B 啟動射球的狀態值。</p>}
            template={`if (state == 0 && controller.getAButton()) state = ___; // 吸球
if (state == 1 && hasBallSensor.get()) state = ___;    // 等 B，indexer 停
if (state == 2 && controller.getBButton()) state = ___; // 瞄準射球`}
            blanks={[
              { accept: ["1"], placeholder: "吸球狀態", wrongHint: "待命 0 的下一個是吸球。" },
              { accept: ["2"], placeholder: "等 B 狀態", wrongHint: "吸到球後進等 B，不要直接射。" },
              { accept: ["3"], placeholder: "射球狀態", wrongHint: "B 按下才進射球序列。" },
            ]}
            hints={["1、2、3——按鈕只切狀態，輸出由狀態決定。"]}
            successText="正確。按鈕切狀態、狀態決定輸出，這就是 latch。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ConceptCard title="觀念 3：指令組合與仲裁">
          <p>
            小指令拼大動作：<strong>循序</strong> sequence（瞄準完成才送球）、
            <strong>平行</strong> parallel（飛輪加速同時瞄準轉向）、
            <strong>競速</strong> race（動作加逾時保護，任一完成全結束）、
            <strong>截止</strong> deadline（以主指令完成為準）。
            原則和自動模式相同：有依賴排循序、互不干擾排平行、等條件用守門。
            同時按吸球與射球怎麼辦？WPILib 用
            <Term name="子系統需求" definition="新指令宣告需要某子系統，正在用它的舊指令被中斷。periodic 寫法要自己仲裁：射球序列進行中忽略吸球輸入。" />
            仲裁；序列完成後 feed 關、飛輪回待命，輸出回到安全狀態。
            自動與一鍵序列是同一套組合工具，差別只在啟動方式：計時 vs 按鈕。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：latch 一鍵吸球＋射球（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "if (state == 0 && controller.getAButton()) state = 1;", note: "A 按下 latch 吸球" },
            { code: "if (state == 1 && hasBallSensor.get()) state = 2;", note: "吸到切等 B" },
            { code: "if (state == 2 && controller.getBButton()) state = 3;", note: "B 按下 latch 射球" },
            { code: "double tx = limelight.getEntry(\"tx\").getDouble(0);", note: "起始 +13，目標在右" },
            { code: "double error = 3500 - flywheelMotor.getEncoder().getVelocity();", note: "飛輪誤差" },
            { code: "if (state == 1) {", note: "吸球段" },
            { code: `  intakeMotor.${set}(0.8); indexerMotor.${set}(0.8);`, note: "同時開才吸得到" },
            { code: "} else if (state == 3) {", note: "射球段" },
            { code: "  drive.arcadeDrive(0, MathUtil.clamp(-tx * 0.04, -0.6, 0.6), false);", note: "z 給負向右瞄" },
            { code: "  flywheelMotor.setVoltage(MathUtil.clamp(3500 / 473 + error * 0.004, 0, 12));", note: "守速" },
            { code: `  indexerMotor.${set}(Math.abs(tx) < 0.7 && Math.abs(error) <= 50 ? 0.8 : 0);`, note: "雙條件 feed" },
            { code: "} else {", note: "待命/等 B" },
            { code: `  intakeMotor.${set}(0); indexerMotor.${set}(0);`, note: "indexer 停，防誤射" },
            { code: "}", note: "按鈕放開序列照跑（latch）" },
          ]}
        />
        {is2027 && (
          <p className="text-sm leading-relaxed">
            2027 版（alpha）：Commands v3 coroutine 可把序列寫成循序 await，
            latch 狀態機邏輯與門檻不變。
          </p>
        )}
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡">
        <ChallengeShell title="排序：一鍵射球序列" minutes="2 分鐘" done={done[3]}>
          <ParsonsChallenge
            intro={<p>把一鍵序列排回順序。有一行干擾行要移除。</p>}
            lines={[
              "A 按下 latch 吸球：intake 與 indexer 同時開",
              "hasBall 後切等 B：indexer 立刻停，防誤射",
              "B 按下 latch 射球：瞄準 tx（z 給負）＋飛輪加速（平行）",
              "雙條件成立（|tx| < 0.7 且 |誤差| ≤ 50）才開 feed",
              "射出後回待命：feed 關、輸出回安全狀態",
            ]}
            distractor="B 按下的同一瞬間直接開 feed，瞄準加速之後再說"
            hints={["先吸、停 indexer、等 B、瞄準加速、守門 feed。", "干擾行違反所有守門紀律。"]}
            successText="正確。按鈕啟動、感測器切換、條件守門。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="診斷：feed 直接綁按鈕" minutes="1 分鐘" done={done[4]}>
          <ChoiceChallenge
            question={
              <p>
                學員寫「B 按下就開 indexer、放開就停」，球射偏失敗。
                錯在哪兩件事？
              </p>
            }
            options={[
              {
                text: "沒 latch（只按 0.5 秒序列做不完）＋ feed 沒守門（還沒對準到速就送球）",
                feedback: "正確。按鈕只啟動序列，feed 由雙條件守門。",
              },
              {
                text: "B 鈕應該改 A 鈕",
                feedback: "按鈕選哪顆不是問題，邏輯才是。",
              },
              {
                text: "indexer 輸出太小",
                feedback: "輸出夠大；問題是時機不對、序列沒跑完。",
              },
              {
                text: "飛輪增益太小",
                feedback: "增益再大也救不了沒瞄準就 feed。",
              },
            ]}
            answerIndex={0}
            hints={["按鈕只按 0.5 秒；feed 前要滿足哪兩個條件？"]}
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="🌀 螺旋變形題：符號對照總整理" minutes="1 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <p>
                🌀 螺旋複習 wpilib-1＋sensors-4：tx = +13（目標在右）瞄準時 z 給什麼號？
                HeadingError = +13（目標在左）開車時 z 給什麼號？
              </p>
            }
            options={[
              {
                text: "瞄準 z 給負（向右轉）、開車 z 給正（向左轉），兩者相反",
                feedback: "正確。tx 正=目標在右、HeadingError 正=目標在左，定義相反所以符號相反。",
              },
              {
                text: "兩者都給正",
                feedback: "瞄準給正會向左越瞄越偏。",
              },
              {
                text: "兩者都給負",
                feedback: "開車給負會越轉越偏離路徑點。",
              },
              {
                text: "看增益大小決定",
                feedback: "符號由定義決定，與增益無關。",
              },
            ]}
            answerIndex={0}
            hints={["先問目標在哪邊，再問 z 正值向哪轉。"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "pad.b().onTrue(command)", parts: "一鍵序列綁定", role: "按下啟動、自己跑完" },
          { code: "pad.a().whileTrue(command)", parts: "持續控制綁定", role: "按住執行、放開取消" },
          { code: "state field latch", parts: "手刻 onTrue", role: "按鈕切狀態、狀態決定輸出" },
          { code: "clamp(-tx * 0.04, -0.6, 0.6)", parts: "瞄準轉向", role: "tx 正目標在右、z 給負" },
          { code: "Commands.sequence / parallel / race", parts: "指令組合", role: "循序／平行／逾時保護" },
        ]}
        errors={[
          { message: "按一下序列做不完", meaning: "沒 latch，每圈只看按鈕當下狀態；用 state field 記住。" },
          { message: "吸到球立刻射偏", meaning: "indexer 沒停，它兼 feed；吸到切等 B 時立刻停。" },
          { message: "只開 intake 吸不到球", meaning: "吸球要 intake 與 indexer 同時開累計 1 秒。" },
          { message: "瞄準越瞄越偏", meaning: "z 符號給反；tx 正給負，與 HeadingError 相反。" },
        ]}
      />

      <FinalChallengeSection title="綜合挑戰：A 一鍵吸球、B 一鍵瞄準射球（限時 40 秒）">
        <p>
          在 RobotProgram.periodic() 用 state field latch：A 按下進吸球
          （intake＋indexer 同開），hasBall 後停 indexer 等 B，
          B 按下進射球（z = clamp(-tx×0.04) 瞄準、飛輪守 3500、
          |tx| &lt; 0.7 且 |誤差| ≤ 50 才 feed）。按鈕只按 0.5 秒、
          只有 1 球，射偏直接失敗。也可用 CommandXboxController Trigger 綁定取代手刻 latch。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "onTrue / whileTrue / toggleOnTrue 各適合什麼功能？",
          "latch 四段狀態與切換條件是什麼？吸到球為什麼立刻停 indexer？",
          "sequence / parallel / race 各用在什麼情境？衝突怎麼仲裁？",
        ]}
        spiralNote="邊緣偵測（command-1a）變 onTrue、狀態機（command-2a）變 latch 序列、tx 符號（sensors-4）與 HeadingError 對照。下一課先學專案結構與匯出，再跑完整比賽。"
        nextLesson="專案結構與匯出（ir-4a）——Gradle 專案、vendordeps、匯出檢查清單。"
      />
    </InteractiveShell>
  );
}

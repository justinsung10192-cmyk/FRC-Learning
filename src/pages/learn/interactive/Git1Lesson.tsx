// git-1 隊上格式約定與 String 方法（綜合課，判題 rb-git-1-1~2 不動）。
// 含 VS Code 圖形操作複習關卡與階段一螺旋綜合關卡。
import {
  AnnotatedExample,
  ChallengeShell,
  ChoiceChallenge,
  ConceptCard,
  FillBlankChallenge,
  LessonHeader,
  LessonSection,
  SyntaxTable,
  VsCodeSimChallenge,
} from "@/components/interactive-lesson";
import {
  FinalChallengeSection,
  InteractiveShell,
  ReviewSection,
  useChallenges,
  type InteractiveLessonProps,
} from "./scaffold";

const TOTAL = 6;

export default function Git1Lesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  return (
    <InteractiveShell edition={edition} doneCount={doneCount} total={TOTAL}>
      <LessonHeader
        prerequisites={["VS Code stage/commit（git-1a）", "分支、同步、衝突（git-1b）", "條件、迴圈、String（java-1a～java-2）"]}
        newConcepts={["Conventional Commits 格式細節", "分支命名格式", "String 檢查方法 length/startsWith/endsWith/substring/charAt"]}
        terms={[
          { name: "Conventional Commits", definition: "commit 訊息格式約定：類型: 說明，類型限 feat/fix/docs/refactor/test/chore。" },
          { name: "String 方法", definition: "文字物件的方法：length() 長度、startsWith() 看開頭、endsWith() 看結尾。" },
          { name: "substring", definition: "切出字串的一段，例如切出分支名稱的說明段。" },
          { name: "charAt(i)", definition: "取第 i 個字元，逐字檢查格式時用（i 從 0 起）。" },
        ]}
        outcome="能用 String 方法寫格式檢查程式，判斷 commit 訊息與分支名稱是否合規，並在 VS Code 完成完整圖形操作流程。"
        minutes="約 20 分鐘。小關卡手機可做，綜合判題建議用電腦寫。"
        spiral={[
          { concept: "條件與迴圈", fromLessonId: "java-2a", fromLabel: "java-2a 條件判斷", how: "條件逐項檢查格式、迴圈逐字掃描分支名稱" },
          { concept: "String 型別", fromLessonId: "java-1a", fromLabel: "java-1a 變數與型別入門", how: "String 從存文字升級成用它的方法檢查文字" },
          { concept: "VS Code 圖形操作", fromLessonId: "git-1a", fromLabel: "git-1a Git 入門", how: "stage/commit/分支/衝突在模擬面板完整複習一次" },
        ]}
        pretest={
          <ChallengeShell title="前置小測＋螺旋複習" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  螺旋複習：要檢查 commit 訊息「feat: add intake」開頭是不是合法類型，
                  用哪個 String 方法最直接？
                </p>
              }
              options={[
                { text: "message.startsWith(\"feat: \")", feedback: "正確。startsWith 看開頭，判題第一題的核心工具。" },
                { text: "message.length() > 0", feedback: "長度只能檢查太短太長，看不出開頭類型對不對。" },
                { text: "message == \"feat\"", feedback: "String 比較不用 ==（那是比參照）；而且要看的是開頭不是全等。" },
              ]}
              answerIndex={0}
              hints={["檢查開頭的方法名字就寫在臉上：starts with。"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：commit 訊息格式（判題第一題規格）">
          <ul className="list-disc space-y-1 pl-5">
            <li>格式：<code className="font-mono">類型: 說明</code>，類型限 feat、fix、docs、refactor、test、chore（不支援 feat(scope) 寫法）。</li>
            <li>冒號後一個空格，說明非空白且第一字不能是空白。</li>
            <li>整句長度 10 到 50 字元，不以句號「.」結尾。</li>
            <li>檢查順序照題目：先長度（TOO_SHORT / TOO_LONG）、再格式與類型（BAD_FORMAT / BAD_PREFIX）、最後句號（TRAILING_PERIOD）。順序錯，原因就報錯。</li>
          </ul>
        </ConceptCard>

        <ConceptCard title="觀念 2：分支命名格式（判題第二題規格）">
          <ul className="list-disc space-y-1 pl-5">
            <li>格式：<code className="font-mono">類型/說明</code>，類型限 feature、fix、docs、chore。</li>
            <li>說明長度 3 到 30 字元，只用小寫英文字母、數字、連字號「-」。</li>
            <li>說明不能以連字號開頭或結尾，不能有連續兩個連字號。</li>
            <li>先確認「類型/」前綴，再用 substring 切出說明段逐項檢查。</li>
          </ul>
        </ConceptCard>

        <ConceptCard title="觀念 3：String 檢查工具箱">
          <ul className="list-disc space-y-1 pl-5">
            <li><code className="font-mono">length()</code> 取長度；<code className="font-mono">startsWith(s)</code> 看開頭；<code className="font-mono">endsWith(s)</code> 看結尾。</li>
            <li><code className="font-mono">substring(起點)</code> 切出一段；<code className="font-mono">indexOf(s)</code> 找位置。</li>
            <li><code className="font-mono">charAt(i)</code> 逐字檢查：配 for 迴圈掃每個字元是否合法（螺旋 java-2）。</li>
            <li>讀一整行訊息用 sc.nextLine()（含空白），不要用 next()（只讀到空白為止）。</li>
          </ul>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="example" step="範例先行" title="完整範例：檢查分支說明段（逐行看）">
        <AnnotatedExample
          lines={[
            { code: "String name = sc.next();", note: "讀分支名稱（無空白，用 next）" },
            { code: "String desc = name.substring(name.indexOf(\"/\") + 1);", note: "切出「/」後面的說明段" },
            { code: "boolean ok = desc.length() >= 3 && desc.length() <= 30;", note: "先檢查長度（螺旋 java-2a）" },
            { code: "for (int i = 0; i < desc.length(); i++) {", note: "逐字掃描（螺旋 java-2）" },
            { code: "  char c = desc.charAt(i);", note: "取第 i 個字元" },
            { code: "  boolean legal = (c >= 'a' && c <= 'z')", note: "小寫字母合法" },
            { code: "      || (c >= '0' && c <= '9') || c == '-';", note: "數字或連字號也合法" },
            { code: "  if (!legal) { ok = false; }", note: "任一字元不合法就整體不合格" },
            { code: "}", note: "迴圈結束" },
          ]}
        />
        <p className="text-sm">
          char 是單一字元型別，用單引號包（'a'）；String 用雙引號。
          字元可以比大小：'a' 到 'z' 是連續範圍，所以 c &gt;= 'a' &amp;&amp; c &lt;= 'z' 表示小寫字母。
        </p>
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：格式檢查＋圖形操作複習">
        <ChallengeShell title="填空：commit 訊息檢查（判題第一題核心）" minutes="2 分鐘" done={done[1]}>
          <FillBlankChallenge
            intro={<p>依序檢查長度與句號。補上 String 方法名。</p>}
            template={`String message = sc.nextLine();
if (message.___() < 10) { reason = "TOO_SHORT"; }
else if (message.___(".") ) { reason = "TRAILING_PERIOD"; }`}
            blanks={[
              { accept: ["length"], placeholder: "方法名", wrongHint: "取長度的方法是 length()，注意有括號。" },
              { accept: ["endsWith"], placeholder: "方法名", wrongHint: "看結尾的方法是 endsWith，參數是句號字串。" },
            ]}
            hints={["長度用 length、開頭 startsWith、結尾 endsWith。"]}
            successText="正確。判題再補類型前綴檢查，照題目順序逐項來，不要自己換順序。"
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ChallengeShell title="圖形操作複習 1：完整存檔流程" minutes="2 分鐘" done={done[2]}>
          <VsCodeSimChallenge
            intro={<p>改好 IntakeSubsystem.java，訊息想好 feat: add intake control。完成 stage→寫訊息→commit→sync。</p>}
            files={[{ name: "IntakeSubsystem.java", status: "M（已修改）" }]}
            buttons={[
              { id: "stage-file", label: "＋ Stage Changes", zone: "Changes（未暫存）" },
              { id: "message", label: "✎ Message 輸入框", zone: "上方輸入區" },
              { id: "commit", label: "✓ Commit", zone: "上方輸入區" },
              { id: "sync", label: "⟳ Sync Changes", zone: "上方輸入區" },
              { id: "discard", label: "↩ Discard Changes", zone: "Changes（未暫存）" },
            ]}
            steps={[
              { instruction: "stage 改動", targetButtonId: "stage-file", defaultWrong: "先挑改動進暫存區。", doneText: "已 stage。" },
              { instruction: "寫 commit 訊息", targetButtonId: "message", defaultWrong: "commit 前先寫訊息。", doneText: "訊息完成。" },
              { instruction: "commit 存成版本", targetButtonId: "commit", wrongByButton: { sync: "還沒 commit 就 sync，沒有新版本可推。" }, defaultWrong: "存成版本的按鈕是？", doneText: "已 commit。" },
              { instruction: "sync 推上 GitHub 分享給隊友", targetButtonId: "sync", defaultWrong: "最後一步把版本推上雲端。", doneText: "完成。" },
            ]}
            successText="正確：stage→訊息→commit→sync，完整日常循環。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="圖形操作複習 2：開分支修 bug" minutes="2 分鐘" done={done[3]}>
          <VsCodeSimChallenge
            intro={<p>底盤會偏移，要開 fix/drive-drift 分支修。先 pull 最新 main，再建分支。</p>}
            files={[{ name: "目前分支：main", status: "↓2（待拉 2 版）" }]}
            buttons={[
              { id: "pull-only", label: "↓ Pull", zone: "… 選單" },
              { id: "branch-name", label: "⑂ main（左下角分支名稱）", zone: "狀態列" },
              { id: "create-branch", label: "＋ Create new branch…", zone: "分支選單" },
              { id: "commit", label: "✓ Commit", zone: "Source Control 面板" },
            ]}
            steps={[
              { instruction: "先 pull 隊友最新版本", targetButtonId: "pull-only", wrongByButton: { "create-branch": "先同步最新 main 再開分支，避免從舊版本分出去。" }, defaultWrong: "開始工作前先做什麼？", doneText: "已同步。" },
              { instruction: "開啟分支選單", targetButtonId: "branch-name", defaultWrong: "分支名稱在左下角。", doneText: "選單開了。" },
              { instruction: "建立 fix/drive-drift 分支", targetButtonId: "create-branch", defaultWrong: "建立新分支的選項是？", doneText: "完成。" },
            ]}
            successText="正確：pull→建分支。分支名 fix/drive-drift 符合隊上格式，判題第二題會檢查它。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="圖形操作複習 3：看 diff 再決定" minutes="2 分鐘" done={done[4]}>
          <VsCodeSimChallenge
            intro={
              <p>
                同事說他改了 ShooterSubsystem 的目標轉速。你要先看 diff 確認改了什麼，
                再 stage 自己的改動。面板有兩個檔案。
              </p>
            }
            files={[
              { name: "ShooterSubsystem.java", status: "M（已修改）" },
              { name: "DriveSubsystem.java", status: "M（已修改）" },
            ]}
            buttons={[
              { id: "diff-file", label: "點 ShooterSubsystem.java 看 diff", zone: "Changes（未暫存）" },
              { id: "stage-all", label: "＋ Stage All Changes", zone: "Changes（未暫存）" },
              { id: "discard", label: "↩ Discard Changes", zone: "Changes（未暫存）" },
              { id: "commit", label: "✓ Commit", zone: "上方輸入區" },
            ]}
            steps={[
              {
                instruction: "先看 ShooterSubsystem 改了哪幾行",
                targetButtonId: "diff-file",
                wrongByButton: {
                  "stage-all": "還沒看 diff 就全部 stage，可能把不該存的改動一起存進去。先看再挑。",
                  discard: "Discard 會丟掉改動；我們只是想先確認內容。",
                },
                defaultWrong: "點檔案名稱可以看什麼？",
                doneText: "diff 確認：目標轉速 3400→3500，是預期改動。",
              },
              {
                instruction: "確認無誤，stage 全部改動準備 commit",
                targetButtonId: "stage-all",
                defaultWrong: "看完 diff，挑改動進暫存區的按鈕是？",
                doneText: "完成。",
              },
            ]}
            successText="正確：先看 diff 再 stage。提交前確認，是避免存錯東西的紀律。"
            onDone={() => mark(4)}
          />
        </ChallengeShell>

        <ChallengeShell title="階段一螺旋綜合關卡" minutes="3 分鐘" done={done[5]}>
          <ChoiceChallenge
            question={
              <div>
                <p>
                  階段一總複習：下面程式整合了變數（java-1a）、迴圈計數（java-2）、
                  條件（java-2a）。執行後印出什麼？
                </p>
                <pre className="overflow-x-auto rounded-xl bg-slate-900 p-3 font-mono text-[13px] text-slate-100">{`int[] scores = {2, 0, 3};
int total = 0;
for (int i = 0; i < 3; i++) {
  if (scores[i] > 0) { total = total + scores[i]; }
}
System.out.println(total);`}</pre>
                <p className="text-sm text-muted-foreground">
                  （陣列 scores[i] 是第 i 個分數，先認得寫法，之後課程會正式教。）
                </p>
              </div>
            }
            options={[
              { text: "5", feedback: "正確：2+3=5，0 分那球被條件跳過。變數、迴圈、條件你都串起來了。" },
              { text: "2", feedback: "只算了第一球。迴圈跑 3 次，每圈都要追蹤 total。" },
              { text: "0", feedback: "total 從 0 開始累加，不會停在 0。逐圈追蹤：0→2→2→5。" },
              { text: "3", feedback: "那是最後一球分數；total 是累加器，要把每圈加進去。" },
            ]}
            answerIndex={0}
            hints={["逐圈追蹤 total：i=0 加 2、i=1 跳過、i=2 加 3。"]}
            onDone={() => mark(5)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "message.length()", parts: "物件.方法()", role: "字串長度" },
          { code: "message.startsWith(\"feat: \")", parts: "startsWith（前綴）", role: "檢查開頭" },
          { code: "message.endsWith(\".\")", parts: "endsWith（結尾）", role: "檢查句號結尾" },
          { code: "name.substring(name.indexOf(\"/\") + 1)", parts: "substring／indexOf", role: "切出說明段" },
          { code: "desc.charAt(i)", parts: "charAt（索引）", role: "逐字檢查，i 從 0 起" },
          { code: "sc.nextLine()", parts: "讀一整行", role: "commit 訊息含空白，要用 nextLine" },
        ]}
        errors={[
          { message: "訊息只讀到第一個字", meaning: "用了 next() 只讀到空白；整行用 nextLine()。" },
          { message: "原因報錯順序", meaning: "檢查順序照題目：長度→格式類型→句號，不要自己換。" },
        ]}
      />

      <FinalChallengeSection title="正式驗收：兩道判題">
        <p>
          兩題分別檢查 commit 訊息格式（依序報 TOO_SHORT / TOO_LONG / BAD_FORMAT /
          BAD_PREFIX / TRAILING_PERIOD / OK）與分支名稱格式（任一項不合格印 INVALID）。
          照題目順序逐項檢查，String 方法就夠用了。
        </p>
      </FinalChallengeSection>

      <ReviewSection
        checks={[
          "commit 訊息格式與檢查順序？",
          "分支命名格式與說明段規則？",
          "length/startsWith/endsWith/substring/charAt 各做什麼？",
        ]}
        spiralNote="階段一螺旋總結：變數→運算→條件→迴圈→類別→方法→Git，本課把條件與迴圈用在格式檢查、String 方法檢查文字、圖形操作完整複習。下一階段這些觀念全部搬上真機器人。"
        nextLesson="wpilib-2a 橋接：看懂 starter 骨架——從小程式跨到機器人程式的第一步。"
      />
    </InteractiveShell>
  );
}

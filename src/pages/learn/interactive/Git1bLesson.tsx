// git-1b 分支、合併與同步（觀念課，VS Code 圖形操作為主）。
import {
  ChallengeShell,
  ChoiceChallenge,
  ConceptCard,
  LessonHeader,
  LessonSection,
  ParsonsChallenge,
  SyntaxTable,
  VsCodeSimChallenge,
} from "@/components/interactive-lesson";
import {
  InteractiveShell,
  ReviewSection,
  useChallenges,
  type InteractiveLessonProps,
} from "./scaffold";

const TOTAL = 5;

export default function Git1bLesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  return (
    <InteractiveShell edition={edition} doneCount={doneCount} total={TOTAL} isConcept>
      <LessonHeader
        prerequisites={["stage / commit 圖形操作（git-1a）", "commit 訊息格式（git-1a）"]}
        newConcepts={["branch 建立與切換", "push / pull 同步與 Pull Request", "merge、diff 與衝突入門"]}
        terms={[
          { name: "分支（branch）", definition: "一條獨立的開發線；每人在自己分支開發，完成合併回 main。" },
          { name: "main", definition: "主分支，保持隨時能跑的狀態。" },
          { name: "push / pull", definition: "push 把本機版本推上 GitHub，pull 把隊友更新拉下來。" },
          { name: "合併衝突（conflict）", definition: "兩人改到同一段程式，Git 標出衝突處請你們決定留哪邊。" },
          { name: "Pull Request（PR）", definition: "請隊友看過你的分支再合併回 main 的流程。" },
        ]}
        outcome="能在 VS Code 圖形介面建分支、切換、同步 push/pull、看 diff，並說出衝突處理原則。"
        minutes="約 15 分鐘。模擬面板手機可點，之後在真 VS Code 照同樣步驟操作。"
        spiral={[
          { concept: "commit 存版本", fromLessonId: "git-1a", fromLabel: "git-1a Git 入門", how: "commit 從單線存檔升級成分支上的版本，合併回 main" },
        ]}
        pretest={
          <ChallengeShell title="開場問題＋螺旋複習" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  你和隊友同時改 DriveSubsystem，你調直行、他調轉向。
                  螺旋複習 git-1a 的 commit 在這裡不夠用，因為？
                </p>
              }
              options={[
                { text: "commit 只能存一個檔案", feedback: "commit 可以存很多檔案。問題在兩人同時改同一檔案會互相覆蓋。" },
                { text: "兩人在同一條線上改同一段，會互相覆蓋；需要分支各自開發再合併", feedback: "正確。分支讓實驗互不干擾，main 保持能跑。" },
                { text: "Git 不支援多人", feedback: "Git 正是為多人協作設計的，分支與合併就是機制。" },
              ]}
              answerIndex={1}
              hints={["兩人改同一段程式，存檔時會發生什麼事？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：分支建立與切換（圖形操作）">
          <ol className="list-decimal space-y-1 pl-5">
            <li>看 VS Code <strong>左下角</strong>：顯示目前分支名稱（例如 main）。</li>
            <li>點分支名稱，開啟選單，選 <strong>Create new branch</strong> 建立新分支。</li>
            <li>分支命名用隊上格式「類型/說明」：feature/intake、fix/drive-drift（git-1 判題）。</li>
            <li>同一個選單點其他分支名稱即可<strong>切換分支</strong>；切換前先 commit 目前改動。</li>
            <li>在自己分支開發、commit，main 保持隨時能跑；實驗改壞不影響別人。</li>
          </ol>
        </ConceptCard>

        <ConceptCard title="觀念 2：push / pull 同步與 PR">
          <p>
            GitHub 是把儲存庫放雲端協作的地方。基本循環：
            <strong>開始工作前先 pull、改完 commit、最後 push</strong>。
            在 VS Code 按 Source Control 面板的 <strong>Sync Changes</strong>
            （或左下角同步圖示）就完成 push/pull；數字顯示待推/待拉的 commit 數。
            第一次把專案複製到自己電腦叫 clone（VS Code 歡迎頁 Clone Git Repository）。
          </p>
          <p className="text-sm">
            忘記 pull 就 push，Git 會拒絕並提醒先整合隊友版本——這是保護，不是故障。
            功能完成後在 GitHub 開 Pull Request，請隊友看過 diff 再合併回 main。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 3：merge、diff 與衝突入門">
          <p>
            合併分支：先切換到 main，再從 Source Control 面板右上角 <strong>… 選單</strong>
            選 Branch → Merge Branch，挑要合併的分支。合併前點檔案看 diff 確認改了什麼。
          </p>
          <p>
            兩人改到同一段會發生<strong>衝突</strong>：VS Code 在檔案裡標出
            Current Change（你的）與 Incoming Change（隊友的），上方有
            Accept Current / Accept Incoming / Accept Both 按鈕。
            <strong>逐段看懂再決定</strong>，不要隨便選一邊全部接受，把隊友功能默默刪掉。
            解完衝突後 stage 該檔案並 commit，合併才完成。
          </p>
          <p className="text-sm">
            比賽紀律：上場前 commit 一個能跑的版本並 push；場邊調參每改一輪就 commit。
            最壞情況回到上場前那版，三十秒搞定。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：在模擬 VS Code 面板操作">
        <ChallengeShell title="圖形操作 1：建立並切換分支" minutes="2 分鐘" done={done[1]}>
          <VsCodeSimChallenge
            intro={<p>你要開發進球功能，先建立 feature/intake 分支並切過去。目前在 main，改動已 commit。</p>}
            files={[{ name: "目前分支：main", status: "乾淨，無未存改動" }]}
            buttons={[
              { id: "branch-name", label: "⑂ main（左下角分支名稱）", zone: "狀態列" },
              { id: "create-branch", label: "＋ Create new branch…", zone: "分支選單" },
              { id: "checkout-main", label: "main（切換到 main）", zone: "分支選單" },
              { id: "sync", label: "⟳ Sync Changes", zone: "Source Control 面板" },
              { id: "commit", label: "✓ Commit", zone: "Source Control 面板" },
            ]}
            steps={[
              {
                instruction: "開啟分支選單",
                targetButtonId: "branch-name",
                wrongByButton: {
                  sync: "Sync 是同步 push/pull，建分支要從左下角分支名稱開始。",
                  commit: "目前沒有改動可 commit；先建分支。",
                },
                defaultWrong: "分支名稱顯示在哪裡？點它開啟選單。",
                doneText: "分支選單開了。下一步建立新分支。",
              },
              {
                instruction: "建立新分支 feature/intake（建立後會自動切過去）",
                targetButtonId: "create-branch",
                wrongByButton: {
                  "checkout-main": "你已經在 main 了；要在 main 上直接開發實驗功能嗎？先建自己的分支。",
                },
                defaultWrong: "選單裡哪個選項是建立新分支？",
                doneText: "完成，已切換到 feature/intake。",
              },
            ]}
            successText="正確：左下角分支名稱 → Create new branch。之後在這條分支上開發、commit。"
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ChallengeShell title="圖形操作 2：同步順序 pull → commit → push" minutes="2 分鐘" done={done[2]}>
          <VsCodeSimChallenge
            intro={
              <p>
                早上到隊上，隊友昨晚 push 了新版本；你本機也有昨天沒推的 commit。
                用 Sync 按鈕完成同步前，先想順序。面板顯示 ↓1（待拉 1 版）↑1（待推 1 版）。
              </p>
            }
            files={[{ name: "目前分支：feature/intake", status: "↓1 ↑1" }]}
            buttons={[
              { id: "sync", label: "⟳ Sync Changes（pull 後 push）", zone: "Source Control 面板" },
              { id: "push-only", label: "↑ Push（只推不拉）", zone: "… 選單" },
              { id: "pull-only", label: "↓ Pull（只拉不推）", zone: "… 選單" },
              { id: "discard", label: "↩ Discard Changes", zone: "Changes（未暫存）" },
            ]}
            steps={[
              {
                instruction: "先把隊友的新版本拉下來整合",
                targetButtonId: "pull-only",
                wrongByButton: {
                  "push-only": "沒 pull 就 push，Git 會拒絕：先整合隊友版本再推自己的。",
                  sync: "Sync 會 pull 後 push 其實也可以；但本關先分步理解：第一步是 pull。",
                  discard: "Discard 丟棄改動，和同步無關。",
                },
                defaultWrong: "基本循環：開始工作前先做什麼？",
                doneText: "已 pull 整合隊友版本。下一步把自己的 commit 推上去。",
              },
              {
                instruction: "把本機 commit 推上 GitHub",
                targetButtonId: "push-only",
                wrongByButton: {
                  "pull-only": "已經拉過了；現在要把自己的版本推上去分享給隊友。",
                },
                defaultWrong: "整合完成後，分享自己版本的方向是？",
                doneText: "完成。",
              },
            ]}
            successText="正確：先 pull 整合、再 push 分享。平常按 Sync Changes 一次完成兩步。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="圖形操作 3：解衝突" minutes="2 分鐘" done={done[3]}>
          <VsCodeSimChallenge
            intro={
              <p>
                合併時 DriveSubsystem.java 衝突：你把 kP 改 0.5，隊友改 0.8，
                討論後決定用 0.8（隊友的）。在衝突編輯器依序操作。
              </p>
            }
            files={[{ name: "DriveSubsystem.java", status: "衝突（Conflict）" }]}
            buttons={[
              { id: "accept-current", label: "Accept Current Change（用我的 0.5）", zone: "衝突編輯器" },
              { id: "accept-incoming", label: "Accept Incoming Change（用隊友的 0.8）", zone: "衝突編輯器" },
              { id: "accept-both", label: "Accept Both Changes（兩行都留）", zone: "衝突編輯器" },
              { id: "stage-file", label: "＋ Stage Changes", zone: "Source Control 面板" },
              { id: "commit", label: "✓ Commit", zone: "Source Control 面板" },
            ]}
            steps={[
              {
                instruction: "採用討論好的隊友版本 0.8",
                targetButtonId: "accept-incoming",
                wrongByButton: {
                  "accept-current": "Current 是你的 0.5；討論結論是用隊友的 0.8。",
                  "accept-both": "兩行都留會變成 kP 賦值兩次，後一行蓋掉前一行，混亂且難查。",
                },
                defaultWrong: "Incoming 是誰的改動？",
                doneText: "衝突段已採用 0.8。解完衝突還要標記完成。",
              },
              {
                instruction: "把解完衝突的檔案 stage，標記衝突已解決",
                targetButtonId: "stage-file",
                wrongByButton: {
                  commit: "還沒 stage，Git 不知道衝突解完了。先 stage 再 commit。",
                },
                defaultWrong: "解衝突後，用哪個動作告訴 Git「這檔案好了」？",
                doneText: "已標記解決。最後完成合併 commit。",
              },
              {
                instruction: "commit 完成這次合併",
                targetButtonId: "commit",
                defaultWrong: "合併的最後一步和一般存檔相同：？",
                doneText: "完成。",
              },
            ]}
            successText="正確：看懂兩邊→選定版本→stage 標記解決→commit。衝突不可怕，亂選才可怕。"
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：功能開發到合併" minutes="2 分鐘" done={done[4]}>
          <ParsonsChallenge
            intro={<p>把協作流程排成正確順序，移除干擾行。</p>}
            lines={[
              "pull 拿隊友最新版本",
              "建立 feature/intake 分支",
              "開發並小步 commit",
              "push 推上 GitHub",
              "開 Pull Request 請隊友看過",
              "合併回 main",
            ]}
            distractor="直接在 main 上開發實驗功能"
            hints={[
              "先同步、再分支、開發、分享、審查、合併。",
              "干擾行會讓 main 隨時可能不能跑，影響全隊。",
            ]}
            successText="正確。main 隨時能跑、實驗在分支——這是團隊協作的紀律。"
            onDone={() => mark(4)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "左下角分支名稱 → Create new branch", parts: "圖形操作", role: "建分支（命令列對照：git checkout -b 名稱）" },
          { code: "左下角分支名稱 → 點分支名", parts: "圖形操作", role: "切換分支（命令列對照：git checkout 名稱）" },
          { code: "Sync Changes", parts: "圖形操作", role: "pull 後 push（命令列對照：git pull / git push）" },
          { code: "… 選單 → Branch → Merge Branch", parts: "圖形操作", role: "合併分支（命令列對照：git merge 名稱）" },
          { code: "Accept Current / Incoming / Both", parts: "圖形操作", role: "逐段解衝突，解完 stage＋commit" },
          { code: "點檔案看 diff", parts: "圖形操作", role: "逐行看改動（命令列對照：git diff）" },
        ]}
        errors={[
          { message: "push 被拒絕", meaning: "沒 pull 就 push；先 pull 整合隊友版本。" },
          { message: "合併後隊友功能消失", meaning: "衝突隨便選一邊；要逐段看懂再決定。" },
        ]}
      />

      <ReviewSection
        checks={[
          "建分支、切分支在 VS Code 點哪裡？",
          "pull 和 push 的順序與時機？",
          "衝突解完還要做哪兩步？（stage＋commit）",
        ]}
        spiralNote="commit（git-1a）升級成分支版本；diff 檢查之後在 PR 審查、匯出檢查清單螺旋重現。"
        nextLesson="git-1 隊上格式約定與 String 方法——把格式規則寫成檢查程式並判題，附階段一螺旋綜合關卡。"
      />
    </InteractiveShell>
  );
}

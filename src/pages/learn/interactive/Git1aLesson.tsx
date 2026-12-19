// git-1a Git 入門：VS Code 圖形操作（觀念課）。
// 使用者要求：全部以圖形操作步驟教，命令列只作對照表。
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

const PANEL_BUTTONS = [
  { id: "stage-file", label: "＋ Stage Changes（檔案旁的 +）", zone: "Changes（未暫存）" },
  { id: "unstage-file", label: "－ Unstage Changes（檔案旁的 −）", zone: "Staged Changes（已暫存）" },
  { id: "discard", label: "↩ Discard Changes（丟棄改動）", zone: "Changes（未暫存）" },
  { id: "message", label: "✎ Message 輸入框（寫 commit 訊息）", zone: "上方輸入區" },
  { id: "commit", label: "✓ Commit 按鈕", zone: "上方輸入區" },
  { id: "sync", label: "⟳ Sync Changes（同步 push/pull）", zone: "上方輸入區" },
];

export default function Git1aLesson({ edition, onAllChallengesDone }: InteractiveLessonProps) {
  const { done, mark, doneCount } = useChallenges(TOTAL, onAllChallengesDone);
  return (
    <InteractiveShell edition={edition} doneCount={doneCount} total={TOTAL} isConcept>
      <LessonHeader
        prerequisites={["寫過 Java 小程式（java-1～java-4）", "知道檔案與資料夾是什麼"]}
        newConcepts={["版本控制概念與三區", "VS Code Source Control 面板認識", "stage / unstage / commit 圖形操作"]}
        terms={[
          { name: "Git", definition: "幫程式拍照存檔的工具，每存一版叫一個 commit，隨時能回到任何一版。" },
          { name: "工作區", definition: "你正在編輯的檔案現況。" },
          { name: "暫存區（stage）", definition: "挑好準備存檔的清單；stage 是把改動放進清單。" },
          { name: "commit", definition: "把暫存區存成一個版本，附一句說明訊息。" },
          { name: "Source Control 面板", definition: "VS Code 左側分支圖示的面板，Git 圖形操作都在這裡。" },
        ]}
        outcome="能在 VS Code 圖形介面完成 stage、寫 commit 訊息、commit，並說出三區差別。"
        minutes="約 15 分鐘。模擬面板手機可點，之後在真 VS Code 照同樣步驟操作。"
        spiral={[
          { concept: "類別分工", fromLessonId: "java-3a", fromLabel: "java-3a 類別與物件", how: "一個子系統一個檔案，Git 才能逐檔挑改動存檔" },
        ]}
        pretest={
          <ChallengeShell title="開場問題" minutes="1 分鐘" done={done[0]}>
            <ChoiceChallenge
              question={
                <p>
                  早上調好的飛輪參數，下午改底盤順手動到射手，射不準了卻想不起早上是多少。
                  最可靠的保險是？
                </p>
              }
              options={[
                { text: "把檔案複製一份改名叫 final2、final3", feedback: "複製檔案很快就分不清哪份能跑、改了什麼。Git 每版有訊息與差異紀錄。" },
                { text: "每完成一個能跑的步驟就 commit 一版，隨時回到任何一版", feedback: "正確。這就是版本控制：小步存檔、隨時退回。" },
                { text: "憑記憶重寫", feedback: "比賽現場最怕的就是憑記憶。Git 讓退回只要三十秒。" },
              ]}
              answerIndex={1}
              hints={["哪個做法能回答「早上那版改了什麼」？"]}
              onDone={() => mark(0)}
            />
          </ChallengeShell>
        }
      />

      <LessonSection id="concepts" step="觀念" title="三個新觀念，一次一個">
        <ConceptCard title="觀念 1：三區——工作區、暫存區、儲存庫">
          <p>
            流程分兩步：先把改動放進<strong>暫存區</strong>（挑好準備存檔的清單），
            再 <strong>commit</strong> 把暫存區存成一個版本並附說明。
            分兩步的好處：可以只挑一部分改動存檔，其餘繼續改。
            改完直接 commit 卻忘了 stage，存進去的是舊版本——最常見錯誤。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 2：認識 Source Control 面板">
          <ol className="list-decimal space-y-1 pl-5">
            <li>點 VS Code 左側<strong>分支圖示</strong>，開啟 Source Control 面板。</li>
            <li>上方 <strong>Message 輸入框</strong>：寫 commit 訊息的地方。</li>
            <li><strong>Changes</strong> 區：改過但還沒 stage 的檔案，檔案旁 + 是 stage、↩ 是丟棄改動。</li>
            <li><strong>Staged Changes</strong> 區：已挑好準備存檔的檔案，檔案旁 − 是 unstage（放回去）。</li>
            <li>點檔案名稱看 <strong>diff</strong>：逐行顯示改了哪幾行（新增綠、刪除紅），提交前先確認。</li>
            <li>訊息寫好按 <strong>✓ Commit</strong>；之後按 Sync Changes 推上 GitHub（下一課）。</li>
          </ol>
          <p className="text-sm">
            檔案旁字母：M 是修改、U 是未追蹤新檔、A 是已 stage 新檔、D 是刪除。
            面板本身就是 git status 的圖形版：哪些改過、哪些已 stage，一目了然。
          </p>
        </ConceptCard>

        <ConceptCard title="觀念 3：commit 訊息寫給未來的人看">
          <p>
            訊息要說做了什麼、為什麼：「飛輪目標改 3500 RPM，練習場外圈命中率較好」
            遠比「update」有用。隊上格式是 Conventional Commits：
            <code className="font-mono">類型: 說明</code>，類型從
            feat（新功能）、fix（修 bug）、docs（文件）、refactor（重構）、test（測試）、chore（雜務）擇一，
            例如 feat: add intake control。長度適中、不要以句號結尾。格式細節 git-1 綜合課判題。
          </p>
          <p className="text-sm">
            不是所有檔案都該存：編譯產物、編輯器暫存、放密碼金鑰的設定檔都不該 commit，
            規則寫在專案根目錄 .gitignore，Git 自動跳過。WPILib 專案範本已附適合的 .gitignore，保留它。
          </p>
        </ConceptCard>
      </LessonSection>

      <LessonSection id="challenges" step="動手" title="小關卡：在模擬 VS Code 面板操作">
        <ChallengeShell title="圖形操作 1：stage 並 commit" minutes="2 分鐘" done={done[1]}>
          <VsCodeSimChallenge
            intro={<p>你改好了 DriveSubsystem.java，要把它存成一個版本。依序點正確按鈕。</p>}
            files={[{ name: "DriveSubsystem.java", status: "M（已修改）" }]}
            buttons={PANEL_BUTTONS}
            steps={[
              {
                instruction: "先把 DriveSubsystem.java 的改動放進暫存區",
                targetButtonId: "stage-file",
                wrongByButton: {
                  commit: "還沒 stage 就 commit，存進去的是舊版本——先挑改動再存檔。",
                  discard: "Discard 是丟棄改動，你的修改會消失。我們要存檔不是丟棄。",
                  sync: "Sync 是推上 GitHub，還沒 commit 就沒有新版本可推。",
                },
                defaultWrong: "先想三區流程：工作區改動要先進哪一區，才能存成版本？",
                doneText: "已 stage，檔案移到 Staged Changes 區。下一步寫訊息。",
              },
              {
                instruction: "寫 commit 訊息（例如 feat: drive straight 3m）",
                targetButtonId: "message",
                wrongByButton: {
                  commit: "訊息還沒寫就 commit，之後翻紀錄看不懂這版做了什麼。先寫訊息。",
                },
                defaultWrong: "commit 前還缺一步：說明這版做了什麼。",
                doneText: "訊息寫好了。最後存成版本。",
              },
              {
                instruction: "把暫存區存成一個版本",
                targetButtonId: "commit",
                wrongByButton: {
                  sync: "Sync 是推上雲端；本機版本還沒存，先 commit。",
                  "unstage-file": "Unstage 是把檔案放回工作區，剛挑好的又放回去就存不了了。",
                },
                defaultWrong: "暫存區準備好了，存成版本的按鈕是哪個？",
                doneText: "完成。",
              },
            ]}
            successText="正確：stage → 寫訊息 → commit，這就是每天的存檔節奏。"
            onDone={() => mark(1)}
          />
        </ChallengeShell>

        <ChallengeShell title="圖形操作 2：挑錯檔案怎麼辦" minutes="2 分鐘" done={done[2]}>
          <VsCodeSimChallenge
            intro={
              <p>
                你不小心把放了 API 金鑰的 config.json 也 stage 了。
                先把它放回去（unstage），再 commit 其他檔案。訊息已寫好。
              </p>
            }
            files={[
              { name: "ShooterSubsystem.java", status: "A（已暫存）" },
              { name: "config.json（含金鑰）", status: "A（已暫存）" },
            ]}
            buttons={PANEL_BUTTONS}
            steps={[
              {
                instruction: "把 config.json 從暫存區放回去（不要存進版本）",
                targetButtonId: "unstage-file",
                wrongByButton: {
                  commit: "直接 commit 會把金鑰存進版本，推上 GitHub 就等於公開！先 unstage。",
                  discard: "Discard 丟棄的是檔案改動；我們只是不想存它進版本，要用 unstage 放回去。",
                },
                defaultWrong: "Staged Changes 區檔案旁的 − 是做什麼的？",
                doneText: "金鑰檔案已放回工作區，不會進版本。記得把它寫進 .gitignore。",
              },
              {
                instruction: "現在 commit 剩下的 ShooterSubsystem.java",
                targetButtonId: "commit",
                defaultWrong: "訊息已寫好、暫存區只剩要存的檔案，下一步是？",
                doneText: "完成。",
              },
            ]}
            successText="正確。stage 分兩步的價值就在這裡：挑錯了還能放回去，commit 前最後檢查。"
            onDone={() => mark(2)}
          />
        </ChallengeShell>

        <ChallengeShell title="預測：commit 訊息格式" minutes="1 分鐘" done={done[3]}>
          <ChoiceChallenge
            question={<p>下列哪個 commit 訊息符合隊上格式？</p>}
            options={[
              { text: "update", feedback: "看不出做了什麼，比賽前一晚翻紀錄救不了人。" },
              { text: "feat: add intake control", feedback: "正確。類型: 說明，不以句號結尾。" },
              { text: "feat:add intake control", feedback: "冒號後要加一個空格：「feat: add…」。" },
              { text: "fix: 修好射手了。", feedback: "不要以句號結尾；格式細節 git-1 判題會逐項檢查。" },
            ]}
            answerIndex={1}
            hints={["格式是「類型: 說明」，注意冒號後的空格與結尾。"]}
            onDone={() => mark(3)}
          />
        </ChallengeShell>

        <ChallengeShell title="Parsons 排序：每天的存檔循環" minutes="2 分鐘" done={done[4]}>
          <ParsonsChallenge
            intro={<p>把圖形操作步驟排成正確順序，移除干擾行。</p>}
            lines={[
              "開啟 Source Control 面板看改了哪些檔案",
              "點檔案看 diff，確認改動正確",
              "按 + stage 要存的檔案",
              "在 Message 框寫 commit 訊息",
              "按 ✓ Commit 存成版本",
            ]}
            distractor="按 ↩ Discard Changes 丟棄全部改動"
            hints={[
              "先看、再挑、再寫訊息、最後存。",
              "干擾行是丟棄改動，和存檔目的相反。",
            ]}
            successText="正確。看 diff 確認再 stage，是避免存錯東西的好習慣。"
            onDone={() => mark(4)}
          />
        </ChallengeShell>
      </LessonSection>

      <SyntaxTable
        rows={[
          { code: "檔案旁 +（Stage Changes）", parts: "圖形操作", role: "把改動放進暫存區（命令列對照：git add）" },
          { code: "檔案旁 −（Unstage）", parts: "圖形操作", role: "把改動放回工作區" },
          { code: "Message 框 + ✓ Commit", parts: "圖形操作", role: "存成版本（命令列對照：git commit -m \"訊息\"）" },
          { code: "點檔案看 diff", parts: "圖形操作", role: "逐行確認改了什麼（命令列對照：git diff）" },
          { code: "Source Control 面板", parts: "圖形操作", role: "改動總覽（命令列對照：git status）" },
        ]}
        errors={[
          { message: "commit 了卻沒存到改動", meaning: "忘了 stage，存進去的是舊版本。" },
          { message: "金鑰被推上 GitHub", meaning: "密碼檔案要寫進 .gitignore，commit 前看 diff 檢查。" },
        ]}
      />

      <ReviewSection
        checks={[
          "三區各是什麼？流程順序？",
          "stage 和 commit 差在哪？",
          "commit 訊息格式長怎樣？",
        ]}
        spiralNote="類別分工（java-3a）讓每個子系統一個檔案，Git 才能逐檔挑改動；commit 之後在 git-1b 變成分支上的版本、git-1 變成格式判題。"
        nextLesson="git-1b 分支、合併與同步——和隊友一起改程式不互相覆蓋。"
      />
    </InteractiveShell>
  );
}

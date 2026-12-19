// 觀念課（2026-12-19 互動改版階段 1+2）：原 24 課太擠者拆出的前置觀念課。
// 新課表見 ~/workspace/your_files/FRC7526-程式課程新課表.md（24→38 課）。
// id 規則：<綜合課 id>a / <綜合課 id>b，排在綜合課之前；
// 完成判定＝互動小關卡全過寫進度 API（completed），不寫 passed_code、
// 不影響判題/模擬/匯出。課文以互動元件為主，本檔 content/quiz 供
// 課程列表、CMS/Markdown 備援與題庫使用。
import type { Lesson } from "./robot-course.ts";

type ConceptLesson = Omit<Lesson, "judgeProblemIds" | "judgeHints" | "number"> & {
  kind: "concept";
  anchorId: string;
};

const q = (
  question: string,
  options: string[],
  answerIndex: number,
  explanation: string,
  hint: string,
) => ({ question, options, answerIndex, explanation, hint });

export const CONCEPT_LESSONS: ConceptLesson[] = [
  {
    id: "java-1a",
    kind: "concept",
    anchorId: "java-1",
    stageId: "foundation",
    title: "變數與型別入門",
    summary: "認識變數這個有名字、有型別的盒子：int、double、boolean、String，學會宣告、命名與 final 常數。",
    content: [
      "變數是程式記錄數量的工具：一個有名字、有型別的盒子，值可以換，型別不能換。整數用 int（球數、得分），小數用 double（馬達輸出、距離、轉速），是非題用 boolean（有沒有球、到速了沒），文字用 String（要用雙引號包起來）。",
      "宣告的固定寫法是「型別 名字 = 初始值;」，例如 int ballsStored = 0;。命名用小駝峰（camelCase），名字要看得出裝什麼、單位是什麼。寫好就不該再改的值用 final 宣告成常數，習慣全大寫加底線，例如 final double WHEEL_DIAMETER_M = 0.1524;。",
    ],
    details: [],
    quiz: [
      q("記錄「車上目前有幾顆球」，最適合的型別是？", ["int", "double", "boolean", "String"], 0, "球數是整數，不會有小數點，用 int。", "想想這個量會不會出現小數。"),
      q("記錄「飛輪目前轉速 3420.5 RPM」，最適合的型別是？", ["String", "int", "double", "boolean"], 2, "轉速有小數，用 double。", "有小數點的量用哪個型別？"),
      q("記錄「進球口現在有沒有球」，最適合的宣告是？", ["int hasBall = 0;", "String hasBall = \"no\";", "boolean hasBall = false;", "double hasBall = 0.0;"], 2, "是非題用 boolean，不要用 0/1 冒充。", "只有 true/false 兩種答案的是哪個型別？"),
      q("下列哪個宣告最符合命名與常數習慣？", ["String WHEEL_DIAMETER_M = \"0.1524\";", "double wheel = 0.1524;", "final double WHEEL_DIAMETER_M = 0.1524;", "int WHEEL_DIAMETER_M = 0;"], 2, "常數用 final＋全大寫底線，名字帶單位。", "常數的關鍵字與命名習慣是什麼？"),
      q("宣告 int ballsStored = 0; 之後寫 ballsStored = 3;，會發生什麼事？", ["建立第二個同名變數", "編譯錯誤，變數不能改值", "盒子裡的值變成 3", "型別變成 double"], 2, "變數的值可以換，型別不能換；= 是把右邊的值存進左邊。", "變數和常數的差別是什麼？"),
      q("final double MAX_RPM = 5000; 之後又寫 MAX_RPM = 4500;，會發生什麼事？", ["程式執行時才出錯", "值變成 4500", "編譯錯誤，常數宣告後不能再賦值", "自動變成一般變數"], 2, "final 常數宣告後不能再賦值，編譯器會擋下。", "final 的意思是什麼？"),
    ],
    taskIntro: "本課是觀念課：完成互動小關卡即完成本課，下一課用這些型別做運算與判題。",
  },
  {
    id: "java-2a",
    kind: "concept",
    anchorId: "java-2",
    stageId: "foundation",
    title: "條件判斷",
    summary: "用比較運算子做是非題，用 if / else if / else 讓程式看情況做事，用 &&、||、! 組合條件。",
    content: [
      "if 的括號裡必須是一個是非題（true 或 false）。比較運算子有 >、<、>=、<=、==（等於）、!=（不等於）；注意 == 是比較、= 是存值，寫錯一個等號意思完全不同。",
      "三種以上情況用 else if 串起來，最後的 else 接住其餘情況；程式由上往下問，問到第一個成立的就執行並跳過其餘，所以順序很重要。條件可以組合：&& 是「而且」（兩邊都要成立），|| 是「或者」（一邊成立就好），! 是「不是」。",
    ],
    details: [],
    quiz: [
      q("射球條件是「飛輪到速而且有球」，正確寫法是？", ["if (atSpeed + hasBall)", "if (atSpeed || hasBall)", "if (atSpeed && hasBall)", "if (atSpeed = hasBall)"], 2, "「而且」用 &&，兩邊都要成立。", "而且／或者分別是哪個符號？"),
      q("ballsStored 剛好等於 5 時，ballsStored >= 5 的結果是？", ["true，因為 >= 包含等於", "false，因為沒有大於", "編譯錯誤", "看情況"], 0, ">= 包含等於，邊界值成立。", ">= 和 > 的差別在邊界值。"),
      q("依距離決定出力，下列哪種 else if 順序才正確？", ["先問 else", "先問 distance > 0.2 減速，再問 distance > 2.0 全速", "先問 distance > 2.0 全速，再問 distance > 0.2 減速", "順序不重要"], 2, "範圍大的條件先問，否則後面的條件永遠輪不到。", "程式由上往下問，第一個成立就跳過其餘。"),
      q("「球滿 5 顆或入口感測器被擋住」就要停 Intake，正確寫法是？", ["if (!ballsStored)", "if (ballsStored >= 5 && sensorBlocked)", "if (ballsStored >= 5 || sensorBlocked)", "if (ballsStored = 5)"], 2, "「或者」用 ||，一邊成立就好。", "或者是哪個符號？"),
      q("if (ballsStored = 5) 這行會怎樣？", ["永遠成立", "判斷球數是否等於 5", "編譯不會通過：= 是存值，int 不能當 boolean", "把球數設成 5 並執行"], 2, "比較相等要寫 ==；= 是存值。", "= 和 == 的差別是什麼？"),
      q("判斷機器人是否到達目標（distance 與 target 都是 double），較好的寫法是？", ["if (distance > target)", "if (distance == target)", "if (Math.abs(target - distance) < 0.05)", "if (distance = target)"], 2, "double 很少剛好相等，要用誤差小於容忍值判斷。", "浮點數比較為什麼不用 ==？"),
    ],
    taskIntro: "本課是觀念課：完成互動小關卡即完成本課，下一課把條件放進迴圈裡重複判斷。",
  },
  {
    id: "java-3a",
    kind: "concept",
    anchorId: "java-3",
    stageId: "foundation",
    title: "類別與物件",
    summary: "類別是藍圖、物件是照藍圖做出的實體；field 記住狀態、method 是行為，子系統都這樣組裝。",
    content: [
      "類別（class）把相關的狀態與行為收進同一個盒子。類別是藍圖，物件（object）是照藍圖用 new 建立的實體；同一張藍圖可以做多個物件，每個物件有自己的一份屬性，互不干擾。",
      "屬性（field）是物件記住的狀態，會跟著物件一直存在；方法（method）是物件的行為。設計類別先問兩個問題：它需要記住什麼狀態？它需要會做什麼事？",
    ],
    details: [],
    quiz: [
      q("類別與物件的關係，下列敘述何者正確？", ["物件不能有方法", "類別是實體，物件是藍圖", "類別是藍圖，物件是用 new 照藍圖建立的實體", "兩者完全相同"], 2, "先寫好類別藍圖，再用 new 建立物件來用。", "哪個是藍圖、哪個是實體？"),
      q("飛輪的目前轉速應該寫成什麼？", ["每次呼叫重新宣告", "方法裡的區域變數", "類別的屬性（field），跟著物件存在", "String"], 2, "要跨時間記住的狀態放 field；區域變數方法結束就消失。", "哪種變數會跟著物件一直存在？"),
      q("用同一個 Motor 類別建立 leftMotor 與 rightMotor 兩個物件，下列何者正確？", ["右邊會自動跟左邊同步", "兩個物件共用同一份屬性", "兩個物件各有一份屬性，改左邊不影響右邊", "只能建立一個物件"], 2, "每個物件有自己的一份 field。", "同一張藍圖做兩個實體，狀態會互相干擾嗎？"),
      q("宣告 Shooter shooter; 之後沒寫 new 就呼叫 shooter.stop()，會怎樣？", ["編譯錯誤", "正常執行", "NullPointerException，因為還沒有建立真正的物件", "自動建立物件"], 2, "只宣告沒 new，盒子裡是空的（null）。", "宣告和建立物件是同一件事嗎？"),
      q("設計 Intake 子系統類別，下列分工何者最合理？", ["屬性記有沒有球與目前出力，方法提供吸球、吐球、停止", "全部寫在一個方法裡", "屬性放方法、方法放數字", "不用屬性"], 0, "狀態放 field、行為放 method。", "先問：要記住什麼？要會做什麼？"),
      q("String 開頭大寫的原因是？", ["它是常數", "打字習慣", "它是一個類別，不是基本型別", "它比較重要"], 2, "String 是類別，所以大寫；int/double/boolean 是基本型別小寫。", "回想 java-1a：哪個型別大寫？為什麼？"),
    ],
    taskIntro: "本課是觀念課：完成互動小關卡即完成本課，下一課學建構子與封裝並寫完整類別判題。",
  },
  {
    id: "java-4a",
    kind: "concept",
    anchorId: "java-4",
    stageId: "foundation",
    title: "方法、參數與回傳",
    summary: "把重複邏輯包成方法：參數是交給方法的資料，回傳值是方法交還的結果，void 表示不交還。",
    content: [
      "參數（parameter）是呼叫時交給方法的資料；定義方法時寫明每個參數的型別與名字，呼叫時傳入真正的值。回傳值（return value）是方法交還的結果，型別寫在方法名字前面，方法裡用 return 交出去；沒有結果要交還的方法回傳型別寫 void。",
      "定義方法前先想三件事：需要什麼資料（參數）、交還什麼結果（回傳型別）、叫什麼名字。名字用動詞開頭的小駝峰；is/has 開頭通常回傳 boolean，get 開頭是讀取狀態，set 開頭是設定。",
    ],
    details: [],
    quiz: [
      q("把數值限制在 -1.0 到 1.0 的 clamp(double value)，呼叫 clamp(1.4) 應回傳？", ["1.4", "1.0，因為輸出上限是 1", "0", "-1.0"], 1, "超過上限就回傳上限。", "限幅的意思是什麼？"),
      q("stop() 這種只做動作、不交還結果的方法，回傳型別應該寫？", ["double", "boolean", "void，表示沒有回傳值", "String"], 2, "不交還結果寫 void。", "void 的意思是什麼？"),
      q("double clamp(double v) { if (v > 1) return 1; } 這段程式的問題是？", ["沒有問題", "v <= 1 的路徑沒有 return，編譯器會報錯", "return 不能寫在 if 裡", "方法名錯誤"], 1, "有回傳型別的方法每一條路徑都要 return。", "v 不大於 1 時，方法交還什麼？"),
      q("呼叫 setSpeed(0.5) 時，0.5 在方法定義裡對應的是？", ["回傳值", "參數變數收到的值（引數）", "field", "類別名"], 1, "呼叫時傳入的值進到參數變數。", "參數和引數的關係是什麼？"),
      q("下列哪個方法名最符合命名習慣？", ["CalculateTargetRpm", "calculateTargetRpm", "calc", "target_rpm_calculate"], 1, "動詞開頭小駝峰，名字說明意圖。", "小駝峰的第一個字大小寫？"),
      q("isAtSpeed() 這個方法最可能回傳什麼型別？", ["double", "boolean", "void", "String"], 1, "is 開頭通常回傳 boolean 是非題。", "名字開頭透露了回傳型別。"),
    ],
    taskIntro: "本課是觀念課：完成互動小關卡即完成本課，下一課學 static、多載與傳參照並寫工具方法判題。",
  },
  {
    id: "git-1a",
    kind: "concept",
    anchorId: "git-1",
    stageId: "foundation",
    title: "Git 入門：VS Code 圖形操作",
    summary: "用 VS Code 的 Source Control 面板幫程式存版本：認識三區、stage/unstage、commit 與訊息格式，全部圖形操作。",
    content: [
      "Git 是幫程式拍照存檔的工具：每完成一個能跑的步驟就存一版（commit），改壞了隨時能回到任何一版。三個地方要分清：工作區（正在編輯的檔案）、暫存區（挑好準備存檔的清單）、儲存庫（真正存下來的版本紀錄）。",
      "在 VS Code 左側 Source Control 面板（分支圖示）就能完成全部操作：檔案旁的 + 是 stage（放進暫存區）、− 是 unstage、上方輸入框寫 commit 訊息、勾勾或 Commit 按鈕存成版本。commit 訊息用隊上格式「類型: 說明」，例如 feat: add intake control。",
    ],
    details: [],
    quiz: [
      q("改完程式想存成一個版本，正確順序是？", ["直接 commit，Git 會自動挑檔案", "先 stage 挑要存的改動，再 commit 存成版本", "先 push 再 commit", "先刪掉舊版本"], 1, "分兩步的好處是可以只挑一部分改動存檔。", "暫存區是做什麼用的？"),
      q("在 VS Code Source Control 面板，檔案旁的 + 按鈕是？", ["刪除檔案", "stage：把改動放進暫存區", "push 到 GitHub", "建立分支"], 1, "+ 是 stage，− 是 unstage。", "回想面板上 Changes 與 Staged Changes 兩區。"),
      q("下列哪個 commit 訊息符合隊上格式？", ["update", "feat: add intake control", "feat:add intake", "修好了。"], 1, "類型加「: 」加說明，不以句號結尾。", "格式是「類型: 說明」。"),
      q("下列哪個檔案不應該 commit 進儲存庫？", ["DriveSubsystem.java", "放了 API 金鑰的設定檔", "README.md", ".gitignore"], 1, "密碼金鑰推上 GitHub 就等於公開，事後刪也來不及。", "哪些檔案要寫進 .gitignore？"),
      q("commit 之前先看 Source Control 面板，主要是確認什麼？", ["電腦電量", "哪些檔案改過、哪些已 stage、要存的東西和想的一樣", "網路速度", "隊友在不在線上"], 1, "提交前確認改動清單，避免存錯東西。", "git status 的圖形版就是這個面板。"),
      q("為什麼要小步 commit？", ["比較帥", "每個版本小，出問題能精確定位是哪次改動、退回成本低", "Git 規定", "省硬碟空間"], 1, "累積一整天才 commit，版本大到沒人敢退。", "版本大小和退回成本的關係？"),
    ],
    taskIntro: "本課是觀念課：完成 VS Code 模擬操作關卡即完成本課，下一課學分支、合併與同步。",
  },
  {
    id: "git-1b",
    kind: "concept",
    anchorId: "git-1",
    stageId: "foundation",
    title: "分支、合併與同步",
    summary: "在 VS Code 圖形介面建立/切換分支、merge、push/pull、看 diff，並認識合併衝突怎麼解。",
    content: [
      "多人協作靠分支（branch）：每個人在自己的分支開發，完成後合併回 main，main 保持隨時能跑。在 VS Code 左下角點分支名稱就能建立/切換分支；同步按鈕（Sync Changes）做 push/pull；點檔案看 diff（改了哪幾行）。",
      "兩個人改到同一段程式會發生合併衝突（conflict），VS Code 會標出衝突處並提供 Accept Current / Incoming / Both 按鈕，逐段看懂再決定留哪邊——不要隨便選一邊全部接受，把隊友功能默默刪掉。",
    ],
    details: [],
    quiz: [
      q("隊友已 push 新版本，你沒 pull 就 push 自己的版本，會怎樣？", ["直接覆蓋隊友的版本", "Git 拒絕推送，提醒先 pull 整合隊友版本", "自動刪除你的版本", "沒事"], 1, "這是保護，不是故障：先 pull 整合再 push。", "push/pull 的基本循環順序？"),
      q("用分支開發新功能、完成後合併回 main，主要是為了？", ["讓 main 保持隨時能跑，實驗改動不影響隊友", "省時間", "Git 強制", "檔案比較小"], 0, "實驗在分支上，改壞不影響別人。", "main 應該保持什麼狀態？"),
      q("合併時發生衝突，正確處理方式是？", ["隨便選一邊全部接受", "逐段看懂兩邊改了什麼，再決定保留哪一邊", "刪掉整個檔案", "放著不管"], 1, "衝突代表 Git 在阻止你默默蓋掉隊友工作。", "Accept 按鈕按下去前要先做什麼？"),
      q("在 VS Code 要切換分支，點哪裡？", ["左下角的分支名稱", "檔案總管", "終端機", "設定齒輪"], 0, "左下角顯示目前分支，點它開啟分支選單。", "狀態列左下角顯示什麼？"),
      q("diff 是什麼？", ["檔案大小差異", "逐行顯示改了哪幾行（新增綠、刪除紅）", "分支名稱", "commit 訊息"], 1, "點 Source Control 裡的檔案就能看 diff。", "提交前看 diff 是為了確認什麼？"),
      q("某檔案已經被 commit 過，之後才寫進 .gitignore，會怎樣？", ["立刻被忽略", "仍會被追蹤，要先從追蹤移除才會被忽略", "檔案被刪除", "自動 unstage"], 1, ".gitignore 只對還沒被追蹤的檔案有效。", ".gitignore 的生效條件是什麼？"),
    ],
    taskIntro: "本課是觀念課：完成 VS Code 模擬操作關卡即完成本課，下一課學隊上格式約定並判題。",
  },
  {
    id: "wpilib-2a",
    kind: "concept",
    anchorId: "wpilib-2",
    stageId: "drivetrain",
    title: "橋接：看懂 starter 骨架",
    summary: "從小程式跨到機器人程式：逐行認得 package、import、extends、@Override、CAN ID，知道哪些是骨架、哪裡才是你要寫的。",
    content: [
      "從這一課起，你寫的是機器人程式的一塊零件，檔案開頭會多出幾行沒學過的東西：package 是檔案的地址、import 是借用別人寫好的類別、extends 是繼承（DriveSubsystem 是一種 SubsystemBase）、@Override 是覆寫標籤、CAN ID 是裝置在通訊線上的編號。好消息：它們大多是骨架，不用你改。",
      "你只需要寫 periodic() 裡面的邏輯：WPILib 排程器每 20 毫秒呼叫它一次，你在裡面讀感測器、算出力、給馬達，讀→算→給重複到比賽結束。之後每一課都是同一個形狀，認得一次就好。",
    ],
    details: [],
    quiz: [
      q("starter 開頭的 package frc.robot.subsystems; 是什麼？", ["要你寫的邏輯", "檔案的地址（套件），骨架不用改", "馬達編號", "比賽規則"], 1, "package 必須跟資料夾對應，骨架。", "哪些行是骨架、哪裡要你寫？"),
      q("import com.revrobotics.spark.SparkMax; 的意思是？", ["建立馬達物件", "借用廠商寫好的馬達類別", "刪除類別", "設定 CAN ID"], 1, "import 是借用別人寫好的類別，你不用自己寫馬達驅動。", "SparkMax 是誰寫的？"),
      q("extends SubsystemBase 表示？", ["DriveSubsystem 是一種 SubsystemBase，繼承它被排程呼叫 periodic() 的能力", "複製一份程式", "刪除基底類別", "建立物件"], 0, "繼承讓你的子系統自動被排程器呼叫。", "繼承的白話意思是什麼？"),
      q("@Override 標籤的作用是？", ["裝飾", "告訴編譯器我要覆寫基底類別的方法，寫錯字會被提醒", "建立物件", "設定馬達方向"], 1, "方法名拼錯時編譯器會抓出來。", "沒有這個標籤，拼錯方法名會怎樣？"),
      q("CAN ID 1 與 2 在 starter 裡代表？", ["速度", "左右馬達在 CAN 通訊線上的編號，程式靠編號找到對的馬達", "電壓", "比賽場次"], 1, "就像教室座號。", "程式怎麼找到對的馬達？"),
      q("periodic() 是誰呼叫的？", ["你自己在 main 裡呼叫", "WPILib 排程器每 20ms 自動呼叫", "馬達控制器呼叫", "裁判呼叫"], 1, "框架呼叫你，你負責把邏輯寫進去。", "回想 java-4：誰呼叫誰？"),
    ],
    taskIntro: "本課是觀念課：完成互動小關卡即完成本課，下一課正式讓馬達轉起來並停在定點。",
  },
  {
    id: "sensors-2a",
    kind: "concept",
    anchorId: "sensors-2",
    stageId: "drivetrain",
    title: "PID 直覺：誤差與 P",
    summary: "閉迴路量測修正、比例項出力 = kP × 誤差，用滑桿體會 kP 太小停不到位、太大過衝搖擺。",
    content: [
      "閉迴路控制每 20ms 量測現況、算誤差（目標 − 目前）、依誤差決定出力、再量一次，自己修正；寫死出力跑幾秒不看結果叫開迴路，電池或摩擦一變結果就跑掉。誤差方向別算反，寫成目前 − 目標會越修正越遠暴衝。",
      "比例項出力 = kP × 誤差：誤差大出力大（clamp 到 1.0）、接近目標自動變溫柔。kP 太小接近時出力推不動摩擦力/斜坡，停在目標外形成穩態誤差；kP 太大衝過頭來回搖擺。調參先只調 kP 由小加大到快但微過衝，下一課加 D 壓搖擺、加 I 收殘差。",
    ],
    details: [],
    quiz: [
      q("kP = 0.3、誤差剩 0.2 公尺，比例項出力是？", ["0.6", "1.0", "0.06，接近目標自動變溫柔", "0"], 2, "出力 = kP × 誤差 = 0.06。", "把 kP 與誤差相乘。"),
      q("斜坡上純 P 停在離目標 0.1 公尺不動，原因是？", ["過衝太嚴重", "穩態誤差：誤差小出力小推不贏斜坡，需要 I 項或前饋", "編碼器壞了", "kP 太大"], 1, "誤差趨近 0 出力趨近 0，斜坡需要固定出力站住，必然留殘差。", "停住時出力與斜坡力量平衡在哪？"),
      q("誤差應該怎麼算？", ["目前 − 目標", "目標 − 目前，方向反了會暴衝", "目標 + 目前", "目前 ÷ 目標"], 1, "error = target − current。", "誤差為正代表還要往前修正。"),
      q("寫死「0.5 出力跑 2 秒」屬於哪種控制？", ["閉迴路", "比例控制", "開迴路，條件一變結果就跑掉", "前饋"], 2, "不量測結果自己不修正叫開迴路。", "執行中有讀感測器修正嗎？"),
      q("kP 調太大的典型症狀是？", ["停在目標外不動", "衝過頭來回搖擺、穩不住", "馬達不轉", "編碼器歸零"], 1, "接近目標還給大出力，慣性過衝。", "誤差剩一點點時出力還很大會怎樣？"),
      q("調 kP 的正確方式是？", ["直接開最大一次到位", "由小逐步加大、逐次測試記錄，到快但微過衝為止", "三個參數同時調", "不用調用預設值"], 1, "一次動一個參數並記錄，是調參紀律。", "同時改兩個參數能知道誰起作用嗎？"),
    ],
    taskIntro: "本課是觀念課：完成互動小關卡（含 PID 滑桿試玩）即完成本課，下一課補 I/D 並在斜坡情境正式驗收。",
  },
];

export const CONCEPT_LESSON_IDS = CONCEPT_LESSONS.map((l) => l.id);

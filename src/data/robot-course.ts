// 實戰主線機器人課程資料：5 階段、20 課（WPILib 2026、2020 Infinite Recharge）。
// 內容由 robot-course-batches/content-1.ts（課 1-10）、content-2.ts（課 11-17）、
// content-3.ts（課 18-20）合併而來；lesson id 沿用舊課程 id 對應既有進度。
// 階段一（課 1-5）以判題驗收（judgeProblemIds，rb- 前綴題目在 worker 端），
// 課 6-20 以模擬驗收（任務定義在 src/lib/robot-sim.ts 的 ROBOT_TASKS）。
// 舊 exercises / simulation / annotatedExample 欄位不再提供。

export interface Stage {
  id: string;
  title: string;
  description: string;
  /** 子系統名稱（「我的機器人」進度顯示用） */
  subsystem: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export interface LessonDetail {
  kind: string; // concept / why / steps / table / mistake / tip
  title: string;
  body?: string;
  items?: string[];
  headers?: string[];
  rows?: string[][];
}

export interface Lesson {
  id: string;
  stageId: string;
  number: number;
  title: string;
  summary: string;
  content: string[];
  details: LessonDetail[];
  quiz: QuizQuestion[];
  /** 本課驗收任務說明（判題或模擬） */
  taskIntro: string;
  /** 階段一判題題目 id（課 6-20 為空陣列，走模擬驗收） */
  judgeProblemIds: string[];
  /** 階段一判題每題提示（key 為題目 id；課 6-20 為空物件） */
  judgeHints: Record<string, string>;
}

export const STAGES: Stage[] = [
  {
    id: "foundation",
    title: "階段一：工具與 Java 基礎",
    description: "先把工具備齊：用 Java 記錄球數、做判斷、拆類別與方法，再用 Git 與隊友協作。每一課以機器人情境判題驗收。",
    subsystem: "程式基礎",
  },
  {
    id: "drivetrain",
    title: "階段二：底盤",
    description: "讓機器人動起來：馬達控制器、搖桿混控、編碼器測距、陀螺儀轉向，最後用 PID 精準停在目標位置。",
    subsystem: "底盤",
  },
  {
    id: "intake",
    title: "階段三：進球與輸送",
    description: "把地上的 Power Cell 吸進來、排好、數清楚：進球機構、輸送帶計數與不卡球的機構協調狀態機。",
    subsystem: "進球與輸送",
  },
  {
    id: "shooter",
    title: "階段四：射手與瞄準",
    description: "飛輪 PID 加前饋守住轉速、到速才送球，再用 Limelight 對準目標並依距離算出需要的轉速。",
    subsystem: "射手與瞄準",
  },
  {
    id: "integration",
    title: "階段五：自動與整合",
    description: "把所有子系統串起來：15 秒自動模式、按鈕一鍵序列，最後跑完整場比賽並匯出你的機器人程式。",
    subsystem: "自動與整合",
  },
];

// 階段一判題題目（batch C 題庫，id 前綴 rb-；全部 AC 才完成該課）。
const JUDGE_PROBLEM_IDS: Record<string, string[]> = {
  "java-1": ["rb-java-1-1", "rb-java-1-2", "rb-java-1-3"],
  "java-2": ["rb-java-2-1", "rb-java-2-2", "rb-java-2-3"],
  "java-3": ["rb-java-3-1", "rb-java-3-2", "rb-java-3-3"],
  "java-4": ["rb-java-4-1", "rb-java-4-2", "rb-java-4-3"],
  "git-1": ["rb-git-1-1", "rb-git-1-2"],
};

// 階段一判題每題提示（前端顯示，折疊展開；只給方向不給答案）。
const JUDGE_HINTS: Record<string, string> = {
  "rb-java-1-1": "percent 是 int：先換成 double 再除以 100（或除以 100.0），不要做整數除法；兩行都用 printf 的 %.2f 印出。",
  "rb-java-1-2": "先把英吋換成公分（乘 2.54），再由公分換成公尺；注意兩行小數位數不同（2 位與 4 位）。",
  "rb-java-1-3": "平均要用小數除法（先轉 double），商與餘數才用整數的 / 與 %；三個結果不要混用同一種除法。",
  "rb-java-2-1": "用 if / else if 由高門檻往低門檻判斷；邊界值（剛好 12.4、11.8、11.0）歸哪一級，先對照題目（含）的寫法。",
  "rb-java-2-2": "先讀 n，再用迴圈讀 n 個分數；總分、進球數、沒進球數三個計數器都要在迴圈外先歸零。",
  "rb-java-2-3": "先判斷絕對值是否小於死區門檻（小於才歸零，剛好等於不歸零），再限幅到 -1.0 到 1.0；注意不要印出 -0.00。",
  "rb-java-3-1": "Motor 類別與 Main 寫在同一個檔案，只有 Main 是 public；欄位設 private，用 getter 讀值，direction() 依正負號回傳字串。",
  "rb-java-3-2": "球數與容量存成 private 欄位；add() 先檢查未滿才加一，remove() 先檢查大於 0 才減一，不要讓球數超出 0 到容量。",
  "rb-java-3-3": "error() 回傳目標減目前轉速（可為負）；isReady() 比較的是誤差的絕對值與 tolerance，剛好等於也算到速。",
  "rb-java-4-1": "clamp 是 static 方法：小於 min 回傳 min、大於 max 回傳 max、其餘回傳原值；主程式只負責讀輸入與印出回傳值。",
  "rb-java-4-2": "本題 turn 正值代表右轉：left = throttle + turn、right = throttle - turn，兩邊都要再用 clamp 限幅到 -1.0 到 1.0。",
  "rb-java-4-3": "先把角度折回一圈範圍再處理負數的餘數；注意結果範圍是 (-180, 180]，-180 要變成 180。",
  "rb-git-1-1": "照題目給的順序逐項檢查，不要自己換順序：先長度、再格式與類型、最後句號。String 的 length()、startsWith()、endsWith() 夠用了。",
  "rb-git-1-2": "先確認「類型/」前綴，再檢查說明段的長度、字元種類、開頭結尾與連續連字號；任一項不合格就印 INVALID。",
};

type RawLesson = Omit<Lesson, "judgeProblemIds" | "judgeHints"> & { judgeProblemIds?: string[] };

const RAW_LESSONS = [
  {
    id: "java-1",
    stageId: "foundation",
    number: 1,
    title: "變數與型別",
    summary: "用 int、double、boolean、String 記錄球數、轉速與狀態，學會宣告、運算與印出結果。",
    content: [
      "我們要組裝的是一台打 2020 Infinite Recharge 的機器人：它要撿 Power Cell、把球送進輸送帶、用飛輪把球射進 Power Port。程式要指揮它，先得能記錄場上的數量——車上有幾顆球、飛輪轉多快、現在能不能射。記錄數量的工具就是變數：一個有名字、有型別的盒子，值可以換，型別不能換。",
      "整數用 int：球數、得分、編碼器脈衝數（ticks）這種不會有小數點的量。Infinite Recharge 一次最多帶 5 顆球，ballsStored 用 int 記錄剛剛好；計分也是整數，2020 年自動階段射進外圈一球 4 分、內圈 6 分，手動階段外圈 2 分、內圈 3 分，全部用 int 加總不會有誤差。",
      "小數用 double，而且機器人程式裡絕大多數的量都是 double：馬達輸出 -1.0 到 1.0、搖桿讀值、陀螺儀角度、行走距離（公尺）、飛輪轉速（RPM）。只要牽涉到感測器或控制，幾乎都是 double。把 double 直接存進 int 編譯不會通過；寫 (int) 強制轉型會直接截掉小數（不四捨五入），例如 (int) 2.9 是 2，這在算球數時沒問題，拿來算距離就會出事。",
      "真假值用 boolean，只有 true 和 false。hasBall（進球口有沒有球）、atSpeed（飛輪到速了沒）、targetVisible（Limelight 有沒有看到目標）都是是非題。後面每一課的判斷都建立在 boolean 上，先養成習慣：是非題就用 boolean，不要用 0 和 1 冒充。",
      "文字用 String，開頭大寫，因為它是一個類別。隊伍名稱、SmartDashboard 上顯示的狀態訊息、主控台除錯輸出都是 String，要用雙引號包起來。String 可以用 + 拼接，例如把「球數：」和 ballsStored 接成一句話印出來，這是最基本的除錯手段。",
      "宣告的固定寫法是「型別 名字 = 初始值;」，例如 int ballsStored = 0; 或 double flywheelRpm = 0.0;。宣告時就給初始值是好習慣：機器人開機那一刻每個狀態都應該有明確的起點，而不是等用到時才發現沒人設定過。",
      "命名用小駝峰（camelCase）：第一個字小寫、之後每個字首字母大寫，例如 leftPower、targetRpm、distanceToTarget。名字要能一眼看出裝的是什麼、單位是什麼；寫 distanceMeters 比 distance 好，因為後者沒人知道是公尺還是英尺——單位混淆是機器人程式最常見的災難來源之一。",
      "有一類值寫好就不該再改：輪徑、齒輪比、飛輪目標轉速這類常數，用 final 宣告，例如 final double WHEEL_DIAMETER_M = 0.1524;。常數習慣用全大寫加底線命名。把魔法數字抽成有名字的常數，調參時只改一個地方，也不會有人在程式中段不小心把它改掉。",
      "運算子要分清：= 是把右邊的值存進左邊的變數，== 才是比較兩邊是否相等；+、-、*、/ 是加減乘除，% 是取餘數。特別注意整數除法：5 / 2 的結果是 2 不是 2.5，因為兩個 int 相除還是 int；想要小數結果，至少一邊要寫成 5.0 / 2。這一課的判題題目就是用機器人情境練習這些：馬達百分比換算、英吋換算公尺、平均每場得分。",
      "判題程式還需要兩個工具：讀輸入與格式化輸出。讀輸入用 Scanner：先寫 Scanner sc = new Scanner(System.in);，之後 sc.nextInt() 讀一個整數、sc.nextDouble() 讀一個小數、sc.next() 讀一個不含空白的字串，讀的順序和型別要和題目輸入說明一致——題目給兩個整數就呼叫兩次 nextInt()。Scanner 在 java.util 套件裡，所以程式開頭要寫 import java.util.*;（判題範本已經幫你寫好）。",
      "輸出用 System.out.println(值) 印一行；小數要控制位數時用 System.out.printf(格式, 值)：%.2f 表示印到小數點後 2 位（四捨五入）、%.1f 是 1 位、%d 是整數，格式字串裡的 \n 是換行。例如 double avg = 2.5; System.out.printf(\"%.2f\\n\", avg); 會印出 2.50。判題比對輸出很嚴格：題目要求小數 2 位就一定要印 2 位，少印一個 0 都算錯。範例：輸入球數與每球得分、印出總分，完整寫法是 Scanner sc = new Scanner(System.in); int balls = sc.nextInt(); int points = sc.nextInt(); System.out.println(balls * points);——讀、算、印，就是每一道判題題目的基本節奏。",
    ],
    details: [
      {
        kind: "why",
        title: "為什麼型別要分這麼細？",
        body: "型別是編譯器幫你檢查的合約。把角度（double）誤存進球數（int）、把是非題寫成數字，這類錯誤在比賽現場很難查；型別分清楚，錯誤在編譯時就被擋下來，而不是等機器人在場上暴衝才發現。",
      },
      {
        kind: "mistake",
        title: "常見錯誤",
        items: [
          "用 = 做比較：if (ballsStored = 5) 不會編譯通過（int 不能當 boolean），比較相等要寫 ==。",
          "整數除法截斷：int avg = 7 / 2; 得到 3；要小數就寫 7.0 / 2。",
          "忘記分號或把 String 用單引號包起來，編譯錯誤訊息會指出行號，先看第一個錯誤就好。",
          "變數沒給初始值就拿來用，Java 會直接報錯提醒你。",
        ],
      },
      {
        kind: "steps",
        title: "讀輸入與格式化輸出（判題必備）",
        items: [
          "程式開頭寫 import java.util.*;，main 裡建立 Scanner sc = new Scanner(System.in);（範本已預置）。",
          "依題目輸入說明依序讀：整數 sc.nextInt()、小數 sc.nextDouble()、字串 sc.next()；型別或順序錯了，後面全錯。",
          "一般輸出用 System.out.println(值)；小數位數有要求時用 System.out.printf(\"%.2f\\n\", 值)，數字改成題目要求的位數。",
          "送出前先用範例輸入自己跑一次，確認輸出和範例輸出逐字相同（包含小數位數與換行）。",
        ],
      },
      {
        kind: "table",
        title: "printf 常用格式對照",
        headers: ["格式", "意思", "範例輸出"],
        rows: [
          ["%d", "整數", "printf(\"%d\", 5) 印出 5"],
          ["%.1f", "小數 1 位", "printf(\"%.1f\", 2.5) 印出 2.5"],
          ["%.2f", "小數 2 位（四捨五入）", "printf(\"%.2f\", 2.5) 印出 2.50"],
          ["%s", "字串", "printf(\"%s\", \"READY\") 印出 READY"],
          ["\\n", "換行", "放在格式字串結尾"],
        ],
      },
      {
        kind: "tip",
        title: "小提醒：先印出來再說",
        body: "程式行為不如預期時，第一步永遠是把關鍵變數印出來（System.out.println），確認程式眼中的世界和你想像的一不一樣。後面接上真機器人後，這個習慣會變成把數值送上 SmartDashboard。",
      },
    ],
    quiz: [
      {
        question: "記錄「車上目前有幾顆 Power Cell」，最適合的型別是？",
        options: ["int", "double", "boolean", "String"],
        answerIndex: 0,
        explanation: "球數是整數且最多 5 顆，用 int；double 留給距離、角度、轉速這類有小數的量。",
      },
      {
        question: "double distance = 2.9; int d = (int) distance; 之後 d 的值是？",
        options: ["3，四捨五入", "2.9，不變", "2，小數直接截掉", "編譯錯誤"],
        answerIndex: 2,
        explanation: "(int) 轉型直接截斷小數部分，不四捨五入，所以是 2。",
      },
      {
        question: "下列哪個宣告最符合機器人程式的命名與常數習慣？",
        options: [
          "double x = 0.1524;",
          "int wheelDiameter = 0.1524;",
          "String WHEEL = 0.1524;",
          "final double WHEEL_DIAMETER_M = 0.1524;",
        ],
        answerIndex: 3,
        explanation: "輪徑是不變的常數，用 final + 全大寫命名，名字裡還標明單位是公尺（_M）。",
      },
    ],
    taskIntro:
      "這一課用判題練習：馬達輸出百分比換算、英吋換算公分與公尺、平均每場得分（小數除法、商與餘數）。完成後你就能把機器人的狀態正確記錄下來，這是後面所有子系統的地基。",
    judgeProblemIds: [] as string[],
  },
  {
    id: "java-2",
    stageId: "foundation",
    number: 2,
    title: "條件與迴圈",
    summary: "用 if / else 做決策、用 for / while 重複執行，讓程式會依場上狀況改變行為。",
    content: [
      "機器人不能只會照表操課：球滿 5 顆就要停進球、飛輪沒到速就不能射、距離目標還遠就全速前進、快到了就減速。這些「看情況決定做什麼」就是條件判斷，工具是 if / else。",
      "if 的括號裡必須是一個是非題，結果只能是 true 或 false。做是非題的工具是比較運算子：>、<、>=、<=、==（等於）、!=（不等於）。例如 ballsStored >= 5 是「球滿了嗎」，flywheelRpm >= 3400 是「轉速夠了嗎」。再次強調：== 是比較，= 是存值，寫錯一個等號意思完全不同。",
      "三種以上情況用 else if 串起來，最後的 else 接住所有沒被問到的情況。程式由上往下問，問到第一個成立的就執行並跳過其餘，所以順序很重要：判斷距離時要先問「還很遠嗎」，再問「接近了嗎」，最後才是「到了」。範圍大的條件寫在前面，後面的條件就永遠輪不到。",
      "條件可以組合：&& 是「而且」（兩邊都要成立），|| 是「或者」（一邊成立就好），! 是「不是」。射球的條件就是典型的組合：飛輪到速 && 有球 && 對準目標，三個都成立才能射。寫複合條件時用括號把分組寫清楚，不要靠運算子優先順序猜。",
      "迴圈讓程式重複做事。for 迴圈適合次數已知的工作：括號裡依序是起點、繼續條件、每圈的變化，例如 for (int i = 0; i < 5; i++) 會跑 5 次，i 從 0 到 4。數球、印出五個感測器讀值、把陣列跑一遍，都用 for。",
      "while 迴圈適合「不知道要跑幾次、只知道何時停」的工作：感測器還沒觸發就繼續前進、轉速還沒達標就繼續加速。while 的危險是條件永遠成立會變成無限迴圈——在機器人上這代表程式卡死、馬達停不下來，所以寫 while 前先想清楚：迴圈裡有什麼會讓條件最後能變成 false？",
      "有一個觀念現在就要建立：機器人程式的主迴圈不是你寫的。WPILib 每 20 毫秒（50 Hz）呼叫一次你的 periodic 方法，你的判斷邏輯是「每一圈被叫進來、看一眼感測器、決定這一圈的輸出」，而不是寫一個 while 在裡面等到目標達成。等條件成立才往下走的寫法，在機器人上會凍結整個程式；正確做法是每一圈重新判斷。這一課的判題先用一般迴圈練手感，階段二開始你會用 20ms 週期的思維寫控制邏輯。",
      "條件和迴圈會組合使用：迴圈裡放 if（每圈檢查轉速，夠了就 break 跳出），if 裡放迴圈（球還沒滿才連續進球）。break 是立刻跳出迴圈，continue 是跳過這一圈剩下的部分直接進下一圈，兩個都常用，但濫用會讓邏輯難追蹤。",
      "寫完判斷邏輯，養成在腦中跑邊界值的習慣：球數剛好 5 顆時會怎樣？距離剛好等於門檻時走哪一邊？轉速差 1 RPM 就不射，合理嗎？邊界值正是比賽中最常出錯的地方，判題題目也會特別測這些情況。",
    ],
    details: [
      {
        kind: "why",
        title: "為什麼機器人不用 while 等待？",
        body: "WPILib 的主迴圈每 20ms 要同時處理駕駛輸入、所有子系統和安全看門狗（watchdog）。你的程式若在 while 裡等飛輪到速，這段時間搖桿沒反應、其他機構也停擺，watchdog 甚至會判定程式當機而停掉所有馬達。正確模式是每一圈判斷一次、輸出一次。",
      },
      {
        kind: "mistake",
        title: "常見錯誤",
        items: [
          "if 後面多打分號：if (hasBall); { ... } 會讓大括號裡的程式永遠執行，跟條件無關。",
          "差一錯誤：for (int i = 0; i <= 5; i++) 跑 6 次不是 5 次；數次數時先確認起點與終點含不含。",
          "while 條件裡的變數在迴圈中從沒被改變，變成無限迴圈。",
          "比較 double 用 ==：浮點數很少剛好相等，判斷到達要用「誤差小於容忍值」，例如 Math.abs(error) < 0.05。",
        ],
      },
      {
        kind: "tip",
        title: "小提醒：門檻值先寫成常數",
        body: "把 3400、5、0.05 這類門檻抽成 final 常數並取好名字（MIN_SHOOT_RPM、MAX_BALLS），之後調參只改一處，讀程式的人也知道這個數字代表什麼。",
      },
    ],
    quiz: [
      {
        question: "射球條件是「飛輪到速而且有球」，正確寫法是？",
        options: [
          "if (atSpeed || hasBall)",
          "if (atSpeed && hasBall)",
          "if (atSpeed = hasBall)",
          "if (atSpeed + hasBall)",
        ],
        answerIndex: 1,
        explanation: "兩個條件都要成立用 &&（而且）；|| 是只要一邊成立就會射，會在沒到速時把球浪費掉。",
      },
      {
        question: "for (int i = 0; i < 5; i++) 這個迴圈跑幾次？",
        options: ["4 次", "6 次", "無限次", "5 次"],
        answerIndex: 3,
        explanation: "i 依序是 0、1、2、3、4，共 5 次；i 變成 5 時條件 i < 5 不成立而結束。",
      },
      {
        question: "判斷機器人是否到達目標位置（distance 與 target 都是 double），較好的寫法是？",
        options: [
          "if (Math.abs(target - distance) < 0.05)",
          "if (distance == target)",
          "if (distance = target)",
          "while (distance != target) { }",
        ],
        answerIndex: 0,
        explanation: "浮點數幾乎不會剛好相等，要用誤差容忍範圍判斷；while 空轉等待在機器人上更會卡死主迴圈。",
      },
    ],
    taskIntro:
      "這一課用判題練習條件與迴圈：電池電壓分級、迴圈統計射球得分、搖桿死區與限幅。完成後你的程式開始會「看情況做事」，這正是之後每一課控制邏輯的核心。",
    judgeProblemIds: [] as string[],
  },
  {
    id: "java-3",
    stageId: "foundation",
    number: 3,
    title: "類別與物件",
    summary: "把每個子系統包成一個類別：屬性是狀態、方法是行為，之後底盤、進球、射手都這樣組裝。",
    content: [
      "到目前為止，變數和判斷都散在程式各處。真機器人有底盤、進球機構、輸送帶、射手、Limelight，每個都有自己的狀態和行為，全部寫在一起很快就沒人敢改。類別（class）就是把相關的狀態與行為收進同一個盒子的工具，之後每一課組裝的子系統，本質上都是在寫一個類別。",
      "類別是藍圖，物件（object）是照藍圖做出來的實體。寫好 Shooter 類別後，用 new Shooter() 建立一個射手物件來用。同一張藍圖可以做多個物件：左右兩個進球馬達、兩個編碼器，各自的狀態互不干擾，因為每個物件都有自己的一份屬性。",
      "屬性（field）是物件記住的狀態：飛輪目前轉速、輸送帶裡有幾顆球、底盤朝向角度。會隨時間改變、需要跨週期記住的數字，就該是屬性，而不是每次呼叫方法時重新宣告的區域變數——區域變數方法結束就消失，屬性則跟著物件一直存在。",
      "方法（method）是物件的行為：setSpeed()、intakeBall()、stop()、getRpm()。把行為寫在物件身上，程式讀起來像在指揮機器人：「射手，加速到 3500；輸送帶，送一顆球上去」，而不是操作一堆零散數字。下一課會專門講方法的參數與回傳值。",
      "建構子（constructor）是建立物件時自動跑一次的特殊方法，名字和類別相同、沒有回傳型別。它的工作是把屬性設成合理的初始狀態、建立硬體物件：例如 Drivetrain 的建構子建立左右馬達控制器、設定反轉方向。開機狀態寫在建構子裡，不要等到第一次使用才想起來初始化。",
      "封裝（encapsulation）是把屬性設為 private，只留 public 方法當對外窗口。為什麼？如果 flywheelRpm 是 public，程式任何地方都能把它改成 -9999，出了問題無從追查；改走 setTargetRpm() 方法，方法裡可以先檢查範圍、限制在 0 到 5000 之間再存。WPILib 的子系統寫法就是這個精神：硬體物件藏在子系統裡，外面只能透過方法指揮它。",
      "this 關鍵字指「這個物件自己」。建構子參數和屬性同名時，this.speed = speed; 左邊是屬性、右邊是參數，靠 this 分清楚。看懂 this，之後讀 WPILib 範例程式就不會被滿滿的 this. 嚇到。",
      "設計一個類別先問兩個問題：它需要記住什麼狀態？它需要會做什麼事？以進球機構為例：狀態是「有沒有球、馬達目前出力」，行為是「吸球、吐球、停止、回報有沒有球」。兩個問題答完，類別的長相就出來了。之後組裝每個子系統，我們都用同樣的方法思考。",
      "這一課的判題會讓你寫三個簡化版類別（Motor、BallCounter、Shooter），建立物件、呼叫方法、印出狀態。判題時類別與 Main 寫在同一個檔案裡，只有 Main 可以是 public，其他類別不要加 public。寫的時候記得：狀態放屬性、行為放方法、初始值放建構子、屬性設 private 並用 getter 讀取——這四件事就是之後真機器人程式的骨架。",
    ],
    details: [
      {
        kind: "why",
        title: "為什麼不把所有程式寫在一個檔案就好？",
        body: "比賽現場改程式是分秒必爭的。射手邏輯全在 Shooter 類別裡，射不準就只開那個檔案；全擠在 Robot.java 裡，找問題要在一千行裡翻。分工也是：一個人寫底盤、一個人寫射手，各改各的類別，不會互相踩到。",
      },
      {
        kind: "mistake",
        title: "常見錯誤",
        items: [
          "忘記 new：只宣告 Shooter shooter; 沒有建立物件就呼叫方法，會得到 NullPointerException。",
          "建構子寫了回傳型別（例如 void Shooter()），它就變成普通方法，建立物件時不會自動執行。",
          "把狀態寫成方法裡的區域變數，每次呼叫都歸零，球數永遠數不上去。",
          "屬性全部 public，任何地方都能亂改，封裝形同虛設。",
        ],
      },
      {
        kind: "steps",
        title: "設計一個子系統類別的步驟",
        items: [
          "列出狀態：這個機構要記住什麼（轉速、球數、角度）→ 寫成 private 屬性。",
          "列出行為：外界需要它做什麼（加速、停止、回報狀態）→ 寫成 public 方法。",
          "寫建構子：設定初始狀態、建立硬體物件。",
          "在方法裡做範圍檢查，讓不合理的指令被擋下來。",
        ],
      },
    ],
    quiz: [
      {
        question: "類別與物件的關係，下列敘述何者正確？",
        options: [
          "類別是實體，物件是藍圖",
          "一個類別只能建立一個物件",
          "類別是藍圖，物件是用 new 照藍圖建立的實體",
          "物件建立後屬性就不能再改變",
        ],
        answerIndex: 2,
        explanation: "類別定義狀態與行為的長相，new 建立出來的物件才是真正拿來用的實體，而且可以建立很多個。",
      },
      {
        question: "飛輪的目前轉速應該寫成什麼？",
        options: [
          "方法裡的區域變數",
          "類別的 private 屬性，透過方法讀寫",
          "public 屬性，讓所有程式直接改",
          "String 型別的常數",
        ],
        answerIndex: 1,
        explanation: "轉速要跨週期記住，所以是屬性；設 private 並透過方法存取，才能在設定時檢查範圍。",
      },
      {
        question: "建構子的特點是？",
        options: [
          "名字和類別相同、沒有回傳型別、建立物件時自動執行一次",
          "每次呼叫方法前都會自動執行",
          "必須回傳 boolean",
          "只能有一個參數",
        ],
        answerIndex: 0,
        explanation: "建構子負責初始化，在 new 的當下跑一次；寫上回傳型別它就不再是建構子了。",
      },
    ],
    taskIntro:
      "這一課用判題練習寫類別：Motor（欄位、建構子、direction 方法）、BallCounter（有上限的計數狀態）、Shooter（誤差與到速判斷），欄位都設 private、用 getter 讀取。完成後你就有了組裝整台機器人的基本單位——之後底盤、進球、射手全都是這樣一個一個類別。",
    judgeProblemIds: [] as string[],
  },
  {
    id: "java-4",
    stageId: "foundation",
    number: 4,
    title: "方法與參數",
    summary: "把重複的計算與判斷包成方法：傳入參數、拿回回傳值，並理解 WPILib 框架如何呼叫你的程式。",
    content: [
      "寫機器人程式時，同一段邏輯會一直重複出現：把輸出限制在 -1 到 1、判斷誤差夠不夠小、依距離算目標轉速。每次重寫又長又容易寫錯一處。方法（method）就是把一段邏輯包起來取名字，之後叫名字就能重複使用——這一課把方法的進出講清楚。",
      "參數（parameter）是呼叫時交給方法的資料。定義方法時寫明每個參數的型別與名字，呼叫時傳入真正的值：clamp(1.4) 裡的 1.4 會進到方法裡的參數變數。參數讓同一個方法能處理不同的輸入，這是方法能重用的關鍵。",
      "回傳值（return value）是方法交還的結果，型別寫在方法名字前面：double clamp(double value) 表示它回傳一個 double，方法裡用 return 把結果交出去，return 之後的方法就結束。沒有結果要交還的方法（例如 stop()、printStatus()）回傳型別寫 void。",
      "定義方法前先想三件事：需要什麼資料（參數）、交還什麼結果（回傳型別）、叫什麼名字。名字用動詞開頭的小駝峰：calculateTargetRpm、isAtSpeed、setIntakePower。is 或 has 開頭通常回傳 boolean，get 開頭通常是讀取狀態，set 開頭是設定——看名字就知道用法，是好程式的標誌。",
      "參數傳遞要分清：基本型別（int、double、boolean）傳的是值的副本，方法裡改參數不會影響外面的變數；物件傳的是參照（指向同一個物件），方法裡呼叫物件的方法會真的改變那個物件的狀態。這就是為什麼把子系統物件傳給指令（Command）後，指令能真的控制那個子系統。",
      "實例方法屬於某個物件，要先有物件才能呼叫，例如 shooter.setTargetRpm(3500)。靜態方法（static）屬於類別本身，不依賴任何物件狀態，純計算最適合：Math.abs()、Math.max() 都是靜態方法，你自己的 clamp 也可以寫成 static。靜態方法裡不能直接用實例屬性，因為它不知道自己在替哪個物件工作。",
      "方法多載（overloading）是同一個名字、不同參數：setSpeed(double speed) 和 setSpeed(double speed, boolean squared) 可以並存，Java 依呼叫時傳的參數自動選。WPILib 大量使用多載，例如 arcadeDrive 有兩個參數和三個參數的版本，讀文件時要注意自己呼叫的是哪一個。",
      "最重要的一件事：機器人程式裡很多方法不是你呼叫的，而是 WPILib 框架在對的時機呼叫你。robotInit() 開機跑一次，teleopPeriodic() 手動階段每 20ms 跑一次，autonomousPeriodic() 自動階段每 20ms 跑一次，disabledPeriodic() 停用時跑。你負責把邏輯寫進這些方法，框架負責叫它們——理解「誰呼叫誰」，是從寫小程式到寫機器人程式的關鍵一步。",
      "這一課的判題練習寫工具方法：clamp 限幅、Arcade Drive 混控、陀螺儀角度正規化。這些方法之後會原封不動出現在你的機器人程式裡，現在先把它們寫對、寫乾淨。",
    ],
    details: [
      {
        kind: "concept",
        title: "一個好方法的樣子",
        body: "輸入明確（參數）、輸出明確（回傳值）、只做一件事、名字說明意圖。例如 double clamp(double value, double min, double max) 一看就懂。方法太長（超過一個畫面）通常代表它做了不只一件事，該拆開。",
      },
      {
        kind: "mistake",
        title: "常見錯誤",
        items: [
          "有回傳型別的方法某條路徑忘了 return，編譯器會報錯——每個分支都要交還結果。",
          "呼叫方法時參數順序或型別對不上：setSpeed(true, 0.5) 和定義的 (double, boolean) 相反。",
          "以為改參數能改到外面的變數：基本型別傳的是副本，要改外面就用回傳值接回去。",
          "自己去呼叫 teleopPeriodic()：那是框架的工作，你只要把邏輯寫進去。",
        ],
      },
      {
        kind: "tip",
        title: "小提醒：先寫方法簽名再寫內容",
        body: "動手前先把「回傳型別 名字(參數)」這一行想清楚，等於先訂好合約。之後不管方法裡怎麼改，只要簽名不變，呼叫它的地方都不用動。",
      },
    ],
    quiz: [
      {
        question: "把數值限制在 -1.0 到 1.0 的 clamp(double value) 方法，呼叫 clamp(1.4) 後應該回傳什麼？",
        options: ["1.4", "0", "編譯錯誤", "1.0，因為輸出上限是 1"],
        answerIndex: 3,
        explanation: "clamp 的工作是把數值限制在 -1 到 1 之間，1.4 超出上限，回傳 1.0。",
      },
      {
        question: "teleopPeriodic() 是誰呼叫的？",
        options: [
          "你在 robotInit 裡自己呼叫",
          "駕駛員按按鈕時呼叫",
          "WPILib 框架在手動階段每 20ms 自動呼叫",
          "編譯時呼叫一次",
        ],
        answerIndex: 2,
        explanation: "框架方法由框架呼叫，你負責把每一圈要做的判斷與輸出寫進去。",
      },
      {
        question: "下列哪個方法最適合寫成 static？",
        options: [
          "shooter 的 setTargetRpm，因為它要改物件狀態",
          "依距離計算目標轉速的純計算方法，不依賴任何物件狀態",
          "讀取編碼器目前距離的方法",
          "停止進球馬達的方法",
        ],
        answerIndex: 1,
        explanation: "不依賴物件狀態的純計算適合 static，呼叫時不用先建立物件，如 Math.abs()。",
      },
    ],
    taskIntro:
      "這一課用判題練習寫工具方法：clamp 限幅、Arcade Drive 左右混控、角度正規化到 (-180, 180]。完成後你寫的每個子系統都會用到這些方法，而且你已經理解 WPILib 每 20ms 呼叫你的程式是怎麼一回事。",
    judgeProblemIds: [] as string[],
  },
  {
    id: "git-1",
    stageId: "foundation",
    number: 5,
    title: "Git 基礎與 GitHub 協作",
    summary: "用 Git 幫程式存版本、用 GitHub 和隊友協作，改壞了救得回來，比賽現場有保險。",
    content: [
      "寫程式最可怕的不是寫錯，而是改壞了回不去。早上調好的飛輪參數，下午改了底盤順手動到射手，射不準了卻想不起早上是多少——沒有版本控制，就只能憑記憶重寫。Git 就是幫程式拍照存檔的工具：每完成一個能跑的步驟就存一版，之後隨時能回到任何一版。",
      "先搞懂三個地方：工作區（你正在編輯的檔案）、暫存區（你挑好準備存檔的清單）、儲存庫（真正存下來的版本紀錄）。流程是 git add 把改動放進暫存區，再 git commit 把暫存區存成一個版本（commit），並附一句說明。分兩步的好處是你可以只挑一部分改動存檔，其餘繼續改。",
      "git status 是最常用的指令：哪些檔案改過、哪些已進暫存區、哪些還沒被追蹤，一目了然。提交前先看 status，確認要存的東西和你想的一樣。git log 看版本紀錄，加 --oneline 把每一版濃縮成一行；程式出問題時先看 log 找最後一個能跑的版本。",
      "commit 訊息要寫給未來的自己和隊友看：做了什麼、為什麼。例如「飛輪目標改 3500 RPM，練習場外圈命中率較好」遠比「update」有用。比賽前一晚翻 log 找能跑的版本時，訊息寫得好的人救全隊。",
      "不是所有檔案都該進版本控制：編譯產物、編輯器暫存檔、放了密碼或金鑰的設定檔都不該提交。規則寫在專案根目錄的 .gitignore 裡，Git 會自動跳過。注意 .gitignore 只對還沒被追蹤的檔案有效；已經提交過的檔案要先從追蹤移除才會被忽略。WPILib 專案範本已經附了適合的 .gitignore，建專案時保留它。",
      "GitHub 是把儲存庫放到雲端協作的地方。git push 把本機版本推上去，git pull 把隊友的更新拉下來，git clone 把遠端專案複製一份到自己電腦。基本循環是：開始工作前先 pull，改完 commit，最後 push。忘記 pull 就 push，Git 會拒絕並提醒你先整合隊友的版本——這是保護，不是故障。",
      "多人協作靠分支（branch）：每個人在自己的分支上開發功能（例如 feature/intake），完成後開 Pull Request（PR）請隊友看過再合併回 main。main 保持隨時能跑的狀態，實驗性的改動都在分支上，改壞了也不影響別人。兩個人改到同一段程式時會發生合併衝突（conflict），Git 會標出衝突處，請你們決定留哪邊——不要怕衝突，它代表 Git 在阻止你默默蓋掉隊友的工作。",
      "比賽現場的紀律：上場前先 commit 一個「能跑的版本」並 push；場邊調參每改一輪就 commit 一次。最壞情況就是回到上場前那一版，三十秒搞定。很多隊伍輸掉比賽不是因為程式寫不好，而是因為改壞了回不去。",
      "隊上還約定了兩種命名格式，判題會檢查它們。Commit 訊息用 Conventional Commits 格式：類型（feat、fix、docs、refactor、test、chore 擇一）加「: 」加說明，例如 feat: add intake control；長度要適中、不要以句號結尾。分支名稱用「類型/說明」格式，類型是 feature、fix、docs、chore，說明只用小寫英文字母、數字與連字號。檢查這類格式要用到 String 方法：length() 取長度、startsWith() 看開頭、endsWith() 看結尾、substring() 切出一段、charAt(i) 逐字檢查——這些是本課判題的工具，先在這裡認識它們。",
      "這一課的判題是格式檢查題：讀入 commit 訊息與分支名稱，依隊上約定判斷是否合格並指出原因。完成階段一後，你的工具箱就齊了——下一階段開始真的讓機器人動起來。",
    ],
    details: [
      {
        kind: "why",
        title: "為什麼要小步提交？",
        body: "底盤能動了 commit 一次、進球能吸了再 commit 一次，每個版本都很小。出問題時能精確定位是哪一次改動造成的，退回上一版要重寫的東西也很少。累積一整天才 commit 一次，版本大到沒人敢退。",
      },
      {
        kind: "mistake",
        title: "常見錯誤",
        items: [
          "改完直接 commit 卻忘了 git add，存進去的是舊版本，改動還留在工作區。",
          "把密碼、金鑰或個人設定檔 commit 進公開儲存庫——推上 GitHub 就等於公開，事後刪也來不及。",
          "在 main 上直接開發實驗功能，改壞了全隊的程式都不能跑。",
          "衝突時隨便選一邊全部接受，把隊友的功能默默刪掉；要逐段看懂再決定。",
        ],
      },
      {
        kind: "table",
        title: "隊上格式約定與 String 檢查工具",
        headers: ["對象", "格式", "檢查工具"],
        rows: [
          ["Commit 訊息", "類型: 說明（feat/fix/docs/refactor/test/chore）", "length()、startsWith()、endsWith()"],
          ["分支名稱", "類型/說明（feature/fix/docs/chore，說明小寫加連字號）", "startsWith()、substring()、charAt(i) 逐字檢查"],
        ],
      },
      {
        kind: "steps",
        title: "每天寫程式的標準循環",
        items: [
          "git pull：先拿隊友的最新版本。",
          "在自己的分支上開發、測試。",
          "git status 確認改動，git add 挑要存的檔案。",
          "git commit -m \"說明做了什麼\"。",
          "git push 推上 GitHub，功能完成就開 Pull Request。",
        ],
      },
    ],
    quiz: [
      {
        question: "改完程式想存成一個版本，正確順序是？",
        options: [
          "git add 把改動放進暫存區，再 git commit 存成版本",
          "git commit 後 git add",
          "git push 後 git pull",
          "直接關掉編輯器就會自動存版",
        ],
        answerIndex: 0,
        explanation: "commit 只存暫存區裡的東西，所以要先 add 再 commit。",
      },
      {
        question: "下列哪個檔案不應該 commit 進儲存庫？",
        options: [
          "Shooter.java",
          ".gitignore",
          "放了 API 金鑰的設定檔",
          "README.md",
        ],
        answerIndex: 2,
        explanation: "金鑰與密碼進了版本紀錄就很難徹底清除，推上 GitHub 更等於公開；這類檔案要寫進 .gitignore。",
      },
      {
        question: "隊友已經 push 了新版本，你沒 pull 就 push 自己的版本，會發生什麼事？",
        options: [
          "你的版本直接蓋掉隊友的",
          "電腦自動關機",
          "隊友的版本被刪除",
          "Git 拒絕推送，提醒你先 pull 整合隊友的版本",
        ],
        answerIndex: 3,
        explanation: "Git 會擋下非快進的推送，保護隊友的工作不被默默覆蓋；先 pull、處理可能的衝突、再 push。",
      },
    ],
    taskIntro:
      "這一課用判題練習隊上格式約定的檢查程式：commit 訊息格式（類型、長度、句號）與分支名稱格式（類型/說明）。完成後你的程式有了保險，之後每一課組裝的子系統都能安心改、隨時退。",
    judgeProblemIds: [] as string[],
  },
  {
    id: "wpilib-2",
    stageId: "drivetrain",
    number: 6,
    title: "馬達控制器",
    summary: "用 -1.0 到 1.0 的輸出驅動左右馬達，理解慣性與煞車距離，讓底盤直行 3 公尺停在定點。",
    content: [
      "階段二開始組裝底盤——沒有底盤，進球、射球都無從談起。Infinite Recharge 的場地長約 16.0 公尺（52 英尺 5 英吋），機器人要在起始線、Power Port 和滿地 Power Cell 之間來回跑，底盤是整台機器人的地基。第一步：讓馬達轉起來，而且能控制它停在哪裡。",
      "程式和馬達之間隔著馬達控制器（motor controller）：它接收程式給的 -1.0 到 1.0 輸出，轉成電壓餵給馬達。1.0 是全速前進，-1.0 全速倒退，0 停止，0.5 是半速。用比例而不是伏特數，是為了讓語意穩定：電池從 12.5V 掉到 11V，0.5 仍然是「一半出力」，程式不用跟著改。WPILib 2026 裡 PWM 控制器有 PWMVictorSPX、PWMSparkMax 等類別；CAN 控制器（SparkMax、TalonFX）用廠商函式庫，介面同樣是 set(double) 給 -1 到 1。",
      "差速底盤（differential drive）左右各一組馬達：左右同速就直行，速度不同就轉向，一邊正一邊負就原地旋轉。這一課的任務是直行，所以左右給相同輸出——但要注意，模擬裡左右馬達有小偏差，同樣給 0.6，兩邊實際速度略有不同，機器人會慢慢偏。真機器人也一樣：齒輪摩擦、輪胎磨損、重量分布都會造成偏差，這正是之後需要陀螺儀修正的原因。",
      "左右馬達的安裝方向通常相反，所以有一邊要反轉（setInverted(true)），否則給相同輸出時兩邊朝不同方向轉，機器人原地掙扎。反轉在初始化時設定一次就好，不要每個週期重設。哪一邊要反轉取決於機械安裝，第一次上電要逐顆測試方向——這是真機器人除錯的第一課。",
      "輸出一定要限制在 -1 到 1 之間。搖桿讀值本身在範圍內，但經過加減修正、乘上倍率後就可能超出。上一階段寫的 clamp 方法現在派上用場：交給馬達前先 clamp。控制器收到超出範圍的值通常會自己截斷，但依賴它等於放棄對行為的掌握。",
      "這一課真正的難題是停下來。機器人有慣性：輸出歸零後不會瞬間停住，而是滑行一段距離才停。滑行距離和當時速度成正比——全速衝向目標、到了才歸零，一定衝過頭。正確做法是依剩餘距離減速：離目標遠就快、接近就慢，讓速度隨著距離自然收斂。這其實就是最原始的比例控制，課 10 會把它做成完整的 PID。",
      "馬達控制器還有煞車（brake）與滑行（coast）兩種停止模式：brake 時控制器主動短路馬達產生阻力，停得快但頓；coast 時放任滑行，停得慢但平順。需要精準定位的機構（底盤自動、射手仰角）通常用 brake，進球滾輪這類用 coast 即可。模擬裡的慣性滑行就是 coast 的行為，先學會用減速曲線對付它。",
      "安全觀念：WPILib 有馬達安全看門狗（MotorSafety），超過一段時間沒收到新的輸出指令就自動停馬達，防止程式卡死時機器人暴衝。DifferentialDrive 預設啟用它。養成習慣：每個週期都重新給輸出（哪怕是 0），不要「給一次就放著不管」。",
      "任務說明：模擬給你 distanceToTarget（離目標還剩幾公尺）和 speed（目前速度），你要每 20ms 輸出 leftPower 與 rightPower，讓機器人直行 3 公尺、停在目標 ±0.15 公尺內，限時 10 秒。想想看：什麼時候該全速？什麼時候開始減速？停下來之後要不要繼續給一點點出力修正位置？寫完執行驗收，看它停在哪裡。",
    ],
    details: [
      {
        kind: "why",
        title: "為什麼不能全速衝到目標才停？",
        body: "慣性讓機器人歸零後還會滑行，速度越快滑越遠。全速衝刺的滑行距離遠大於 ±0.15 公尺的容忍範圍。依距離減速等於提前把動能收掉，到達時速度接近零，自然停得準。",
      },
      {
        kind: "mistake",
        title: "常見錯誤",
        items: [
          "左右輸出符號相反，機器人原地打轉而不是前進。",
          "只給一次輸出就不管了：看門狗逾時會停馬達，或到目標後沒有歸零繼續衝。",
          "減速太晚衝過頭，之後又全速倒回來，來回震盪停不下來。",
          "減速太早、出力太小，摩擦力讓機器人在離目標還有一段距離時就停住不動。",
        ],
      },
      {
        kind: "tip",
        title: "小提醒：先想減速曲線再寫程式",
        body: "一個好用的起點：輸出與剩餘距離成比例（例如 power = distanceToTarget * 0.5），再 clamp 到上限。距離 3 公尺時輸出被限制在最大值，剩 0.4 公尺時輸出自動降到 0.2。比例係數調大停得快但易衝過頭，調小穩但慢——這就是課 10 的 kP。",
      },
    ],
    quiz: [
      {
        question: "馬達控制器 set(0.5) 的意思是什麼？",
        options: [
          "輸出 0.5 伏特",
          "以最大出力的一半正轉",
          "轉速 0.5 RPM",
          "每秒轉 0.5 圈",
        ],
        answerIndex: 1,
        explanation: "-1.0 到 1.0 是比例：1.0 全速、0 停止、0.5 半速，實際電壓由控制器依電池電壓換算。",
      },
      {
        question: "左右馬達給相同輸出，機器人卻原地打轉，最可能的原因是？",
        options: [
          "電池沒電",
          "搖桿壞了",
          "輸出太小",
          "有一邊馬達方向需要反轉（setInverted）但沒設定",
        ],
        answerIndex: 3,
        explanation: "左右馬達安裝朝向相反，沒反轉時相同輸出讓兩邊朝不同方向轉，變成原地旋轉。",
      },
      {
        question: "要停在定點，最可靠的策略是？",
        options: [
          "依剩餘距離逐漸減速，到達時速度接近零",
          "全速前進，到了目標立刻歸零",
          "用固定小出力慢慢爬完全程",
          "先衝過頭再倒回來",
        ],
        answerIndex: 0,
        explanation: "慣性滑行距離隨速度增加；依距離減速讓到達時幾乎沒速度，才能停在容忍範圍內。",
      },
    ],
    taskIntro:
      "這一課要寫 DriveSubsystem 的直行控制：在 periodic() 讀 SmartDashboard 的 TargetDistance 與 encoder 距離/速度，輸出左右 SparkMax 功率，讓機器人開 3 公尺停在定點。完成後機器人有了會動、而且停得下來的底盤——所有子系統的載具就位了。",
  },
  {
    id: "wpilib-3",
    stageId: "drivetrain",
    number: 7,
    title: "搖桿與 Arcade Drive",
    summary: "讀搖桿輸入、加死區、做 Arcade 混控，讓駕駛員一支搖桿同時控制前進與轉向。",
    content: [
      "上一課的底盤是自己開的，但比賽中大部分時間（手動階段 2 分 15 秒）是駕駛員在開。這一課把搖桿接上底盤：駕駛員推搖桿，機器人照著走。Infinite Recharge 場上有壕溝、控制面板和滿地散球，駕駛手感直接決定撿球與走位效率，搖桿處理得好不好，駕駛員一摸就知道。",
      "WPILib 讀搖桿用 Joystick 或 XboxController 類別，getY() 讀前後軸、getX() 讀左右軸，範圍都是 -1.0 到 1.0。第一個坑：搖桿往前推，getY() 回傳的是負值（往後拉才是正），這是搖桿的座標慣例。所以前進量要取負號：forward = -joystick.getY()，推前進、拉後退才符合直覺。X 軸則是往右推為正、往左為負，符合直覺。",
      "Arcade Drive 是把「前進」和「轉向」兩個量混成左右輸出的方式。先定義 turn 正值代表右轉（和搖桿 getX() 往右推為正一致）：右轉時左輪要比右輪快，所以 left = forward + turn，right = forward - turn。只推前進時左右相同直行；只給轉向時左右相反原地轉；兩個同時給就邊走邊轉。WPILib 的 DifferentialDrive.arcadeDrive(xSpeed, zRotation) 做的就是這件事，其中 zRotation 正值代表逆時針（左轉），所以搖桿往右推（getX 為正）想右轉，要傳 -getX()。完整寫法是 arcadeDrive(-getY(), -getX())，兩個負號各有原因，不要死背、要理解。",
      "混控後左右輸出可能超出 -1 到 1：forward=1、turn=1 時 left=2。處理方式有兩種：直接 clamp（左邊截到 1，轉向比例被改變）或等比例縮放（左右同除以最大值，保留前進與轉向的比例）。DifferentialDrive 內部用的是縮放並限制最大輸出。自己寫混控時想清楚你要哪種行為。",
      "搖桿放開時不一定剛好回到 0，常常停在 0.03、-0.04 這類小值，機器人就會慢慢蠕動，駕駛員還以為底盤壞了。解法是死區（deadband）：絕對值小於門檻（常用 0.05 到 0.1）就當作 0。死區太小擋不住蠕動，太大則小幅度操作沒反應、駕駛員覺得遲鈍，要依搖桿狀況調整。WPILib 的 MathUtil.applyDeadband(value, deadband) 就是做這件事，而且它會把死區外的範圍重新縮放回 0 到 1，手感更平順。",
      "另一個手感工具是平方輸入（squared inputs）：輸出 = 輸入 × |輸入|，小推力時更細膩、大推力時仍能全速。arcadeDrive 兩參數版本預設就啟用平方。駕駛員在壕溝裡微調位置時需要細膩，衝刺撿球時需要全速，平方曲線同時滿足兩者。",
      "轉向靈敏度通常要比前進低：turn 乘上 0.6 到 0.8 的係數，避免輕碰搖桿就大轉向。這些係數沒有標準答案，要讓駕駛員實際開過再調——程式組的工作是把係數抽成常數，方便現場快速調整。",
      "任務說明：模擬會依序給你搖桿序列（joyY、joyX）和目前的 distance、headingError，你要寫混控邏輯輸出 leftPower、rightPower，帶機器人依序通過 3 個路徑點，限時 25 秒。記得處理三件事：Y 軸取負、死區、混控後限制範圍。漏掉任何一件，機器人不是方向反了、就是停不下來、就是轉過頭。",
    ],
    details: [
      {
        kind: "why",
        title: "為什麼搖桿往前推是負值？",
        body: "搖桿沿用早期飛行模擬的座標慣例：Y 軸向上（往前推）為負。所有 FRC 隊伍都踩過這個坑，解法就是讀進來先取負號，並在變數命名上寫清楚 forward，讓後面的人不用再猜符號。",
      },
      {
        kind: "mistake",
        title: "常見錯誤",
        items: [
          "忘記 Y 軸取負，推搖桿機器人往後退。",
          "轉向符號反了：想右轉卻左轉，通常是 arcadeDrive 的 zRotation 正負沒搞清楚。",
          "沒有死區，搖桿放開機器人還在蠕動。",
          "混控後沒有限制範圍，left 算出 1.6 直接交給馬達，行為不可預測。",
        ],
      },
      {
        kind: "tip",
        title: "小提醒：把輸入處理寫成固定管線",
        body: "讀值 → 取負修正方向 → 死區 → 平方曲線 → 乘靈敏度係數 → 混控 → 限制範圍。每次寫駕駛輸入都照這個順序，出了問題逐段檢查，很快就能定位是哪一段的符號或係數錯了。",
      },
    ],
    quiz: [
      {
        question: "駕駛員把搖桿往前推到底，getY() 大約回傳多少？",
        options: ["1.0", "0", "-1.0", "12.0"],
        answerIndex: 2,
        explanation: "搖桿 Y 軸往前推為負，所以前進量要寫 -getY()。",
      },
      {
        question: "forward = 0.8、turn = 0.3（turn 正值代表右轉），Arcade 混控的左右輸出是？",
        options: [
          "left = 1.1、right = 0.5，直接送出",
          "left = 1.1 需限制到 1.0 以內，right = 0.5",
          "left = 0.5、right = 1.1，需限制到 1.0 以內",
          "left 與 right 都等於 0.8",
        ],
        answerIndex: 1,
        explanation: "右轉時左輪較快：left = forward + turn = 1.1，超出範圍必須 clamp 或等比例縮放；right = forward - turn = 0.5。注意 WPILib arcadeDrive 的 zRotation 正值是左轉（逆時針），和這裡 turn 的定義相反，傳入時要取負號。",
      },
      {
        question: "死區（deadband）的主要目的是？",
        options: [
          "搖桿放開時的小讀值視為 0，避免機器人蠕動",
          "讓機器人開得更快",
          "保護馬達不過熱",
          "讓轉向更靈敏",
        ],
        answerIndex: 0,
        explanation: "搖桿回中不精確，死區把小於門檻的讀值歸零，放開搖桿機器人就真的停下來。",
      },
    ],
    taskIntro:
      "這一課要寫搖桿混控：在 periodic() 讀 XboxController（getLeftY 上推為負、getRightX 右推為正），處理死區後用 DifferentialDrive.arcadeDrive（zRotation 正值向左）通過 3 個路徑點。完成後駕駛員能用一支搖桿順暢地開這台機器人。",
  },
  {
    id: "sensors-1",
    stageId: "drivetrain",
    number: 8,
    title: "編碼器",
    summary: "把編碼器 ticks 換算成公尺，讓機器人知道自己走了多遠，精準開到定點。",
    content: [
      "前兩課的底盤會動、會轉，但它不知道自己在哪裡：模擬直接告訴你 distanceToTarget，真機器人沒這種好事。自動階段要從起始線開到射球位置、再退去撿球，全部要靠感測器量測。量「走了多遠」的感測器就是編碼器（encoder）。",
      "編碼器裝在馬達軸或傳動軸上，軸每轉一圈，它送出固定數量的脈衝（ticks）。程式數 ticks，就知道軸轉了幾圈；再乘上每圈對應的距離，就得到行走距離。本課模擬的規格：馬達編碼器 2048 ticks/轉（這是 Falcon 500 內建編碼器的規格，FRC 常用），齒輪比 8.45:1（馬達轉 8.45 圈，輪子轉 1 圈），輪徑 0.1524 公尺（6 英吋輪）。",
      "換算一步一步來：ticks ÷ 2048 = 馬達轉了幾圈；馬達圈數 ÷ 8.45 = 輪子轉了幾圈；輪子圈數 × 輪子周長（π × 0.1524 ≈ 0.4788 公尺）= 行走距離。合併成一個常數：每 tick 的距離 = π × 0.1524 ÷ (2048 × 8.45) ≈ 0.0000277 公尺。開 2.5 公尺大約是 90,363 ticks——數字很大很正常，ticks 本來就是細粒度單位。",
      "WPILib 的 Encoder 類別（外接編碼器）用 setDistancePerPulse() 設定每 tick 距離，之後 getDistance() 直接回傳公尺、getRate() 回傳速度；CAN 馬達的內建編碼器則透過廠商函式庫讀位置（通常以馬達圈數為單位），再自己乘換算常數。不管哪種，觀念相同：原始讀值先換算成有物理意義的單位，控制邏輯只碰公尺和公尺/秒，不碰 ticks。",
      "換算常數必須抽成 final 常數並寫清來源：TICKS_PER_REV = 2048、GEAR_RATIO = 8.45、WHEEL_DIAMETER_M = 0.1524。機械組換了齒輪或輪子，程式組只改常數。常數寫錯的症狀很有辨識度：機器人每次都走兩倍遠或一半就停——先查換算，不要先調控制參數。",
      "編碼器量的是輪子轉動，不是機器人真的移動：輪子打滑時 ticks 照樣累積，距離就高估了；被別台機器人撞歪，編碼器也不知道。所以編碼器距離適合短程直行（自動階段的幾公尺），長程定位要再融合陀螺儀與視覺。知道感測器的盲點，比會讀它的數字更重要。",
      "歸零時機也要想清楚：reset() 把目前位置設為 0。自動階段開始前歸零，之後的距離都是相對起點；每個動作（開到定點、退回來）開始前也可以重新歸零，讓誤差不累積。但歸零後就失去了全域位置概念，選哪種策略取決於你的自動流程設計。",
      "任務說明：模擬給你 encoderTicks（累積脈衝）和 targetMeters（目標距離 2.5 公尺），你要輸出 power 讓機器人開到目標 ±0.05 公尺內，限時 12 秒。步驟：先把 ticks 換算成公尺，算誤差（目標 − 目前），再依誤差給出力——誤差大給大出力、接近時減小，最後停穩。這正是課 6 減速曲線的正式版，只是距離要自己從 ticks 算出來。換算錯，停的位置就全錯。",
    ],
    details: [
      {
        kind: "concept",
        title: "換算公式整理",
        items: [
          "馬達圈數 = encoderTicks ÷ 2048",
          "輪子圈數 = 馬達圈數 ÷ 8.45",
          "距離（公尺）= 輪子圈數 × π × 0.1524",
          "合併：距離 = encoderTicks × π × 0.1524 ÷ (2048 × 8.45)，每 tick 約 0.0000277 公尺",
        ],
      },
      {
        kind: "mistake",
        title: "常見錯誤",
        items: [
          "忘記除齒輪比，算出的距離放大 8.45 倍，機器人走一點點就以為到了。",
          "用輪徑代替周長（少乘 π），距離差 3.14 倍。",
          "整數除法：ticks / 2048 若兩邊都是 int，小數被截掉，距離一跳一跳；要寫 ticks / 2048.0。",
          "符號方向沒確認：往前開 ticks 卻變負，誤差越算越大、出力反向暴衝；上電先手推機器人看讀值方向。",
        ],
      },
      {
        kind: "tip",
        title: "小提醒：先驗證換算再寫控制",
        body: "寫控制邏輯前，先把換算結果印出來（或送上 SmartDashboard），手推機器人走已知距離（例如一塊地磚），確認讀值正確。換算對了，後面的控制才有意義。",
      },
    ],
    quiz: [
      {
        question: "編碼器讀到 2048 ticks，代表什麼？",
        options: [
          "輪子轉了一圈",
          "機器人走了 2048 公尺",
          "電池電壓 2048 伏特",
          "馬達軸轉了一圈，輪子只轉了 1/8.45 圈",
        ],
        answerIndex: 3,
        explanation: "2048 ticks 是馬達一圈；經過 8.45:1 齒輪比，輪子只轉約 0.118 圈。",
      },
      {
        question: "輪徑 0.1524 公尺，輪子轉一圈機器人走多遠？",
        options: ["0.1524 公尺", "1 公尺", "約 0.4788 公尺（π × 輪徑）", "約 0.0762 公尺"],
        answerIndex: 2,
        explanation: "一圈距離是周長 π × 0.1524 ≈ 0.4788 公尺。",
      },
      {
        question: "機器人每次都只走目標距離的約八分之一就停，最可能的原因是？",
        options: [
          "電池沒電",
          "換算時忘記除齒輪比 8.45，距離被高估",
          "死區太大",
          "搖桿沒接好",
        ],
        answerIndex: 1,
        explanation: "忘記除 8.45 會讓算出的距離放大 8.45 倍，程式以為到了、實際只走了八分之一。",
      },
    ],
    taskIntro:
      "這一課要寫編碼器換算加距離控制：在 periodic() 把 encoder.get() 的 ticks 換成公尺，開 2.5 公尺停在 ±0.05 公尺內。完成後機器人第一次知道自己走了多遠，自動階段的定點移動有了依據。",
  },
  {
    id: "sensors-3",
    stageId: "drivetrain",
    number: 9,
    title: "陀螺儀",
    summary: "用陀螺儀量朝向角度，處理角度正規化，讓機器人精準轉到目標方向並穩住。",
    content: [
      "編碼器量距離，陀螺儀（gyro）量朝向。Infinite Recharge 要對準 Power Port 射球、要在壕溝裡直行不撞牆、自動階段轉向撿第二批球，全部需要知道「我現在朝哪個方向」。左右輪速的微小偏差會讓機器人慢慢偏航，陀螺儀就是抓這個偏差的感測器。",
      "陀螺儀量的是角度變化：開機（或 reset()）時把當下朝向定為 0 度，之後左轉角度增加、右轉減少（方向慣例依感測器而定：WPILib 的 Gyro 介面 getAngle() 與 navX 的 getYaw() 都是順時針為正，而 WPILib 的座標系與 Rotation2d 是逆時針為正，所以讀進來常要取負號轉換——接新感測器第一件事就是手轉機器人確認符號。本課模擬介面已定義為逆時針為正，上實機時要再對照你的感測器）。比賽開始前把機器人擺正再歸零，否則全場的角度基準都是歪的。",
      "角度有兩種表示法：連續角度可以累積到 720 度、-450 度；正規化角度則限制在 -180 到 180 度之間。navX 的 getYaw() 給 -180 到 180 的正規化角度，WPILib Gyro 的 getAngle() 給連續累積角度。兩種都能用，但混用會出事：目標 170 度、目前 -170 度，實際只差 20 度（跨過 180 度邊界），直接相減卻得到 340 度，機器人會轉一大圈。",
      "解法是角度正規化：把誤差折回 -180 到 180 之間。寫法一是 while 迴圈：誤差大於 180 就減 360，小於 -180 就加 360。寫法二是用 Math.IEEEremainder(error, 360)，一行搞定。WPILib 的 PIDController 也有 enableContinuousInput(-180, 180) 幫你處理這件事。觀念只有一個：轉向永遠走最短的那條路。",
      "轉向控制和距離控制同構：誤差 = 正規化後的（目標角度 − 目前角度），輸出 turn 與誤差成比例，誤差大轉快、接近時轉慢。比例太小轉不到位（摩擦力吃掉小出力，停在差幾度的地方），太大衝過頭來回搖擺。這和課 6 的減速問題一模一樣，只是換成角度。",
      "「轉到」和「穩住」是兩件事。驗收要求轉到 90 度 ±2 度並穩定 0.5 秒，代表衝過去又晃回來不算過。實作上要判斷 |誤差| < 2 度且角速度夠小，才算到位；控制上接近目標時出力要夠溫柔，避免過衝後還要修回來。真機器人對準射球時也是同樣邏輯：對準了才准射，課 16 用 Limelight 瞄準時會再用一次。",
      "陀螺儀會漂移：靜止不動，讀值也會慢慢爬，一場比賽累積幾度很常見。對策是關鍵時刻用已知參照重新校正（例如視覺看到目標時修正朝向），以及開機校正期間保持機器人靜止——多數陀螺儀在建立物件時自動校正數秒，這段時間碰機器人，基準就歪了。",
      "任務說明：模擬給你 gyroDeg（目前朝向）和 targetDeg（目標朝向），你要輸出 turn 讓機器人轉到目標 ±2 度並穩定 0.5 秒，限時 10 秒。注意起始與目標可能跨越 ±180 度邊界（例如從 -170 度轉到 170 度，正確答案是轉 -20 度而不是 +340 度），先做正規化再算出力。",
    ],
    details: [
      {
        kind: "concept",
        title: "角度正規化寫法",
        body: "double error = targetDeg - gyroDeg; while (error > 180) error -= 360; while (error < -180) error += 360; 之後 error 落在 -180 到 180，符號代表該往哪邊轉、絕對值代表要轉多少。也可以用 Math.IEEEremainder(targetDeg - gyroDeg, 360)。",
      },
      {
        kind: "mistake",
        title: "常見錯誤",
        items: [
          "沒做正規化，跨邊界時機器人轉 340 度而不是 20 度，浪費時間還可能撞牆。",
          "符號方向搞反：誤差為正卻給反向 turn，越轉越遠；先確認感測器與底盤的正方向定義。",
          "出力不隨誤差減小，全速轉到目標必然過衝搖擺，穩不住 0.5 秒。",
          "開機校正時移動機器人，角度基準從一開始就歪掉。",
        ],
      },
      {
        kind: "why",
        title: "為什麼直行也要陀螺儀？",
        body: "課 6 說過左右馬達有偏差，直行會慢慢偏。把陀螺儀誤差乘上小係數加到左右輸出上修正（左邊多一點、右邊少一點），就能走直線。自動階段開長距離時，這個修正決定你停在射球點還是撞上壕溝牆。",
      },
    ],
    quiz: [
      {
        question: "目前朝向 -170 度、目標 170 度，正規化後的誤差是？",
        options: ["-20 度", "340 度", "20 度", "0 度"],
        answerIndex: 0,
        explanation: "170 - (-170) = 340，超過 180 要減 360，得到 -20 度：往負方向轉 20 度就到，不用繞一大圈。",
      },
      {
        question: "陀螺儀 reset() 的作用是？",
        options: [
          "重新校正感測器硬體",
          "把角度讀值清成隨機值",
          "把目前朝向重新定為 0 度",
          "關閉陀螺儀",
        ],
        answerIndex: 2,
        explanation: "reset() 把當下朝向設為新的 0 度基準；硬體校正是在建立物件時自動進行的。",
      },
      {
        question: "轉向時接近目標要減小出力，主要是為了？",
        options: [
          "省電",
          "讓編碼器讀值正確",
          "避免搖桿蠕動",
          "避免過衝搖擺，讓機器人穩在容忍範圍內",
        ],
        answerIndex: 3,
        explanation: "慣性會讓全速轉向衝過目標；出力隨誤差減小，才能平順停在 ±2 度內並穩定。",
      },
    ],
    taskIntro:
      "這一課要寫陀螺儀轉向控制：本課模擬的 gyro.getAngle() 定義為逆時針為正（起始 170 度、目標 -170 度，要走最短的 20 度），正規化角度誤差、比例給 arcadeDrive 的 zRotation（正值左轉），轉到目標 ±2 度並穩住。注意真 WPILib Gyro 與 navX 原始讀值是順時針為正，上實機要取負號或改用 getRotation2d()。完成後機器人知道自己朝哪裡，底盤的距離與方向量測就齊全了。",
  },
  {
    id: "sensors-2",
    stageId: "drivetrain",
    number: 10,
    title: "PID 入門",
    summary: "把比例、積分、微分三項組起來，精準停在定點且不過衝——之後飛輪與瞄準都靠它。",
    content: [
      "回顧這一階段：課 6 用「出力與距離成比例」停車，課 9 用同樣方法轉向。這種只看誤差大小的控制叫比例控制（P control），簡單好用，但有兩個天生毛病：增益小停不到位（最後一點誤差推不動摩擦力）、增益大衝過頭搖擺。PID 就是在比例項之外再加兩項，各補一塊短板——它是 FRC 最重要的控制工具，飛輪轉速、瞄準轉向、自動定位全靠它。",
      "先把迴路講清楚：每一圈（20ms）量測現況、算誤差（目標 − 目前）、依誤差決定出力、執行，然後再量一次。這叫閉迴路（closed loop）控制：邊做邊看、自己修正。相對地，寫死「0.5 出力跑 2 秒」不看結果叫開迴路，電池電量或地板摩擦一變結果就跑掉。比賽的自動模式用開迴路等於賭運氣。",
      "比例項（P）：出力 = kP × 誤差。誤差 4 公尺、kP = 0.3，出力 1.2 被限制到 1.0 全速；誤差剩 0.2 公尺，出力自動降到 0.06，溫柔接近。kP 是第一個要調的參數：調到反應快、但開始有一點過衝搖擺為止。",
      "微分項（D）：看誤差縮小的速度，預判快要衝過頭就先減力，像開車接近停車位時提前鬆油門。出力加上 kD ×（誤差變化率的負值）——手刻時常用 -kD × 速度（對量測值微分）而不是對誤差微分，避免目標突然改變時微分項暴衝。D 項的弱點是怕雜訊：感測器讀值跳動會被微分放大，所以 kD 通常調得保守。",
      "積分項（I）：把過去每一圈的誤差累積起來，出力加上 kI × 誤差累積。它的工作是消除穩態誤差——P 項出力太小推不動的那最後一點距離，累積久了就推得動。但積分會飽和：機器人被卡住時誤差一直累積，障礙一排除累積出力一次爆發造成大過衝。WPILib 官方建議能不用 I 就不用：飛輪這類系統用前饋（feedforward，課 14）補摩擦更穩定，I 留作最後手段並限制累積範圍。",
      "WPILib 2026 的 PIDController 用法：new PIDController(kP, kI, kD) 建立，每圈呼叫 calculate(目前值, 目標值) 拿出力，再 clamp 後交給馬達；setTolerance() 設定容忍範圍，atSetpoint() 判斷是否到位；轉向控制用 enableContinuousInput(-180, 180) 處理角度跨邊界。模擬任務裡你要在 periodic() 自己寫出三項的計算（讀 encoder.getDistance() / getRate() 與 SmartDashboard 的 TargetDistance），寫過一次手刻版，之後用 PIDController 才知道它在幫你做什麼。",
      "調參順序有口訣：先只調 P（I、D 歸零），調到快但微晃；再加一點 D 壓住搖擺；最後若還有殘差，加一點 I 或改用前饋。一次只動一個參數，改完就測試並記錄——同時改兩個，你永遠不知道是哪個起作用。把參數抽成常數放 SmartDashboard 上即時調整，是比賽現場調 PID 的標準做法。",
      "任務說明：模擬給你 position、target（4 公尺）、velocity，你要輸出 power 讓機器人停在目標 ±0.03 公尺內、穩定 0.5 秒，且過衝小於 0.3 公尺，限時 12 秒。±0.03 公尺比課 6 的 ±0.15 嚴格五倍，只靠 P 不是停不到就是晃不停——這正是需要 D 項煞車、必要時 I 項收尾的場合。velocity 已經給你了，D 項可以直接用它（注意符號：往目標衝太快時要減力）。",
    ],
    details: [
      {
        kind: "concept",
        title: "三項各管什麼",
        items: [
          "P（比例）：看現在差多少，決定出力大小——主引擎。",
          "I（積分）：看過去累積差多少，消除停不到位的殘差——收尾，但小心飽和。",
          "D（微分）：看誤差縮小多快，提前煞車壓過衝——緩衝，但怕雜訊。",
        ],
      },
      {
        kind: "mistake",
        title: "常見錯誤",
        items: [
          "誤差方向算反（目前 − 目標），控制器越修正越遠，直接暴衝。",
          "一次改 kP、kI、kD 三個參數，調好了也不知道為什麼好，下次換機構又從零開始。",
          "出力沒 clamp，誤差大時算出 3.0 交給馬達，行為不可預測。",
          "積分無上限累積，被卡住後一放開就大幅過衝；要限制累積或到位時 reset。",
        ],
      },
      {
        kind: "steps",
        title: "調 PID 的標準順序",
        items: [
          "kI、kD 歸零，只調 kP：由小加大，到反應快但開始過衝搖擺。",
          "加入 kD：由小加大，壓住搖擺但不要讓輸出抖動。",
          "檢查穩態誤差：若停在容忍範圍外，加一點 kI 或前饋收尾。",
          "每次只改一個參數，記錄數值與結果，參數抽成常數方便現場微調。",
        ],
      },
    ],
    quiz: [
      {
        question: "只用 P 控制停車，kP 調太小會發生什麼事？",
        options: [
          "衝過頭來回搖擺",
          "接近目標時出力太小推不動摩擦力，停在離目標還有一段距離處",
          "馬達燒掉",
          "編碼器讀值歸零",
        ],
        answerIndex: 1,
        explanation: "誤差越小出力越小，小到推不動摩擦力就停住，形成穩態誤差；加大 kP 或加 I 項/前饋可改善。",
      },
      {
        question: "D 項的主要作用是？",
        options: [
          "消除穩態誤差",
          "讓機器人開得更快",
          "校正陀螺儀漂移",
          "依誤差縮小的速度提前減力，壓住過衝",
        ],
        answerIndex: 3,
        explanation: "D 項看變化率：衝向目標太快就先煞車，減少過衝與搖擺。",
      },
      {
        question: "積分飽和（integral windup）是指？",
        options: [
          "機器人被卡住時誤差持續累積，障礙排除後累積出力爆發造成大過衝",
          "積分項讓電池沒電",
          "kI 太大導致編譯錯誤",
          "感測器雜訊被放大",
        ],
        answerIndex: 0,
        explanation: "卡住期間積分一直長大，放開瞬間出力過大；要限制累積範圍或適時 reset。",
      },
    ],
    taskIntro:
      "這一課要手寫完整的 PID 位置控制（也可用 WPILib PIDController）：在 periodic() 讀 encoder 距離/速度，開 4 公尺停在 ±0.03 公尺內、過衝小於 0.3 公尺，斜坡穩態誤差靠 I 項消除。完成後底盤具備精準定位能力——階段二到此完成，下一階段開始組裝進球與輸送。",
  },
  {
    id: "ir-3",
    stageId: "intake",
    number: 11,
    title: "進球機構：把地上的球吸進來",
    summary: "開向地上的球、用 Intake 滾輪吸入 1 顆：滾輪方向、接近時機與吸到就停，本課驗收吸到 1 顆球。",
    content: [
      "階段二你組好了底盤，機器人已經會開、會轉、會用 PID 停在定點。從這一課開始，我們在底盤上加第一個比賽機構：進球機構（Intake）。2020 Infinite Recharge 的動力電池是七吋黃色泡棉球，散落在場地上；射手再強，也要先有人把球撿起來，Intake 就是負責撿球的那隻手。",
      "Intake 的核心通常是一根橫置的滾輪，上面裝有摩擦輪或橡膠管。滾輪往內捲的方向轉動時，會把碰到的球往機器人肚子裡帶；方向轉反了，球只會被推開、彈走。所以寫 Intake 程式第一件事不是調速度，而是確認正負號：給正的輸出時，滾輪到底是往內捲還是往外吐，必須在實機（或模擬）上先驗證一次。",
      "在 WPILib 2026 的 Command-Based 架構裡，Intake 應該包成一個 Subsystem：它持有馬達控制器，對外只提供 setPower(double power) 和 stop() 這類小方法。子系統只管自己的硬體，不判斷搖桿、不決定比賽流程；什麼時候該吸球，是之後 Command 和狀態機的工作。這樣分工，之後課 12 的輸送帶、課 14 的飛輪都能用同樣的模式一塊一塊組上去。",
      "吸球不是滾輪一直轉就好。機器人還離球很遠時就全速開著滾輪，只會耗電、磨損，還可能把球撞飛；正確節奏是邊開向球、邊在接近時開啟 Intake，讓滾輪在接觸球的瞬間已經轉起來，球一碰到就被捲進去。這也是本課模擬任務的核心：你同時控制 drivePower（開向球）和 intakePower（吸球），兩者要配合時機。",
      "接近球時也要收油門。機器人全速衝向球，球可能被車體撞開或從滾輪上方彈走；距離越近開得越慢，像停車一樣用距離決定速度，成功率反而更高。你在課 6、課 10 學的「誤差越大輸出越大、越接近越收」在這裡完全適用，只是目標從一個定點換成一顆球。",
      "吸到球之後要立刻改變行為：Intake 停下來（或維持低速壓住球），drivePower 歸零，不要繼續往前推。判斷「吸到」不能靠猜時間，要靠感測器——實機常用光電感測器或馬達電流變化，模擬裡則直接給你 hasBall 這個訊號。程式每個週期（20 毫秒）讀一次感測器、決定輸出，這就是回授控制的基本節奏。",
      "還要注意規則上限：Infinite Recharge 同時最多控制 5 顆球。現在只吸 1 顆還不用擔心，但請先記住這個數字——課 12 把球存進輸送帶時，「滿 5 顆就停 Intake」會變成硬性要求，吸太多不只是犯規，第六顆球還可能卡在入口讓整個機構動不了。",
      "這一課完成後，你的機器人就從「一台會開的底盤」變成「會撿球的機器人」。下一課我們把球往肚子裡送：輸送帶（Indexer）負責把吸進來的球一顆顆排好、數清楚，為射手做好準備。",
    ],
    details: [
      {
        kind: "concept",
        title: "Intake 子系統只管自己的馬達",
        body: "子系統對外提供 setPower() / stop()，不讀搖桿、不判斷球在哪。何時吸、何時停由 Command 或狀態機決定，機構方法與流程邏輯分開，之後每個新機構都照這個模式組裝。",
      },
      {
        kind: "steps",
        title: "吸一顆球的節奏",
        items: [
          "讀感測器：球還有多遠（ballDistance）、是否已吸到（hasBall）。",
          "距離遠：drivePower 較大開向球，Intake 可以先開著預轉。",
          "距離近：drivePower 隨距離收小，避免把球撞飛。",
          "hasBall 變成 1：Intake 與底盤都停下，不要繼續往前推。",
        ],
      },
      {
        kind: "mistake",
        title: "常見錯誤：滾輪方向反了還一直加速",
        body: "球越吸越遠通常不是力量不夠，而是正負號反了。先低速確認滾輪往內捲，再談速度；符號錯誤時把輸出調大只會把球推得更遠。",
      },
    ],
    quiz: [
      {
        question: "Intake 滾輪給正輸出時球卻被推開，最應該先檢查什麼？",
        options: ["電池電壓夠不夠", "底盤速度是不是太慢", "滾輪轉動方向（輸出正負號）是否往內捲", "球是不是太舊"],
        answerIndex: 2,
        explanation: "方向反了，輸出越大球被推得越遠。先低速驗證正負號對應的滾輪方向，再調整速度大小。",
      },
      {
        question: "為什麼接近球時要把 drivePower 收小？",
        options: ["省電比較重要", "全速衝過去容易把球撞開或彈走，慢下來吸入成功率更高", "馬達低速比較有力", "規則規定接近球要減速"],
        answerIndex: 1,
        explanation: "和停車一樣用距離決定速度：遠快近慢，球才會穩定被滾輪捲入，而不是被車體撞飛。",
      },
      {
        question: "判斷「已經吸到球」應該靠什麼？",
        options: ["感測器訊號（例如光電感測器或 hasBall）", "估計吸了幾秒", "駕駛的感覺", "滾輪轉速"],
        answerIndex: 0,
        explanation: "靠時間猜很容易錯：球卡住時時間到了球卻沒進來。感測器直接回報球的狀態，程式才能正確停下或進行下一步。",
      },
    ],
    taskIntro:
      "模擬驗收：在 RobotProgram.periodic() 讀 SmartDashboard 的 BallDistance 與 hasBallSensor（DigitalInput），用 arcadeDrive 開向球並開啟 intakeMotor。接近時收油門、intake 開啟且夠接近才吸得進去，在 15 秒內成功吸到 1 顆球即通過。衝太快或 intake 沒開都只會把球推走。",
  },
  {
    id: "command-1",
    stageId: "intake",
    number: 12,
    title: "輸送帶與計數：把球排好、數清楚",
    summary: "控制 Intake 與輸送帶把陸續進來的球存進倉庫，存滿 5 顆自動停下 Intake 且不溢出（Subsystem/Command 分工與邊緣計數在本課概念中說明）。",
    content: [
      "球吸進來之後不能堆在入口，要送進機器人肚子裡排好，這是輸送帶（Indexer）的工作。Indexer 通常是一條皮帶或一排滾輪，把球一顆顆往射手方向推；它同時也是球的倉庫，Infinite Recharge 最多同時控制 5 顆球，所以 Indexer 的程式要能回答一個問題：現在肚子裡到底有幾顆？",
      "延續課 11 的組裝模式，Indexer 包成自己的 Subsystem，提供 setPower() / stop()；而「把一顆球推進去」這種有開始、有結束的動作，寫成 Command。WPILib 2026 的 Command 有四個生命週期方法：initialize() 開始時跑一次、execute() 每 20 毫秒跑一次、isFinished() 回報是否完成、end(boolean interrupted) 結束或被中斷時收尾停馬達。",
      "每個 Command 都要在建構子裡用 addRequirements() 宣告它需要哪些子系統。排程器（CommandScheduler）靠這個宣告保證同一子系統同一時間只被一個 Command 使用；不宣告的話，兩個 Command 可能同時寫同一顆馬達，機器人行為就變得無法預測。輸送帶指令宣告需要 Indexer，進球指令宣告需要 Intake，兩者才能安全地同時進行。",
      "計數是這一課的靈魂。做法是在輸送帶入口裝感測器（模擬裡的 sensorA），球通過時訊號從 0 變 1。關鍵在於數「邊緣」而不是數「狀態」：感測器被球擋住的每一圈都加一，一顆球會被數成幾十顆；只有在訊號由 0 跳到 1 的那一圈才加一，才是一顆球數一次。記住上一圈的感測器值、和這一圈比較，就是邊緣偵測。",
      "同樣地，球射出去時要減一（課 15 會用到），讓計數永遠和肚子裡的實際球數一致。計數錯了，後果很實際：少數了會以為還沒滿、繼續吸第六顆而犯規或卡球；多數了會以為滿了、明明還有空位卻停下 Intake，白白浪費得分機會。",
      "滿球保護是硬規則：ballsStored 達到 5 時，Intake 必須停下，Indexer 也不要再往前擠。把這個判斷寫在控制邏輯的最前面——先看滿了沒，滿了就停，沒滿才談吸球與推進。順序寫反，先開 Intake 再檢查球數，就可能在滿球時又把一顆球捲進入口。",
      "Indexer 推進的時機也要配合：有球進來（incoming）或感測器看到球時才轉，把球送進倉庫後就停，不要整場比賽一直轉。輸送帶一直轉會讓球互相擠壓、摩擦發熱，還可能把最前面的球提前擠進飛輪——飛輪還沒就緒時送球，是課 15 要嚴格禁止的事。",
      "完成這一課，你的機器人能吸球、存球、數球，而且知道什麼時候該停。下一課把 Intake 與 Indexer 兩個子系統用狀態機協調起來，連續進 5 顆不卡球、不重複計數。",
    ],
    details: [
      {
        kind: "concept",
        title: "邊緣偵測：一顆球只數一次",
        body: "保存上一圈 sensorA 的值，只有這一圈是 1、上一圈是 0（上升邊緣）時球數才加一。若每圈看到 1 就加一，一顆球停在感測器前 1 秒就會被數成 50 顆。",
      },
      {
        kind: "table",
        title: "Subsystem 與 Command 的分工",
        headers: ["角色", "負責什麼", "例子"],
        rows: [
          ["Subsystem", "持有硬體，提供小方法", "Indexer.setPower()、Intake.stop()"],
          ["Command", "描述一個動作的開始、進行、完成、收尾", "把一顆球推進倉庫"],
          ["CommandScheduler", "每 20 毫秒協調所有 Command 與子系統需求", "新指令搶子系統時先取消舊指令"],
        ],
      },
      {
        kind: "mistake",
        title: "常見錯誤：滿 5 顆還繼續開 Intake",
        body: "同時控制超過 5 顆球會犯規，第六顆還可能卡在入口。控制邏輯先檢查 ballsStored >= 5 就停 Intake，再處理其他動作。",
      },
    ],
    quiz: [
      {
        question: "感測器被一顆球擋住持續 1 秒，正確的計數方式是？",
        options: ["每圈（20 毫秒）加一，共加 50", "每圈都加一，但最後除以 50 換算", "用擋住時間除以球的直徑估算", "只在訊號由 0 跳到 1 的那一圈加一"],
        answerIndex: 3,
        explanation: "數邊緣不數狀態：上升邊緣代表一顆新球通過，只加一次，球停多久都不會重複計數。",
      },
      {
        question: "addRequirements() 的作用是什麼？",
        options: ["讓 Command 跑得比較快", "自動產生子系統程式碼", "宣告 Command 需要哪些子系統，讓排程器避免兩個 Command 搶同一組硬體", "設定 Command 的執行時間"],
        answerIndex: 2,
        explanation: "排程器靠需求宣告管理硬體所有權：新 Command 需要某子系統時，先取消正在使用它的舊 Command。",
      },
      {
        question: "ballsStored 已經是 5，又有一顆球在入口，應該怎麼做？",
        options: ["加速 Intake 把它擠進去", "停下 Intake，不要再吸入，等射掉幾顆再恢復", "反轉 Indexer 把球推出去", "不理它，規則只算射出去的球"],
        answerIndex: 1,
        explanation: "最多同時控制 5 顆球，滿球時停 Intake 既避免犯規，也避免第六顆卡在入口讓機構動不了。",
      },
    ],
    taskIntro:
      "模擬驗收：在 IntakeSubsystem.periodic() 讀 sensorA / incomingSensor（DigitalInput）與 SmartDashboard 的 BallsStored，控制 intakeMotor 與 indexerMotor 把球推進儲存槽。存滿 5 顆必須自動停下 intake 且不能溢出，在 30 秒內存滿 5 顆並停穩 4 秒即通過。記得滿球先停。",
  },
  {
    id: "command-2",
    stageId: "intake",
    number: 13,
    title: "機構協調：狀態機讓進球不卡、不重數",
    summary: "用狀態機協調 Intake 與 Indexer，並認識 Sequential / Parallel 指令群組，連續進 5 顆球不卡住。",
    content: [
      "現在機器人有 Intake 和 Indexer 兩個子系統，但兩個機構各轉各的會出事：Intake 把球捲進來、Indexer 卻沒動，球就堵在入口；Indexer 一直轉、Intake 還沒吸到球，輸送帶空轉擠壓已存的球。這一課要加一個協調者，讓兩個機構像接力賽一樣配合——工具是狀態機（State Machine）。",
      "狀態機的想法很單純：系統在任何時刻只處於一個狀態，每個狀態規定哪些馬達可以轉、哪些必須停，以及什麼條件成立時換到下一個狀態。例如「待命」兩者都停、「取球」開 Intake、「推進」開 Indexer 把球送進倉庫、「滿球」兩者都停等射球。狀態寫清楚，不可能的組合（例如滿球還吸球）就自然不會發生。",
      "為什麼不用一堆 if 判斷就好？因為機構越多、條件越多，if 會互相打架，你很難回答「現在到底誰在控制 Indexer」。狀態機把答案寫死在狀態裡：看現在是哪個狀態，就知道每個馬達該做什麼。除錯時印出目前狀態，往往一眼就看出卡在哪一步。",
      "卡球是協調失敗最常見的樣子：球停在 Intake 入口，Indexer 沒把球往裡帶，後面的球又擠上來，整條球路堵死。模擬裡的判定很具體——球在 Intake 停留超過 2 秒且 Indexer 沒有動作，就算卡球。解法是協調節奏：感測器看到球到入口（hasBallAtIntake 或 sensorA 觸發），Indexer 就要及時轉動把球接走，不要等球堵住才反應。",
      "實機上卡球還要能自救：偵測到「馬達在轉但感測器長時間沒有球通過」，先停下、短暫反轉約半秒把球退出來、再正轉確認球路暢通。反轉太久會把球直接吐出機器人外，所以時間要短。這套「停—退—再進」的處理，寫成狀態機裡的一個「排卡」狀態最清楚。",
      "WPILib 2026 還提供指令群組來組流程：SequentialCommandGroup 讓指令一個接一個執行（先吸球、再推進），ParallelCommandGroup 讓操作不同子系統的指令同時執行（邊開車邊吸球）。要注意平行群組裡的指令不能搶同一個子系統，建構時檢查到需求衝突會直接拋出例外——這正是課 12 需求宣告的延伸保護。",
      "選群組看動作關係：有先後順序用 Sequential，本來就該同時做用 Parallel。另外還有以主指令為準的截止群組、誰先結束就結束的競速群組，常用來幫動作加上時間上限，避免某一步卡住拖垮整個流程。每個小指令的 isFinished() 都要寫得明確，群組才知道何時往下走。",
      "這一課把進球與輸送整合成一條可靠的球路：連續來 5 顆球，不卡、不重複計數、滿了自動停。階段三到此完成，機器人肚子裡能穩定存滿 5 顆球；下一階段我們組射手，把這些球一顆顆射進目標。",
    ],
    details: [
      {
        kind: "table",
        title: "進球協調的四個狀態",
        headers: ["狀態", "Intake", "Indexer", "換狀態條件"],
        rows: [
          ["待命", "停", "停", "開始取球"],
          ["取球", "開", "停或慢轉", "球到入口感測器"],
          ["推進", "開或停", "開，把球送進倉庫", "球通過感測器、計數加一"],
          ["滿球", "停", "停", "射掉球、球數小於 5"],
        ],
      },
      {
        kind: "concept",
        title: "Sequential 與 Parallel 怎麼選",
        body: "有先後順序（吸到球才推進）用 SequentialCommandGroup；本來就同時（邊開邊吸）用 ParallelCommandGroup，但平行指令必須操作不同子系統，否則建構群組時就會因需求衝突拋出例外。",
      },
      {
        kind: "mistake",
        title: "常見錯誤：球到入口 Indexer 卻不動",
        body: "球在 Intake 停太久就是卡球的前兆。感測器看到球就讓 Indexer 及時接走；若已卡住，先停、短暫反轉退出、再正轉，不要硬推。",
      },
    ],
    quiz: [
      {
        question: "狀態機最大的好處是什麼？",
        options: ["同一時刻只有一個狀態，不可能的馬達組合自然不會發生，也容易除錯", "程式行數變少", "馬達轉速比較快", "不需要感測器"],
        answerIndex: 0,
        explanation: "每個狀態規定各馬達的行為與轉換條件，看目前狀態就知道系統在做什麼，滿球還吸球這類組合直接被排除。",
      },
      {
        question: "想讓機器人「邊開車邊吸球」，該用哪種群組？",
        options: ["SequentialCommandGroup", "不用群組，把程式全寫進底盤", "ParallelCommandGroup", "競速群組"],
        answerIndex: 2,
        explanation: "開車與吸球本來就該同時、且操作不同子系統（底盤與 Intake），適合 ParallelCommandGroup。",
      },
      {
        question: "球卡在輸送帶裡，第一步應該做什麼？",
        options: ["把 Indexer 功率開到最大硬推", "繼續吸下一顆球把卡住的球頂進去", "重開機器人電源", "先停下，再短暫反轉把球退出來"],
        answerIndex: 3,
        explanation: "硬推只會卡得更緊。先停、短暫反轉約半秒退出、再正轉確認暢通，是標準的排卡流程。",
      },
    ],
    taskIntro:
      "模擬驗收：在 IntakeSubsystem.periodic() 讀 hasBallAtIntakeSensor、sensorA 與 BallsStored，協調 intake 與 indexer 連續進 5 顆球。球到定位時 indexer 要及時把球接走（球在 intake 停超過 2 秒且 indexer 未動判定卡球），滿 5 顆停 intake，在 40 秒內存滿即通過。",
  },
  {
    id: "ir-1",
    stageId: "shooter",
    number: 14,
    title: "飛輪 PID 與前饋：把轉速穩穩守住",
    summary: "射手飛輪的轉速控制：前饋給出大致電壓、PID 修掉誤差，守住 3500 RPM 就緒窗口。",
    content: [
      "階段四開始組射手。Infinite Recharge 要把動力電池射進高處的目標：底層、外側、內側三層，內側最難也最高分。射手的核心是一顆高速旋轉的飛輪——飛輪轉多快，球離開時就多快；轉速不夠球會掉在目標前，轉速太高又會飛過頭，所以射手的功課不是「轉越快越好」，而是「穩穩守住目標轉速」。",
      "飛輪不是一通電就到目標轉速。從靜止加速到 3500 RPM 需要時間，馬達出力、電池電壓、摩擦都會影響過程；每射出一顆球，飛輪還會被球拖慢一點。程式必須主動把轉速拉上去並守住它，這正是課 10 PID 的用武之地，只是控制對象從位置換成轉速。",
      "守轉速的第一招是前饋（Feedforward）：先用物理關係估算「維持這個轉速大概需要多少電壓」，直接給出去。以 NEO 馬達直驅為例，空載轉速約 5676 RPM、約每伏特 473 轉，所以目標 3500 RPM 大約需要 3500 ÷ 473 ≈ 7.4 伏特。前饋給的是很好的起點，飛輪一開始就接近目標，不必等誤差累積才反應。",
      "但前饋只是估算：電池電壓會掉、摩擦和實際負載跟模型不完全一樣，只靠前饋轉速會停在目標附近但差一截。第二招 PID 負責修掉這截誤差：量實際轉速、算誤差、調整電壓，誤差大就多給、誤差小就收。WPILib 2026 提供 PIDController 與 SimpleMotorFeedforward，實機上把兩者輸出相加，就是完整的飛輪控制。",
      "調參的順序很重要：先把前饋算對，讓轉速大致到位；再加比例項 P 修誤差；積分 I 能消除長期小誤差，但加太多會讓轉速來回震盪；微分 D 壓制變化太快造成的過衝。一次只改一個參數、記錄結果，千萬不要四個數字一起亂調，否則你永遠不知道是哪個改動起了作用。",
      "輸出要有限幅：電壓只能在 0 到 12 伏特之間，用 MathUtil.clamp() 把計算結果夾在範圍內。誤差很大時 PID 可能算出 30 伏特這種不存在的數字，不夾住的話馬達控制器行為不可預期，積分項還會越累越大（積分飽和），等誤差變小又衝過頭。",
      "什麼叫「就緒」也要定義清楚：轉速落在目標 ±50 RPM 內、而且連續量測都穩定，才算就緒。只看一次達標就射球很危險——感測器有雜訊，單次讀值可能剛好跳進窗口，實際轉速還沒穩，第一顆球就射偏。連續穩定一段時間（本課模擬要求穩定 1 秒）才是可靠的就緒訊號。",
      "電池狀態也會影響飛輪：比賽後半電壓下降，馬達出力變弱，加速變慢、守速變難。好的控制程式靠回授自動補償，駕駛與自動流程也要預留加速時間，不要用練習時的節奏硬套。下一課我們把飛輪和輸送帶接起來，寫出完整的射球序列。",
    ],
    details: [
      {
        kind: "concept",
        title: "前饋 + PID：一個給起點、一個修誤差",
        body: "前饋依物理估算電壓（目標 RPM ÷ 473），讓飛輪快速接近目標；PID 依實際誤差微調，補掉電池電壓、摩擦造成的偏差。兩者相加再夾在 0–12V，就是飛輪輸出。",
      },
      {
        kind: "steps",
        title: "飛輪調參順序",
        items: [
          "先算前饋：目標轉速除以每伏特轉速，確認轉速大致到位。",
          "加 P：誤差越大補越多，觀察是否震盪。",
          "需要時加少量 I 消除長期小誤差，留意積分飽和。",
          "用 D 或降低 P 壓過衝，最後確認 ±50 RPM 窗口內穩定。",
        ],
      },
      {
        kind: "mistake",
        title: "常見錯誤：只用 P、不用前饋硬拉轉速",
        body: "沒有前饋時，P 必須靠很大的誤差才給得出足夠電壓，結果不是到不了目標、就是增益開太大來回震盪。前饋先給對大致電壓，PID 只修小誤差，控制才穩。",
      },
    ],
    quiz: [
      {
        question: "目標 3500 RPM、飛輪約每伏特 473 轉，前饋電壓大約是多少？",
        options: ["約 3.5 V", "約 7.4 V", "約 12 V", "約 1.2 V"],
        answerIndex: 1,
        explanation: "3500 ÷ 473 ≈ 7.4 V。前饋先給出接近所需的電壓，PID 再修掉剩餘誤差。",
      },
      {
        question: "為什麼射球前要等轉速「連續穩定」在窗口內，而不是一次達標就射？",
        options: ["規則規定要等", "飛輪需要休息", "讓對手來不及防守", "感測器讀值有雜訊，單次達標可能只是跳動，實際轉速還沒穩"],
        answerIndex: 3,
        explanation: "連續量測都落在 ±50 RPM 內才代表真的穩住；只看一次很容易射出偏掉的第一顆球。",
      },
      {
        question: "PID 算出的電壓為什麼要用 clamp 夾在 0–12V？",
        options: ["實際電壓只有這個範圍，不夾住會造成不可預期的輸出與積分飽和", "讓程式比較短", "保護感測器", "clamp 會讓轉速自動達標"],
        answerIndex: 0,
        explanation: "誤差大時計算值可能遠超 12V，夾限幅讓輸出符合硬體能力，也避免積分項累積過大造成過衝。",
      },
    ],
    taskIntro:
      "模擬驗收：在 ShooterSubsystem.periodic() 讀 SmartDashboard 的 TargetRpm 與 flywheelMotor.getEncoder().getVelocity()，用 setVoltage 給前饋（目標 RPM ÷ 473）加回授修正，把飛輪拉到 3500 RPM 並穩定在 ±50 RPM 內持續 1 秒，在 15 秒內完成即通過。只給前饋會因負載停在目標下方約 90 RPM。",
  },
  {
    id: "command-3",
    stageId: "shooter",
    number: 15,
    title: "射球序列：到速才送球，一顆一顆來",
    summary: "用條件觸發與序列邏輯協調飛輪和輸送帶：轉速就緒才 feed，射完等回速再射下一顆。",
    content: [
      "飛輪會守速、輸送帶會存球，這一課把它們接成完整的射球序列。整條序列的鐵律只有一句：飛輪就緒前，絕對不能送球。球一推進飛輪就會把轉速拖慢；轉速不夠時球速不足，可能掉在目標前浪費一顆球，嚴重時還卡在射手裡。順序反了，前面所有機構都白組。",
      "射球序列可以拆成三步：第一步加速飛輪到目標轉速；第二步確認就緒（轉速誤差在窗口內，例如模擬裡 |誤差| ≤ 100 RPM 才命中）；第三步才讓輸送帶 feed 把一顆球推進飛輪。射出後飛輪掉速，回到第二步等它回速，再射下一顆。一顆一顆送，是連續射擊命中率的關鍵。",
      "在 WPILib 2026 裡，這種「條件成立才做下一步」可以用 Trigger 表達：把「飛輪就緒」寫成一個回傳 boolean 的條件，綁上對應 Command，排程器每 20 毫秒檢查條件，成立的那一刻就啟動送球。Trigger 也能綁搖桿按鈕——按下射球、按住取球、放開停止——手動操作與自動流程共用同一套指令。",
      "也可以用 SequentialCommandGroup 把序列寫成流程：加速指令（isFinished 檢查就緒）→ 送球指令 → 等待回速 → 再送球。兩種寫法核心相同：每一步的完成條件必須明確且一定會成立。若就緒條件寫得太嚴、永遠達不到，整個序列就卡死，所以實機上常幫每一步加上超時保護，時間到就往下走或放棄這一顆。",
      "排程器是這一切的大腦：機器人主程式每個週期呼叫 CommandScheduler.run()，它依序更新子系統 periodic()、檢查 Trigger 條件、執行進行中的 Command、檢查 isFinished()、處理子系統需求衝突。忘記呼叫排程器，綁好的按鈕和序列會靜悄悄地完全沒反應——這是 Command-Based 最常見的低級錯誤。",
      "子系統的預設指令也在這裡登場：沒人用底盤時，預設指令讓底盤跟著搖桿開；射手沒在射球時，預設行為可以是停轉或維持低速待命。有新 Command 需要該子系統時預設指令自動讓位，結束後再回來。理解讓位與回來，手動駕駛和自動射球才不會互相打架。",
      "射球序列還要回頭更新球數：每 feed 一顆，ballsStored 就減一（課 12 計數的另一半）。球射完了，序列應該自己結束、飛輪停轉或降到待命，不要對著空氣一直 feed 輸送帶。結束條件寫清楚，自動模式才排得進下一步。",
      "完成這一課，你的機器人能把存好的球一顆顆準確射出。剩下最後一塊拼圖是瞄準：下一課用 Limelight 視覺感測器把機器人對準目標，再下一課依距離算出該用多少轉速。",
    ],
    details: [
      {
        kind: "steps",
        title: "射球序列三步驟",
        items: [
          "加速：飛輪用前饋 + PID 拉到目標轉速，輸送帶不動。",
          "確認就緒：轉速誤差進入窗口（模擬 |誤差| ≤ 100 RPM）才允許送球。",
          "送球：feed 一顆，球數減一；等飛輪回速後再射下一顆。",
        ],
      },
      {
        kind: "concept",
        title: "Trigger：條件成立才啟動指令",
        body: "Trigger 監看 boolean 條件（按鈕按下、飛輪就緒、感測器看到球），條件變真的那一刻啟動綁定的 Command。排程器每 20 毫秒檢查一次，所以主程式必須每個週期呼叫 CommandScheduler.run()。",
      },
      {
        kind: "mistake",
        title: "常見錯誤：五顆球一口氣全部 feed",
        body: "每顆球都會拖慢飛輪，連續送球讓後面的球一顆比一顆沒力、全部射偏。正確節奏是一顆一顆送，每顆之間等轉速回到就緒窗口。",
      },
    ],
    quiz: [
      {
        question: "飛輪還沒就緒就 feed 送球，最可能發生什麼？",
        options: ["球會飛得更遠", "飛輪自動加速補償", "球速不足掉在目標前，甚至卡在射手裡", "沒有影響，順序不重要"],
        answerIndex: 2,
        explanation: "球會拖慢飛輪，轉速不夠球速就不夠。這就是射球序列「到速才送球」鐵律的原因。",
      },
      {
        question: "綁好了 Trigger 和 Command，機器人卻完全沒反應，最先檢查什麼？",
        options: ["電池電壓是否足夠", "主程式每個週期有沒有呼叫 CommandScheduler.run()", "Trigger 有沒有綁到正確的按鈕", "飛輪轉速夠不夠"],
        answerIndex: 1,
        explanation: "Trigger 與 Command 不會自己運作，排程器每 20 毫秒被呼叫才會檢查條件、執行指令。少了這一行，所有綁定都沒反應。",
      },
      {
        question: "連續射 3 顆球的正確節奏是？",
        options: ["射一顆、等飛輪回速到就緒窗口、再射下一顆", "輸送帶全速一次推完 3 顆", "先射 2 顆再等", "飛輪停轉後再射"],
        answerIndex: 0,
        explanation: "每顆球都會讓飛輪掉速，等回速再送下一顆，每顆球的初速才一致、落點才穩定。",
      },
    ],
    taskIntro:
      "模擬驗收：在 ShooterSubsystem.periodic() 控制飛輪到速後才開 indexerMotor feed 送球。先把飛輪加速到 TargetRpm，誤差在 ±100 RPM 內才 feed；射出後掉速約 450 RPM，等回速再射下一顆，在 25 秒內把 3 顆球全部射進即通過。不到速就 feed 的球不會命中。",
  },
  {
    id: "sensors-4",
    stageId: "shooter",
    number: 16,
    title: "Limelight 瞄準：用視覺把目標對到正前方",
    summary: "用 Limelight 的 tx 比例轉向對準目標（|tx| < 1 度）、飛輪到速後才射球，2 球全進（tv/ty 的概念在本課說明，驗收以 tx 與轉速判定）。",
    content: [
      "射手能射了，但機器人停的位置每次都不一樣，目標很少剛好在正前方。這一課加裝眼睛：Limelight 視覺感測器。它會辨識目標上的反光膠帶，透過 NetworkTables 把結果交給程式，最重要的三個數值是 tv（有沒有看到目標）、tx（水平偏移角）、ty（垂直偏移角）。",
      "瞄準的想法非常直接：tx 就是誤差。目標在右邊 tx 為正、左邊為負，接近 0 代表目標就在正前方。程式每圈讀一次 tx，算出轉向輸出驅動底盤（或砲塔）轉向，直到 tx 進到容許範圍。這和課 9 陀螺儀轉向、課 10 PID 是同一種回授控制，只是誤差來源換成視覺。",
      "第一個檢查永遠是 tv。沒看到目標時 tx 可能是 0 或舊資料，拿它算轉向會讓機器人以為已對準、甚至亂轉。正確做法：tv 為 0 就不瞄準、不射球，可以原地慢慢掃描尋找，或維持現況等待；看到目標才開始比例轉向。先確認資料有效，再使用資料，是所有感測器程式的通則。",
      "瞄準本身是比例控制：turn = tx × 增益。tx 是 20 度、增益 0.02，轉向輸出 0.4；tx 剩 2 度，輸出自動降到 0.04，越接近越慢、不易衝過頭。符號要先驗證：目標在右邊（tx 正）時，機器人必須往右轉把 tx 變小；符號反了會越轉越偏，第一次實測先低速確認方向，比調增益重要得多。",
      "容許誤差與死區是為了對付雜訊：|tx| 小於 1 度就視為對準、轉向輸出歸零。沒有死區，機器人會為了零點幾度一直微調抖動，永遠進不了射球步驟；死區太大，又會在還沒對準時就射偏。模擬的驗收條件正是 |tx| < 1 度後射球才命中，和實機調校的取捨一致。",
      "增益大小決定瞄準品質：太大會衝過正前方、左右搖擺停不下來；太小轉得太慢，自動模式 15 秒一下就耗完。實測時從小往大慢慢試，找到轉得夠快又不搖擺的值；若搖擺壓不下來，可以把轉向交給完整 PID，用微分項煞車，概念與飛輪控制完全相同。",
      "瞄準與射球要串成序列：先對準（|tx| < 1 度）、同時飛輪加速就緒、兩者都滿足才 feed。這正是課 15 序列的延伸——射球條件從一個變兩個，缺一不可。瞄準過程中目標可能短暫消失（tv 變 0），這時應暫停射球而不是用最後的 tx 硬射。",
      "上場前檢查四件事：鏡頭角度與目標高度對好沒、沒看到目標時會不會亂轉、死區大小合不合理、增益實測有沒有搖擺。下一課再補上 ty 的用途：用垂直偏移角算距離，決定飛輪該轉多快。",
    ],
    details: [
      {
        kind: "table",
        title: "Limelight 三個關鍵數值",
        headers: ["數值", "意義", "用法"],
        rows: [
          ["tv", "是否看到目標（1/0）", "為 0 時不瞄準、不射球"],
          ["tx", "水平偏移角（度）", "瞄準誤差，接近 0 代表對準"],
          ["ty", "垂直偏移角（度）", "下一課用來計算距離"],
        ],
      },
      {
        kind: "steps",
        title: "比例瞄準每一圈做的事",
        items: [
          "讀 tv：沒看到目標就停轉向、不射球。",
          "讀 tx：|tx| < 1 度視為對準，turn 輸出 0。",
          "未對準：turn = tx × 增益，並夾在合理範圍內。",
          "對準且飛輪就緒：才 feed 射球。",
        ],
      },
      {
        kind: "mistake",
        title: "常見錯誤：不看 tv，拿舊 tx 繼續轉",
        body: "目標消失時 tx 可能是舊值或 0，繼續用它轉向會亂轉或誤判對準。每一圈先檢查 tv，有效才使用 tx。",
      },
    ],
    quiz: [
      {
        question: "Limelight 的 tx 接近多少代表已經對準目標？",
        options: ["接近 90 度", "越大越準", "接近 45 度", "接近 0 度"],
        answerIndex: 3,
        explanation: "tx 是目標相對正前方的水平偏移角，接近 0 表示目標就在正前方；實務上 |tx| < 1 度即視為對準。",
      },
      {
        question: "tv 為 0（沒看到目標）時應該怎麼做？",
        options: ["用上一次的 tx 繼續轉", "直接射球賭運氣", "停止瞄準轉向與射球，等待或掃描尋找目標", "把增益開到最大"],
        answerIndex: 2,
        explanation: "沒看到目標時 tx 不可信，繼續轉或射都會出錯。先確認資料有效，再使用資料。",
      },
      {
        question: "瞄準比例增益調太大，最常見的現象是？",
        options: ["轉得太慢", "衝過正前方、左右搖擺停不下來", "飛輪轉速下降", "感測器看不到目標"],
        answerIndex: 1,
        explanation: "增益太大使轉向過猛、過衝後又反向衝回，形成震盪。調小增益或加入微分項可以壓住搖擺。",
      },
    ],
    taskIntro:
      "模擬驗收：在 RobotProgram.periodic() 經 NetworkTable 讀 Limelight tx（正值目標在右邊），用 arcadeDrive 的 zRotation（正值向左，所以瞄準給負值）把 |tx| 轉到小於 1 度，同時飛輪加速就緒，對準且到速後才開 indexer feed，在 25 秒內射進 2 顆球即通過。符號寫反會越轉越偏。",
  },
  {
    id: "ir-2",
    stageId: "shooter",
    number: 17,
    title: "距離與角度計算：多遠就用多少轉速",
    summary: "依到目標的距離用對照關係決定飛輪目標轉速並對準射球，三個距離各進 1 球（ty 算距離的幾何在本課概念中說明，驗收直接給距離）。",
    content: [
      "瞄準解決了左右方向，還剩前後距離：站得越遠，球飛到目標需要的初速越大，飛輪就得轉越快。這一課把距離算出來、換成目標轉速，讓機器人不論停在哪個位置都能射進——這是射手從「定點練習」變成「實戰可用」的最後一步。",
      "距離可以從 Limelight 的 ty 推算。已知鏡頭安裝高度、目標高度與鏡頭仰角，ty 是目標相對鏡頭光軸的垂直偏移角，用三角函數就能算出水平距離：距離 =（目標高度 − 鏡頭高度）÷ tan（鏡頭仰角 + ty）。高度與角度量得越準，距離就越準；安裝後實測校正這幾個常數，是視覺系統的基本功。",
      "算出距離之後，要把它換成飛輪目標轉速。實務上很少用純物理公式算到底，因為空氣阻力、球的壓縮、飛輪打滑都難以建模；常見做法是實測對照表：在幾個距離各試射、記錄命中的轉速，程式裡用內插或線性關係查詢。本課模擬給的關係是 targetRpm = 2200 + 400 × distanceM，距離每多 1 公尺，目標轉速多 400 RPM。",
      "線性關係用起來簡單，但要注意適用範圍：距離太近算出的轉速可能低到球推不出去，太遠又可能超過飛輪上限，所以算完要 clamp 在合理區間（例如 2000–5000 RPM）。對照表也要涵蓋實際會射球的距離範圍，超出範圍的外推最容易失準，寧可開近一點再射。",
      "完整的射球判斷現在有三個條件：方向對準（|tx| < 1 度）、飛輪到速（currentRpm 接近依距離算出的 targetRpm）、而且目標轉速本身算對了。第三個條件最容易被忽略：飛輪穩穩守住一個錯誤的轉速，球照樣射偏。距離每變一次，targetRpm 就要重算，飛輪也要重新加速到新目標才能 feed。",
      "角度計算也要留意單位：Java 的 Math.tan() 吃的是弧度不是角度，角度要先用 Math.toRadians() 轉換；WPILib 2026 的 Units 工具類別也能幫忙換算。單位搞錯是三角計算最常見的 bug，算出的距離會離譜到一眼看得出來——養成習慣，算完先印出來和捲尺量的實際距離對照。",
      "實戰流程把這一課和前面全部串起來：Limelight 看到目標 → tx 比例轉向對準 → ty 算距離 → 查表得 targetRpm → 前饋 + PID 加速飛輪 → 全部就緒才 feed。任何一步沒完成就射球，都是在浪費球；每一步都有明確完成條件，正是狀態機與指令序列的價值。",
      "階段四到此完成：機器人會吸球、存球、瞄準、依距離射球。下一階段是自動模式與整合——把這一整套機構在開賽 15 秒內無人操作地跑完，再加上按鈕綁定讓駕駛一鍵完成整套動作，最後匯出你的完整機器人程式。",
    ],
    details: [
      {
        kind: "concept",
        title: "用 ty 算距離的幾何",
        body: "距離 =（目標高度 − 鏡頭高度）÷ tan（鏡頭仰角 + ty）。三個常數（兩高度、一仰角）安裝後實測校正；Java 的 Math.tan() 用弧度，角度記得先 Math.toRadians()。",
      },
      {
        kind: "table",
        title: "距離換轉速（本課模擬關係）",
        headers: ["距離", "targetRpm = 2200 + 400 × 距離", "前饋電壓（÷ 473）"],
        rows: [
          ["2.0 m", "3000 RPM", "約 6.3 V"],
          ["3.5 m", "3600 RPM", "約 7.6 V"],
          ["5.0 m", "4200 RPM", "約 8.9 V"],
        ],
      },
      {
        kind: "mistake",
        title: "常見錯誤：距離變了還用舊的目標轉速",
        body: "機器人移動後距離改變，targetRpm 必須重算、飛輪重新加速到新目標才能射。守住舊轉速射出去，球不是太短就是太長。",
      },
    ],
    quiz: [
      {
        question: "用 ty 計算距離需要哪些已知量？",
        options: ["目標高度、鏡頭高度與鏡頭仰角", "球的重量與飛輪直徑", "電池電壓與馬達型號", "場地長度與寬度"],
        answerIndex: 0,
        explanation: "距離 =（目標高度 − 鏡頭高度）÷ tan（鏡頭仰角 + ty），三個安裝常數要實測校正。",
      },
      {
        question: "模擬關係 targetRpm = 2200 + 400 × distanceM，距離 3.5 公尺時目標轉速是？",
        options: ["3000 RPM", "3400 RPM", "3600 RPM", "4000 RPM"],
        answerIndex: 2,
        explanation: "2200 + 400 × 3.5 = 2200 + 1400 = 3600 RPM。距離每多 1 公尺，目標轉速多 400 RPM。",
      },
      {
        question: "Java 裡用 Math.tan() 算角度時要注意什麼？",
        options: ["它只接受整數", "結果要再除以 2", "必須先開平方根", "它吃的是弧度，角度要先用 Math.toRadians() 轉換"],
        answerIndex: 3,
        explanation: "Math.tan() 的參數是弧度，直接丟角度進去算出的距離會完全錯誤，這是三角計算最常見的單位 bug。",
      },
    ],
    taskIntro:
      "模擬驗收：在 RobotProgram.periodic() 讀 SmartDashboard 的 DistanceM 與 Limelight tx，依 targetRpm = 2200 + 400 × distanceM 算出目標轉速、瞄準對齊（|tx| < 1 度）後開 indexer 射球。模擬依序換三個距離，每個距離只有 1 球，在 40 秒內三球全進即通過。距離變了記得重算轉速、等飛輪到新目標再 feed。",
  },
  {
    id: "wpilib-1",
    stageId: "integration",
    number: 18,
    title: "自動模式：15 秒自己得分",
    summary:
      "把底盤、進球、輸送與射手串成一條自動流程：開出起始區、射進預裝的 3 顆球、再撿 2 顆球，全程沒有駕駛員幫忙修正。",
    content: [
      "前面四個階段，你已經一塊一塊把機器人做完了：底盤會直行、會轉向、會用 PID 停在指定位置；進球機構吸得到球，輸送帶數得出球數又不會卡球；飛輪轉速穩得住，Limelight 對得準目標，還能依距離算出該用多少轉速。自動模式要做的事，就是把這些已經會的動作排成一個順序，讓機器人在比賽開場的 15 秒裡自己完成。2020 Infinite Recharge 的自動階段只有 15 秒，而且這段時間操作員完全不能碰搖桿，程式寫成什麼樣，機器人就跑成什麼樣，沒有人能幫你救場。",
      "WPILib 2026 的機器人程式從 TimedRobot 開始：它固定每 20 毫秒跑一個週期（每秒 50 次）。自動模式開始時 autonomousInit 只執行一次，適合做歸零編碼器、重置陀螺儀、記錄起始狀態這類準備工作；接著 autonomousPeriodic 每 20 毫秒執行一次，或是由 CommandScheduler 排程你事先組好的自動指令。記住這個節奏很重要：你的 periodic() 每秒會被呼叫 50 次，它不是「執行一次就跑完的腳本」，而是「每 20 毫秒被問一次：現在該輸出多少？」所以自動流程的寫法，是用狀態（現在做到第幾步）加上感測器條件（到了沒？射完了沒？）來決定這一刻的輸出，而不是用迴圈或等待把程式卡住。",
      "一條好的自動流程，每一步都要有明確的開始條件、進行中的動作與結束條件。以本課的任務為例：第一步開出起始區，結束條件是距離到達目標；第二步射球，結束條件是預裝的 3 顆球射完；第三步去撿球，結束條件是再吸進 2 顆球。如果某一步只有動作、沒有結束條件，程式就會永遠卡在那一步，後面的分數全部拿不到。反過來說，如果結束條件寫得太寬鬆（例如還沒到位置就判定完成），機器人會在錯誤的位置射球，分數一樣飛掉。寫自動模式時，請先在紙上把每一步的「做什麼」與「怎樣算做完」列出來，再開始寫程式。",
      "本課模擬用 SmartDashboard 的 WaypointIndex 告訴你流程推進到哪個路徑點，用 Distance 與 HeadingError（正值目標在左邊/逆時針，與 arcadeDrive 的 zRotation 同號）告訴你離目標還有多遠、方向偏了多少，用 BallsStored 告訴你車上現在有幾顆球，飛輪轉速讀 flywheelMotor.getEncoder().getVelocity()。你要控制的則是底盤 arcadeDrive、intakeMotor、flywheelMotor 電壓與 indexerMotor feed。這些機構同時存在，代表你必須自己決定每個階段哪些機構要動、哪些要停：開車去撿球時進球機構要開、飛輪可以先預轉；射球時底盤要停穩、飛輪到速才准 feed。機構之間搶電、搶時間，是自動模式最常見的失敗原因，先想清楚每個階段的輸出組合，程式就成功了一半。",
      "時間管理是自動模式的另一門學問。15 秒聽起來不短，但射 3 顆球要等飛輪加速與回速，撿 2 顆球要開車、對準、吸入，每一項都要花時間。聰明的做法是讓可以重疊的事情重疊：開車前往射球位置的同時就讓飛輪開始加速，到位置時轉速剛好到位，馬上可以射；撿完球回程的路上也可以先把飛輪轉起來。WPILib 的指令組合提供了平行執行（ParallelCommandGroup 或 Commands.parallel）的工具，概念正是如此：底盤移動與飛輪加速互不干擾，就不該排成先後順序白白浪費秒數。反之，射球這種必須等轉速到位的動作，就要用條件守門，轉速誤差太大時 feed 絕對不能開，這是第 15 課已經練過的紀律，自動模式裡一樣適用。",
      "自動模式還有一個容易被忽略的對手：起始位置的不確定。比賽時機器人被放在起始區的哪個位置、朝向偏了幾度，每一場都不完全一樣。如果你的流程完全靠「開 2 秒、轉 1 秒」這種開迴路計時，起始位置差 10 公分，整條路線就全部偏掉。正確做法是盡量用感測器回饋收尾：用編碼器距離決定停在哪裡、用陀螺儀 headingError 修正方向、用 Limelight 的 tx 對準目標再射。計時只能用來當保險（例如某一步超過 4 秒還沒完成就跳下一步，避免整段自動卡死），不能當主要依據。本課模擬給你的 Distance 與 HeadingError，就是要你練習用回饋而不是用秒數推進流程。",
      "保險機制（timeout）值得特別強調。真實比賽裡，球可能滾走、感測器可能讀不到值、輪子可能打滑，任何一步都可能無法照預期完成。如果程式死等一個永遠不會成立的條件，剩下的自動時間就全部浪費，還可能讓機器人停在擋住隊友的位置。所以每一步除了正常結束條件，最好再加一個逾時條件：這一步跑太久就放棄、進到下一步，至少把後面的分數拿下來。15 秒的自動模式，拿得到的部分分數永遠比卡死在第一步好。寫程式時把「正常完成」與「逾時跳過」兩條路都想好，是成熟隊伍與新手隊伍的差別。",
      "本課模擬的計分要先講清楚：離開起始區 5 分、射進外圈每球 4 分（與正式比賽自動階段相同），撿到球每顆再給 2 分則是練習計分——正式比賽撿球本身不計分，這裡用來獎勵完成撿球步驟，滿分 21、達標 19。",
      "最後談談自動模式的除錯方式。不要一口氣把整條流程寫完才測試；先只跑第一步（開出起始區停穩），確認距離與方向都對，再加上射球，確認 3 顆都進，最後才加撿球。每加一步就完整跑一次，問題出現時你馬上知道是哪一步壞掉。模擬驗收也是同樣的道理：先看 metrics 裡的時間與得分，判斷是卡在移動、射球還是撿球，再針對那一段調整。自動模式調校是 FRC 比賽裡最花時間的工作之一，耐心分段驗證，比反覆猜測快得多。通過本課後，你的機器人就具備了開場自己得分的能力，下一課我們把手動操作的一鍵序列也做起來。",
    ],
    details: [
      {
        kind: "concept",
        title: "狀態機：自動流程的骨架",
        body: "自動模式的本質是一個狀態機：用一個變數記錄「現在做到第幾步」，每個週期依目前狀態決定輸出，並檢查結束條件，條件成立就切到下一步。WaypointIndex、BallsStored 這類 SmartDashboard 值就是判斷切換的依據。狀態機讓每一步的動作與結束條件都寫在同一個地方，流程走到哪、為什麼停下來，一眼就能看懂，也方便加上逾時跳過的保險。",
      },
      {
        kind: "steps",
        title: "設計一條自動流程的步驟",
        items: [
          "先列出得分目標與順序：例如開出起始區 → 射 3 顆預裝球 → 撿 2 顆球，並估算每一步需要的秒數，總和必須小於 15 秒並留緩衝。",
          "為每一步寫下結束條件：距離到達、球數射完、吸到指定顆數，條件必須來自感測器，不要只靠計時。",
          "決定每一步的輸出組合：哪些機構要動、哪些要停、哪些可以提前預轉或預備（例如移動時先讓飛輪加速）。",
          "為每一步加上逾時保險：超過預估時間還沒完成就跳下一步，避免整段自動卡死。",
          "分段測試：先只啟用第一步，確認無誤再逐步加上後面的步驟，每加一步完整跑一次。",
        ],
      },
      {
        kind: "table",
        title: "本課感測器與輸出對照",
        headers: ["名稱", "方向", "意義與用法"],
        rows: [
          [
            "distance",
            "輸入",
            "與目前路徑點的距離（公尺），用來決定 throttle 大小與是否到達",
          ],
          [
            "headingError",
            "輸入",
            "方向偏差（度），用來算 turn 修正，符號寫反會越轉越偏",
          ],
          [
            "waypointIndex",
            "輸入",
            "流程推進到第幾個路徑點，判斷現在該移動、射球還是撿球",
          ],
          ["ballsStored", "輸入", "車上目前球數，判斷射完沒、撿滿沒"],
          ["currentRpm", "輸入", "飛輪目前轉速，到速（誤差夠小）才准 feed"],
          [
            "throttle / turn",
            "輸出",
            "底盤前進與轉向，射球時應停穩、撿球時要對準球",
          ],
          [
            "intakePower",
            "輸出",
            "進球機構功率，撿球階段開啟，射球階段通常關閉",
          ],
          [
            "voltage / feed",
            "輸出",
            "飛輪電壓與送球開關，feed 只能在到速時開啟",
          ],
        ],
      },
      {
        kind: "mistake",
        title: "常見錯誤：用等待卡住週期、沒有結束條件",
        body: "新手最常犯的錯，是在週期方法裡寫迴圈或長時間等待，想用「等 2 秒再下一步」的方式排流程。TimedRobot 每 20 毫秒要跑一個週期，卡住週期會讓感測器讀值、馬達輸出與安全看門狗全部停擺，機器人可能被判定失聯而停機。正確做法永遠是：每個週期只做一次判斷就回傳，用狀態變數記住進度。另一個常見錯誤是某一步沒有結束條件或條件永遠不成立（例如要求距離剛好等於 0），流程卡死在那一步；結束條件要用「小於容忍值」這類範圍判斷，並加上逾時保險。",
      },
      {
        kind: "tip",
        title: "小提醒：先射再撿，還是先撿再射？",
        body: "2020 Infinite Recharge 開場時每台機器人可預裝最多 3 顆球。先射掉預裝球再去撿，車上空間空出來，撿球不會溢出；先撿球則可能超過 5 顆上限造成卡球或違規。本課流程採「射 3 顆 → 撿 2 顆」，正是這個道理。設計任何自動流程前，先想球數的進出帳，順序自然就對了。",
      },
    ],
    quiz: [
      {
        question: "自動模式每一步都必須具備哪兩樣東西，流程才不會卡死？",
        options: [
          "搖桿輸入與操作員確認",
          "開始條件與結束條件（最好再加逾時保險）",
          "迴圈與等待指令",
          "儀表板顯示與蜂鳴器",
        ],
        answerIndex: 1,
        explanation:
          "每一步要有明確的動作與「怎樣算做完」的結束條件，條件應來自感測器回饋；再加逾時保險，某一步失敗時才能跳下一步保住部分分數。",
      },
      {
        question:
          "為什麼不能在 autonomousPeriodic 裡寫「等 2 秒」的迴圈來排流程？",
        options: [
          "因為迴圈會讓程式碼變長、不好維護",
          "因為自動模式只有 15 秒，等待太浪費",
          "因為等待期間馬達會自動反轉",
          "因為 TimedRobot 每 20 毫秒要跑一個週期，卡住會讓感測器、馬達與看門狗全部停擺",
        ],
        answerIndex: 3,
        explanation:
          "週期方法必須快速回傳；流程進度要用狀態變數記錄，每個週期只做一次判斷。卡住週期會造成失聯停機，是自動模式的大忌。",
      },
      {
        question:
          "開車前往射球位置的同時先讓飛輪加速，這種做法在 WPILib 指令組合裡叫什麼概念？",
        options: [
          "平行執行（Parallel）",
          "循序執行（Sequential）",
          "條件分支（Conditional）",
          "重複執行（Repeat）",
        ],
        answerIndex: 0,
        explanation:
          "底盤移動與飛輪加速互不干擾，可以平行執行省時間；WPILib 提供 ParallelCommandGroup / Commands.parallel。必須等條件成立的動作（如到速才 feed）則要用條件守門，不能平行亂開。",
      },
      {
        question: "自動流程的結束條件為什麼不該只靠計時（例如開 2 秒就停）？",
        options: [
          "計時器在 WPILib 裡不準確",
          "因為 15 秒太短，計時來不及",
          "起始位置與輪子打滑每場都不同，開迴路計時會讓整條路線偏掉，應以感測器回饋為主、計時當逾時保險",
          "因為馬達不接受時間參數",
        ],
        answerIndex: 2,
        explanation:
          "起始位置差幾公分、輪子打滑一次，計時流程就全偏。用編碼器距離、陀螺儀方向、Limelight 對準等回饋決定結束，計時只做逾時保險，才是可靠的自動模式。",
      },
    ],
    taskIntro:
      "本課驗收任務：在 RobotProgram.periodic() 依 SmartDashboard 的 WaypointIndex / Distance / HeadingError（正值目標在左邊，與 arcadeDrive zRotation 同號）/ BallsStored / TargetRpm 分段控制底盤、intake、indexer 與飛輪，在 15 秒自動時間內開出起始區、射進預裝的 3 顆球、再撿起 2 顆球，總分達標 19 / 21。重點提示：移動時提前讓飛輪預轉；射球時停穩、到速才 feed；撿球時開啟 intake 並對準球堆。詳細 API 與驗收條件見下方任務卡。",
  },
  {
    id: "git-2",
    stageId: "integration",
    number: 19,
    title: "按鈕綁定與指令組合：一鍵完成吸、瞄、射",
    summary:
      "把操作員的按鈕綁到指令上，並用循序與平行組合把吸球、瞄準、射球做成一鍵序列，讓駕駛員專心開車。",
    content: [
      "自動模式解決了開場 15 秒，接下來的手動階段有 2 分 15 秒，機器人由操作員控制。手動階段的程式設計問題不是「能不能動」，而是「操作員忙不忙得過來」。如果吸球要按一顆鈕、輸送要按另一顆、飛輪加速要按第三顆、瞄準要自己對、送球還要抓時機按第四顆，操作員在比賽壓力下一定會按錯順序或忘記步驟。好的手動程式應該把一連串固定動作包成一鍵序列：操作員按一下「射球」，程式自己完成對準、等飛輪到速、送球；按住「吸球」，程式自己協調進球與輸送，吸滿自動停。操作員只負責開車與決定時機，細節交給程式。",
      "WPILib 2026 的 Command-Based 架構就是為此設計的。Subsystem 代表一個機構（底盤、進球、射手），Command 代表一個動作（吸球、瞄準、射球），CommandScheduler 每個週期負責排程正在執行的指令，並處理指令之間的衝突：同一個子系統同時只能被一個指令使用，新指令進來時舊指令會被中斷。按鈕綁定則是把搖桿或手把的按鈕事件連到指令上，WPILib 提供 Trigger 類別，常用綁法有 onTrue（按下的瞬間啟動指令）、whileTrue（按住期間執行、放開就取消）、onFalse（放開時啟動）。例如吸球適合 whileTrue：按住就吸、放開就停，直覺又安全；射球序列適合 onTrue：按一下就跑完整套流程，操作員不用一直按著。",
      "指令組合是把小指令拼成大動作的工具。循序組合（SequentialCommandGroup 或 Commands.sequence）讓指令一個接一個執行：先瞄準、再等到速、最後送球，每一步完成才進下一步。平行組合（ParallelCommandGroup 或 Commands.parallel）讓互不干擾的指令同時跑：飛輪加速的同時底盤繼續瞄準轉向，省下等待時間。還有競速組合（race，任一完成就全部結束）與截止組合（deadline，以某個指令完成為準）等變化。選擇組合方式的原則和上一課自動模式相同：有先後依賴的排循序，互不干擾的排平行，必須等條件成立的用條件守門。事實上，自動模式與一鍵序列用的是同一套組合工具，差別只在啟動方式：一個由比賽計時啟動，一個由操作員按鈕啟動。",
      "本課模擬把按鈕綁定的邏輯抽出來讓你練習：在 periodic() 讀 controller.getAButton()（吸球）與 getBButton()（射球）、hasBallSensor、飛輪轉速與 Limelight tx，控制 intake/indexer/飛輪/底盤。模擬會照腳本依序按下 A、B 鈕，你的程式要正確回應：A 鈕按下時進球與輸送協調運轉把球收好；B 鈕按下後，先瞄準把 tx 修到接近 0（arcadeDrive 的 zRotation 正值向左，tx 正值要給負值）、讓飛輪加速到目標轉速，兩者都到位才開 indexer feed 送球。注意按鈕只按 0.5 秒就放開，但射球序列必須自己跑完——這正是 onTrue 綁定的精神，你需要在程式裡用狀態變數 latch 住「序列進行中」，或改用 CommandXboxController 的 Trigger 綁定，而不是每週期只看按鈕當下有沒有被按。",
      "一鍵序列的狀態管理是本課的核心。建議把序列拆成明確階段：待命、瞄準中、等到速、送球中、完成。每個週期依目前階段決定輸出，並檢查切換條件：|tx| 小於容忍值就進到等到速；轉速誤差夠小就開 feed；球射出（hasBall 變成沒有或球數減少）就回到待命並關閉 feed 與飛輪。階段切換條件寫得清楚，序列就不會出現「還沒對準就射」或「射完還一直 feed」的錯誤。同時要想好取消路徑：操作員中途想放棄怎麼辦？真實機器人通常會綁一顆取消鈕，或讓再按一次射球鈕取消序列；模擬裡至少要保證序列完成後所有輸出回到安全狀態，不要讓飛輪無限空轉、feed 一直開著。",
      "按鈕綁定還牽涉到「誰用哪個子系統」的衝突管理。吸球指令用進球與輸送子系統，射球指令用射手與底盤（瞄準轉向），如果操作員同時按下兩顆鈕，程式必須有明確的優先順序，而不是讓兩個指令搶同一個馬達輸出、結果誰都做不好。WPILib 用子系統需求（requirements）自動處理這種衝突：新指令宣告需要某子系統，正在用該子系統的舊指令就會被中斷。在本課的 periodic() 裡，你要自己做這個仲裁：例如射球序列進行中就忽略吸球輸入，或吸球時不准 feed。把優先順序想清楚並寫進程式，比事後在場上發現機構互相打架好得多。",
      "操作介面設計也有學問。按鈕配置要讓操作員不用看手把就能摸到：最常用的吸球與射球放在最順手的位置，危險或少用的功能（例如手動強制送球）放在需要刻意去按的位置，避免誤觸。綁法選擇也要符合直覺：需要持續控制的用 whileTrue（按住吸球），一次性流程用 onTrue（一鍵射球），切換型功能（例如飛輪預轉開關）用 toggleOnTrue。這些決定應該和操作員一起討論並實際練習，因為再強的序列，如果操作員找不到按鈕或按錯時機，分數還是拿不到。程式與操作員是同一個系統，這是 FRC 比賽很實際的一課。",
      "完成本課後，你的機器人手動操作就從「一堆馬達開關」升級成「一鍵完成任務」。這也是為什麼 WPILib 要把按鈕綁定放在 RobotContainer 裡集中管理：所有子系統在這裡建立、所有按鈕在這裡綁定、預設指令（例如底盤的搖桿駕駛）也在這裡設定，整個操作介面一目了然。下一課是完整比賽：自動 15 秒加上手動腳本連續跑完，你要把前 19 課的所有邏輯整合在同一個 RobotProgram 裡，通過後就能匯出屬於你的完整 WPILib 專案。",
    ],
    details: [
      {
        kind: "concept",
        title: "Trigger 綁法：onTrue / whileTrue / onFalse",
        body: "WPILib 2026 用 Trigger 表示按鈕條件，綁定方式決定指令的生命週期：onTrue 在按下的瞬間啟動指令，之後指令自己跑到完成（適合一鍵射球序列）；whileTrue 在按住期間執行、放開立刻取消（適合吸球）；onFalse 在放開時啟動；toggleOnTrue 則是按一下開、再按一下關（適合飛輪預轉開關）。選對綁法，操作員的直覺就和程式行為一致。本課模擬給的是按鈕狀態，你要用狀態變數自己實現 onTrue 的「按一下跑完整套」效果。",
      },
      {
        kind: "steps",
        title: "設計一鍵射球序列的步驟",
        items: [
          "拆階段：待命 → 瞄準（修 tx）→ 等飛輪到速 → feed 送球 → 完成回待命。",
          "寫切換條件：|tx| 小於容忍值、轉速誤差夠小、球已射出，每個條件都要能由感測器判斷。",
          "決定每階段輸出：瞄準時 turn 修正、voltage 拉轉速、feed 保持關閉；到速才開 feed。",
          "處理按鈕語意：射球鈕按下就啟動序列並記住狀態，放開不中斷；吸球鈕按住才運轉。",
          "想好仲裁與收尾：序列進行中忽略衝突輸入；完成後 feed 關閉、飛輪回待命狀態。",
        ],
      },
      {
        kind: "table",
        title: "指令組合方式對照",
        headers: ["組合", "WPILib 寫法", "適用情境"],
        rows: [
          [
            "循序 Sequential",
            "Commands.sequence(a, b, c)",
            "有先後依賴：瞄準完成才送球",
          ],
          [
            "平行 Parallel",
            "Commands.parallel(a, b)",
            "互不干擾：飛輪加速同時底盤瞄準",
          ],
          [
            "競速 Race",
            "Commands.race(a, b)",
            "任一完成就結束：動作加逾時保護",
          ],
          [
            "截止 Deadline",
            "Commands.deadline(main, others)",
            "以主指令完成為準，其餘陪跑",
          ],
          [
            "條件 Conditional",
            "Commands.either(a, b, condition)",
            "依感測器狀態二選一：有球才射",
          ],
        ],
      },
      {
        kind: "mistake",
        title: "常見錯誤：把按鈕狀態當序列開關、還沒到位就 feed",
        body: "最常見的錯誤是直接用「buttonShoot 按下就 feed、放開就停」的寫法：操作員只按一下，feed 開不到一瞬間就關閉，球根本送不出去；或者反過來按住不放，飛輪還沒到速、tx 還沒對準就把球射飛。正確做法是用狀態機記住序列進度，按鈕只負責啟動，feed 由「瞄準完成且到速」的條件守門。另一個錯誤是序列結束後忘記關 feed 與飛輪，讓機構一直空轉耗電甚至誤送下一顆球。",
      },
      {
        kind: "tip",
        title: "小提醒：預設指令讓底盤永遠有人管",
        body: "WPILib 的子系統可以設定預設指令（default command），沒有其他指令使用該子系統時自動執行。底盤的預設指令通常是搖桿駕駛：平常操作員開車，按下射球鈕時瞄準指令接管底盤轉向，序列結束後自動回到搖桿駕駛，不需要任何人記得切換。RobotContainer 裡集中設定預設指令與按鈕綁定，就是這個道理。",
      },
    ],
    quiz: [
      {
        question:
          "「按住吸球、放開停止」與「按一下跑完整套射球序列」分別適合哪種 Trigger 綁法？",
        options: [
          "兩者都用 onTrue",
          "吸球用 whileTrue，射球序列用 onTrue",
          "吸球用 onTrue，射球序列用 whileTrue",
          "兩者都用 onFalse",
        ],
        answerIndex: 1,
        explanation:
          "whileTrue 按住執行、放開取消，適合吸球這種持續控制；onTrue 按下瞬間啟動、指令自己跑完，適合一鍵射球序列。",
      },
      {
        question: "一鍵射球序列中，feed 應該在什麼時候開啟？",
        options: [
          "瞄準完成（|tx| 夠小）且飛輪到速之後",
          "射球鈕被按下的同一瞬間",
          "飛輪一開始加速就開啟，節省時間",
          "操作員放開射球鈕時",
        ],
        answerIndex: 0,
        explanation:
          "feed 必須由條件守門：方向對準且轉速到位才送球，否則球會射偏或射不進。按鈕只負責啟動序列，不直接控制 feed。",
      },
      {
        question:
          "飛輪加速與底盤瞄準轉向互不干擾，應該用哪種指令組合？為什麼？",
        options: [
          "循序組合，先加速再瞄準比較安全",
          "競速組合，誰先完成就停",
          "不能組合，必須分開按兩顆鈕",
          "平行組合，兩者同時進行省時間",
        ],
        answerIndex: 3,
        explanation:
          "互不干擾的動作平行執行可以省下等待時間；有先後依賴的才排循序。這是自動模式與一鍵序列共通的組合原則。",
      },
      {
        question: "操作員同時按下吸球鈕與射球鈕，程式應該怎麼處理？",
        options: [
          "兩個指令同時控制所有馬達，輸出相加",
          "直接停機等待操作員放開",
          "事先定義優先順序（子系統需求仲裁），避免兩個指令搶同一個機構",
          "隨機選一個執行",
        ],
        answerIndex: 2,
        explanation:
          "WPILib 用子系統需求處理衝突：新指令需要某子系統時，正在使用它的舊指令被中斷。在 periodic() 裡要自己定義仲裁規則，例如射球序列進行中忽略吸球輸入。",
      },
    ],
    taskIntro:
      "本課驗收任務：駕駛按一下 A 鈕（吸球）、再按一下 B 鈕（射球），你的 RobotProgram 要完成吸球、瞄準與射球的完整一鍵序列。按鈕只按 0.5 秒，要用欄位 latch 住序列（或用 CommandXboxController 的 Trigger 綁定）；吸球時 intake 與 indexer 同時開，吸到球後停下 indexer，等 B 鈕後瞄準 tx（zRotation 給負值向右轉）、飛輪到速才開 indexer feed。詳細 API 與驗收條件見下方任務卡。",
  },
  {
    id: "ir-4",
    stageId: "integration",
    number: 20,
    title: "完整比賽與匯出：把你的機器人帶走",
    summary:
      "最後一課：自動 15 秒接手動操作連續跑完一場比賽，通過後匯出整合前 19 課邏輯的完整 Java 機器人程式。",
    content: [
      "這是實戰主線的最後一課，也是前面 19 課的總驗收。回顧一下你走過的路：階段一學會 Java 基礎與 Git 協作；階段二讓底盤動起來，學會馬達控制、Arcade Drive、編碼器、陀螺儀與 PID；階段三完成進球與輸送，球吸得進來、數得清楚、不會卡住；階段四完成射手，飛輪穩速、射球序列、Limelight 瞄準與依距離算轉速；階段五把自動流程與一鍵序列做起來。本課要把這一切放進同一場比賽裡連續運作：先是 15 秒自動模式自己得分，接著交接給手動操作，照腳本完成吸球、瞄準、射球，總分達標才算通過。這正是 2020 Infinite Recharge 一場比賽的縮影。",
      "完整比賽最難的地方不是任何單一動作，而是交接與狀態連續性。自動模式結束的那一刻，控制權從程式交到操作員手上，但機器人是同一台：車上還剩幾顆球、飛輪還在不在轉、底盤停在哪個位置朝向哪裡，這些狀態全部延續到手動階段。如果自動模式最後把球卡在輸送帶半路、或讓飛輪高速空轉、或停在面對牆壁的位置，操作員接手的第一件事就是收拾殘局，白白浪費手動時間。好的交接設計是：自動模式最後幾秒主動收尾到已知狀態——底盤停穩在好接手的位置與朝向、球路整理乾淨、飛輪依策略維持預轉或停下——手動程式則從這個已知狀態開始，不做任何「以為車上沒球」的假設，而是讀感測器確認現況。",
      "本課模擬用 SmartDashboard 的 Phase 告訴你現在處於哪個階段：0 是自動、1 是手動；Distance、HeadingError（正值目標在左邊）、WaypointIndex、BallsStored、TargetRpm 也在 SmartDashboard，tx 經 NetworkTable 讀 Limelight，射球鈕是 controller.getBButton()。你的程式第一件事就是依 WaypointIndex 分段：自動階段跑第 18 課的流程邏輯（開出起始區、射預裝球、撿球），手動階段跑第 19 課的一鍵序列邏輯（等 B 鈕、瞄準、到速、feed），同時底盤與進球依腳本需求運作。兩個階段共用同一組機構，代表你必須確保切換瞬間輸出不跳變、不衝突：例如自動結束時 feed 還開著，手動一開始就要先把它關掉；自動階段的狀態變數不要污染手動階段的序列判斷。把兩個階段的狀態變數分開管理，是避免交接 bug 的簡單原則。",
      "比賽時間軸要全隊都清楚：上場前檢查、自動 15 秒、手動 2 分 15 秒、最後 30 秒的結束階段（2020 賽季可到發電機開關區域攀爬得分：掛上 25 分、停在指定區域 5 分、開關保持水平再加 15 分，結束階段聯盟總分達 65 分可拿 1 個排名積分）。程式設計要配合這個時間軸：自動流程必須在 15 秒內收尾，手動一鍵序列要快到操作員願意一直用，結束階段前要留時間移動到攀爬位置。雖然本課模擬只跑自動加一段手動腳本，但寫程式時心裡要有整場比賽的時鐘，任何一步拖太久，代價都是後面的分數。",
      "場上出問題時的排查順序，也值得在最後一課講清楚。經驗上，場上故障多半不是程式邏輯錯誤，而是電池沒充飽、接線鬆脫、感測器被撞歪這類硬體問題。排查要照順序：先看電源與接線，再看感測器讀值是否合理（儀表板上的 SmartDashboard 顯示就是為此而設），最後才懷疑程式。賽前檢查表要寫下來逐項勾：電池電壓、接線與保險絲、感測器讀值、飛輪空轉、通訊連線，全部通過才能上場。這些聽起來不像程式課的內容，但它們決定了你的程式有沒有機會在場上正常執行——再好的自動流程，電池沒電也跑不起來。",
      "通過本課驗收後，你可以匯出完整 WPILib 專案（zip）：build.gradle、settings.gradle、vendordeps，以及 src/main/java/frc/robot/ 下的 Main、Robot、RobotContainer 與 subsystems/*。你每一課通過驗收的子系統程式會嵌入專案（同名類別以最後一課版本為正式檔、較早版本保存在 docs/student-history/），沒寫到的核心子系統會產生骨架。這份專案是你這門課的畢業作品：從第一課的變數，到最後一課的完整比賽，每一行都是你自己寫出來並通過驗收的。",
      "要誠實說明的是：課程驗收用的是 harness stub（教學用假 WPILib/REV API），不是真 WPILib；你的程式寫法貼近真機、方向慣例照真機，匯出專案骨架也已用真 WPILib 驗證可編譯，但上實機前仍必須依實際硬體調整 CAN ID、馬達型號與方向、感測器接線、陀螺儀型號、Limelight 名稱，匯出 zip 內的 README-實機調整.md 會列出清單。逐一子系統接上、逐一測試，不要一次全部接完才上電——正是從課程走向真實比賽機器人的下一步。",
      "最後，給完成這門課的你三個進修方向。第一是更精準的運動控制：軌跡追蹤、路徑規劃與里程計（odometry），讓自動模式從「開到大概位置」進步到「沿著設計好的路線精準移動」。第二是更聰明的策略與感測：用視覺辨識球的位置自動撿球、用場地標記定位，讓機器人感知環境而不只是執行流程。第三是把程式寫得讓隊友與學弟妹看得懂：清楚的命名、集中的常數管理、完整的註解與版本控制紀錄，這些決定了隊伍能不能年年傳承下去。比賽機器人的程式不是寫完就沒事，而是靠一場一場比賽記錄問題、修正、再測試磨出來的。恭喜你完成實戰主線，現在把你的機器人帶走，去真正的賽場上得分吧。",
    ],
    details: [
      {
        kind: "concept",
        title: "交接：控制權換手，狀態不能斷",
        body: "自動與手動由不同入口控制，但機器人狀態是連續的：球數、飛輪轉速、底盤位置與朝向都會延續。交接設計的原則是自動模式主動收尾到已知狀態（停穩、球路乾淨、飛輪依策略預轉或停下），手動程式讀感測器確認現況再開始，不假設車上沒球或機構已歸零。本課用 Phase/WaypointIndex 分流兩個階段，並把兩階段的狀態變數分開管理，避免切換瞬間輸出跳變或狀態污染。",
      },
      {
        kind: "steps",
        title: "完整比賽流程與程式責任",
        items: [
          "上場前：照賽前檢查表逐項確認電池、接線、感測器、通訊，全部打勾才能上場。",
          "自動 15 秒（Phase=0）：跑自動流程得分，最後幾秒收尾到好接手的位置與狀態。",
          "交接瞬間：關閉不該延續的輸出（如 feed），手動狀態機從待命開始，讀感測器確認球數與轉速。",
          "手動階段（Phase=1）：操作員開車與吸球，按下 B 鈕後一鍵序列完成瞄準、到速、feed。",
          "比賽結束：停下所有機構，記錄數據與問題，回到維修區檢查並修正。",
        ],
      },
      {
        kind: "table",
        title: "匯出程式的結構對照",
        headers: ["匯出類別", "收錄課次", "內容"],
        rows: [
          [
            "DriveSubsystem",
            "第 6–10 課",
            "馬達、Arcade Drive、編碼器、陀螺儀、PID 的子系統邏輯",
          ],
          ["IntakeSubsystem", "第 11–13 課", "進球、輸送計數、機構協調狀態機"],
          [
            "ShooterSubsystem",
            "第 14–17 課",
            "飛輪穩速、射球序列、Limelight 瞄準、距離算轉速",
          ],
          [
            "RobotProgram",
            "第 11、16–20 課",
            "整合程式（同名類別以最後一課版本為正式檔，較早版本存 docs/student-history/）",
          ],
          ["RobotContainer", "匯出骨架", "建立子系統、預設指令與按鈕綁定範例"],
          ["Robot / Main", "匯出骨架", "繼承 TimedRobot，CommandScheduler 每週期排程"],
        ],
      },
      {
        kind: "mistake",
        title: "常見錯誤：交接時狀態假設錯誤、輸出沒收尾",
        body: "完整比賽最常見的 bug 出現在交接瞬間：手動程式假設車上沒球，但自動模式撿的球還在車上，結果又吸到溢出卡球；或自動結束時 feed 與飛輪還開著，手動一開始就誤送球；或兩個階段共用同一個狀態變數，自動流程的進度被手動序列誤判。解法是三件事：自動主動收尾、手動讀感測器確認現況、兩階段狀態變數分開。單一動作都對、串起來卻出錯時，先查交接點。",
      },
      {
        kind: "tip",
        title: "小提醒：匯出檔是骨架，接上硬體才是成品",
        body: "匯出的 WPILib 專案保留你每課通過的子系統程式原文並標明課次；課程驗收用的是 harness stub（非真 WPILib），上真實機器人前必須依 README-實機調整.md 調整 CAN ID、馬達型號與方向、感測器接線、陀螺儀與 Limelight 名稱。逐一子系統接上、逐一測試，不要一次全部接完才上電。",
      },
    ],
    quiz: [
      {
        question: "自動模式結束交接給手動時，程式最應該先做什麼？",
        options: [
          "假設車上沒球，直接開始吸球",
          "讀感測器確認球數、轉速等現況，並把不該延續的輸出（如 feed）關閉，從已知狀態開始",
          "重新啟動整個程式",
          "讓飛輪保持最高轉速以免浪費",
        ],
        answerIndex: 1,
        explanation:
          "狀態是連續的，手動程式不能假設現況；先確認感測器讀值、收尾輸出、狀態機回待命，交接才不會出 bug。",
      },
      {
        question:
          "本課 periodic() 用 Phase/WaypointIndex 分流自動與手動，兩個階段的狀態變數應該怎麼管理？",
        options: [
          "分開管理，避免自動流程進度污染手動序列判斷",
          "共用同一個狀態變數，比較省記憶體",
          "手動階段不需要狀態變數",
          "每個週期把狀態變數歸零",
        ],
        answerIndex: 0,
        explanation:
          "兩階段共用同一組機構但邏輯不同，狀態變數分開管理可避免切換瞬間誤判與輸出跳變，這是交接 bug 的常見來源。",
      },
      {
        question: "匯出的完整 Java 程式可以直接上傳到真實機器人比賽嗎？",
        options: [
          "可以，匯出檔就是成品",
          "可以，只要電池充飽就好",
          "不行，必須先依實際硬體調整 CAN ID、馬達型號與方向、感測器接線等（見匯出 README-實機調整.md）",
          "不行，必須先把所有邏輯重寫成另一種語言",
        ],
        answerIndex: 2,
        explanation:
          "課程驗收用的是 harness stub（非真 WPILib）；匯出專案骨架可編譯，但上實機前仍需依 README-實機調整.md 調整 CAN ID、馬達、感測器、陀螺儀與 Limelight 名稱。",
      },
      {
        question: "比賽場上機器人突然沒反應，排查順序應該是？",
        options: [
          "先改程式邏輯，再看接線",
          "先換一顆電池再說",
          "先重開儀表板",
          "先看電源與接線，再看感測器讀值，最後才懷疑程式邏輯",
        ],
        answerIndex: 3,
        explanation:
          "場上故障多半是電池、接線等硬體問題；照電源→感測器→程式的順序排查，並用賽前檢查表預防，比憑感覺亂調快得多。",
      },
    ],
    taskIntro:
      "本課驗收任務：完整比賽——自動 15 秒（SmartDashboard Phase=0）跑完開場流程，接著手動階段（Phase=1）按 B 鈕完成瞄準與射球，總分達標 21 / 25 才通過。在 RobotProgram.periodic() 依 WaypointIndex 分段：開車段用 Distance/HeadingError（正值目標在左邊）控制 arcadeDrive，撿球段 intake 與 indexer 都開，射球段瞄準 tx、到速才 feed，手動段用 latch 記住 B 鈕並在換段時重置。通過後即可匯出完整 WPILib 專案。詳細 API 與驗收條件見下方任務卡。",
  }
] as unknown as RawLesson[];

export const LESSONS: Lesson[] = RAW_LESSONS
  .map((lesson) => ({
    ...lesson,
    judgeProblemIds: JUDGE_PROBLEM_IDS[lesson.id] ?? lesson.judgeProblemIds ?? [],
    judgeHints: Object.fromEntries(
      (JUDGE_PROBLEM_IDS[lesson.id] ?? []).map((id) => [id, JUDGE_HINTS[id] ?? ""]),
    ),
  }))
  .sort((a, b) => a.number - b.number);

export function getLesson(id: string): Lesson | null {
  return LESSONS.find((lesson) => lesson.id === id) || null;
}

export function getLessonsByStage(stageId: string): Lesson[] {
  return LESSONS.filter((lesson) => lesson.stageId === stageId);
}

export function getStage(stageId: string): Stage | null {
  return STAGES.find((stage) => stage.id === stageId) || null;
}

/** 課 6-20 走模擬驗收，課 1-5 走判題。 */
export function isSimulationLesson(lesson: Lesson): boolean {
  return lesson.judgeProblemIds.length === 0;
}

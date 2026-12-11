// FRC 程式教學課程資料：5 個階段、20 堂課
// 檢查規則以正規表達式字串表示，前端以 new RegExp() 編譯後比對學員程式碼。
// 測驗每題皆含 answerIndex（0 起算）與 explanation。
// 每堂課另有 details（概念／為什麼／步驟／對照表／常見錯誤／小提醒）、
// exercises（範例＋空白實作題）與 annotatedExample（範例程式碼逐行說明）。

// 課程資料型別（寬鬆宣告；內容一字不動，見下方 STAGES / LESSONS）。
export interface Stage {
  id: string;
  title: string;
  description: string;
}

export interface CheckRule {
  id: string;
  label: string;
  pattern: string;
  hint: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export interface LessonDetail {
  kind: string;
  title: string;
  body?: string;
  items?: string[];
  headers?: string[];
  rows?: string[][];
}

export interface Exercise {
  id: string;
  title: string;
  scenario: string;
  exampleCode: string;
  exampleNote: string;
  starterCode: string;
  checks: CheckRule[];
  solution: string;
}

export interface AnnotatedLine {
  note?: string;
  fn?: string;
}

export interface AnnotatedFunction {
  name: string;
  summary: string;
}

export interface AnnotatedExample {
  code: string;
  lines: AnnotatedLine[];
  functions: AnnotatedFunction[];
}

export interface Lesson {
  id: string;
  stageId?: string;
  number?: number;
  title?: string;
  summary?: string;
  content?: string[];
  starterCode?: string;
  checks?: CheckRule[];
  quiz?: QuizQuestion[];
  simulation?: string | null;
  details?: LessonDetail[];
  exercises?: Exercise[];
  annotatedExample?: AnnotatedExample;
}

export const STAGES: Stage[] = [
  {
    "id": "java",
    "title": "階段一：Java 基礎",
    "description": "從零開始：變數、條件、迴圈、類別與物件，寫出第一支 Java 程式。"
  },
  {
    "id": "wpilib",
    "title": "階段二：WPILib 基礎",
    "description": "認識 WPILib 2026 專案結構、TimedRobot 生命週期、馬達與控制器，以及用 Git 做版本控制。"
  },
  {
    "id": "command",
    "title": "階段三：Command-Based",
    "description": "Subsystem 與 Command 的分工、排程器、按鈕綁定與指令組合。"
  },
  {
    "id": "sensors",
    "title": "階段四：感測器與 PID",
    "description": "編碼器、陀螺儀、Limelight 視覺感測，搭配 PID 讓機器人穩定又精準。"
  },
  {
    "id": "infinite-recharge",
    "title": "階段五：2020 Infinite Recharge 實作",
    "description": "以 2020 Infinite Recharge 為主題，整合射手、飛輪、自動模式與瞄準。"
  }
];

export const LESSONS: Lesson[] = [
  {
    "id": "java-1",
    "stageId": "java",
    "number": 1,
    "title": "Java 入門：變數與型別",
    "summary": "認識 int、double、boolean、String，學會宣告變數並印出結果。",
    "content": [
      "寫程式的第一步不是背語法，而是學會把現實世界裡的數量變成程式看得懂的資料。球有幾顆、飛輪轉多快、現在有沒有球可以射，這些都是資料，先把它們存進變數，程式才有辦法幫你做判斷。",
      "變數就像一個貼了標籤的盒子，標籤寫的是名字，盒子裡裝的是值。宣告變數時要同時告訴程式兩件事：這個盒子要裝哪一種東西，以及盒子叫什麼名字。型別寫錯了，程式寧願報錯也不會幫你猜。",
      "整數用 int，小數用 double。比賽分數、球數、圈數這種不會出現小數點的數量用 int；速度、角度、電壓這種需要小數的量就用 double。把小數直接存進 int，程式連編譯都不會通過，必須寫成 (int) 加上明確轉型，轉型後才會把小數部分截斷（不四捨五入），這是新手最常踩到的坑。",
      "真假值用 boolean，只有兩種可能：成立或不成立。射手轉速夠不夠、感測器有沒有看到目標、比賽是不是開始了，這類是非題都用 boolean 來記錄，後面學條件判斷時會一直用到它。",
      "文字用 String，開頭大寫是因為它是一個類別，而不是基本型別。隊伍名稱、場上狀態、主控台要印出的訊息都是文字，記得用雙引號包起來，單引號在 Java 裡是另外一種東西。",
      "宣告變數的寫法固定是先寫型別、再寫名字、最後給初始值，例如把球數設為三顆。養成宣告時就給初始值的習慣，程式才不會在你還沒放東西進盒子之前就急著把它拿出來用。",
      "變數的名字要讓人一眼看懂它在裝什麼。球數就叫球數的意思，射手速度就叫射手速度的意思，用小寫開頭、第二個字起大寫的駝峰式寫法。名字取得好，程式碼幾乎可以當成中文說明來讀。",
      "同一個變數可以換值，但不能換型別。球數一開始是三顆，射進一顆就變兩顆，這很正常；但一個裝整數的盒子不能突然改裝文字，程式會直接拒絕。這種嚴格其實是在保護你，避免比賽現場出現難以解釋的怪數字。",
      "把結果印出來是最基本的除錯方法。程式跑起來不如預期時，先印出關鍵變數的值，看看程式眼中的世界跟你想像的差在哪裡，再決定下一步要改哪裡。很多問題印出來就現形了。",
      "型別、命名、初始值、印出結果，這四件事就是這一課的全部。不要急著一次記住所有型別，先把整數、小數、真假值、文字這四種用熟，後面遇到新東西時，你會發現它們只是同樣規則的延伸。"
    ],
    "starterCode": `public class Lesson1 {
    public static void main(String[] args) {
        // 練習：宣告一個 int 型別的變數 ballCount，初始值設為 3
        // 練習：宣告一個 double 型別的變數 shooterSpeed，初始值設為 0.8
        // 練習：用 System.out.println 印出這兩個變數
    }
}`,
    "checks": [
      {
        "id": "c1",
        "label": "宣告 int 型別變數 ballCount",
        "pattern": "int\\s+ballCount\\s*=\\s*[^;]+;",
        "hint": "寫一行 int ballCount = 3; 宣告整數變數。"
      },
      {
        "id": "c2",
        "label": "宣告 double 型別變數 shooterSpeed",
        "pattern": "double\\s+shooterSpeed\\s*=\\s*[^;]+;",
        "hint": "寫一行 double shooterSpeed = 0.8; 宣告小數變數。"
      },
      {
        "id": "c3",
        "label": "使用 System.out.println 印出結果",
        "pattern": "System\\.out\\.println\\s*\\([^;]*\\);",
        "hint": "在結尾加上 System.out.println(ballCount); 之類的輸出。"
      }
    ],
    "quiz": [
      {
        "question": "下列哪一個是 Java 的整數型別？",
        "options": [
          "int",
          "float",
          "String",
          "char[]"
        ],
        "answerIndex": 0,
        "explanation": "int 是整數型別；double、float 是小數，String 是文字。"
      },
      {
        "question": "System.out.println 的作用是什麼？",
        "options": [
          "把程式編譯成機器碼",
          "把文字印到主控台",
          "建立一個新檔案",
          "連接馬達"
        ],
        "answerIndex": 1,
        "explanation": "println 會把內容輸出到主控台，是最常用的除錯手段。"
      }
    ],
    "simulation": null,
    "details": [
      {
        "kind": "concept",
        "title": "型別是什麼",
        "body": "型別是程式跟你約定好的規則：這個變數只能裝某一種資料。整數、小數、真假值、文字各有各的型別，程式會照型別決定它可以怎麼運算、佔多少空間。先選對型別，後面的運算才不會出現奇怪的結果。"
      },
      {
        "kind": "table",
        "title": "四種常用型別對照",
        "headers": [
          "型別",
          "裝什麼",
          "例子",
          "比賽場上的用途"
        ],
        "rows": [
          [
            "整數",
            "沒有小數點的數量",
            "球數、得分、圈數",
            "記錄目前手上有幾顆球"
          ],
          [
            "小數",
            "帶小數點的數值",
            "速度、角度、電壓",
            "設定飛輪目標轉速或馬達輸出"
          ],
          [
            "真假值",
            "成立或不成立",
            "是否就緒、是否看到目標",
            "判斷射手能不能射球"
          ],
          [
            "文字",
            "一段文字訊息",
            "隊伍名稱、狀態訊息",
            "在主控台印出目前的狀態"
          ]
        ]
      },
      {
        "kind": "why",
        "title": "為什麼 Java 要規定型別",
        "body": "如果程式不規定型別，球數跟速度很容易在計算中混在一起，比賽現場才發現數字錯了就來不及了。強型別等於在寫程式時就先幫你檢查一次，錯在寫程式的時候被抓到，總比錯在比賽場上好。"
      },
      {
        "kind": "mistake",
        "title": "常見錯誤：把小數存進整數",
        "body": "把 0.8 存進整數變數，程式不會幫你四捨五入，而是直接報錯或截斷。飛輪速度、馬達輸出這類一定有小數的量，從一開始就要用小數型別宣告，不要等到算出怪數字才回頭找原因。"
      },
      {
        "kind": "tip",
        "title": "小提醒：宣告就給初始值",
        "body": "宣告變數時順手給一個合理的初始值，例如球數從零開始、速度從零開始。這個習慣可以避免程式用到還沒設定過的變數，也讓讀程式的人一眼就知道這個變數的起點是什麼。"
      }
    ],
    "exercises": [
      {
        "id": "ex1",
        "title": "記錄球數與射手速度",
        "scenario": "比賽開始前，場上準備了三顆球，射手速度預設為零點八。請用變數把這兩個數字存起來，再印到主控台確認。",
        "exampleCode": `public class BallRecord {
    public static void main(String[] args) {
        int ballCount = 3;
        double shooterSpeed = 0.8;
        System.out.println(ballCount);
        System.out.println(shooterSpeed);
    }
}`,
        "exampleNote": "範例示範先宣告整數與小數變數，再用印出指令把兩個值顯示在主控台上確認。",
        "starterCode": `public class BallRecord {
    public static void main(String[] args) {
        // 練習：宣告一個整數變數來記錄目前的球數
        // 練習：宣告一個小數變數來記錄射手速度
        // 練習：把上面兩個變數印出來確認數值正確
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "宣告整數變數記錄球數",
            "pattern": "int\\s+ballCount\\s*=\\s*[^;]+;",
            "hint": "宣告一個整數變數來記錄球數並給它初始值。"
          },
          {
            "id": "c2",
            "label": "宣告小數變數記錄射手速度",
            "pattern": "double\\s+shooterSpeed\\s*=\\s*[^;]+;",
            "hint": "宣告一個小數變數來記錄射手速度並給它初始值。"
          },
          {
            "id": "c3",
            "label": "印出變數的值",
            "pattern": "System\\.out\\.println\\s*\\([^;]*\\);",
            "hint": "用印出指令把變數的值顯示在主控台上。"
          }
        ],
        "solution": `public class BallRecord {
    public static void main(String[] args) {
        int ballCount = 3;
        double shooterSpeed = 0.8;
        System.out.println(ballCount);
        System.out.println(shooterSpeed);
    }
}`
      },
      {
        "id": "ex2",
        "title": "算出平均得分",
        "scenario": "三場比賽總共得到一百二十分，請算出平均每場得幾分。注意總分是整數，平均可能出現小數，要先把型別處理好再相除。",
        "exampleCode": `public class AverageScore {
    public static void main(String[] args) {
        int totalScore = 120;
        int games = 3;
        double average = (double) totalScore / games;
        System.out.println(average);
    }
}`,
        "exampleNote": "範例示範整數相除之前先轉換型別，否則小數部分會被丟掉，平均分就會算錯。",
        "starterCode": `public class AverageScore {
    public static void main(String[] args) {
        // 練習：宣告兩個整數變數分別記錄總分與場次
        // 練習：算出平均分並存進一個小數變數
        // 練習：把平均分印出來確認結果
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "宣告整數變數記錄總分",
            "pattern": "int\\s+totalScore\\s*=\\s*[^;]+;",
            "hint": "宣告一個整數變數記錄總分，例如一百二十分。"
          },
          {
            "id": "c2",
            "label": "把平均存進小數變數",
            "pattern": "double\\s+average\\s*=\\s*[^;]+;",
            "hint": "宣告一個小數變數來裝平均分，並把計算結果存進去。"
          },
          {
            "id": "c3",
            "label": "相除前先轉換型別",
            "pattern": "\\(double\\)\\s*\\w+\\s*/",
            "hint": "相除之前先把其中一個整數轉成小數，否則小數部分會被丟掉。"
          },
          {
            "id": "c4",
            "label": "印出平均分",
            "pattern": "System\\.out\\.println\\s*\\([^;]*\\);",
            "hint": "用印出指令把平均分顯示出來。"
          }
        ],
        "solution": `public class AverageScore {
    public static void main(String[] args) {
        int totalScore = 120;
        int games = 3;
        double average = (double) totalScore / games;
        System.out.println(average);
    }
}`
      },
      {
        "id": "ex3",
        "title": "判斷射手是否就緒",
        "scenario": "飛輪目前轉速是三千兩百轉，射球門檻是三千轉。請用一個真假值變數記錄射手是否已經就緒，再印出來看看。",
        "exampleCode": `public class ShooterReady {
    public static void main(String[] args) {
        int rpm = 3200;
        boolean isReady = rpm >= 3000;
        System.out.println(isReady);
    }
}`,
        "exampleNote": "範例示範把比較運算的結果直接存進真假值變數，之後只要看這個變數就知道能不能射球。",
        "starterCode": `public class ShooterReady {
    public static void main(String[] args) {
        // 練習：宣告一個整數變數記錄目前轉速
        // 練習：宣告一個真假值變數記錄射手是否就緒
        // 練習：把就緒狀態印出來確認
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "宣告整數變數記錄轉速",
            "pattern": "int\\s+rpm\\s*=\\s*[^;]+;",
            "hint": "宣告一個整數變數記錄目前的飛輪轉速。"
          },
          {
            "id": "c2",
            "label": "用真假值記錄是否就緒",
            "pattern": "boolean\\s+isReady\\s*=\\s*[^;]+;",
            "hint": "宣告一個真假值變數，並把比較的結果存進去。"
          },
          {
            "id": "c3",
            "label": "比較轉速是否達到門檻",
            "pattern": ">=\\s*3000",
            "hint": "用大於等於比較目前轉速與三千轉的門檻。"
          },
          {
            "id": "c4",
            "label": "印出就緒狀態",
            "pattern": "System\\.out\\.println\\s*\\([^;]*\\);",
            "hint": "用印出指令把就緒狀態顯示出來。"
          }
        ],
        "solution": `public class ShooterReady {
    public static void main(String[] args) {
        int rpm = 3200;
        boolean isReady = rpm >= 3000;
        System.out.println(isReady);
    }
}`
      }
    ],
    "annotatedExample": {
      "title": "逐行讀懂：記錄球數的小程式",
      "code": `public class BallCounter {
    public static void main(String[] args) {
        int ballCount = 3;
        double shooterSpeed = 0.8;
        boolean hasBall = ballCount > 0;
        String teamName = "FRC 10192";
        System.out.println("球數：" + ballCount);
        System.out.println("射手速度：" + shooterSpeed);
        System.out.println("有球可以射：" + hasBall);
        System.out.println("隊伍：" + teamName);
    }
}`,
      "lines": [
        {
          "note": "宣告一個公開類別，類別名稱就是這支程式的名字。"
        },
        {
          "note": "程式的進入點，執行時會從這裡開始跑。",
          "fn": "main"
        },
        {
          "note": "宣告一個整數變數來記錄球數，初始值設為三顆。"
        },
        {
          "note": "宣告一個小數變數來記錄射手速度，初始值設為零點八。"
        },
        {
          "note": "宣告一個真假值變數，球數大於零就代表手上有球。"
        },
        {
          "note": "宣告一個文字變數來記錄隊伍名稱，文字要用雙引號包起來。"
        },
        {
          "note": "把球數印到主控台，文字後面接上變數的值。"
        },
        {
          "note": "把射手速度印到主控台，確認小數有正確存進去。"
        },
        {
          "note": "把有沒有球的判斷結果印出來，看看真假值長什麼樣子。"
        },
        {
          "note": "把隊伍名稱印出來，確認文字變數的內容。"
        },
        {
          "note": "主程式的右大括號，代表進入點在這裡結束。"
        },
        {
          "note": "類別的右大括號，代表整支程式在這裡結束。"
        }
      ],
      "functions": [
        {
          "name": "main",
          "summary": "程式的進入點，負責宣告四種型別的變數並把它們印出來，讓學員一次看到整數、小數、真假值與文字的寫法與顯示結果。"
        }
      ]
    }
  },
  {
    "id": "java-2",
    "stageId": "java",
    "number": 2,
    "title": "條件與迴圈",
    "summary": "用 if / else 做判斷，用 for / while 重複執行，寫出會思考的程式。",
    "content": [
      "程式之所以比計算機厲害，是因為它會自己做決定。球夠不夠、轉速夠不夠、感測器有沒有看到目標，這些問題的答案會改變程式接下來要做什麼，而做決定的工具就是條件判斷。",
      "條件判斷的核心只有一句話：如果條件成立，就做這件事，否則做另外一件事。條件本身一定要是一個是非題，答案只能是成立或不成立，程式沒有模稜兩可的空間。",
      "比較運算子就是用來出是非題的工具。大於、小於、等於、不等於，把兩個數字或變數拿來比較，結果就是一個真假值。等於要寫兩個等號，一個等號在程式裡是把值存進變數，意思完全不同。",
      "一個 if 只處理兩種情況，現實卻常常有三種以上。球數大於五顆是一種打法，三到五顆是另一種，少於三顆又是一種，這時候就用 else if 一路往下問，最後的 else 負責接住前面都沒問到的情況。",
      "條件寫得越多，越要小心順序。程式會從上往下一個一個問，問到成立的就停下來，不會繼續往下問。所以範圍最大的條件不能寫在最前面，否則後面的條件永遠沒有機會被問到。",
      "迴圈是讓程式重複做事的工具。重複取球五次、連續印出五個數字、反覆檢查感測器直到看到目標，這些重複的動作不需要寫五次一樣的程式碼，寫一個迴圈就能交代清楚。",
      "for 迴圈適合次數已知的工作。括號裡的三個部分分別是起點、繼續的條件、每跑一次要怎麼變化，寫在一起一眼就能看出這個迴圈會跑幾次，跑完會停在哪裡。",
      "while 迴圈適合條件型的工作。感測器還沒觸發就繼續前進、轉速還沒達標就繼續加速，這類不知道要跑幾次、只知道什麼時候該停的工作，用 while 寫起來最自然。",
      "迴圈裡面可以再放條件判斷，條件判斷裡面也可以再放迴圈。飛輪每加速一次就檢查一次轉速夠不夠，夠了就跳出迴圈開始射球，這種組合在機器人程式裡每天都會出現。",
      "最常見的迴圈錯誤有兩個：忘記讓條件有機會變成不成立，程式就永遠跑不完；以及差一錯誤，應該跑五次卻跑了四次或六次。寫完迴圈先在心裡跑一次，確認起點、終點與每一次的變化都合理。"
    ],
    "starterCode": `public class Lesson2 {
    public static void main(String[] args) {
        int ballCount = 5;
        // 練習：用 if 判斷 ballCount 是否大於 0，大於 0 就印出 "有球可以射"
        // 練習：用 for 迴圈印出 1 到 5 的數字
    }
}`,
    "checks": [
      {
        "id": "c1",
        "label": "使用 if 判斷 ballCount",
        "pattern": "if\\s*\\(\\s*ballCount\\s*>",
        "hint": "寫 if (ballCount > 0) { ... } 做判斷。"
      },
      {
        "id": "c2",
        "label": "使用 for 迴圈",
        "pattern": "for\\s*\\(",
        "hint": "寫一個 for (int i = 1; i <= 5; i++) 迴圈。"
      },
      {
        "id": "c3",
        "label": "迴圈內使用 println",
        "pattern": "System\\.out\\.println\\s*\\(",
        "hint": "在迴圈裡用 println 印出目前的數字。"
      }
    ],
    "quiz": [
      {
        "question": "if 後面括號裡的條件必須是什麼型別？",
        "options": [
          "int",
          "boolean",
          "String",
          "double"
        ],
        "answerIndex": 1,
        "explanation": "條件運算的結果必須是 boolean，才能決定走哪一條分支。"
      },
      {
        "question": "已知要重複 5 次，最適合用哪一種迴圈？",
        "options": [
          "while",
          "for",
          "do-while 搭配亂數",
          "遞迴"
        ],
        "answerIndex": 1,
        "explanation": "次數已知時 for 迴圈最清楚；while 適合條件型重複。"
      }
    ],
    "simulation": null,
    "details": [
      {
        "kind": "concept",
        "title": "條件一定要是非題",
        "body": "if 後面括號裡放的必須是真假值，例如球數大於零、轉速達到門檻。放一個整數進去程式會直接報錯，因為它不知道三這個數字到底算成立還是不成立。先想清楚要問什麼問題，再把問題寫成比較運算。"
      },
      {
        "kind": "table",
        "title": "for 與 while 怎麼選",
        "headers": [
          "情況",
          "適合的迴圈",
          "原因"
        ],
        "rows": [
          [
            "重複次數事先知道",
            "for",
            "起點、條件、變化寫在一起，一眼看得出跑幾次"
          ],
          [
            "不知道要跑幾次，只知道何時該停",
            "while",
            "只要條件成立就繼續，停的時機由條件決定"
          ],
          [
            "每跑一次都要檢查一次狀態",
            "兩種都可以，視情況搭配 if",
            "迴圈管重複，條件判斷管每一次的檢查"
          ]
        ]
      },
      {
        "kind": "steps",
        "title": "寫一個迴圈的檢查步驟",
        "items": [
          "先決定迴圈要跑幾次，或在什麼條件下該停。",
          "寫出起點，也就是迴圈變數一開始的值。",
          "寫出繼續的條件，確認這個條件最後一定會變成不成立。",
          "在迴圈裡寫出每跑一次要做的事情，以及讓變數往終點靠近的變化。",
          "在心裡跑一次：第一次、第二次、最後一次的值分別是什麼。"
        ]
      },
      {
        "kind": "mistake",
        "title": "常見錯誤：用一個等號做比較",
        "body": "在 if 裡寫一個等號，意思是把值存進變數，而不是比較兩個值是否相等。寫在數字變數上時，指派結果是數字、不能當條件，程式會直接報錯；但寫在真假值變數上時，指派結果本身就是真假值，程式會編譯通過並照指派後的值走分支，是最危險的靜默錯誤。比較相等一定要寫兩個等號，這是新手最常寫錯、也最容易一眼漏看的地方。"
      },
      {
        "kind": "tip",
        "title": "小提醒：先想停的條件再寫迴圈",
        "body": "動手寫迴圈之前，先用一句中文說清楚它什麼時候該停。停的條件說不清楚，程式就很可能停不下來。先想清楚終點，再寫起點與過程，迴圈就不容易寫成無窮迴圈。"
      }
    ],
    "exercises": [
      {
        "id": "ex1",
        "title": "依分數給出不同評價",
        "scenario": "一場比賽得到八十五分，請寫程式判斷：九十分以上印出優秀，六十分以上印出及格，其他情況印出需要加強。分數的門檻要用條件判斷一層一層問。",
        "exampleCode": `public class ScoreGrade {
    public static void main(String[] args) {
        int score = 85;
        if (score >= 90) {
            System.out.println("優秀");
        } else if (score >= 60) {
            System.out.println("及格");
        } else {
            System.out.println("需要加強");
        }
    }
}`,
        "exampleNote": "範例示範用條件鏈把分數分成三個區間，程式從上往下問，問到成立的區間就停下來。",
        "starterCode": `public class ScoreGrade {
    public static void main(String[] args) {
        // 練習：宣告一個整數變數記錄本次分數
        // 練習：用條件判斷依分數區間印出不同評價
        // 練習：記得處理分數較低的情況也要有對應的評價
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "用條件判斷分數是否達標",
            "pattern": "if\\s*\\(\\s*score\\s*>=",
            "hint": "用條件判斷比較分數與門檻，例如九十分以上算優秀。"
          },
          {
            "id": "c2",
            "label": "用否則如果處理中間區間",
            "pattern": "else\\s+if",
            "hint": "在第一個條件之後加上否則如果，處理中間的分數區間。"
          },
          {
            "id": "c3",
            "label": "用否則接住其餘情況",
            "pattern": "\\}\\s*else\\s*\\{",
            "hint": "最後加上否則分支，接住前面條件都不成立的情況。"
          },
          {
            "id": "c4",
            "label": "印出評價結果",
            "pattern": "System\\.out\\.println\\s*\\(",
            "hint": "每個分支裡都要用印出指令顯示對應的評價。"
          }
        ],
        "solution": `public class ScoreGrade {
    public static void main(String[] args) {
        int score = 85;
        if (score >= 90) {
            System.out.println("優秀");
        } else if (score >= 60) {
            System.out.println("及格");
        } else {
            System.out.println("需要加強");
        }
    }
}`
      },
      {
        "id": "ex2",
        "title": "用迴圈累加五顆球的分數",
        "scenario": "每顆球可以得到十分，場上有五顆球。請用迴圈一顆一顆累加總分，每加一顆就印出目前的總分，最後確認總分是不是五十分。",
        "exampleCode": `public class TotalScore {
    public static void main(String[] args) {
        int totalScore = 0;
        for (int i = 1; i <= 5; i++) {
            totalScore = totalScore + 10;
            System.out.println(totalScore);
        }
    }
}`,
        "exampleNote": "範例示範用已知次數的迴圈重複累加，迴圈變數從一數到五，總分每輪增加十分。",
        "starterCode": `public class TotalScore {
    public static void main(String[] args) {
        // 練習：宣告一個整數變數記錄目前總分
        // 練習：用迴圈重複五次，每次把一顆球的分數加進總分
        // 練習：在迴圈裡把目前總分印出來
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "使用已知次數的迴圈",
            "pattern": "for\\s*\\(",
            "hint": "用已知次數的迴圈重複五次，例如從一數到五。"
          },
          {
            "id": "c2",
            "label": "迴圈內累加總分",
            "pattern": "totalScore\\s*=\\s*totalScore\\s*\\+\\s*10|totalScore\\s*\\+=\\s*10",
            "hint": "在迴圈裡把每顆球的分數加進總分變數。"
          },
          {
            "id": "c3",
            "label": "迴圈內印出總分",
            "pattern": "System\\.out\\.println\\s*\\(",
            "hint": "在迴圈裡用印出指令顯示目前的總分。"
          }
        ],
        "solution": `public class TotalScore {
    public static void main(String[] args) {
        int totalScore = 0;
        for (int i = 1; i <= 5; i++) {
            totalScore = totalScore + 10;
            System.out.println(totalScore);
        }
    }
}`
      },
      {
        "id": "ex3",
        "title": "飛輪加速直到達標",
        "scenario": "飛輪目前轉速是零，目標是三千轉，每加速一次增加五百轉。請用條件型迴圈反覆加速，每次都印出目前轉速，直到轉速達到目標為止。",
        "exampleCode": `public class SpinUp {
    public static void main(String[] args) {
        int rpm = 0;
        while (rpm < 3000) {
            rpm = rpm + 500;
            System.out.println(rpm);
        }
    }
}`,
        "exampleNote": "範例示範用條件型迴圈處理不知道要跑幾次的工作，轉速每輪增加五百，達到目標就自動停下來。",
        "starterCode": `public class SpinUp {
    public static void main(String[] args) {
        // 練習：宣告一個整數變數記錄目前轉速
        // 練習：用條件型迴圈反覆加速，直到轉速達到目標
        // 練習：在迴圈裡把目前轉速印出來
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "使用條件型迴圈",
            "pattern": "while\\s*\\(\\s*rpm\\s*<",
            "hint": "用條件型迴圈判斷轉速還沒達到目標就繼續加速。"
          },
          {
            "id": "c2",
            "label": "迴圈內增加轉速",
            "pattern": "rpm\\s*=\\s*rpm\\s*\\+\\s*500|rpm\\s*\\+=\\s*500",
            "hint": "在迴圈裡讓轉速每次增加五百轉。"
          },
          {
            "id": "c3",
            "label": "迴圈內印出轉速",
            "pattern": "System\\.out\\.println\\s*\\(",
            "hint": "在迴圈裡用印出指令顯示目前的轉速。"
          }
        ],
        "solution": `public class SpinUp {
    public static void main(String[] args) {
        int rpm = 0;
        while (rpm < 3000) {
            rpm = rpm + 500;
            System.out.println(rpm);
        }
    }
}`
      }
    ],
    "annotatedExample": {
      "title": "逐行讀懂：累加分數再判斷是否達標",
      "code": `public class ScoreLoop {
    public static void main(String[] args) {
        int totalScore = 0;
        for (int i = 1; i <= 5; i++) {
            totalScore = totalScore + 10;
            System.out.println("第 " + i + " 顆球，總分：" + totalScore);
        }
        if (totalScore >= 40) {
            System.out.println("達標，可以挑戰高分目標");
        } else {
            System.out.println("還差一點，繼續加油");
        }
    }
}`,
      "lines": [
        {
          "note": "宣告一個公開類別，類別名稱就是這支程式的名字。"
        },
        {
          "note": "程式的進入點，執行時會從這裡開始跑。",
          "fn": "main"
        },
        {
          "note": "宣告一個整數變數來記錄總分，一開始先設為零。"
        },
        {
          "note": "用已知次數的迴圈從一數到五，代表五顆球一顆一顆處理。"
        },
        {
          "note": "每顆球加十分，把新的總分存回原本的變數裡。"
        },
        {
          "note": "印出這是第幾顆球，以及累加到目前為止的總分。"
        },
        {
          "note": "迴圈的右大括號，五次跑完之後會跳到下一行。"
        },
        {
          "note": "用條件判斷問總分有沒有達到四十分的門檻。"
        },
        {
          "note": "條件成立時印出達標的訊息，鼓勵去挑戰更高分的目標。"
        },
        {
          "note": "否則分支的開頭，條件不成立時會走進這裡。"
        },
        {
          "note": "條件不成立時印出還差一點的訊息，提醒繼續加油。"
        },
        {
          "note": "條件判斷的右大括號，代表這次判斷在這裡結束。"
        },
        {
          "note": "主程式的右大括號，代表進入點在這裡結束。"
        },
        {
          "note": "類別的右大括號，代表整支程式在這裡結束。"
        }
      ],
      "functions": [
        {
          "name": "main",
          "summary": "程式的進入點，先用迴圈把五顆球的分數一顆一顆加進總分，再用條件判斷檢查總分是否達標，示範迴圈與條件判斷如何搭配使用。"
        }
      ]
    }
  },
  {
    "id": "java-3",
    "stageId": "java",
    "number": 3,
    "title": "類別與物件",
    "summary": "把機器人的功能包成類別：屬性是狀態，方法是行為。",
    "content": [
      "前兩課學的變數與迴圈可以解決小問題，但機器人有太多東西要管：飛輪轉速、球數、底盤速度、感測器狀態，全部寫在同一個地方很快就會亂成一團。類別就是用來把相關的東西收進同一個盒子裡的工具。",
      "類別是一張藍圖，物件是照藍圖做出來的實體。藍圖上寫著這個東西有哪些狀態、會做哪些事，實體則是真正拿來用的那一個。同一張射手藍圖可以做出兩個射手物件，它們的轉速各自獨立，互不干擾。",
      "屬性就是物件的狀態。飛輪目前轉速是多少、球數還剩幾顆、底盤現在朝哪個方向，這些會隨時間改變的數字都適合寫成屬性，存在物件身上，而不是散落在程式各處的變數裡。",
      "方法就是物件的行為。射球、加速、停止、回報轉速，這些動作都寫成方法，要做的時候就請物件執行它。把行為寫在物件身上，程式讀起來就像在指揮一台機器人，而不是在操作一堆零散的數字。",
      "建構子是在建立物件時自動跑一次的特殊方法，負責把屬性設定成合理的初始狀態。飛輪一建立轉速就是零、球數一建立就是零，這些起點都該寫在建構子裡，而不是等到用到的時候才想起來要設定。",
      "封裝的意思是把屬性藏起來，只留方法當作對外的窗口。轉速不應該讓程式任何地方都能直接改寫，否則有人不小心把轉速設成負數，機器人就會出現難以解釋的行為。想改轉速就走設定方法，方法裡面可以順便檢查數值合不合理。",
      "同一個類別可以建立很多個物件，每個物件都有自己的一份屬性。兩台射手的轉速可以不同，兩個計球器的球數也可以不同，這正是物件好用的地方：藍圖只有一份，實體可以有很多個。",
      "設計類別時先問兩個問題：這個東西需要記住什麼狀態，以及這個東西需要會做什麼事。狀態變成屬性，行為變成方法，問清楚這兩個問題，類別的長相就八九不離十了。",
      "方法裡面也可以使用條件與迴圈。射球方法裡先判斷轉速夠不夠，夠了才印出發射訊息；加速方法裡用迴圈慢慢把轉速加上去。前面學的東西不是白學的，它們會在方法裡面繼續發揮作用。",
      "這一課的目標不是背下術語，而是開始用物件的角度看機器人。飛輪是一個物件，底盤是一個物件，感測器也是一個物件，每個物件管好自己的狀態與行為，整台機器人的程式就會變得清楚、好改、好除錯。"
    ],
    "starterCode": `public class Shooter {
    private double rpm = 0;

    // 練習：寫一個 public 方法 setRpm，接收一個 double 參數並存到 rpm
    // 練習：寫一個 public 方法 getRpm，回傳目前的 rpm
    // 練習：寫一個 public 方法 shoot，條件是 rpm 大於 3000 時印出 "發射！"
}`,
    "checks": [
      {
        "id": "c1",
        "label": "定義 setRpm 方法",
        "pattern": "(public\\s+)?void\\s+setRpm\\s*\\(\\s*double",
        "hint": "寫 public void setRpm(double targetRpm) { this.rpm = targetRpm; }。"
      },
      {
        "id": "c2",
        "label": "定義 getRpm 方法",
        "pattern": "double\\s+getRpm\\s*\\(\\s*\\)",
        "hint": "寫 public double getRpm() { return rpm; }。"
      },
      {
        "id": "c3",
        "label": "shoot 方法內有條件判斷",
        "pattern": "if\\s*\\(\\s*rpm\\s*>=",
        "hint": "在 shoot 裡寫 if (rpm >= 3000) 判斷轉速是否足夠。"
      }
    ],
    "quiz": [
      {
        "question": "類別與物件的關係，最貼切的比喻是？",
        "options": [
          "藍圖與實體房屋",
          "食譜與調味料",
          "地圖與指南針",
          "電池與電線"
        ],
        "answerIndex": 0,
        "explanation": "類別是藍圖，物件是依藍圖建立出來的實體，可以有很多個。"
      },
      {
        "question": "把屬性設為 private、再用 public 方法存取，稱為什麼？",
        "options": [
          "繼承",
          "多型",
          "封裝",
          "抽象"
        ],
        "answerIndex": 2,
        "explanation": "封裝是把內部狀態藏起來，只透過公開方法操作，避免被任意改動。"
      }
    ],
    "simulation": null,
    "details": [
      {
        "kind": "concept",
        "title": "類別與物件的差別",
        "body": "類別是藍圖，只描述一個東西應該長什麼樣子，本身不會動；物件是照藍圖建立出來的實體，真的拿著狀態在做事。寫 class 是在畫藍圖，寫 new 是在照藍圖做出一個可以用的東西。"
      },
      {
        "kind": "table",
        "title": "屬性、方法、建構子對照",
        "headers": [
          "部分",
          "是什麼",
          "例子"
        ],
        "rows": [
          [
            "屬性",
            "物件要記住的狀態",
            "飛輪目前轉速、目前球數"
          ],
          [
            "方法",
            "物件會做的行為",
            "射球、加速、回報轉速"
          ],
          [
            "建構子",
            "建立物件時跑一次的設定",
            "把轉速與球數初始化為零"
          ]
        ]
      },
      {
        "kind": "why",
        "title": "為什麼要把屬性藏起來",
        "body": "如果任何地方都能直接改轉速，總有一天會有人在不對的時機把轉速改成奇怪的數字，而且很難追查是誰改的。把屬性設為不公開、只透過方法存取，等於在門口放一個守衛，所有改動都得經過檢查，程式出錯時也更容易找到原因。"
      },
      {
        "kind": "mistake",
        "title": "常見錯誤：忘了建立物件就使用它",
        "body": "宣告了一個物件變數卻沒有用建立物件的方式給它值，程式一執行方法就會出錯。宣告只是準備一個位置，放進真正的物件才算完成。看到相關的錯誤訊息時，先檢查物件到底有沒有真的被建立出來。"
      },
      {
        "kind": "tip",
        "title": "小提醒：一個類別只管一件事",
        "body": "射手類別只管射球相關的狀態與行為，底盤類別只管移動，不要把所有功能都塞進同一個類別。一個類別只管一件事，程式才好讀、好測、好分工，比賽現場要改也改得快。"
      }
    ],
    "exercises": [
      {
        "id": "ex1",
        "title": "完成射手類別的存取方法",
        "scenario": "射手類別已經有一個記錄轉速的屬性，但還缺設定與讀取轉速的方法。請補上兩個方法：一個負責接收目標轉速並存起來，另一個負責把目前轉速回傳給呼叫的人。",
        "exampleCode": `public class Shooter {
    private double rpm = 0;

    public Shooter() {
        rpm = 0;
    }

    public void setRpm(double targetRpm) {
        rpm = targetRpm;
    }

    public double getRpm() {
        return rpm;
    }
}`,
        "exampleNote": "範例示範屬性保持不公開，設定方法負責把傳進來的值存進屬性，讀取方法負責把屬性的值回傳出去。",
        "starterCode": `public class Shooter {
    private double rpm = 0;

    // 練習：寫一個公開方法負責設定目前轉速
    // 練習：寫一個公開方法負責回傳目前轉速
}`,
        "checks": [
          {
            "id": "c1",
            "label": "定義設定轉速的方法",
            "pattern": "(public\\s+)?void\\s+setRpm\\s*\\(\\s*double",
            "hint": "寫一個公開方法負責設定轉速，接收一個小數參數。"
          },
          {
            "id": "c2",
            "label": "設定方法把值存進屬性",
            "pattern": "rpm\\s*=\\s*targetRpm",
            "hint": "在設定方法裡把傳進來的值存進記錄轉速的屬性。"
          },
          {
            "id": "c3",
            "label": "定義讀取轉速的方法",
            "pattern": "double\\s+getRpm\\s*\\(\\s*\\)",
            "hint": "寫一個公開方法負責回傳目前轉速，回傳型別是小數。"
          },
          {
            "id": "c4",
            "label": "讀取方法回傳屬性值",
            "pattern": "return\\s+rpm",
            "hint": "在讀取方法裡用回傳指令把轉速的值交還給呼叫的人。"
          },
          {
            "id": "c5",
            "label": "寫建構子初始化轉速",
            "pattern": "public\\s+Shooter\\s*\\(\\s*\\)",
            "hint": "寫一個建構子，在建立物件時把轉速初始化為零。"
          }
        ],
        "solution": `public class Shooter {
    private double rpm = 0;

    public Shooter() {
        rpm = 0;
    }

    public void setRpm(double targetRpm) {
        rpm = targetRpm;
    }

    public double getRpm() {
        return rpm;
    }
}`
      },
      {
        "id": "ex2",
        "title": "計球器：進球與查詢",
        "scenario": "場上需要一個計球器，記錄目前手上有幾顆球。請寫一個類別：屬性記錄球數，進球方法讓球數加一，查詢方法回傳目前的球數。",
        "exampleCode": `public class BallCounter {
    private int count = 0;

    public void addBall() {
        count = count + 1;
    }

    public int getCount() {
        return count;
    }
}`,
        "exampleNote": "範例示範用屬性記住球數，進球方法負責改變狀態，查詢方法負責把狀態回傳，狀態的改變只透過方法發生。",
        "starterCode": `public class BallCounter {
    private int count = 0;

    // 練習：寫一個公開方法讓球數增加一顆
    // 練習：寫一個公開方法回傳目前的球數
}`,
        "checks": [
          {
            "id": "c1",
            "label": "定義進球方法",
            "pattern": "void\\s+addBall\\s*\\(\\s*\\)",
            "hint": "寫一個公開方法負責讓球數增加，方法名稱要能看出是進球的意思。"
          },
          {
            "id": "c2",
            "label": "進球方法讓球數加一",
            "pattern": "count\\s*=\\s*count\\s*\\+\\s*1|count\\s*\\+\\+|count\\s*\\+=\\s*1",
            "hint": "在進球方法裡把球數加一。"
          },
          {
            "id": "c3",
            "label": "定義查詢球數的方法",
            "pattern": "int\\s+getCount\\s*\\(\\s*\\)",
            "hint": "寫一個公開方法負責回傳目前球數，回傳型別是整數。"
          },
          {
            "id": "c4",
            "label": "查詢方法回傳球數",
            "pattern": "return\\s+count",
            "hint": "在查詢方法裡用回傳指令把球數交還給呼叫的人。"
          }
        ],
        "solution": `public class BallCounter {
    private int count = 0;

    public void addBall() {
        count = count + 1;
    }

    public int getCount() {
        return count;
    }
}`
      },
      {
        "id": "ex3",
        "title": "射球方法要先檢查轉速",
        "scenario": "射手類別已經可以設定與讀取轉速，現在要補上射球方法。轉速超過三千轉才能射球，夠了就印出發射訊息，不夠就印出轉速不足的提醒。",
        "exampleCode": `public class Shooter {
    private double rpm = 0;

    public Shooter() {
        rpm = 0;
    }

    public void setRpm(double targetRpm) {
        rpm = targetRpm;
    }

    public void shoot() {
        if (rpm >= 3000) {
            System.out.println("發射！");
        } else {
            System.out.println("轉速不足，請先加速");
        }
    }
}`,
        "exampleNote": "範例示範方法裡面使用條件判斷保護重要動作，條件不成立時不執行發射，而是給出提醒。",
        "starterCode": `public class Shooter {
    private double rpm = 0;

    // 練習：寫一個公開方法負責設定目前轉速
    // 練習：寫一個公開方法負責射球，射球前要先檢查轉速夠不夠
}`,
        "checks": [
          {
            "id": "c1",
            "label": "定義設定轉速的方法",
            "pattern": "(public\\s+)?void\\s+setRpm\\s*\\(\\s*double",
            "hint": "先寫一個公開方法負責設定轉速，接收一個小數參數。"
          },
          {
            "id": "c2",
            "label": "定義射球方法",
            "pattern": "void\\s+shoot\\s*\\(\\s*\\)",
            "hint": "寫一個公開方法負責射球。"
          },
          {
            "id": "c3",
            "label": "射球前檢查轉速",
            "pattern": "if\\s*\\(\\s*rpm\\s*>=\\s*3000",
            "hint": "在射球方法裡用條件判斷檢查轉速是否達到三千轉。"
          },
          {
            "id": "c4",
            "label": "印出發射或提醒訊息",
            "pattern": "System\\.out\\.println\\s*\\(",
            "hint": "依檢查結果印出發射訊息或轉速不足的提醒。"
          },
          {
            "id": "c5",
            "label": "寫建構子初始化轉速",
            "pattern": "public\\s+Shooter\\s*\\(\\s*\\)",
            "hint": "寫一個建構子，在建立物件時把轉速初始化為零。"
          }
        ],
        "solution": `public class Shooter {
    private double rpm = 0;

    public Shooter() {
        rpm = 0;
    }

    public void setRpm(double targetRpm) {
        rpm = targetRpm;
    }

    public void shoot() {
        if (rpm >= 3000) {
            System.out.println("發射！");
        } else {
            System.out.println("轉速不足，請先加速");
        }
    }
}`
      }
    ],
    "annotatedExample": {
      "title": "逐行讀懂：一個會射球的射手類別",
      "code": `public class Shooter {
    private double rpm = 0;
    public Shooter() {
        rpm = 0;
    }
    public void setRpm(double targetRpm) {
        rpm = targetRpm;
    }
    public double getRpm() {
        return rpm;
    }
    public void shoot() {
        if (rpm >= 3000) {
            System.out.println("發射！");
        } else {
            System.out.println("轉速不足，請先加速");
        }
    }
}`,
      "lines": [
        {
          "note": "宣告一個公開類別，代表射手這張藍圖。"
        },
        {
          "note": "宣告一個不公開的小數屬性來記錄目前轉速，初始值為零，外面不能直接改它。"
        },
        {
          "note": "定義建構子：建立射手物件時自動執行一次，負責把屬性設成合理的起點。",
          "fn": "Shooter"
        },
        {
          "note": "把轉速初始化為零，飛輪一建立就是靜止的。"
        },
        {
          "note": "建構子的右大括號，代表初始化在這裡結束。"
        },
        {
          "note": "定義一個公開方法，負責接收目標轉速並存起來。",
          "fn": "setRpm"
        },
        {
          "note": "把傳進來的目標轉速存進記錄轉速的屬性裡。"
        },
        {
          "note": "設定方法的右大括號，代表這個方法在這裡結束。"
        },
        {
          "note": "定義一個公開方法，負責把目前轉速回傳給呼叫的人。",
          "fn": "getRpm"
        },
        {
          "note": "用回傳指令把屬性的值交還給呼叫的人。"
        },
        {
          "note": "讀取方法的右大括號，代表這個方法在這裡結束。"
        },
        {
          "note": "定義一個公開方法，負責執行射球這個行為。",
          "fn": "shoot"
        },
        {
          "note": "用條件判斷問目前轉速有沒有達到三千轉。"
        },
        {
          "note": "轉速足夠時印出發射訊息，代表可以射球了。"
        },
        {
          "note": "否則分支的開頭，轉速不足時會走進這裡。"
        },
        {
          "note": "轉速不足時印出提醒，告訴操作者要先加速。"
        },
        {
          "note": "條件判斷的右大括號，代表這次判斷在這裡結束。"
        },
        {
          "note": "射球方法的右大括號，代表這個方法在這裡結束。"
        },
        {
          "note": "類別的右大括號，代表整張藍圖在這裡結束。"
        }
      ],
      "functions": [
        {
          "name": "Shooter",
          "summary": "建構子：建立射手物件時自動執行一次，把轉速初始化為零；如果一個類別完全沒寫建構子，編譯器會自動給一個無參數的預設建構子。"
        },
        {
          "name": "setRpm",
          "summary": "設定轉速的方法，接收一個目標轉速並把它存進屬性，是外面唯一能改變轉速的窗口。"
        },
        {
          "name": "getRpm",
          "summary": "讀取轉速的方法，把目前屬性的值回傳給呼叫的人，讓外面可以查詢卻不能直接改寫。"
        },
        {
          "name": "shoot",
          "summary": "射球的方法，先用條件判斷檢查轉速是否達到三千轉，夠了才印出發射訊息，不夠就印出提醒，示範方法裡如何用條件保護重要動作。"
        }
      ]
    }
  },
  {
    "id": "java-4",
    "stageId": "java",
    "number": 4,
    "title": "方法、參數與回傳值",
    "summary": "把重複的計算包成方法：傳入參數、拿回結果，理解機器人程式裡的方法是怎麼被呼叫的。",
    "content": [
      "寫到現在，你一定發現有些程式碼會一直重複出現：判斷轉速夠不夠、把速度限制在合理範圍、算出兩個數字的平均。每次都重寫一次又長又容易錯，方法就是為了解決這個問題而存在的。",
      "方法是一段有名字、可以重複呼叫的程式碼。你把一段邏輯包起來取個名字，需要的時候叫它一聲，它就幫你跑一次，跑完把結果交還給你。名字取得好，程式讀起來就像一句句清楚的指令。",
      "參數是呼叫方法時交給它的資料。判斷轉速夠不夠需要知道目前轉速，限制速度需要知道原本的速度，這些數字就是參數。方法定義時要寫清楚每個參數的型別與名字，呼叫時再把真正的值傳進去。",
      "回傳值是方法做完工作後交還給你的結果。判斷方法回傳真假值、計算方法回傳數字、查詢方法回傳目前狀態，呼叫的人拿到回傳值之後可以繼續用它做判斷、印出來，或存進變數。",
      "有些方法沒有回傳值，例如印出訊息、設定轉速、發射球。沒有回傳值的方法在定義時要寫明不回傳任何東西，呼叫它只是請它做一件事，不需要等它交回結果。",
      "定義方法時要想清楚三件事：這個方法需要什麼資料、它會回傳什麼結果、它叫什麼名字。三件事想清楚了，方法的長相就決定了，呼叫的人也知道該怎麼使用它。",
      "實例方法屬於某一個物件，要先建立物件才能呼叫。射手的射球方法、計球器的進球方法都是實例方法，因為它們要操作某一個物件身上的屬性，換一個物件結果就可能不同。",
      "靜態方法屬於類別本身，不需要建立物件就能呼叫。算平均、限制數值範圍這種不依賴任何物件狀態的純計算，寫成靜態方法最方便，呼叫時直接用類別名稱加上方法名稱就可以了。",
      "靜態方法裡面不能直接使用實例屬性，因為它不知道自己在替哪一個物件工作。想在靜態方法裡用轉速，就得先建立一個物件，或把轉速當成參數傳進去。這個限制不是麻煩，而是在提醒你分清楚哪些東西屬於物件、哪些東西屬於類別。",
      "方法多載是讓同一個名字接受不同參數的做法。設定速度可以只給一個速度，也可以同時給速度與方向，兩個方法名字相同、參數不同，程式會依呼叫時傳入的參數自動選擇正確的那一個，呼叫的人不用記兩種名字。",
      "機器人程式裡的方法很多不是由你呼叫，而是由框架在對的時間幫你呼叫。程式啟動時框架會呼叫初始化方法（robotInit）一次，手動操作期間每二十毫秒呼叫一次手動週期方法（teleopPeriodic），自動模式期間則呼叫自動週期方法（autonomousPeriodic），停用時則呼叫停用方法（disabledPeriodic）。你要做的不是呼叫它們，而是把每個方法裡該做的事寫好，等框架來叫你。",
      "理解誰呼叫誰，是從寫小程式走向寫機器人程式的關鍵一步。自己寫的方法由自己呼叫，框架的方法由框架呼叫，搞清楚呼叫的方向，就不會再疑惑為什麼有些方法明明沒人呼叫卻會自己跑起來。"
    ],
    "details": [
      {
        "kind": "concept",
        "title": "方法就是打包好的工作",
        "body": "方法把一段邏輯包成一個有名字的單位，呼叫時傳入需要的資料，做完後交回結果。重複的工作只寫一次，需要時呼叫就好，程式變短了，改邏輯時也只要改一個地方。"
      },
      {
        "kind": "steps",
        "title": "定義一個方法的步驟",
        "items": [
          "先決定方法的名字，讓人一看就知道它在做什麼。",
          "決定它需要哪些參數，每個參數寫清楚型別與名字。",
          "決定它要回傳什麼，沒有結果要回傳就寫明不回傳。",
          "在大括號裡寫出方法內部的邏輯，善用前面學過的條件與迴圈。",
          "在需要的地方呼叫它，傳入正確的參數，並接住或使用回傳值。"
        ]
      },
      {
        "kind": "table",
        "title": "靜態方法與實例方法對照",
        "headers": [
          "項目",
          "實例方法",
          "靜態方法"
        ],
        "rows": [
          [
            "屬於誰",
            "某一個物件",
            "類別本身"
          ],
          [
            "呼叫方式",
            "先建立物件，再用物件呼叫",
            "直接用類別名稱呼叫"
          ],
          [
            "能不能用實例屬性",
            "可以，因為它知道自己屬於哪個物件",
            "不可以，因為它不屬於任何一個物件"
          ],
          [
            "適合的例子",
            "射球、進球、讀取某台射手的轉速",
            "算平均、限制數值範圍這類純計算"
          ]
        ]
      },
      {
        "kind": "why",
        "title": "為什麼框架用方法來安排機器人的一生",
        "body": "機器人的一生有固定的節奏：啟動時做一次初始化，手動與自動期間每二十毫秒重複做事。框架把每個時機都對應到一個方法，程式設計師只要把每個時機該做的事寫進對應的方法，框架就會在對的時間呼叫它。這種分工讓機器人程式的結構非常清楚，也讓不同隊伍的程式長得都很像，好讀又好接手。"
      },
      {
        "kind": "mistake",
        "title": "常見錯誤：忘了回傳結果",
        "body": "定義了要回傳數字的方法，卻在某些分支裡忘了寫回傳指令，程式會直接報錯。更危險的是方法回傳了值，呼叫的人卻沒有接住或使用它，計算白做了，結果也被丟掉。寫完方法先檢查每條路徑都有回傳，呼叫完再確認回傳值有被好好使用，呼叫之前也要先看一眼方法的定義，確認每個位置該傳什麼參數。"
      }
    ],
    "starterCode": `public class RobotHelper {
    // 練習：寫一個方法判斷目前轉速是否已經達到射球門檻
    // 練習：寫一個方法比較兩個數字並回傳其中較大的一個
    // 練習：在主程式裡建立物件並使用上面寫好的方法印出結果
    public static void main(String[] args) {
    }
}`,
    "checks": [
      {
        "id": "c1",
        "label": "定義回傳真假值的方法",
        "pattern": "boolean\\s+isReady\\s*\\(\\s*double",
        "hint": "寫一個回傳真假值的方法，接收一個小數參數來判斷轉速是否達標。"
      },
      {
        "id": "c2",
        "label": "定義回傳數字的方法",
        "pattern": "double\\s+max\\s*\\(\\s*double[^)]*,\\s*double",
        "hint": "寫一個回傳小數的方法，接收兩個小數參數並回傳其中較大的一個。"
      },
      {
        "id": "c3",
        "label": "建立物件來使用方法",
        "pattern": "new\\s+RobotHelper\\s*\\(\\s*\\)",
        "hint": "在主程式裡建立一個物件，才能呼叫屬於物件的方法。"
      },
      {
        "id": "c4",
        "label": "印出方法的回傳結果",
        "pattern": "System\\.out\\.println\\s*\\(",
        "hint": "用印出指令顯示呼叫方法後得到的結果。"
      }
    ],
    "quiz": [
      {
        "question": "呼叫方法時傳進去的資料稱為什麼？",
        "options": [
          "回傳值",
          "參數",
          "屬性",
          "建構子"
        ],
        "answerIndex": 1,
        "explanation": "參數是呼叫時交給方法的資料，方法用這些資料完成工作；回傳值則是方法做完後交還的結果。"
      },
      {
        "question": "一個不需要建立物件就能呼叫的方法稱為什麼方法？",
        "options": [
          "實例方法",
          "靜態方法",
          "建構子",
          "抽象方法"
        ],
        "answerIndex": 1,
        "explanation": "靜態方法屬於類別本身，直接用類別名稱就能呼叫；實例方法屬於某個物件，要先建立物件才能呼叫。"
      },
      {
        "question": "機器人程式在手動操作期間，每二十毫秒會被框架呼叫的方法是哪一個？",
        "options": [
          "初始化方法（robotInit）",
          "手動週期方法（teleopPeriodic）",
          "自動週期方法（autonomousPeriodic）",
          "停用時的方法（disabledPeriodic）"
        ],
        "answerIndex": 1,
        "explanation": "手動操作期間框架會反覆呼叫手動週期方法 teleopPeriodic，程式設計師把讀取搖桿與驅動馬達的邏輯寫在裡面。"
      },
      {
        "question": "兩個方法名字相同、參數不同，程式依傳入的參數自動選擇，這稱為什麼？",
        "options": [
          "覆寫",
          "多載",
          "繼承",
          "封裝"
        ],
        "answerIndex": 1,
        "explanation": "方法多載讓同一個名字可以接受不同的參數組合，呼叫的人不用記兩種名字，程式會自動挑對版本。"
      }
    ],
    "simulation": null,
    "exercises": [
      {
        "id": "ex1",
        "title": "寫一個判斷轉速是否達標的方法",
        "scenario": "射球門檻是三千轉，請寫一個方法：接收目前轉速，轉速達到門檻就回傳成立，否則回傳不成立。主程式用三千兩百轉呼叫它，印出判斷結果。",
        "exampleCode": `public class ReadinessCheck {
    public boolean isReady(double currentRpm) {
        return currentRpm >= 3000;
    }

    public static void main(String[] args) {
        ReadinessCheck checker = new ReadinessCheck();
        System.out.println(checker.isReady(3200));
    }
}`,
        "exampleNote": "範例示範方法接收一個參數、回傳一個真假值，呼叫時把數字傳進去，再把回傳的結果印出來。",
        "starterCode": `public class ReadinessCheck {
    // 練習：寫一個方法判斷目前轉速是否達到門檻
    // 練習：在主程式裡建立物件並用一個轉速呼叫這個方法
    // 練習：把呼叫後得到的判斷結果印出來
    public static void main(String[] args) {
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "定義回傳真假值的方法",
            "pattern": "boolean\\s+isReady\\s*\\(\\s*double",
            "hint": "寫一個回傳真假值的方法，接收一個小數參數代表目前轉速。"
          },
          {
            "id": "c2",
            "label": "方法內比較轉速與門檻",
            "pattern": ">=\\s*3000",
            "hint": "在方法裡比較傳進來的轉速是否達到三千轉的門檻。"
          },
          {
            "id": "c3",
            "label": "建立物件並呼叫方法",
            "pattern": "new\\s+ReadinessCheck\\s*\\(\\s*\\)",
            "hint": "在主程式裡建立物件，才能呼叫屬於物件的方法。"
          },
          {
            "id": "c4",
            "label": "印出呼叫的結果",
            "pattern": "System\\.out\\.println\\s*\\(",
            "hint": "用印出指令顯示呼叫方法後得到的判斷結果。"
          }
        ],
        "solution": `public class ReadinessCheck {
    public boolean isReady(double currentRpm) {
        return currentRpm >= 3000;
    }

    public static void main(String[] args) {
        ReadinessCheck checker = new ReadinessCheck();
        System.out.println(checker.isReady(3200));
    }
}`
      },
      {
        "id": "ex2",
        "title": "方法多載：兩種設定速度的方式",
        "scenario": "底盤速度可以用一種方式設定：只給前進速度；也可以用另一種方式：同時給前進速度與轉向速度。請用同一個方法名字寫兩個版本，參數個數不同，程式會依呼叫方式自動選擇。",
        "exampleCode": `public class DriveSpeed {
    public void setSpeed(double forward) {
        System.out.println(forward);
    }

    public void setSpeed(double forward, double turn) {
        System.out.println(forward);
        System.out.println(turn);
    }
}`,
        "exampleNote": "範例示範兩個方法名字相同、參數個數不同，呼叫時傳一個數字就走第一個版本，傳兩個數字就走第二個版本。",
        "starterCode": `public class DriveSpeed {
    // 練習：寫一個方法只接收一個速度參數
    // 練習：再寫一個同名方法同時接收兩個速度參數
    // 練習：兩個方法裡都要把收到的速度印出來確認
}`,
        "checks": [
          {
            "id": "c1",
            "label": "定義一個參數的版本",
            "pattern": "void\\s+setSpeed\\s*\\(\\s*double\\s+\\w+\\s*\\)",
            "hint": "寫一個方法只接收一個小數參數。"
          },
          {
            "id": "c2",
            "label": "定義兩個參數的版本",
            "pattern": "void\\s+setSpeed\\s*\\(\\s*double\\s+\\w+\\s*,\\s*double",
            "hint": "再寫一個同名方法，同時接收兩個小數參數。"
          },
          {
            "id": "c3",
            "label": "方法內印出速度",
            "pattern": "System\\.out\\.println\\s*\\(",
            "hint": "在方法裡用印出指令顯示收到的速度，確認參數有正確傳進來。"
          }
        ],
        "solution": `public class DriveSpeed {
    public void setSpeed(double forward) {
        System.out.println(forward);
    }

    public void setSpeed(double forward, double turn) {
        System.out.println(forward);
        System.out.println(turn);
    }
}`
      },
      {
        "id": "ex3",
        "title": "靜態工具方法：限制速度範圍",
        "scenario": "馬達輸出必須介於負一到正一之間。請寫一個靜態方法：接收一個速度，超過上限就回傳上限，低於下限就回傳下限，否則原樣回傳。主程式直接用類別名稱呼叫它，不需要先建立物件。",
        "exampleCode": `public class SpeedLimiter {
    public static double clampSpeed(double speed) {
        if (speed > 1.0) {
            return 1.0;
        }
        if (speed < -1.0) {
            return -1.0;
        }
        return speed;
    }

    public static void main(String[] args) {
        System.out.println(SpeedLimiter.clampSpeed(1.5));
        System.out.println(SpeedLimiter.clampSpeed(-2.0));
        System.out.println(SpeedLimiter.clampSpeed(0.5));
    }
}`,
        "exampleNote": "範例示範靜態方法不需要建立物件就能呼叫，適合寫不依賴任何物件狀態的純計算，例如把數值限制在合理範圍內。",
        "starterCode": `public class SpeedLimiter {
    // 練習：寫一個靜態方法負責把速度限制在合理範圍內
    // 練習：在主程式裡直接用類別名稱呼叫這個方法
    // 練習：把三種不同輸入的呼叫結果都印出來確認
    public static void main(String[] args) {
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "定義靜態方法",
            "pattern": "static\\s+double\\s+clampSpeed\\s*\\(",
            "hint": "寫一個靜態方法，接收一個小數參數並回傳小數。"
          },
          {
            "id": "c2",
            "label": "方法內檢查上限",
            "pattern": "if\\s*\\(\\s*speed\\s*>\\s*1\\.0",
            "hint": "在方法裡用條件判斷檢查速度是否超過上限。"
          },
          {
            "id": "c3",
            "label": "方法內檢查下限",
            "pattern": "if\\s*\\(\\s*speed\\s*<\\s*-1\\.0",
            "hint": "在方法裡用條件判斷檢查速度是否低於下限。"
          },
          {
            "id": "c4",
            "label": "用類別名稱呼叫靜態方法",
            "pattern": "SpeedLimiter\\.clampSpeed\\s*\\(",
            "hint": "在主程式裡直接用類別名稱呼叫靜態方法，不需要先建立物件。"
          },
          {
            "id": "c5",
            "label": "印出呼叫的結果",
            "pattern": "System\\.out\\.println\\s*\\(",
            "hint": "用印出指令顯示呼叫靜態方法後得到的結果。"
          }
        ],
        "solution": `public class SpeedLimiter {
    public static double clampSpeed(double speed) {
        if (speed > 1.0) {
            return 1.0;
        }
        if (speed < -1.0) {
            return -1.0;
        }
        return speed;
    }

    public static void main(String[] args) {
        System.out.println(SpeedLimiter.clampSpeed(1.5));
        System.out.println(SpeedLimiter.clampSpeed(-2.0));
        System.out.println(SpeedLimiter.clampSpeed(0.5));
    }
}`
      }
    ],
    "annotatedExample": {
      "title": "逐行讀懂：幫手機器人的小幫手類別",
      "code": `public class RobotHelper {
    private double targetRpm = 3000;
    public boolean isReady(double currentRpm) {
        return currentRpm >= targetRpm;
    }
    public double clampSpeed(double speed) {
        if (speed > 1.0) {
            return 1.0;
        }
        if (speed < -1.0) {
            return -1.0;
        }
        return speed;
    }
    public static double max(double a, double b) {
        if (a > b) {
            return a;
        }
        return b;
    }
    public static void main(String[] args) {
        RobotHelper helper = new RobotHelper();
        System.out.println(helper.isReady(3200));
        System.out.println(helper.clampSpeed(1.5));
        System.out.println(RobotHelper.max(80, 90));
    }
}`,
      "lines": [
        {
          "note": "宣告一個公開類別，代表幫手機器人做判斷與計算的小幫手。"
        },
        {
          "note": "宣告一個不公開的小數屬性來記錄射球門檻，初始值為三千轉。"
        },
        {
          "note": "定義一個實例方法，接收目前轉速，回傳是否已經達標。",
          "fn": "isReady"
        },
        {
          "note": "比較傳進來的轉速與門檻，達到門檻就回傳成立，否則回傳不成立。"
        },
        {
          "note": "判斷方法的右大括號，代表這個方法在這裡結束。"
        },
        {
          "note": "定義一個實例方法，接收一個速度，回傳限制在合理範圍內的速度。",
          "fn": "clampSpeed"
        },
        {
          "note": "用條件判斷問速度有沒有超過上限一點零。"
        },
        {
          "note": "超過上限就回傳一點零，把速度壓回允許的最大值。"
        },
        {
          "note": "上限檢查的右大括號，代表這次判斷在這裡結束。"
        },
        {
          "note": "用條件判斷問速度有沒有低於下限負一點零。"
        },
        {
          "note": "低於下限就回傳負一點零，把速度拉回允許的最小值。"
        },
        {
          "note": "下限檢查的右大括號，代表這次判斷在這裡結束。"
        },
        {
          "note": "速度在合理範圍內就原樣回傳，不需要調整。"
        },
        {
          "note": "限制速度方法的右大括號，代表這個方法在這裡結束。"
        },
        {
          "note": "定義一個靜態方法，接收兩個數字，回傳其中較大的一個，不需要建立物件就能呼叫。",
          "fn": "max"
        },
        {
          "note": "用條件判斷問第一個數字是不是比第二個大。"
        },
        {
          "note": "比較大的時候就回傳第一個數字。"
        },
        {
          "note": "條件判斷的右大括號。"
        },
        {
          "note": "第一個數字沒有比較大時，就回傳第二個數字。"
        },
        {
          "note": "取較大值方法的右大括號，代表這個方法在這裡結束。"
        },
        {
          "note": "程式的進入點，負責建立物件並示範三種方法的呼叫方式。",
          "fn": "main"
        },
        {
          "note": "建立一個小幫手物件，之後用它來呼叫屬於物件的方法。"
        },
        {
          "note": "用三千兩百轉呼叫判斷方法，並把是否達標的結果印出來。"
        },
        {
          "note": "用一點五呼叫限制速度的方法，並把壓回範圍後的結果印出來。"
        },
        {
          "note": "直接用類別名稱呼叫靜態的取較大值方法，並把八十與九十中較大的一個印出來。"
        },
        {
          "note": "主程式的右大括號，代表進入點在這裡結束。"
        },
        {
          "note": "類別的右大括號，代表整支程式在這裡結束。"
        }
      ],
      "functions": [
        {
          "name": "isReady",
          "summary": "實例方法，接收目前轉速並與屬性裡的門檻比較，回傳真假值表示射手是否已經可以射球，示範方法如何使用物件自己的屬性。"
        },
        {
          "name": "clampSpeed",
          "summary": "實例方法，接收一個速度並用兩次條件判斷把它限制在負一到正一之間，示範方法裡如何用條件保護數值範圍。"
        },
        {
          "name": "max",
          "summary": "靜態方法，接收兩個數字並回傳其中較大的一個，不依賴任何物件狀態，呼叫時直接用類別名稱，示範靜態方法適合寫純計算。"
        },
        {
          "name": "main",
          "summary": "程式的進入點，建立物件後分別示範實例方法與靜態方法的呼叫方式，並把三個回傳值印出來確認。"
        }
      ]
    }
  },
  {
    "id": "wpilib-1",
    "stageId": "wpilib",
    "number": 5,
    "title": "WPILib 專案結構與 TimedRobot",
    "summary": "認識 Robot.java 的生命週期：robotInit、teleopPeriodic、autonomousPeriodic。",
    "content": [
      "WPILib 2026 的機器人程式都從 TimedRobot 開始：它是一個固定每 20 毫秒跑一次週期的基底類別，你的 Robot 類別繼承它，就能接上比賽場上那套固定的執行節奏。",
      "20 毫秒的意思是每秒跑 50 次。這個節奏很快，夠讓搖桿輸入、馬達輸出與感測器讀值保持即時，但也代表每個週期方法裡不能做太花時間的事，否則會拖慢下一個週期。",
      "robotInit 只在程式啟動時執行一次，是全程式最適合做初始化的地方：建立底盤、射手等物件、設定馬達方向、把初始數值放上儀表板，都應該在這裡完成，而不是每次週期都重做一次。",
      "teleopPeriodic 在手動操作期間每 20 毫秒執行一次，是讀搖桿、算速度、驅動馬達的主戰場。寫這裡的程式時要想著：這段程式每秒會被呼叫 50 次，所以它應該短、快、只做當下該做的事。",
      "autonomousPeriodic 在自動模式期間每 20 毫秒執行一次，負責照流程自己跑：前進幾秒、轉向、射球。自動模式沒有駕駛員幫你修正，所以每一步都要有明確的開始、進行與結束條件。",
      "除了這三個方法，還有一組只執行一次的 Init 方法：teleopInit 在手動模式開始時跑一次，autonomousInit 在自動模式開始時跑一次，disabledInit 在停用時跑一次。它們最適合做每段模式開始前的準備，例如記錄開始時間或把馬達停下來。",
      "robotPeriodic 則是不分模式、每個週期都會執行的方法，適合放所有模式都需要的共用更新，例如更新儀表板上的狀態。不過它同樣每 20 毫秒跑一次，放太多東西也會拖慢程式。",
      "常見的誤解是把 robotInit 當成主程式的起點，以為程式跑完它就結束了。其實 robotInit 只是開場，真正的工作都在後面的週期方法裡反覆進行，程式要一直跑到比賽結束或被停用為止。",
      "另一個誤解是把初始化寫進 teleopPeriodic，以為反正每 20 毫秒會再做一次。問題是這樣每秒會建立 50 次物件、重設 50 次狀態，不只浪費效能，還會讓你永遠看不到累積起來的結果。",
      "寫 TimedRobot 程式有一個好習慣：先分清楚這段程式是只做一次，還是每 20 毫秒做一次。只做一次的放 Init，固定重複的放 Periodic，分清楚之後，程式的結構自然會清楚，出了問題也比較容易定位。",
      "除錯時也可以用這個分法來想：如果問題只在開機時出現，先看 robotInit；如果問題只在手動模式出現，先看 teleopInit 與 teleopPeriodic；如果只在自動模式出現，先看 autonomousInit 與 autonomousPeriodic。",
      "最後要記得，TimedRobot 幫你管好了執行的節奏，但它不會幫你決定機器人該做什麼。你的任務是把每個方法填上正確的行為，讓機器人在對的時間做對的事。"
    ],
    "starterCode": `import edu.wpi.first.wpilibj.TimedRobot;

public class Robot extends TimedRobot {
    @Override
    public void robotInit() {
        // 練習：在這裡初始化你的子系統，例如 new Drivetrain();
    }

    @Override
    public void teleopPeriodic() {
        // 練習：讀取搖桿輸入，驅動底盤前進
    }

    @Override
    public void autonomousPeriodic() {
        // 練習：寫下自動模式的第一步，例如前進 2 秒
    }
}`,
    "checks": [
      {
        "id": "c1",
        "label": "繼承 TimedRobot",
        "pattern": "extends\\s+TimedRobot",
        "hint": "Robot 類別要寫 extends TimedRobot。"
      },
      {
        "id": "c2",
        "label": "覆寫 robotInit",
        "pattern": "void\\s+robotInit\\s*\\(\\s*\\)",
        "hint": "加入 @Override public void robotInit() { ... }。"
      },
      {
        "id": "c3",
        "label": "覆寫 teleopPeriodic",
        "pattern": "void\\s+teleopPeriodic\\s*\\(\\s*\\)",
        "hint": "加入 @Override public void teleopPeriodic() { ... }。"
      },
      {
        "id": "c4",
        "label": "覆寫 autonomousPeriodic",
        "pattern": "void\\s+autonomousPeriodic\\s*\\(\\s*\\)",
        "hint": "加入 @Override public void autonomousPeriodic() { ... }。"
      }
    ],
    "quiz": [
      {
        "question": "TimedRobot 的週期方法大約多久執行一次？",
        "options": [
          "每 1 毫秒",
          "每 20 毫秒",
          "每 1 秒",
          "每 5 秒"
        ],
        "answerIndex": 1,
        "explanation": "TimedRobot 預設週期為 20 毫秒，也就是每秒 50 次。"
      },
      {
        "question": "應該把子系統初始化寫在哪個方法？",
        "options": [
          "teleopPeriodic",
          "autonomousPeriodic",
          "robotInit",
          "disabledInit"
        ],
        "answerIndex": 2,
        "explanation": "robotInit 只在啟動時執行一次，最適合做初始化。"
      }
    ],
    "simulation": null,
    "details": [
      {
        "kind": "concept",
        "title": "TimedRobot 是什麼",
        "body": "TimedRobot 是 WPILib 提供的機器人程式基底類別，內部用一個固定 20 毫秒的迴圈反覆呼叫週期方法。你的 Robot 類別繼承它之後，只要覆寫對應的方法，就能在正確的時機執行自己的程式，不需要自己寫迴圈或計時器來維持節奏。"
      },
      {
        "kind": "why",
        "title": "為什麼要分 Init 與 Periodic",
        "body": "比賽的流程本來就是分段的：開機準備、自動模式、手動模式、停用。Init 方法對應每段流程的起點，只做一次的準備工作；Periodic 方法對應流程進行中的每一個瞬間，反覆做控制與更新。把兩者分開，程式就跟比賽流程對得上，換模式時也不會把上一段的狀態帶錯。"
      },
      {
        "kind": "steps",
        "title": "一場比賽中方法的執行順序",
        "items": [
          "程式啟動，robotInit 執行一次，完成所有初始化。",
          "進入自動模式，autonomousInit 執行一次，記錄開始時間或重設狀態。",
          "自動模式期間，autonomousPeriodic 每 20 毫秒執行一次，直到自動模式結束。",
          "進入手動模式，teleopInit 執行一次，做手動開始前的準備。",
          "手動模式期間，teleopPeriodic 每 20 毫秒執行一次，讀搖桿並驅動馬達。",
          "不論在哪個模式，robotPeriodic 每 20 毫秒都會執行一次，做共用更新。"
        ]
      },
      {
        "kind": "table",
        "title": "主要生命週期方法對照",
        "headers": [
          "方法",
          "執行時機",
          "適合做的事"
        ],
        "rows": [
          [
            "robotInit",
            "程式啟動時一次",
            "建立物件、設定初始值"
          ],
          [
            "autonomousInit",
            "自動模式開始時一次",
            "記錄開始時間、重設狀態"
          ],
          [
            "autonomousPeriodic",
            "自動模式期間每 20 毫秒",
            "照流程自動前進、轉向、射球"
          ],
          [
            "teleopInit",
            "手動模式開始時一次",
            "停下馬達、準備手動操作"
          ],
          [
            "teleopPeriodic",
            "手動模式期間每 20 毫秒",
            "讀搖桿、驅動馬達"
          ],
          [
            "robotPeriodic",
            "所有模式每 20 毫秒",
            "更新儀表板等共用狀態"
          ],
          [
            "disabledInit",
            "停用模式開始時一次",
            "停下機構、記錄狀態"
          ],
          [
            "disabledPeriodic",
            "停用模式期間每 20 毫秒",
            "更新儀表板、等待上場"
          ]
        ]
      },
      {
        "kind": "mistake",
        "title": "把初始化寫進週期方法",
        "body": "最常見的錯誤是在 teleopPeriodic 或 autonomousPeriodic 裡建立物件或重設狀態。這些方法每秒執行 50 次，物件會被反覆建立、狀態會被反覆歸零，程式看起來有跑，結果卻永遠不對。只做一次的事一定要寫進對應的 Init 方法，週期方法只做每 20 毫秒該做的更新。機器人行為異常時，先問是哪個模式出問題，再去看那個模式的 Init 與 Periodic 方法，就可以少走很多冤枉路。"
      }
    ],
    "exercises": [
      {
        "id": "ex1",
        "title": "建立機器人類別與生命週期方法",
        "scenario": "你要從一張白紙開始寫機器人程式：讓機器人類別接上固定週期的執行節奏，在程式啟動時建立底盤物件，並在手動操作期間讓底盤跟著搖桿走。",
        "exampleCode": `import edu.wpi.first.wpilibj.TimedRobot;

public class Robot extends TimedRobot {
    private Drivetrain drivetrain;

    @Override
    public void robotInit() {
        drivetrain = new Drivetrain();
    }

    @Override
    public void teleopPeriodic() {
        drivetrain.driveWithJoystick();
    }
}`,
        "exampleNote": "這個範例示範最基本的結構：繼承固定週期的基底類別，在啟動時建立底盤，並在手動週期裡呼叫底盤的搖桿驅動方法。",
        "starterCode": `public class Robot {
    private Drivetrain drivetrain;

    // 練習：讓這個類別繼承機器人程式的基底類別
    // 練習：寫一個只在程式啟動時執行一次的方法，在裡面建立底盤物件
    // 練習：寫一個在手動操作期間反覆執行的方法，讓底盤跟著搖桿走
}`,
        "checks": [
          {
            "id": "c1",
            "label": "繼承固定週期的基底類別",
            "pattern": "extends\\s+TimedRobot",
            "hint": "在類別宣告寫 extends TimedRobot。"
          },
          {
            "id": "c2",
            "label": "覆寫啟動時執行一次的方法",
            "pattern": "void\\s+robotInit\\s*\\(\\s*\\)",
            "hint": "加入 public void robotInit()，在裡面建立底盤物件。"
          },
          {
            "id": "c3",
            "label": "覆寫手動期間反覆執行的方法",
            "pattern": "void\\s+teleopPeriodic\\s*\\(\\s*\\)",
            "hint": "加入 public void teleopPeriodic()，在裡面呼叫底盤的搖桿驅動方法。"
          }
        ],
        "solution": `import edu.wpi.first.wpilibj.TimedRobot;

public class Robot extends TimedRobot {
    private Drivetrain drivetrain;

    @Override
    public void robotInit() {
        drivetrain = new Drivetrain();
    }

    @Override
    public void teleopPeriodic() {
        drivetrain.driveWithJoystick();
    }
}`
      },
      {
        "id": "ex2",
        "title": "自動模式前進兩秒後停止",
        "scenario": "自動模式開始時，機器人要自己往前開兩秒，然後停下來等下一步。請用開始時間與目前時間的差來判斷，不要用猜測或數週期次數的方式。",
        "exampleCode": `import edu.wpi.first.wpilibj.TimedRobot;
import edu.wpi.first.wpilibj.Timer;

public class Robot extends TimedRobot {
    private Drivetrain drivetrain = new Drivetrain();
    private double autoStartTime = 0;

    @Override
    public void autonomousInit() {
        autoStartTime = Timer.getFPGATimestamp();
    }

    @Override
    public void autonomousPeriodic() {
        if (Timer.getFPGATimestamp() - autoStartTime < 2.0) {
            drivetrain.driveForward(0.5);
        } else {
            drivetrain.stop();
        }
    }
}`,
        "exampleNote": "這個範例示範用時間差控制自動動作：在自動開始時記錄時間，每個週期比對經過多久，兩秒內前進，超過就停止。",
        "starterCode": `public class Robot {
    private Drivetrain drivetrain = new Drivetrain();
    private double autoStartTime = 0;

    // 練習：寫一個在自動模式開始時執行一次的方法，記錄開始時間
    // 練習：寫一個在自動模式期間反覆執行的方法，判斷是否還在前兩秒內
    // 練習：在判斷成立時讓底盤前進，否則讓底盤停止
}`,
        "checks": [
          {
            "id": "c1",
            "label": "覆寫自動開始時執行一次的方法",
            "pattern": "void\\s+autonomousInit\\s*\\(\\s*\\)",
            "hint": "加入 public void autonomousInit()，在裡面記錄開始時間。"
          },
          {
            "id": "c2",
            "label": "覆寫自動期間反覆執行的方法",
            "pattern": "void\\s+autonomousPeriodic\\s*\\(\\s*\\)",
            "hint": "加入 public void autonomousPeriodic()，在裡面判斷經過的時間。"
          },
          {
            "id": "c3",
            "label": "用場上計時器讀取目前時間",
            "pattern": "getFPGATimestamp\\s*\\(\\s*\\)",
            "hint": "用 Timer.getFPGATimestamp() 讀取目前時間，再減去開始時間。"
          }
        ],
        "solution": `import edu.wpi.first.wpilibj.TimedRobot;
import edu.wpi.first.wpilibj.Timer;

public class Robot extends TimedRobot {
    private Drivetrain drivetrain = new Drivetrain();
    private double autoStartTime = 0;

    @Override
    public void autonomousInit() {
        autoStartTime = Timer.getFPGATimestamp();
    }

    @Override
    public void autonomousPeriodic() {
        if (Timer.getFPGATimestamp() - autoStartTime < 2.0) {
            drivetrain.driveForward(0.5);
        } else {
            drivetrain.stop();
        }
    }
}`
      }
    ],
    "annotatedExample": {
      "title": "完整生命週期範例：開機建立底盤，手動開車，自動前進兩秒",
      "code": `import edu.wpi.first.wpilibj.TimedRobot;
import edu.wpi.first.wpilibj.Timer;

public class Robot extends TimedRobot {
    private Drivetrain drivetrain;
    private double autoStartTime = 0;

    @Override
    public void robotInit() {
        drivetrain = new Drivetrain();
    }

    @Override
    public void teleopInit() {
        drivetrain.stop();
    }

    @Override
    public void teleopPeriodic() {
        drivetrain.driveWithJoystick();
    }

    @Override
    public void autonomousInit() {
        autoStartTime = Timer.getFPGATimestamp();
    }

    @Override
    public void autonomousPeriodic() {
        if (Timer.getFPGATimestamp() - autoStartTime < 2.0) {
            drivetrain.driveForward(0.5);
        } else {
            drivetrain.stop();
        }
    }
}`,
      "lines": [
        {
          "note": "引入固定週期機器人程式的基底類別。"
        },
        {
          "note": "引入場上計時器，用來量自動模式經過的時間。"
        },
        {
          "note": "空白行，讓程式分段更清楚。"
        },
        {
          "note": "宣告機器人類別，繼承固定週期的基底類別。"
        },
        {
          "note": "宣告底盤物件，之後在各個方法裡使用。"
        },
        {
          "note": "宣告一個變數，記錄自動模式開始的時間。"
        },
        {
          "note": "空白行，讓程式分段更清楚。"
        },
        {
          "note": "標示下面這個方法是覆寫父類別的方法。"
        },
        {
          "note": "程式啟動時只執行一次的方法，在這裡做初始化。",
          "fn": "robotInit"
        },
        {
          "note": "建立底盤物件，讓後面的方法可以使用它。"
        },
        {
          "note": "這個方法的結尾大括號。"
        },
        {
          "note": "空白行，讓程式分段更清楚。"
        },
        {
          "note": "標示下面這個方法是覆寫父類別的方法。"
        },
        {
          "note": "手動模式開始時只執行一次的方法。",
          "fn": "teleopInit"
        },
        {
          "note": "先把底盤停下來，避免上一段模式的速度被帶進手動模式。"
        },
        {
          "note": "這個方法的結尾大括號。"
        },
        {
          "note": "空白行，讓程式分段更清楚。"
        },
        {
          "note": "標示下面這個方法是覆寫父類別的方法。"
        },
        {
          "note": "手動模式期間每二十毫秒執行一次的方法。",
          "fn": "teleopPeriodic"
        },
        {
          "note": "呼叫底盤的搖桿驅動方法，讓駕駛員用搖桿開車。"
        },
        {
          "note": "這個方法的結尾大括號。"
        },
        {
          "note": "空白行，讓程式分段更清楚。"
        },
        {
          "note": "標示下面這個方法是覆寫父類別的方法。"
        },
        {
          "note": "自動模式開始時只執行一次的方法。",
          "fn": "autonomousInit"
        },
        {
          "note": "記錄現在的時間，當作自動模式的起點。"
        },
        {
          "note": "這個方法的結尾大括號。"
        },
        {
          "note": "空白行，讓程式分段更清楚。"
        },
        {
          "note": "標示下面這個方法是覆寫父類別的方法。"
        },
        {
          "note": "自動模式期間每二十毫秒執行一次的方法。",
          "fn": "autonomousPeriodic"
        },
        {
          "note": "判斷從自動開始到現在是否還不到兩秒。"
        },
        {
          "note": "還在兩秒內時，讓底盤以一半速度前進。"
        },
        {
          "note": "否則代表兩秒已到，執行下面的停止動作。"
        },
        {
          "note": "讓底盤停下來，不要繼續往前衝。"
        },
        {
          "note": "條件判斷的結尾大括號。"
        },
        {
          "note": "這個方法的結尾大括號。"
        },
        {
          "note": "整個類別的結尾大括號。"
        }
      ],
      "functions": [
        {
          "name": "robotInit",
          "summary": "程式啟動時執行一次，建立底盤物件，完成所有只做一次的初始化。"
        },
        {
          "name": "teleopInit",
          "summary": "手動模式開始時執行一次，先把底盤停下來，避免上一段模式的速度殘留。"
        },
        {
          "name": "teleopPeriodic",
          "summary": "手動模式期間每 20 毫秒執行一次，呼叫底盤的搖桿驅動方法，讓駕駛員即時開車。"
        },
        {
          "name": "autonomousInit",
          "summary": "自動模式開始時執行一次，記錄開始時間，作為後面計時判斷的起點。"
        },
        {
          "name": "autonomousPeriodic",
          "summary": "自動模式期間每 20 毫秒執行一次，用時間差判斷是否還在前兩秒內，前進或停止。"
        }
      ]
    }
  },
  {
    "id": "git-1",
    "stageId": "wpilib",
    "number": 6,
    "title": "Git 基礎：版本控制與本機操作",
    "summary": "學會用 Git 幫程式拍照存檔：初始化儲存庫、加入暫存區、提交版本，改壞了也能救回來。",
    "content": [
      "寫程式最可怕的不是寫錯，而是改壞了卻回不去。調飛輪參數調了半天，越調越糟，想回到早上那個能跑的版本，卻發現舊程式已經被新程式蓋掉了，只能憑記憶重寫。版本控制就是為了解決這個問題而存在的：每一次重要的改動都先存成一個版本，之後隨時可以回到任何一個版本。",
      "Git 是目前最常用的版本控制工具。它會在你的專案資料夾裡建立一個隱藏的儲存庫，把每一次提交的程式狀態都記錄下來。這些紀錄都存在你自己的電腦上，不需要網路也能使用，對於比賽現場網路不穩定的環境特別友善。",
      "用 Git 之前要先搞懂三個地方：工作區、暫存區與儲存庫。工作區就是你平常寫程式的資料夾，檔案改了就直接反映在這裡；暫存區是你先挑好、準備要存成版本的檔案清單；儲存庫則是真正把版本存下來的地方。檔案要先從工作區加入暫存區，再從暫存區提交進儲存庫，這兩個步驟分開，是 Git 最重要的觀念。",
      "提交在 Git 裡叫做 commit，每一次 commit 都是一張完整的快照，記錄暫存區裡所有檔案的樣子，並且附上一句說明文字。要注意：只有先用 git add 放進暫存區的改動才會進快照，沒加進去的修改與還沒被追蹤的檔案不會被存下來。快照的好處是完整：你回到某一個 commit，看到的就是那個時間點的整個專案，而不是零散的幾個檔案。這也是為什麼 commit 訊息要寫清楚，寫上改了什麼、為什麼改，未來要找版本時才找得到。",
      "git status 是你最常打的指令，它會告訴你現在的狀態：哪些檔案被改過、哪些已經放進暫存區、哪些還沒被追蹤。養成習慣，每次提交前先看一次狀態，確認自己要存的東西跟想像的一樣，就能避免把不該提交的檔案也一起存進去，例如編譯產生的檔案或自己的測試檔案。",
      "git log 可以查看版本紀錄，每一行就是一個 commit，包含編號、作者、時間與說明文字。加上 --oneline 參數可以把每一版濃縮成一行，方便快速瀏覽。程式出問題時，先看紀錄找出最後一個能跑的版本，再決定要回到哪裡，這比憑印象猜要可靠得多。",
      "不是所有檔案都該進版本控制。編譯產生的檔案、編輯器自動建立的暫存檔、放了密碼或金鑰的設定檔，都不應該提交。這些規則寫在專案根目錄一個叫做 .gitignore 的檔案裡，Git 會自動跳過裡面列出的檔案與資料夾。隊伍一開始就該把 .gitignore 建好，免得之後花時間清理。注意：.gitignore 只對還沒被追蹤的檔案有效，已經提交過的檔案不會因為寫進 .gitignore 就自動消失，要用 git rm --cached 才能停止追蹤。",
      "把版本推到遠端叫做 push，常用的遠端就是 GitHub。push 之後，版本就不只存在你自己的電腦上，隊友也能拿到同一份程式。反過來說，從遠端把別人的更新拿下來叫做 pull。寫程式時的基本循環就是：先 pull 拿最新版，改完 commit 存成本機版本，最後 push 分享給大家。",
      "比賽現場是 Git 最能救命的地方。早上練習時調好的版本先 commit 起來，下午比賽前不管怎麼改，心裡都有底：最壞的情況就是回到早上那個版本。很多隊伍會在比賽開始前特別提交一個版本，並且寫上能跑的版本這類訊息，這個版本就是整隊的保險。",
      "多人同時寫程式時，Git 讓每個人改自己的部分，最後再合併起來，而不是大家輪流用同一台電腦、互相蓋掉對方的檔案。就算兩個人改到同一個檔案，Git 也會停下來請你們決定要留哪一邊，而不是靜悄悄地把其中一人的工作吃掉。下一堂課會完整講分支與合併的做法。",
      "最後是一個好習慣：小步提交。不要等寫完一整個功能才提交一次，而是每完成一個小步驟就提交，例如底盤能動了就提交一次，射手能轉了再提交一次。這樣一來，每個版本都很小，出問題時很容易定位是哪一次提交造成的，回到上一個版本要重寫的東西也很少。"
    ],
    "starterCode": `cd robot-code
# 練習：在這裡初始化一個新的版本儲存庫
# 練習：把全部檔案加入暫存區
# 練習：把暫存區的檔案存成第一個版本，並寫一句說明
# 練習：查看目前的狀態，確認工作區是否乾淨
# 練習：查看版本紀錄`,
    "checks": [
      {
        "id": "c1",
        "label": "初始化 Git 儲存庫",
        "pattern": "git\\s+init",
        "hint": "在專案資料夾執行 git init，建立儲存庫。"
      },
      {
        "id": "c2",
        "label": "把檔案加入暫存區",
        "pattern": "git\\s+add",
        "hint": "用 git add 把檔案放進暫存區，例如 git add .。"
      },
      {
        "id": "c3",
        "label": "提交第一個版本",
        "pattern": "git\\s+commit",
        "hint": "用 git commit -m 加上一句說明，把版本存下來。"
      },
      {
        "id": "c4",
        "label": "查看目前狀態",
        "pattern": "git\\s+status",
        "hint": "用 git status 查看工作區與暫存區的狀態。"
      }
    ],
    "quiz": [
      {
        "question": "git add 做了什麼？",
        "options": [
          "把檔案上傳到 GitHub",
          "把檔案放進暫存區，準備提交",
          "把檔案從儲存庫刪掉",
          "把檔案複製一份備份到桌面"
        ],
        "answerIndex": 1,
        "explanation": "git add 是把工作區的檔案挑進暫存區，還沒有真正存成版本；要再執行 git commit 才會存進儲存庫。"
      },
      {
        "question": "commit 與 push 的差別是什麼？",
        "options": [
          "兩者完全一樣，只是名字不同",
          "commit 把版本存到本機儲存庫，push 才把版本送到遠端分享給別人",
          "push 存到本機，commit 送到遠端",
          "commit 只能用一次，push 可以一直用"
        ],
        "answerIndex": 1,
        "explanation": "commit 只存在自己的電腦上，別人看不到；要執行 push，版本才會上傳到 GitHub 等遠端，隊友才能拿到。"
      },
      {
        "question": "飛輪參數越調越糟，想回到早上那個能跑的版本，正確的做法是？",
        "options": [
          "憑記憶把參數一個一個改回去",
          "把整個專案資料夾刪掉重寫",
          "用 git log 找出早上那個版本的編號，再回到那個版本",
          "把電腦關機重開，程式就會自動還原"
        ],
        "answerIndex": 2,
        "explanation": "只要之前有 commit，git log 就找得到每個版本的編號，再用 git checkout 加上編號（或 git restore）回到那個版本，就能完整還原當時的整個專案。"
      }
    ],
    "simulation": null,
    "details": [
      {
        "kind": "concept",
        "title": "工作區、暫存區、儲存庫",
        "body": "Git 把程式的狀態分成三層：工作區是你正在改的檔案，暫存區是你挑好準備提交的檔案，儲存庫是已經存好的版本紀錄。改檔案只會動到工作區，要經過 git add 進暫存區、再經過 git commit 才會進儲存庫。分兩步的好處是你可以精挑細選：同一次修改裡，只把跟這個功能有關的檔案提交，測試用的雜檔先留在工作區。"
      },
      {
        "kind": "why",
        "title": "為什麼 FRC 隊伍需要版本控制",
        "body": "FRC 隊伍的程式會被很多人、很多次修改，又要在比賽現場快速應變。沒有版本控制，改壞了只能憑記憶重寫，隊友之間還會互相蓋掉檔案。有了 Git，每一次改動都有紀錄，誰改了什麼、什麼時候改的都查得到，改壞了可以整段退回，比賽前還能先把能跑的版本鎖起來當保險。對一支隊伍來說，版本控制不是加分項，而是基本配備。"
      },
      {
        "kind": "steps",
        "title": "第一次提交的六個步驟",
        "items": [
          "進入專案資料夾，執行 git init 建立儲存庫。",
          "建立 .gitignore，把編譯產物與暫存檔排除在外。",
          "執行 git status，確認要提交的檔案清單。",
          "執行 git add 把檔案放進暫存區。",
          "執行 git commit -m 寫一句說明，把版本存下來。",
          "執行 git log --oneline，確認版本已經出現在紀錄裡。"
        ]
      },
      {
        "kind": "table",
        "title": "本機常用指令對照",
        "headers": [
          "指令",
          "做什麼",
          "什麼時候用"
        ],
        "rows": [
          [
            "git init",
            "在資料夾建立儲存庫",
            "新專案第一次使用 Git 時"
          ],
          [
            "git status",
            "查看工作區與暫存區狀態",
            "每次提交前、搞不清楚現況時"
          ],
          [
            "git add",
            "把檔案放進暫存區",
            "決定哪些改動要存成版本時"
          ],
          [
            "git commit",
            "把暫存區存成一個版本",
            "完成一個小步驟、想留紀錄時"
          ],
          [
            "git log",
            "查看版本紀錄",
            "想找回舊版本、確認改了什麼時"
          ],
          [
            "git push",
            "把版本送到遠端",
            "想讓隊友拿到你的改動時"
          ]
        ]
      },
      {
        "kind": "mistake",
        "title": "只 commit 不 push，隊友還是拿不到",
        "body": "新手最常犯的錯是 commit 完就以為隊友看得到，結果隊友的電腦上什麼都沒有。commit 只存在自己的電腦上，一定要再執行 git push，版本才會上傳到遠端。反過來也一樣：隊友說他已經改好了，你要先 git pull 下載，才拿得到他的版本。另外兩個常見錯誤是把編譯產生的檔案一起提交，以及 commit 訊息只寫改東西，過一週連自己都看不懂那一版改了什麼。"
      }
    ],
    "exercises": [
      {
        "id": "ex1",
        "title": "第一次提交：把機器人程式存成版本",
        "scenario": "你剛用 WPILib 建立了一個新的機器人專案，底盤程式已經可以動了。請把這個專案變成 Git 儲存庫，把全部檔案加入暫存區，再存成第一個版本，訊息寫上這是第一版。",
        "exampleCode": `cd robot-code
git init
git add .
git commit -m "第一版：底盤可以動了"`,
        "exampleNote": "這個範例示範最基本的流程：初始化儲存庫、把檔案加入暫存區、提交第一個版本。注意提交訊息要寫清楚這版完成了什麼。",
        "starterCode": `cd robot-code
# 練習：在這裡初始化一個新的版本儲存庫
# 練習：把全部檔案加入暫存區
# 練習：把暫存區的檔案存成第一個版本，並寫一句說明`,
        "checks": [
          {
            "id": "c1",
            "label": "初始化儲存庫",
            "pattern": "git\\s+init",
            "hint": "執行 git init 建立儲存庫。"
          },
          {
            "id": "c2",
            "label": "把檔案加入暫存區",
            "pattern": "git\\s+add",
            "hint": "用 git add . 把全部檔案放進暫存區。"
          },
          {
            "id": "c3",
            "label": "提交版本並寫訊息",
            "pattern": "git\\s+commit\\s+-m",
            "hint": "用 git commit -m 加上一句說明提交版本。"
          }
        ],
        "solution": `cd robot-code
git init
git add .
git commit -m "第一版：底盤可以動了"`
      },
      {
        "id": "ex2",
        "title": "改好飛輪參數，再提交一個版本",
        "scenario": "你把飛輪目標轉速從 3000 調到 3500，測試後射球變穩了。請把這次修改存成一個新版本，訊息寫清楚調了什麼，讓隊友一看就知道這版的差別。",
        "exampleCode": `git add Robot.java
git commit -m "飛輪目標轉速改為 3500，射球更穩定"`,
        "exampleNote": "這個範例示範日常最常用的提交：改完程式後，先把改過的檔案加入暫存區，再提交。提交訊息寫上改了什麼數值、效果如何。",
        "starterCode": `# 練習：把修改過的檔案加入暫存區
# 練習：提交一個新版本，訊息寫清楚改了什麼`,
        "checks": [
          {
            "id": "c1",
            "label": "把修改過的檔案加入暫存區",
            "pattern": "git\\s+add",
            "hint": "用 git add 把改過的檔案放進暫存區。"
          },
          {
            "id": "c2",
            "label": "提交新版本並寫訊息",
            "pattern": "git\\s+commit\\s+-m",
            "hint": "用 git commit -m 加上一句說明提交版本。"
          }
        ],
        "solution": `git add Robot.java
git commit -m "飛輪目標轉速改為 3500，射球更穩定"`
      },
      {
        "id": "ex3",
        "title": "檢查狀態與版本紀錄",
        "scenario": "練習結束後，你不確定剛才的修改到底有沒有存成版本。請先查看目前的狀態，確認工作區是否乾淨，再查看版本紀錄，確認最新的版本訊息是否正確。",
        "exampleCode": `git status
git log --oneline`,
        "exampleNote": "這個範例示範兩個查詢指令：git status 看現在的狀態，git log --oneline 看版本紀錄。工作區乾淨代表所有改動都已經提交了。",
        "starterCode": `# 練習：查看目前的狀態，確認工作區是否乾淨
# 練習：查看版本紀錄，確認最新版本`,
        "checks": [
          {
            "id": "c1",
            "label": "查看目前狀態",
            "pattern": "git\\s+status",
            "hint": "用 git status 查看工作區與暫存區的狀態。"
          },
          {
            "id": "c2",
            "label": "查看版本紀錄",
            "pattern": "git\\s+log",
            "hint": "用 git log 查看版本紀錄，可以加 --oneline 濃縮顯示。"
          }
        ],
        "solution": `git status
git log --oneline`
      }
    ],
    "annotatedExample": {
      "title": "完整流程：初始化、提交、查看、上傳",
      "code": `git init -b main
git add .
git status
git commit -m "第一版：底盤可以動了"
git log --oneline
git remote add origin https://github.com/你的帳號/你的倉庫.git
git push -u origin main`,
      "lines": [
        {
          "note": "在專案資料夾建立儲存庫，並指定初始分支叫 main，之後 Git 就會開始記錄這個專案的版本。",
          "fn": "建立儲存庫"
        },
        {
          "note": "把專案裡的全部檔案放進暫存區，準備提交成版本。",
          "fn": "記錄版本"
        },
        {
          "note": "查看狀態，確認檔案都已經進暫存區、工作區沒有漏掉的修改。",
          "fn": "查看狀態"
        },
        {
          "note": "把暫存區的檔案存成第一個版本，訊息寫清楚這版完成了什麼。",
          "fn": "記錄版本"
        },
        {
          "note": "查看版本紀錄，確認剛才的版本已經出現，編號與訊息都正確。",
          "fn": "查看狀態"
        },
        {
          "note": "把本機儲存庫連上 GitHub 上的遠端倉庫，origin 是遠端的代號，網址要換成你們隊伍自己的倉庫。",
          "fn": "連結遠端"
        },
        {
          "note": "第一次推送加上 -u，記住遠端分支並把版本上傳到遠端 main 分支，隊友就能拿到這份程式。",
          "fn": "分享到遠端"
        }
      ],
      "functions": [
        {
          "name": "建立儲存庫",
          "summary": "用 git init 在專案資料夾建立儲存庫，讓 Git 開始記錄這個專案的版本。"
        },
        {
          "name": "記錄版本",
          "summary": "用 git add 把檔案放進暫存區，再用 git commit 存成版本，訊息寫清楚改了什麼。"
        },
        {
          "name": "查看狀態",
          "summary": "用 git status 看目前狀態、git log 看版本紀錄，提交前後都要確認一次。"
        },
        {
          "name": "分享到遠端",
          "summary": "用 git push 把本機版本上傳到遠端，隊友才能拿到你的改動。"
        },
        {
          "name": "連結遠端",
          "summary": "用 git remote add origin 加上倉庫網址，把本機儲存庫連上 GitHub 遠端；沒有這一步，git push 會因為找不到遠端而失敗。"
        }
      ]
    }
  },
  {
    "id": "git-2",
    "stageId": "wpilib",
    "number": 7,
    "title": "GitHub 協作：分支、合併與衝突",
    "summary": "學會開分支做實驗、合併回主線、同步遠端更新，兩個人改到同一段程式也不怕。",
    "content": [
      "主線是隊伍的生命線：比賽當天能上台的程式，一定是主線上的某一個版本。所有人都直接在主線改程式的話，誰都不知道現在主線到底能不能跑。分支就是為了解決這個問題：每個人先在自己的分支上改，改好測過了，再合併回主線。",
      "分支的想法很簡單：從現在的版本分叉出一條新的時間線，你在上面做的所有提交都只會留在這條分支上，不會影響主線。想做射手調校，就開一條射手分支；想重寫自動模式，就開一條自動模式分支。兩條分支互不干擾，每個人都可以放心實驗。",
      "開分支用 git branch 加上分支名字，切換分支用 git switch 或 git checkout。切換之後，工作區的檔案會立刻變成那條分支的樣子，就像換了一個平行世界。養成習慣：動手改程式之前先看一眼現在在哪條分支，確認自己沒有在主線上亂改。",
      "分支上的工作完成而且測試通過後，就可以合併回主線：先切回主線，再執行 git merge 加上分支名字。合併的意思是把分支上的改動帶進主線，讓主線也擁有這些改動。合併有兩種情況：如果主線從分支分出去後完全沒動過，合併只是把主線的指標往前移（快轉合併，不會產生新的提交）；如果兩邊都各自有新的提交，Git 會做三方合併，產生一個有兩個父提交的合併提交。合併完之後，記得測試一次主線還能不能跑，沒問題再把分支刪掉，保持分支清單乾淨。",
      "隊友的改動要靠 git pull 拿下來。pull 其實做了兩件事：先從遠端下載最新的版本，再把它合併進你目前的分支。預設是合併；如果設定成 rebase 或加上 --rebase，pull 會改用變基的方式把你的提交接到最新版本後面，歷史會被重寫，不要對已經公開分享的歷史使用。開始工作前先 pull 一次，確保自己是站在最新的版本上改程式，可以少掉很多不必要的衝突。養成每天開工先 pull 的習慣，隊伍的同步成本會低很多。",
      "衝突是 Git 在保護你，不是在找你麻煩。當兩個人改了同一個檔案的同一行，Git 不知道該聽誰的，就會停下來標示衝突，請人來決定。衝突只會發生在重疊的改動上，改到不同檔案或不同段落時，Git 都會自己合併好，你幾乎感覺不到它的存在。",
      "解衝突的流程固定是五步：先看 git status 找出哪些檔案有衝突，打開檔案找到 Git 留下的衝突標記，親手決定要留哪一邊或把兩邊合併成新的寫法，存檔後再 git add 標示已解決，最後 git commit 完成這次合併，合併完再編譯與測試一次，確認程式能跑。重點是不要急，衝突標記裡的每一行都要看過，確認程式邏輯還是對的。",
      "衝突標記長得很明確：<<<<<<< 開頭是目前分支的版本，======= 是分界線，>>>>>>> 結尾是對方分支的版本。解衝突就是把這三段標記刪掉，只留下真正要保留的程式碼。如果兩邊的改動其實都想要，就把兩邊的邏輯合併成一段新的程式，再測試一次確認能跑。",
      "比賽現場建議的分支策略很簡單：主線永遠保持能跑，任何實驗都開分支做。早上練好的一版先提交到主線，之後不管誰想調參數、試新寫法，都去開分支。比賽前一小時，除非分支已經測過，否則不要合併進主線。這個紀律能讓隊伍在壓力最大的時候，還有一個一定能跑的版本可以上場。",
      "GitHub 上的 Pull Request 是把分支合併回主線之前，讓隊友先看一次改動的機制。隊友可以在上面留言問問題、指出可能的錯誤，確認沒問題才合併。對 FRC 隊伍來說，這也是很好的學習方式：學長姐看學弟妹的程式，不只是在抓錯，也是在傳承寫程式的習慣與判斷。",
      "合併之後還有一件最重要的事：測試。合併可能把兩段各自能跑的程式拼成一段不能跑的程式，特別是當兩邊都改了同一個方法的邏輯時。所以合併完一定要重新編譯、跑一次模擬或實機測試，確認機器人還能動，才算真正完成。沒有測試過的合併，不要推上比賽場。"
    ],
    "starterCode": `cd robot-code
# 練習：先切換到自己的工作分支
# 練習：把分支上的改動合併回主線
# 練習：從遠端拿回隊友的最新版本`,
    "checks": [
      {
        "id": "c1",
        "label": "切換到工作分支",
        "pattern": "git\\s+(checkout|switch)",
        "hint": "用 git switch 或 git checkout 切換到你的工作分支。"
      },
      {
        "id": "c2",
        "label": "合併分支回主線",
        "pattern": "git\\s+merge",
        "hint": "先切回主線，再用 git merge 加上分支名字合併。"
      },
      {
        "id": "c3",
        "label": "從遠端同步更新",
        "pattern": "git\\s+pull",
        "hint": "用 git pull 從遠端下載隊友的更新並合併進來。"
      },
      {
        "id": "c4",
        "label": "建立新分支",
        "pattern": "git\\s+branch",
        "hint": "用 git branch 加上分支名字建立新分支。"
      }
    ],
    "quiz": [
      {
        "question": "想試著重寫自動模式，又不想弄壞現在能跑的版本，應該怎麼做？",
        "options": [
          "直接在主線改，改壞了再說",
          "把專案複製一份到桌面再改",
          "開一條新分支，在分支上改，測好了再合併回主線",
          "先把主線的程式全部刪掉再重寫"
        ],
        "answerIndex": 2,
        "explanation": "分支就是為了實驗而存在的：在分支上改不會影響主線，測好了再合併，主線永遠保持能跑。"
      },
      {
        "question": "合併時發生衝突，正確的做法是？",
        "options": [
          "把整個檔案刪掉重寫",
          "打開檔案看衝突標記，親手決定留哪一邊，刪掉標記後再提交",
          "直接關掉電腦，衝突就會消失",
          "隨便留一邊，不用測試就繼續"
        ],
        "answerIndex": 1,
        "explanation": "衝突要人來決定：看標記裡兩邊的版本，選出或合併出正確的程式，刪掉標記，再加入暫存區並提交，最後還要測試。"
      },
      {
        "question": "git pull 做了什麼？",
        "options": [
          "把你的版本上傳到遠端",
          "從遠端下載最新版本，並合併進你目前的分支",
          "刪除本機所有的分支",
          "把遠端的版本複製一份到桌面"
        ],
        "answerIndex": 1,
        "explanation": "pull 預設是先下載遠端的更新，再合併進目前分支；上傳用的則是 push，兩者方向剛好相反。（pull 也可以設定成用 rebase 代替合併。）"
      }
    ],
    "simulation": null,
    "details": [
      {
        "kind": "concept",
        "title": "分支是什麼",
        "body": "分支是一條獨立的開發線，從某個版本分叉出去之後，你在上面做的提交都只屬於這條分支，主線完全不受影響。你可以把分支想成平行世界：主線的世界裡機器人照常能跑，分支的世界裡你可以大膽實驗，實驗成功了再把結果帶回主線，失敗了就把分支丟掉，主線連一點痕跡都不會留下。"
      },
      {
        "kind": "why",
        "title": "為什麼不能直接在主線改程式",
        "body": "主線是隊伍隨時能上場的版本，所有人直接在主線改，就等於所有人都在拆同一台正在比賽的機器人。一個人改壞了，全隊都跟著不能跑，而且很難分清是誰的改動出問題。用分支隔開之後，每個人改自己的部分，改好測過了才合併進主線，主線永遠有一個能跑的狀態，隊伍在比賽現場也才有底氣。"
      },
      {
        "kind": "steps",
        "title": "解衝突的五個步驟",
        "items": [
          "執行 git status，找出標示為衝突的檔案。",
          "打開檔案，找到以 <<<<<<<、=======、>>>>>>> 包起來的衝突區塊。",
          "親手決定要留哪一邊，或把兩邊合併成新的寫法，刪掉所有衝突標記。",
          "存檔後執行 git add，把解決好的檔案放進暫存區。",
          "執行 git commit 完成合併，再編譯與測試一次，確認程式能跑。"
        ]
      },
      {
        "kind": "table",
        "title": "分支與協作指令對照",
        "headers": [
          "指令",
          "做什麼",
          "什麼時候用"
        ],
        "rows": [
          [
            "git branch",
            "建立或列出分支",
            "開始新功能、查看有哪些分支時"
          ],
          [
            "git switch",
            "切換到另一條分支",
            "換任務、回主線準備合併時"
          ],
          [
            "git merge",
            "把分支合併進目前分支",
            "分支工作完成、測試通過後"
          ],
          [
            "git pull",
            "下載遠端更新並合併",
            "開工前、想拿隊友的改動時"
          ],
          [
            "git push",
            "把版本上傳到遠端",
            "提交後想分享給隊友時"
          ]
        ]
      },
      {
        "kind": "mistake",
        "title": "衝突直接刪掉整段，連隊友的改動一起丟了",
        "body": "解衝突時最危險的習慣是看不懂就整段刪掉，結果把隊友寫好的功能也一起刪了。衝突標記裡的兩邊都要讀過，搞清楚各自在做什麼，再決定怎麼合併。另一個常見錯誤是在沒有更新的舊分支上改了半天，合併時才發現主線早就變了很多，衝突一大堆。開始工作前先切到主線 pull 一次，再開新分支，可以少掉很多麻煩。合併後不測試就直接上場，更是比賽現場的大忌。"
      }
    ],
    "exercises": [
      {
        "id": "ex1",
        "title": "開分支調整射手，不動主線",
        "scenario": "射手目前在主線上跑得好好的，但你想試試把目標轉速調高，看看射程會不會更穩。請開一條新的分支，名字叫做射手調校，再切換到這條分支上工作，主線保持原樣。",
        "exampleCode": `git branch shooter-tuning
git switch shooter-tuning`,
        "exampleNote": "這個範例示範開分支與切換：先用分支指令建立新分支，再用切換指令移到那條分支上。之後的所有提交都會留在這條分支，不會影響主線。",
        "starterCode": `# 練習：建立一條新的工作分支
# 練習：切換到這條新的分支上`,
        "checks": [
          {
            "id": "c1",
            "label": "建立新分支",
            "pattern": "git\\s+branch",
            "hint": "用 git branch 加上分支名字建立新分支。"
          },
          {
            "id": "c2",
            "label": "切換到新分支",
            "pattern": "git\\s+(checkout|switch)",
            "hint": "用 git switch 或 git checkout 切換到新分支。"
          }
        ],
        "solution": `git branch shooter-tuning
git switch shooter-tuning`
      },
      {
        "id": "ex2",
        "title": "分支測試通過，合併回主線",
        "scenario": "射手調校分支上測試通過了，射球比以前更穩。請先切回主線，再把射手調校分支的改動合併進來，讓主線也擁有這個改進。",
        "exampleCode": `git switch main
git merge shooter-tuning`,
        "exampleNote": "這個範例示範合併的標準順序：先切回要接收改動的分支，通常是主線，再把工作分支合併進來。合併完記得測試一次主線還能不能跑。",
        "starterCode": `# 練習：先切換回主線
# 練習：把工作分支的改動合併進主線`,
        "checks": [
          {
            "id": "c1",
            "label": "切換回主線",
            "pattern": "git\\s+(checkout|switch)\\s+main",
            "hint": "用 git switch main 切回主線。"
          },
          {
            "id": "c2",
            "label": "合併工作分支",
            "pattern": "git\\s+merge",
            "hint": "用 git merge 加上分支名字合併。"
          }
        ],
        "solution": `git switch main
git merge shooter-tuning`
      },
      {
        "id": "ex3",
        "title": "解決衝突，完成合併",
        "scenario": "合併時 Git 停下來，說機器人主程式有衝突：你改了飛輪的目標轉速，隊友改了同一行的射球條件。假設你已經打開檔案看過標記，決定兩邊的改動都要保留，也已經把標記刪掉、存檔了。請把解決好的檔案加入暫存區，再提交完成這次合併。",
        "exampleCode": `git add Robot.java
git commit -m "解決衝突：保留飛輪新轉速與射球新條件"`,
        "exampleNote": "這個範例示範解衝突的收尾：檔案改好、標記刪掉之後，要再加入暫存區並提交，合併才算完成。提交訊息要寫清楚這次解決了什麼衝突。",
        "starterCode": `# 練習：把已經解決衝突的檔案加入暫存區
# 練習：提交這次合併，訊息寫清楚解決了什麼衝突`,
        "checks": [
          {
            "id": "c1",
            "label": "把解決好的檔案加入暫存區",
            "pattern": "git\\s+add",
            "hint": "用 git add 把解決好衝突的檔案放進暫存區。"
          },
          {
            "id": "c2",
            "label": "提交完成合併",
            "pattern": "git\\s+commit",
            "hint": "用 git commit 提交，訊息寫清楚解決了什麼衝突。"
          }
        ],
        "solution": `git add Robot.java
git commit -m "解決衝突：保留飛輪新轉速與射球新條件"`
      }
    ],
    "annotatedExample": {
      "title": "完整流程：開分支、改射手、合併、同步",
      "code": `git branch shooter-tuning
git switch shooter-tuning
git add .
git commit -m "調整飛輪目標轉速"
git switch main
git merge shooter-tuning
git push origin main`,
      "lines": [
        {
          "note": "建立一條叫做射手調校的新分支，之後的實驗都在這條分支上進行。",
          "fn": "開分支"
        },
        {
          "note": "切換到剛建立的分支，工作區的檔案就變成這條分支的樣子。",
          "fn": "開分支"
        },
        {
          "note": "把改好的檔案放進暫存區，準備提交。",
          "fn": "記錄版本"
        },
        {
          "note": "把這次的調整存成一個版本，訊息寫清楚改了什麼。",
          "fn": "記錄版本"
        },
        {
          "note": "分支上的工作測好了，切回主線，準備把改動合併進來。",
          "fn": "合併分支"
        },
        {
          "note": "把射手調校分支的改動合併進主線，主線也擁有新的飛輪轉速。",
          "fn": "合併分支"
        },
        {
          "note": "把合併好的主線推送到遠端，隊友才能拿到這次合併的結果；只 pull 不 push 的話，合併還只在你自己的電腦上。",
          "fn": "同步遠端"
        }
      ],
      "functions": [
        {
          "name": "開分支",
          "summary": "用 git branch 建立新分支，再用 git switch 切換過去，在分支上實驗不會影響主線。"
        },
        {
          "name": "記錄版本",
          "summary": "在分支上照平常的流程提交：git add 放進暫存區，git commit 存成版本。"
        },
        {
          "name": "合併分支",
          "summary": "切回主線後用 git merge 把分支的改動接進主線，合併完要測試一次。"
        },
        {
          "name": "同步遠端",
          "summary": "用 git pull 從遠端下載隊友的更新並合併，確保手上的版本跟大家同步。"
        }
      ]
    }
  },
  {
    "id": "wpilib-2",
    "stageId": "wpilib",
    "number": 8,
    "title": "馬達與控制器",
    "summary": "用 PWMVictorSPX 驅動馬達，用搖桿控制底盤速度。",
    "content": [
      "馬達本身只聽得懂電壓，程式與馬達之間需要一個翻譯：馬達控制器。它接收程式給的 -1.0 到 1.0 速度值，轉成對應的電壓輸出給馬達，-1 是全速倒退，1 是全速前進，0 是停止。",
      "為什麼是 -1.0 到 1.0，而不是 0 到 100 或 0 到 12？因為這是一個比例：1 代表控制器能輸出的最大值，0.5 就是一半。這樣寫程式時不用管電池電壓是多少，語意永遠是全速的幾成，直覺又好調。",
      "底盤通常有左右兩邊的馬達，左右速度不一樣時機器人就會轉向。DifferentialDrive 就是把左右馬達包起來的差速驅動工具，你給它前進與轉向兩個數字，它幫你算出左右兩邊各自該跑多快。",
      "arcadeDrive 是最常用的操作方式：第一個參數是前進速度，第二個參數是轉向。搖桿往前推，前進是正值；搖桿往右推，X 軸讀值是正值，但轉向參數的正值代表逆時針（往左轉），所以想往右轉要把 X 軸取負號再傳進去，寫成 arcadeDrive(-getY(), -getX())。一個搖桿同時管前進與轉向，駕駛員最好上手。另外注意：雙參數的 arcadeDrive 預設會把輸入平方（squareInputs=true），輸入 0.5 實際只輸出約 0.25；想讓輸入等於輸出，就用三參數版並把第三個參數設為 false。",
      "搖桿的 Y 軸有一個容易踩的坑：往前推時讀到的數值是負的，往後拉才是正的。這不是壞掉，而是搖桿的座標習慣跟我們想像的方向相反，所以寫程式時通常要把 Y 軸取負號，才會推前進、拉後退。",
      "X 軸則是往右推為正、往左推為負，跟直覺一致。把 Y 軸取負、X 軸直接用，是大多數隊伍的標準寫法，第一次寫底盤程式時先記住這個組合，可以少掉一次方向反了的除錯。",
      "馬達控制器有兩種常見接法：用訊號線接的脈衝寬度調變控制器，以及用匯流排接的控制器。兩種在程式裡的差別主要是建立物件時用的類別與通道編號不同，但驅動方式一樣，都是給 -1.0 到 1.0 的速度值。",
      "不管用哪種控制器，通道編號一定要跟實際接線對上。程式寫 0 號，線卻插在 1 號，馬達就不會動；更麻煩的是左右接反，機器人會原地打轉。接線完成後第一件事就是逐一測試每顆馬達的方向與編號。",
      "輸出範圍的限制不能只靠駕駛員的手感。程式裡應該在把速度交給馬達之前先做限制，確保數值永遠落在 -1.0 到 1.0 之間。搖桿讀值本身就在這個範圍內，但經過加減、乘上倍率或加上修正值之後，就有可能超出。",
      "搖桿還有一個小毛病：手放開時不一定剛好回到 0，可能停在 0.03 或 -0.04，機器人就會慢慢蠕動。解法是加一個死區：絕對值小於 0.05 就當作 0，這樣手放開時機器人真的會停下來。",
      "左右馬達的方向也常常需要調整。同一顆馬達裝在左邊與右邊時，朝向是相反的，所以有一邊需要反轉，否則兩邊會朝不同方向轉，機器人只會原地掙扎。反轉要在初始化時設定好，不要在每個週期裡反覆設定。程式裡用 leftMotor.setInverted(true) 或 rightMotor.setInverted(true) 來反轉其中一邊；實際要反轉哪一邊，要看馬達的安裝方向與接線，裝好後實際測試決定，不要用猜的。",
      "最後要記得，底盤程式的核心只有三件事：讀搖桿、算速度、交給馬達。把這三件事寫清楚，再加上範圍限制與死區，就是一台開起來順手、停得下來、不會暴衝的底盤。"
    ],
    "starterCode": `import edu.wpi.first.wpilibj.Joystick;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;

public class Drivetrain {
    private Joystick joystick = new Joystick(0);
    private DifferentialDrive drive;

    public void driveWithJoystick() {
        double forward = -joystick.getY();
        double turn = -joystick.getX();
        // 練習：用 drive.arcadeDrive(forward, turn) 驅動底盤
    }
}`,
    "checks": [
      {
        "id": "c1",
        "label": "讀取搖桿 Y 軸",
        "pattern": "-\\s*joystick\\.getY\\s*\\(\\s*\\)",
        "hint": "用 -joystick.getY() 取得前進方向的輸入，往前推是負值，一定要取負號。"
      },
      {
        "id": "c2",
        "label": "讀取搖桿 X 軸",
        "pattern": "-\\s*joystick\\.getX\\s*\\(\\s*\\)",
        "hint": "用 -joystick.getX() 取得轉向的輸入，往右推是正值，但轉向正值是往左轉，一定要取負號。"
      },
      {
        "id": "c3",
        "label": "呼叫 arcadeDrive",
        "pattern": "arcadeDrive\\s*\\(",
        "hint": "呼叫 drive.arcadeDrive(forward, turn) 驅動底盤。"
      }
    ],
    "quiz": [
      {
        "question": "馬達控制器的 set() 接收的數值範圍是？",
        "options": [
          "0 到 100",
          "-1.0 到 1.0",
          "0 到 12",
          "-100 到 100"
        ],
        "answerIndex": 1,
        "explanation": "set() 接收 -1.0 到 1.0，代表全速倒退到全速前進。"
      },
      {
        "question": "arcadeDrive 的兩個參數分別代表什麼？",
        "options": [
          "左輪與右輪速度",
          "前進速度與轉向",
          "目標位置與速度",
          "電壓與電流"
        ],
        "answerIndex": 1,
        "explanation": "arcadeDrive(forward, turn) 用一個搖桿同時控制前進與轉向。"
      }
    ],
    "simulation": "chassis",
    "details": [
      {
        "kind": "concept",
        "title": "馬達控制器在做什麼",
        "body": "馬達控制器是程式與馬達之間的翻譯官：程式給它一個 -1.0 到 1.0 的比例值，它轉成對應的電壓與方向輸出給馬達。程式不需要直接碰電壓，只要決定要跑多快、往哪個方向，剩下的交給控制器處理。"
      },
      {
        "kind": "why",
        "title": "為什麼速度用 -1.0 到 1.0",
        "body": "用比例而不是絕對電壓有兩個好處：第一，語意清楚，0.5 永遠是全速的一半，不用換算；第二，跟電池電壓脫鉤，電池滿電或快沒電時，同一個比例值代表的意圖不變。程式寫的是意圖，控制器負責把意圖變成當下能輸出的電壓。"
      },
      {
        "kind": "steps",
        "title": "搖桿開車的資料流",
        "items": [
          "讀取搖桿 Y 軸，取負號得到前進速度。",
          "讀取搖桿 X 軸，得到轉向速度。",
          "對兩個數值做死區處理，太小的值當作零。",
          "把前進與轉向交給差速驅動，算出左右馬達速度。",
          "差速驅動把速度交給左右馬達控制器，機器人開始移動。"
        ]
      },
      {
        "kind": "table",
        "title": "常見馬達控制器對照",
        "headers": [
          "接法",
          "程式裡的類別舉例",
          "要注意的事"
        ],
        "rows": [
          [
            "訊號線接法",
            "脈衝寬度調變控制器",
            "通道編號要跟接線對上"
          ],
          [
            "匯流排接法",
            "SparkMax（REV，CAN 匯流排）",
            "裝置編號要跟設定對上，韌體要更新；2025 年起 CANSparkMax 改名為 SparkMax，寫法是 new SparkMax(裝置編號, MotorType.kBrushless)"
          ],
          [
            "兩種接法共通",
            "都用速度值驅動",
            "速度範圍都是負一到正一"
          ]
        ]
      },
      {
        "kind": "mistake",
        "title": "忘記把搖桿 Y 軸取負號",
        "body": "搖桿往前推時 Y 軸讀值是負的，如果直接拿去當作前進速度，機器人會往後退，駕駛員會以為程式壞了。正確做法是把 Y 軸取負號再使用，寫完後一定要實際推搖桿確認方向，不要只看程式覺得對就好。接線與方向問題也要分段測試：先單獨測左邊馬達，再測右邊，最後才測整台底盤，這樣立刻知道是哪一邊出問題。"
      }
    ],
    "exercises": [
      {
        "id": "ex1",
        "title": "用搖桿驅動底盤",
        "scenario": "底盤已經接好左右馬達與差速驅動，搖桿插在零號埠。請寫一個方法：讀搖桿的前後與轉向，處理好方向正負號，再交給差速驅動。",
        "exampleCode": `import edu.wpi.first.wpilibj.Joystick;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;

public class Drivetrain {
    private Joystick joystick = new Joystick(0);
    private DifferentialDrive drive;

    public void driveWithJoystick() {
        double forward = -joystick.getY();
        double turn = -joystick.getX();
        drive.arcadeDrive(forward, turn);
    }
}`,
        "exampleNote": "這個範例示範最標準的搖桿開車寫法：Y 軸取負號當作前進，X 軸直接當作轉向，再一起交給差速驅動。",
        "starterCode": `import edu.wpi.first.wpilibj.Joystick;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;

public class Drivetrain {
    private Joystick joystick = new Joystick(0);
    private DifferentialDrive drive;

    public void driveWithJoystick() {
        // 練習：讀取搖桿前後方向的數值，並處理好正負號
        // 練習：讀取搖桿左右轉向的數值
        // 練習：把前進與轉向數值交給差速驅動
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "讀取搖桿前後方向",
            "pattern": "-\\s*joystick\\.getY\\s*\\(\\s*\\)",
            "hint": "用搖桿讀取前後方向的數值，記得取負號。"
          },
          {
            "id": "c2",
            "label": "讀取搖桿左右轉向",
            "pattern": "-\\s*joystick\\.getX\\s*\\(\\s*\\)",
            "hint": "用搖桿讀取左右轉向的數值，記得取負號，否則往右推會往左轉。"
          },
          {
            "id": "c3",
            "label": "呼叫差速驅動的前進轉向方法",
            "pattern": "arcadeDrive\\s*\\(",
            "hint": "把前進與轉向數值交給差速驅動。"
          }
        ],
        "solution": `import edu.wpi.first.wpilibj.Joystick;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;

public class Drivetrain {
    private Joystick joystick = new Joystick(0);
    private DifferentialDrive drive;

    public void driveWithJoystick() {
        double forward = -joystick.getY();
        double turn = -joystick.getX();
        drive.arcadeDrive(forward, turn);
    }
}`
      },
      {
        "id": "ex2",
        "title": "限制馬達速度並加上死區",
        "scenario": "駕駛員的手有時會抖，搖桿放開後也可能停在很小的數值，機器人會慢慢蠕動。請寫一個方法：把速度限制在正負一之間，太小的值當作零，再把結果交給左右馬達。",
        "exampleCode": `import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.motorcontrol.PWMVictorSPX;

public class Drivetrain {
    private PWMVictorSPX leftMotor = new PWMVictorSPX(0);
    private PWMVictorSPX rightMotor = new PWMVictorSPX(1);

    public double limitSpeed(double speed) {
        return MathUtil.clamp(speed, -1.0, 1.0);
    }

    public double applyDeadband(double value) {
        if (Math.abs(value) < 0.05) {
            return 0;
        }
        return value;
    }

    public void setMotors(double speed) {
        double limited = applyDeadband(MathUtil.clamp(speed, -1.0, 1.0));
        leftMotor.set(limited);
        rightMotor.set(limited);
    }
}`,
        "exampleNote": "這個範例示範兩層保護：用範圍限制把速度夾在正負一之間，再用死區把太小的值歸零，最後把結果交給左右馬達。",
        "starterCode": `import edu.wpi.first.wpilibj.motorcontrol.PWMVictorSPX;

public class Drivetrain {
    private PWMVictorSPX leftMotor = new PWMVictorSPX(0);
    private PWMVictorSPX rightMotor = new PWMVictorSPX(1);

    public double limitSpeed(double speed) {
        // 練習：把輸入的速度限制在正負一之間，再把結果回傳
        // 練習：寫出回傳限制後結果的敘述
        return 0;
    }

    public void setMotors(double speed) {
        // 練習：先對速度做限制，太小的值當作零，再把結果交給左邊的馬達
        // 練習：把同樣的結果交給右邊的馬達
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "用範圍限制把速度夾在正負一之間",
            "pattern": "MathUtil\\.clamp\\s*\\(",
            "hint": "用範圍限制工具把速度夾在負一到正一之間。"
          },
          {
            "id": "c2",
            "label": "把速度交給左邊馬達",
            "pattern": "leftMotor\\.set\\s*\\(",
            "hint": "把限制後的速度交給左邊的馬達。"
          },
          {
            "id": "c3",
            "label": "把速度交給右邊馬達",
            "pattern": "rightMotor\\.set\\s*\\(",
            "hint": "把限制後的速度交給右邊的馬達。"
          },
          {
            "id": "c4",
            "label": "太小的值當作零（死區）",
            "pattern": "applyDeadband\\s*\\(|Math\\.abs\\s*\\(\\s*speed\\s*\\)\\s*<\\s*0\\.05",
            "hint": "寫一個死區方法或判斷，太小的值直接當作零。"
          }
        ],
        "solution": `import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.motorcontrol.PWMVictorSPX;

public class Drivetrain {
    private PWMVictorSPX leftMotor = new PWMVictorSPX(0);
    private PWMVictorSPX rightMotor = new PWMVictorSPX(1);

    public double limitSpeed(double speed) {
        return MathUtil.clamp(speed, -1.0, 1.0);
    }

    public double applyDeadband(double value) {
        if (Math.abs(value) < 0.05) {
            return 0;
        }
        return value;
    }

    public void setMotors(double speed) {
        double limited = applyDeadband(MathUtil.clamp(speed, -1.0, 1.0));
        leftMotor.set(limited);
        rightMotor.set(limited);
    }
}`
      }
    ],
    "annotatedExample": {
      "title": "完整底盤範例：搖桿開車、死區處理、速度限制",
      "code": `import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.Joystick;
import edu.wpi.first.wpilibj.motorcontrol.PWMVictorSPX;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;

public class Drivetrain {
    private PWMVictorSPX leftMotor = new PWMVictorSPX(0);
    private PWMVictorSPX rightMotor = new PWMVictorSPX(1);
    private DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
    private Joystick joystick = new Joystick(0);

    public void driveWithJoystick() {
        double forward = -joystick.getY();
        double turn = -joystick.getX();
        forward = applyDeadband(forward);
        turn = applyDeadband(turn);
        drive.arcadeDrive(forward, turn);
    }

    public void driveForward(double speed) {
        double limited = MathUtil.clamp(speed, -1.0, 1.0);
        drive.arcadeDrive(limited, 0, false);
    }

    public void stop() {
        drive.arcadeDrive(0, 0);
    }

    private double applyDeadband(double value) {
        if (Math.abs(value) < 0.05) {
            return 0;
        }
        return value;
    }
}`,
      "lines": [
        {
          "note": "引入範圍限制工具，用來把速度夾在正負一之間。"
        },
        {
          "note": "引入搖桿類別，用來讀取駕駛員的操作。"
        },
        {
          "note": "引入訊號線馬達控制器類別。"
        },
        {
          "note": "引入差速驅動類別，負責把前進與轉向換算成左右馬達速度。"
        },
        {
          "note": "空白行，讓程式分段更清楚。"
        },
        {
          "note": "宣告底盤類別，負責所有跟開車有關的操作。"
        },
        {
          "note": "建立左邊馬達控制器，接在零號通道。"
        },
        {
          "note": "建立右邊馬達控制器，接在一號通道。"
        },
        {
          "note": "用左右馬達建立差速驅動物件。"
        },
        {
          "note": "建立搖桿物件，接在零號埠。"
        },
        {
          "note": "空白行，讓程式分段更清楚。"
        },
        {
          "note": "用搖桿開車的方法，由手動週期方法呼叫。",
          "fn": "driveWithJoystick"
        },
        {
          "note": "讀取搖桿前後方向並取負號，往前推得到正的前進速度。"
        },
        {
          "note": "讀取搖桿左右方向並取負號：往右推時 X 軸是正值，轉向參數的正值卻是往左轉，取負號後機器人才會往右轉。"
        },
        {
          "note": "對前進速度做死區處理，太小的值當作零。"
        },
        {
          "note": "對轉向速度做死區處理，太小的值當作零。"
        },
        {
          "note": "把前進與轉向交給差速驅動，驅動左右馬達。"
        },
        {
          "note": "這個方法的結尾大括號。"
        },
        {
          "note": "空白行，讓程式分段更清楚。"
        },
        {
          "note": "讓底盤直線前進的方法，接收一個速度值。",
          "fn": "driveForward"
        },
        {
          "note": "把速度限制在正負一之間，避免超出馬達可接受的範圍。"
        },
        {
          "note": "以前進速度直行，轉向為零；第三個參數 false 表示不把輸入平方，輸入 0.5 就是一半速度。"
        },
        {
          "note": "這個方法的結尾大括號。"
        },
        {
          "note": "空白行，讓程式分段更清楚。"
        },
        {
          "note": "讓底盤完全停下來的方法。",
          "fn": "stop"
        },
        {
          "note": "前進與轉向都給零，左右馬達都停止。"
        },
        {
          "note": "這個方法的結尾大括號。"
        },
        {
          "note": "空白行，讓程式分段更清楚。"
        },
        {
          "note": "處理死區的內部方法，只給這個類別自己使用。",
          "fn": "applyDeadband"
        },
        {
          "note": "判斷輸入值的絕對值是否小於零點零五。"
        },
        {
          "note": "太小的值直接回傳零，機器人不會因為搖桿抖動而蠕動。"
        },
        {
          "note": "條件判斷的結尾大括號。"
        },
        {
          "note": "夠大的值就原樣回傳，不做任何改變。"
        },
        {
          "note": "這個方法的結尾大括號。"
        },
        {
          "note": "整個類別的結尾大括號。"
        }
      ],
      "functions": [
        {
          "name": "driveWithJoystick",
          "summary": "讀搖桿的前後與轉向，取負號修正 Y 軸方向，做死區處理後交給差速驅動，是手動開車的主入口。"
        },
        {
          "name": "driveForward",
          "summary": "接收一個速度值，先限制在正負一之間，再讓底盤直線前進，適合自動模式使用。"
        },
        {
          "name": "stop",
          "summary": "把前進與轉向都設為零，讓左右馬達停下來，適合模式切換或自動流程結束時呼叫。"
        },
        {
          "name": "applyDeadband",
          "summary": "把絕對值小於 0.05 的輸入當作零，避免搖桿放開後殘留的小數值讓機器人慢慢蠕動。"
        }
      ]
    }
  },
  {
    "id": "wpilib-3",
    "stageId": "wpilib",
    "number": 9,
    "title": "搖桿按鈕與 SmartDashboard",
    "summary": "用搖桿按鈕觸發動作，用 SmartDashboard 即時看數值、調參數，除錯先看儀表板。",
    "content": [
      "寫到底盤會動之後，下一個問題就是：怎麼讓駕駛員在比賽中做更多事？答案是搖桿上的按鈕。按鈕可以觸發射球、收球、切換模式，一顆按鈕就是一個明確的指令入口。",
      "搖桿按鈕的寫法是把搖桿物件與按鈕編號包起來，建立一個按鈕物件，再把要做的事綁上去。綁定時要說清楚是按下那一刻做一次，還是按住期間一直做，兩種語意的差別很大。",
      "按下那一刻做一次，適合射球、切換狀態這種一次性的動作；按住期間一直做，適合持續運轉輸送帶或持續瞄準。選錯語意會出現按一下射出十顆球，或放開按鈕還在繼續轉的怪現象。",
      "按鈕編號要跟實體搖桿對上，常見的寫法是從 1 開始編號，扳機通常是 1 號。寫程式前先確認駕駛員用的搖桿是哪一顆、哪個按鈕是扳機，不要憑印象猜編號。",
      "SmartDashboard 是 WPILib 內建的儀表板工具，程式可以把數字、開關狀態、文字送上去，駕駛站的電腦上就能即時看到。對新手來說，它是第一個、也是最重要的除錯工具。本課的 putNumber、getNumber、putBoolean 是 WPILib 2026 的標準寫法，學會概念後就能用在所有需要即時看數值的場合。",
      "把數值放上儀表板的方法很直覺：給它一個名稱與一個數值，它就會顯示在畫面上。名稱要寫得清楚，讓場邊的人一看就知道這是什麼，例如射手速度、目前轉速、是否可以射球。",
      "放上去之後還可以反過來讀：先在程式裡放一個預設值，駕駛員或程式設計師在儀表板上改數字，程式再把改好的數字讀回來。這就是調參數最快的方法，不用每次改數字都重新編譯、上傳。",
      "從儀表板讀數時一定要給預設值，因為第一次執行時儀表板上可能還沒有這個項目。預設值是安全的起點，萬一讀不到，就用預設值繼續跑，而不是拿到一個奇怪的數字讓機器人暴衝。",
      "為什麼除錯時要先看儀表板？因為大多數機器人問題都不是程式沒跑，而是程式跑了、但數值不是你以為的那個。搖桿讀值是不是 0、目標轉速是不是 3500、感測器有沒有讀到東西，這些問題看儀表板一秒就有答案。",
      "儀表板還有一個好處：它讓問題看得見。程式印在主控台的文字只有寫程式的人看得到，儀表板上的數字全隊都看得到，駕駛員、機械組、程式組可以指著同一個數字討論，溝通快很多。",
      "寫儀表板程式有一個習慣要養成：在 robotInit 先把所有要調的參數放上去，在每個週期把最新的狀態放上去。開機就放參數，週期就更新狀態，這樣任何時候打開儀表板，看到的都是最新、最完整的資訊。",
      "最後要記得，按鈕與儀表板不是兩個獨立的功能，而是一套操作流程：按鈕讓駕駛員在場上做決定，儀表板讓全隊在場邊看見機器人的狀態。按鈕管輸入，儀表板管輸出，兩者合起來，機器人才真正好開、好調、好除錯。"
    ],
    "details": [
      {
        "kind": "concept",
        "title": "搖桿按鈕與儀表板是什麼",
        "body": "搖桿按鈕是把搖桿物件與按鈕編號包起來的觸發器，建立之後可以綁定一個動作，按下、放開、按住各有不同的綁定方式。儀表板是內建的顯示工具，程式把數值或狀態放上去之後，駕駛站的電腦就能即時顯示；它同時支援寫入與讀取，程式可以把狀態顯示出來，也可以讓人在儀表板上改數字，再由程式讀回來當作參數。"
      },
      {
        "kind": "why",
        "title": "為什麼除錯要先看儀表板",
        "body": "程式出錯時，第一個問題通常不是程式邏輯錯，而是某個數值不是預期的值。儀表板讓所有關鍵數值同時攤在眼前：搖桿讀值、目標速度、目前速度、感測器狀態。先看儀表板，可以在一分鐘內排除一半以上的嫌疑，不用逐行猜程式哪裡錯。"
      },
      {
        "kind": "steps",
        "title": "用儀表板調參數的流程",
        "items": [
          "在程式啟動時，把要調的參數與預設值放上儀表板。",
          "在手動週期裡，從儀表板讀回目前的參數值。",
          "把讀回的參數交給對應的子系統，例如射手速度。",
          "在儀表板上改數字，觀察機器人的反應是否符合預期。",
          "找到合適的數值後，把它寫回程式當作新的預設值。"
        ]
      },
      {
        "kind": "table",
        "title": "按鈕綁定方式對照",
        "headers": [
          "綁定方式",
          "觸發時機",
          "適合的動作"
        ],
        "rows": [
          [
            "按下那一刻做一次",
            "按鈕剛被按下時",
            "射球一次、切換狀態"
          ],
          [
            "按住期間一直做",
            "按鈕持續被按住時",
            "持續運轉輸送帶、持續瞄準"
          ],
          [
            "放開時做一次",
            "按鈕剛被放開時",
            "停止運轉、收回機構"
          ]
        ]
      },
      {
        "kind": "mistake",
        "title": "從儀表板讀數卻忘了給預設值",
        "body": "從儀表板讀數時如果沒有給預設值，第一次讀取可能拿到不合理的結果，機器人會用錯誤的參數跑起來。正確做法是每次讀取都給一個安全的預設值，例如射手速度預設為 0.5，確保就算儀表板上還沒有這個項目，程式也不會暴衝。名稱也要讓全隊看得懂：寫射手速度比寫一個代號清楚，場邊的人不用問程式組，就能自己判斷機器人現在是什麼狀態。"
      }
    ],
    "starterCode": `import edu.wpi.first.wpilibj.Joystick;
import edu.wpi.first.wpilibj.TimedRobot;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;

public class Robot extends TimedRobot {
    private Joystick joystick = new Joystick(0);
    private Shooter shooter = new Shooter();
    private double shooterSpeed = 0.5;

    @Override
    public void robotInit() {
        // 練習：在儀表板上放一個可以調整的射手速度數值
        // 練習：建立一個搖桿按鈕，按下時可以執行射球動作
    }

    @Override
    public void teleopPeriodic() {
        // 練習：從儀表板讀回調整後的射手速度數值
        // 練習：把目前的射手速度與射球狀態顯示在儀表板上
    }
}`,
    "checks": [
      {
        "id": "c1",
        "label": "建立搖桿按鈕物件",
        "pattern": "new\\s+JoystickButton\\s*\\(",
        "hint": "建立一個搖桿按鈕物件，指定搖桿與按鈕編號。"
      },
      {
        "id": "c2",
        "label": "把數值放上儀表板",
        "pattern": "SmartDashboard\\.putNumber\\s*\\(",
        "hint": "把射手速度等數值放上儀表板。"
      },
      {
        "id": "c3",
        "label": "從儀表板讀回數值",
        "pattern": "SmartDashboard\\.getNumber\\s*\\(",
        "hint": "從儀表板讀回調整後的數值，記得給預設值。"
      },
      {
        "id": "c4",
        "label": "把開關狀態放上儀表板",
        "pattern": "SmartDashboard\\.putBoolean\\s*\\(",
        "hint": "把是否可以射球等開關狀態放上儀表板。"
      }
    ],
    "quiz": [
      {
        "question": "想讓駕駛員按一下按鈕就射一顆球，應該選哪種綁定？",
        "options": [
          "按下那一刻做一次",
          "按住期間一直做",
          "放開後一直做",
          "每二十毫秒做一次"
        ],
        "answerIndex": 0,
        "explanation": "射球是一次性的動作，適合在按下那一刻執行一次；按住一直做會連續射出多顆球。"
      },
      {
        "question": "從儀表板讀數時，為什麼要給預設值？",
        "options": [
          "為了讓程式跑快一點",
          "第一次讀取時儀表板上可能還沒有這個項目，預設值是安全的起點",
          "為了省電",
          "規則要求一定要寫"
        ],
        "answerIndex": 1,
        "explanation": "儀表板上的項目是程式放上去之後才出現，第一次讀取前可能還沒有，預設值可以避免拿到不合理的結果。"
      },
      {
        "question": "機器人行為異常時，為什麼建議先看儀表板？",
        "options": [
          "儀表板可以自動修復程式",
          "儀表板能同時顯示關鍵數值，快速確認數值是否符合預期",
          "儀表板比程式碼好看",
          "裁判要求先看儀表板"
        ],
        "answerIndex": 1,
        "explanation": "大多數問題是某個數值不是預期的值，儀表板讓搖桿讀值、目標速度、感測器狀態同時看得見，可以快速定位問題。"
      }
    ],
    "simulation": null,
    "exercises": [
      {
        "id": "ex1",
        "title": "按鈕綁定射球",
        "scenario": "駕駛員希望按一下搖桿扳機就射一顆球，放開後不要繼續射。請建立按鈕物件並綁定射球動作，讓按鈕按下那一刻執行一次。",
        "exampleCode": `import edu.wpi.first.wpilibj.Joystick;
import edu.wpi.first.wpilibj2.command.button.JoystickButton;

public class Robot {
    private Joystick joystick = new Joystick(0);
    private Shooter shooter = new Shooter();

    public void bindButtons() {
        new JoystickButton(joystick, 1).onTrue(shooter.shootCommand());
    }
}`,
        "exampleNote": "這個範例示範最基本的按鈕綁定：建立一號按鈕物件，按下那一刻執行射球指令，放開後不會重複執行。",
        "starterCode": `import edu.wpi.first.wpilibj.Joystick;

public class Robot {
    private Joystick joystick = new Joystick(0);
    private Shooter shooter = new Shooter();

    public void bindButtons() {
        // 練習：建立一個搖桿扳機按鈕物件
        // 練習：把射球動作綁在按下那一刻執行
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "建立搖桿按鈕物件",
            "pattern": "new\\s+JoystickButton\\s*\\(",
            "hint": "建立一個搖桿按鈕物件，指定搖桿與按鈕編號。"
          },
          {
            "id": "c2",
            "label": "綁定按下那一刻的動作",
            "pattern": "onTrue\\s*\\(",
            "hint": "用按下那一刻執行一次的綁定方式。"
          },
          {
            "id": "c3",
            "label": "綁定射球指令",
            "pattern": "shootCommand\\s*\\(",
            "hint": "綁定的動作要呼叫射手的射球指令。"
          }
        ],
        "solution": `import edu.wpi.first.wpilibj.Joystick;
import edu.wpi.first.wpilibj2.command.button.JoystickButton;

public class Robot {
    private Joystick joystick = new Joystick(0);
    private Shooter shooter = new Shooter();

    public void bindButtons() {
        new JoystickButton(joystick, 1).onTrue(shooter.shootCommand());
    }
}`
      },
      {
        "id": "ex2",
        "title": "用儀表板調射手速度",
        "scenario": "射手速度每次都要重新編譯才能改，太花時間。請在程式啟動時把速度放上儀表板，在手動週期讀回調整後的數值，並把目前的速度與是否就緒的狀態顯示出來。",
        "exampleCode": `import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;

public class Robot {
    private Shooter shooter = new Shooter();
    private double shooterSpeed = 0.5;

    public void initDashboard() {
        SmartDashboard.putNumber("Shooter Speed", shooterSpeed);
        SmartDashboard.putBoolean("Ready To Shoot", false);
    }

    public void updateDashboard() {
        shooterSpeed = SmartDashboard.getNumber("Shooter Speed", 0.5);
        shooter.setSpeed(shooterSpeed);
        SmartDashboard.putNumber("Current Speed", shooter.getSpeed());
        SmartDashboard.putBoolean("Ready To Shoot", shooter.isReady());
    }
}`,
        "exampleNote": "這個範例示範儀表板調參的完整循環：啟動時放預設值，週期裡讀回調整後的數值，再把最新狀態放回去顯示。",
        "starterCode": `import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;

public class Robot {
    private Shooter shooter = new Shooter();
    private double shooterSpeed = 0.5;

    public void initDashboard() {
        // 練習：在儀表板上放一個可以調整的射手速度數值
        // 練習：在儀表板上放一個表示是否可以射球的開關狀態
    }

    public void updateDashboard() {
        // 練習：從儀表板讀回調整後的射手速度數值
        // 練習：把目前的速度與是否可以射球的狀態顯示在儀表板上
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "把數值放上儀表板",
            "pattern": "SmartDashboard\\.putNumber\\s*\\(",
            "hint": "把射手速度放上儀表板。"
          },
          {
            "id": "c2",
            "label": "從儀表板讀回數值",
            "pattern": "SmartDashboard\\.getNumber\\s*\\(",
            "hint": "從儀表板讀回數值，記得給預設值。"
          },
          {
            "id": "c3",
            "label": "把開關狀態放上儀表板",
            "pattern": "SmartDashboard\\.putBoolean\\s*\\(",
            "hint": "把是否可以射球的狀態放上儀表板。"
          }
        ],
        "solution": `import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;

public class Robot {
    private Shooter shooter = new Shooter();
    private double shooterSpeed = 0.5;

    public void initDashboard() {
        SmartDashboard.putNumber("Shooter Speed", shooterSpeed);
        SmartDashboard.putBoolean("Ready To Shoot", false);
    }

    public void updateDashboard() {
        shooterSpeed = SmartDashboard.getNumber("Shooter Speed", 0.5);
        shooter.setSpeed(shooterSpeed);
        SmartDashboard.putNumber("Current Speed", shooter.getSpeed());
        SmartDashboard.putBoolean("Ready To Shoot", shooter.isReady());
    }
}`
      }
    ],
    "annotatedExample": {
      "title": "完整範例：按鈕射球，加上儀表板調速與狀態顯示",
      "code": `import edu.wpi.first.wpilibj.Joystick;
import edu.wpi.first.wpilibj.TimedRobot;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.button.JoystickButton;

public class Robot extends TimedRobot {
    private Joystick joystick = new Joystick(0);
    private Shooter shooter = new Shooter();
    private double shooterSpeed = 0.5;

    @Override
    public void robotInit() {
        SmartDashboard.putNumber("Shooter Speed", shooterSpeed);
        SmartDashboard.putBoolean("Ready To Shoot", false);
        new JoystickButton(joystick, 1).onTrue(shooter.shootCommand());
    }

    @Override
    public void teleopPeriodic() {
        shooterSpeed = SmartDashboard.getNumber("Shooter Speed", 0.5);
        shooter.setSpeed(shooterSpeed);
        SmartDashboard.putNumber("Current Speed", shooter.getSpeed());
        SmartDashboard.putBoolean("Ready To Shoot", shooter.isReady());
    }
}`,
      "lines": [
        {
          "note": "引入搖桿類別，用來讀取駕駛員的操作與按鈕。"
        },
        {
          "note": "引入固定週期機器人程式的基底類別。"
        },
        {
          "note": "引入儀表板工具，用來顯示數值與讀回參數。"
        },
        {
          "note": "引入搖桿按鈕類別，用來把按鈕與動作綁在一起。"
        },
        {
          "note": "空白行，讓程式分段更清楚。"
        },
        {
          "note": "宣告機器人類別，繼承固定週期的基底類別。"
        },
        {
          "note": "建立搖桿物件，接在零號埠。"
        },
        {
          "note": "建立射手物件，負責射球相關的操作。"
        },
        {
          "note": "宣告射手速度變數，預設值為零點五。"
        },
        {
          "note": "空白行，讓程式分段更清楚。"
        },
        {
          "note": "標示下面這個方法是覆寫父類別的方法。"
        },
        {
          "note": "程式啟動時只執行一次的方法，在這裡做初始化。",
          "fn": "robotInit"
        },
        {
          "note": "把射手速度放上儀表板，讓全隊可以看見與調整。"
        },
        {
          "note": "把是否可以射球的狀態放上儀表板，初始為尚未就緒。"
        },
        {
          "note": "建立一號扳機按鈕，按下那一刻執行射球指令。"
        },
        {
          "note": "這個方法的結尾大括號。"
        },
        {
          "note": "空白行，讓程式分段更清楚。"
        },
        {
          "note": "標示下面這個方法是覆寫父類別的方法。"
        },
        {
          "note": "手動模式期間每二十毫秒執行一次的方法。",
          "fn": "teleopPeriodic"
        },
        {
          "note": "從儀表板讀回調整後的射手速度，讀不到時用零點五當作預設值。"
        },
        {
          "note": "把讀回的速度交給射手，讓射手照新的速度運轉。"
        },
        {
          "note": "把射手目前的實際速度放上儀表板，方便確認有沒有跟上目標。"
        },
        {
          "note": "把射手是否就緒的狀態放上儀表板，駕駛員一看就知道能不能射。"
        },
        {
          "note": "這個方法的結尾大括號。"
        },
        {
          "note": "整個類別的結尾大括號。"
        }
      ],
      "functions": [
        {
          "name": "robotInit",
          "summary": "程式啟動時執行一次，把射手速度與就緒狀態放上儀表板，並把扳機按鈕綁定到射球指令。"
        },
        {
          "name": "teleopPeriodic",
          "summary": "手動模式期間每 20 毫秒執行一次，從儀表板讀回調整後的射手速度，更新射手並把最新狀態顯示在儀表板上。"
        }
      ]
    }
  },
  {
    "id": "command-1",
    "stageId": "command",
    "number": 10,
    "title": "Subsystem 與 Command",
    "summary": "把硬體包成 Subsystem，把動作寫成 Command，讓程式結構清晰可測。",
    "content": [
      "寫機器人程式最怕一件事：所有控制邏輯全部擠在同一個檔案裡，馬達、感測器、搖桿、計時混在一起，改一個地方就怕弄壞另一個地方。Command-Based 的做法就是把程式切成兩種角色，讓每一段程式只負責一件事。",
      "Subsystem（子系統）代表一組硬體，例如底盤、射手、取球機構。它只負責提供操作硬體的方法，像是讓馬達轉、讓馬達停、讀取目前轉速，裡面不應該出現搖桿判斷或比賽流程。",
      "Command（指令）代表一個動作，例如向前開兩秒、把飛輪加速到目標轉速、射出一顆球。它描述這個動作開始時要做什麼、進行中每一步要做什麼、什麼時候算做完、結束時要怎麼收尾。",
      "一個指令的生命週期有四個方法：initialize 在指令開始時只跑一次，適合歸零計時器或先加速；execute 在指令進行中每二十毫秒跑一次，適合持續驅動馬達；isFinished 每個週期被問一次，回傳真就代表做完了；end 在指令結束或被中斷時跑一次，適合把馬達停下來。",
      "每個指令都要在建構子裡宣告它需要哪些子系統，這就是需求宣告。排程器靠這個宣告來管理硬體，確保同一個子系統在同一時間只被一個指令使用，不會出現兩個指令搶同一顆馬達的混亂。",
      "為什麼要這麼麻煩？想像底盤同時收到兩個指令，一個說往前開，一個說原地轉圈，馬達最後聽誰的？如果沒有需求宣告，結果就是看誰最後寫入，機器人行為變得無法預測，比賽時這種不確定就是失分的開始。",
      "寫一個指令的習慣流程是：先想清楚它要操作哪個子系統，再決定開始、進行、完成、收尾四個步驟各要做什麼，最後才動手寫程式。先想再寫，寫出來的指令通常比較短，也比較好測試。",
      "指令有兩種結束方式。第一種是自己完成：isFinished 回傳真，排程器呼叫 end 做收尾。第二種是被中斷：另一個需要同一個子系統的指令開始了，排程器會先取消舊指令，同樣呼叫 end，但會告訴它自己是被中斷的。",
      "常見的誤解是把 execute 當成只跑一次的方法，結果把只需要做一次的事寫在裡面，例如歸零計時器，結果每二十毫秒就被歸零一次，計時永遠不會到。只做一次的事放 initialize，需要一直做的事才放 execute。",
      "另一個常見誤解是覺得 isFinished 不重要，隨便回傳假就好。一個永遠不結束的指令會一直佔著子系統，後面的指令排不進來，自動模式就會卡在第一步。完成條件要寫得明確，而且一定會在某個時刻成立。",
      "把子系統和指令分開之後，好處會慢慢出現：同一個射球指令可以在手動模式用按鈕觸發，也可以在自動模式排進流程；想改射球時間只要改一個地方；除錯時也可以單獨測試一個指令，不用整台機器人一起跑。"
    ],
    "starterCode": `import edu.wpi.first.wpilibj2.command.Command;
import edu.wpi.first.wpilibj2.command.SubsystemBase;

public class ShootCommand extends Command {
    private Shooter shooter;

    public ShootCommand(Shooter shooter) {
        this.shooter = shooter;
        // 練習：呼叫 addRequirements(shooter)，宣告獨佔射手子系統
    }

    @Override
    public void execute() {
        // 練習：呼叫 shooter.shoot() 執行射球
    }

    @Override
    public boolean isFinished() {
        // 練習：回傳 true 或寫下完成條件
        return false;
    }
}`,
    "checks": [
      {
        "id": "c1",
        "label": "繼承 Command",
        "pattern": "extends\\s+Command",
        "hint": "ShootCommand 要寫 extends Command。"
      },
      {
        "id": "c2",
        "label": "宣告 addRequirements",
        "pattern": "addRequirements\\s*\\(",
        "hint": "在建構子裡呼叫 addRequirements(shooter)。"
      },
      {
        "id": "c3",
        "label": "覆寫 execute",
        "pattern": "void\\s+execute\\s*\\(\\s*\\)",
        "hint": "加入 @Override public void execute() { ... }。"
      },
      {
        "id": "c4",
        "label": "覆寫 isFinished",
        "pattern": "boolean\\s+isFinished\\s*\\(\\s*\\)",
        "hint": "加入 @Override public boolean isFinished() { ... }。"
      }
    ],
    "quiz": [
      {
        "question": "addRequirements() 的作用是什麼？",
        "options": [
          "加快馬達速度",
          "宣告這個 Command 獨佔某個 Subsystem",
          "建立新的搖桿",
          "設定 PID 參數"
        ],
        "answerIndex": 1,
        "explanation": "排程器靠 addRequirements 避免兩個 Command 同時操作同一個 Subsystem。"
      },
      {
        "question": "isFinished() 回傳 true 時會發生什麼？",
        "options": [
          "機器人關機",
          "排程器呼叫 end() 並結束這個 Command",
          "重新啟動程式",
          "馬達全速運轉"
        ],
        "answerIndex": 1,
        "explanation": "完成條件成立後，排程器會執行 end() 收尾並釋放 Subsystem。"
      }
    ],
    "simulation": null,
    "details": [
      {
        "kind": "concept",
        "title": "子系統是什麼",
        "body": "子系統是硬體的代表，繼承子系統基礎類別，一個子系統管一組相關的硬體。它提供操作硬體的方法，例如設定馬達速度、讀取轉速，並且把硬體的細節藏起來，讓指令不需要知道馬達接在哪個接頭、要用什麼控制器。"
      },
      {
        "kind": "concept",
        "title": "指令的生命週期",
        "body": "指令開始時排程器先呼叫 initialize 一次，接著每個週期呼叫 execute，並且問 isFinished 是不是完成了。完成時呼叫 end 做收尾；如果中途被別的指令搶走子系統，也會呼叫 end，但會標示是被中斷的，讓收尾可以視情況處理。"
      },
      {
        "kind": "steps",
        "title": "寫一個指令的五個步驟",
        "items": [
          "決定這個指令要操作哪個子系統，並且在建構子裡宣告需求。",
          "在初始化方法裡做只做一次的準備，例如歸零計時器、開始加速。",
          "在執行方法裡寫每個週期都要重複的事，例如持續驅動馬達。",
          "在完成條件裡寫清楚什麼時候算做完，而且這個條件一定會成立。",
          "在結束方法裡收尾，例如停下馬達，不論正常結束或被中斷都要停。"
        ]
      },
      {
        "kind": "table",
        "title": "子系統與指令的分工對照",
        "headers": [
          "",
          "子系統",
          "指令"
        ],
        "rows": [
          [
            "代表什麼",
            "一組硬體",
            "一個動作"
          ],
          [
            "知道什麼",
            "馬達接法、感測器讀值",
            "動作的開始、進行、完成、收尾"
          ],
          [
            "舉例",
            "底盤、射手、取球機構",
            "向前開、加速飛輪、射球"
          ],
          [
            "會不會自己動",
            "不會，等指令來操作它",
            "不會，等排程器來執行它"
          ]
        ]
      },
      {
        "kind": "mistake",
        "title": "忘記宣告需求，兩個指令搶同一顆馬達",
        "body": "最常見的錯誤是建構子裡忘了寫需求宣告。程式可以編譯，機器人也可以動，但排程器不知道這個指令在用哪個子系統，就不會幫你擋下衝突。結果就是兩個指令同時寫入同一顆馬達，機器人一下往前一下轉圈。記住：每個指令的建構子第一件事就是宣告需求。"
      }
    ],
    "exercises": [
      {
        "id": "ex1",
        "title": "寫一個會自己停的取球指令",
        "scenario": "取球機構裝了一個感測器，拿到球時會回報。請寫一個取球指令：開始後讓取球機構持續運轉，感測器回報拿到球時就自己結束。",
        "exampleCode": `import edu.wpi.first.wpilibj2.command.Command;

public class IntakeCommand extends Command {
    private final Intake intake;

    public IntakeCommand(Intake intake) {
        this.intake = intake;
        addRequirements(intake);
    }

    @Override
    public void execute() {
        intake.collect();
    }

    @Override
    public void end(boolean interrupted) {
        intake.stop();
    }

    @Override
    public boolean isFinished() {
        return intake.hasBall();
    }
}`,
        "exampleNote": "範例示範一個完整的指令：建構子宣告獨佔取球機構，執行方法持續運轉，結束方法停下機構，完成條件是感測器回報已經拿到球。",
        "starterCode": `import edu.wpi.first.wpilibj2.command.Command;

public class IntakeCommand extends Command {
    private final Intake intake;

    public IntakeCommand(Intake intake) {
        this.intake = intake;
        // 練習：宣告這個指令獨佔取球機構
    }

    @Override
    public void execute() {
        // 練習：讓取球機構開始運轉，把球吸進來
    }

    @Override
    public boolean isFinished() {
        // 練習：判斷取球機構是不是已經拿到球了
        return false;
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "宣告獨佔取球機構",
            "pattern": "addRequirements\\s*\\(\\s*intake\\s*\\)",
            "hint": "在建構子裡宣告需求，讓排程器知道這個指令獨佔取球機構。"
          },
          {
            "id": "c2",
            "label": "執行方法讓取球機構運轉",
            "pattern": "intake\\.collect\\s*\\(\\s*\\)",
            "hint": "在執行方法裡讓取球機構開始運轉。"
          },
          {
            "id": "c3",
            "label": "完成條件檢查是否拿到球",
            "pattern": "hasBall\\s*\\(\\s*\\)",
            "hint": "在完成條件裡檢查感測器是不是已經回報拿到球。"
          }
        ],
        "solution": `import edu.wpi.first.wpilibj2.command.Command;

public class IntakeCommand extends Command {
    private final Intake intake;

    public IntakeCommand(Intake intake) {
        this.intake = intake;
        addRequirements(intake);
    }

    @Override
    public void execute() {
        intake.collect();
    }

    @Override
    public void end(boolean interrupted) {
        intake.stop();
    }

    @Override
    public boolean isFinished() {
        return intake.hasBall();
    }
}`
      },
      {
        "id": "ex2",
        "title": "射手預熱指令：轉速到了才結束",
        "scenario": "射球之前飛輪要先加速到目標轉速。請寫一個預熱指令：開始時把射手轉速設到比賽需要的目標值，轉速到達目標時才結束，讓下一個射球指令可以接著做。",
        "exampleCode": `import edu.wpi.first.wpilibj2.command.Command;

public class SpinUpCommand extends Command {
    private final Shooter shooter;

    public SpinUpCommand(Shooter shooter) {
        this.shooter = shooter;
        addRequirements(shooter);
    }

    @Override
    public void initialize() {
        shooter.setRpm(3500);
    }

    @Override
    public boolean isFinished() {
        return shooter.isAtSpeed();
    }
}`,
        "exampleNote": "範例示範只做一次的事放初始化方法：設定目標轉速只需要做一次，完成條件則是檢查射手是不是已經到達目標轉速。",
        "starterCode": `import edu.wpi.first.wpilibj2.command.Command;

public class SpinUpCommand extends Command {
    private final Shooter shooter;

    public SpinUpCommand(Shooter shooter) {
        this.shooter = shooter;
        // 練習：宣告這個指令獨佔射手機構
    }

    @Override
    public void initialize() {
        // 練習：把射手轉速設到比賽需要的目標值
    }

    @Override
    public boolean isFinished() {
        // 練習：判斷射手轉速是不是已經到達目標
        return false;
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "宣告獨佔射手機構",
            "pattern": "addRequirements\\s*\\(\\s*shooter\\s*\\)",
            "hint": "在建構子裡宣告需求，讓排程器知道這個指令獨佔射手機構。"
          },
          {
            "id": "c2",
            "label": "初始化時設定目標轉速",
            "pattern": "shooter\\.setRpm\\s*\\(",
            "hint": "在初始化方法裡把射手轉速設到目標值。"
          },
          {
            "id": "c3",
            "label": "完成條件檢查轉速是否到達",
            "pattern": "isAtSpeed\\s*\\(\\s*\\)",
            "hint": "在完成條件裡檢查射手轉速是不是已經到達目標。"
          }
        ],
        "solution": `import edu.wpi.first.wpilibj2.command.Command;

public class SpinUpCommand extends Command {
    private final Shooter shooter;

    public SpinUpCommand(Shooter shooter) {
        this.shooter = shooter;
        addRequirements(shooter);
    }

    @Override
    public void initialize() {
        shooter.setRpm(3500);
    }

    @Override
    public boolean isFinished() {
        return shooter.isAtSpeed();
    }
}`
      },
      {
        "id": "ex3",
        "title": "結束時一定要停下來",
        "scenario": "請寫一個向前開兩秒的指令：開始時歸零計時器並讓底盤向前開，兩秒一到就結束。不論是正常結束還是中途被別的指令打斷，結束時都要讓底盤停下來，否則機器人會繼續往前衝。",
        "exampleCode": `import edu.wpi.first.wpilibj.Timer;
import edu.wpi.first.wpilibj2.command.Command;

public class DriveForwardCommand extends Command {
    private final Drivetrain drive;
    private final Timer timer = new Timer();

    public DriveForwardCommand(Drivetrain drive) {
        this.drive = drive;
        addRequirements(drive);
    }

    @Override
    public void initialize() {
        timer.restart();
    }

    @Override
    public void execute() {
        drive.arcadeDrive(0.5, 0, false);
    }

    @Override
    public void end(boolean interrupted) {
        drive.stop();
    }

    @Override
    public boolean isFinished() {
        return timer.hasElapsed(2.0);
    }
}`,
        "exampleNote": "範例示範收尾的重要性：結束方法不論正常結束或被中斷都會執行，所以把停下底盤寫在這裡最保險；計時只做一次，所以放在初始化方法。驅動馬達要放在執行方法裡每圈重複呼叫，只在初始化呼叫一次的話，馬達安全機制會在 0.1 秒後把馬達停掉。",
        "starterCode": `import edu.wpi.first.wpilibj.Timer;
import edu.wpi.first.wpilibj2.command.Command;

public class DriveForwardCommand extends Command {
    private final Drivetrain drive;
    private final Timer timer = new Timer();

    public DriveForwardCommand(Drivetrain drive) {
        this.drive = drive;
        // 練習：宣告這個指令獨佔底盤
    }

    @Override
    public void initialize() {
        // 練習：開始計時
    }

    @Override
    public void execute() {
        // 練習：每個週期都讓底盤向前開
    }

    @Override
    public boolean isFinished() {
        return timer.hasElapsed(2.0);
    }

    // 練習：補上結束方法，不論正常結束或被中斷都要讓底盤停下來
}`,
        "checks": [
          {
            "id": "c1",
            "label": "宣告獨佔底盤",
            "pattern": "addRequirements\\s*\\(\\s*drive\\s*\\)",
            "hint": "在建構子裡宣告需求，讓排程器知道這個指令獨佔底盤。"
          },
          {
            "id": "c2",
            "label": "執行方法裡讓底盤向前開",
            "pattern": "arcadeDrive\\s*\\(",
            "hint": "在執行方法裡驅動底盤向前開，每個週期都要呼叫一次。"
          },
          {
            "id": "c3",
            "label": "覆寫結束方法",
            "pattern": "void\\s+end\\s*\\(\\s*boolean",
            "hint": "補上結束方法，接收一個代表是否被中斷的參數。"
          },
          {
            "id": "c4",
            "label": "結束時停下底盤",
            "pattern": "drive\\.stop\\s*\\(\\s*\\)",
            "hint": "在結束方法裡讓底盤停下來。"
          }
        ],
        "solution": `import edu.wpi.first.wpilibj.Timer;
import edu.wpi.first.wpilibj2.command.Command;

public class DriveForwardCommand extends Command {
    private final Drivetrain drive;
    private final Timer timer = new Timer();

    public DriveForwardCommand(Drivetrain drive) {
        this.drive = drive;
        addRequirements(drive);
    }

    @Override
    public void initialize() {
        timer.restart();
    }

    @Override
    public void execute() {
        drive.arcadeDrive(0.5, 0, false);
    }

    @Override
    public void end(boolean interrupted) {
        drive.stop();
    }

    @Override
    public boolean isFinished() {
        return timer.hasElapsed(2.0);
    }
}`
      }
    ],
    "annotatedExample": {
      "title": "射球兩秒的完整指令",
      "code": `import edu.wpi.first.wpilibj.Timer;
import edu.wpi.first.wpilibj2.command.Command;

public class ShootCommand extends Command {
    private final Shooter shooter;
    private final Timer timer = new Timer();

    public ShootCommand(Shooter shooter) {
        this.shooter = shooter;
        addRequirements(shooter);
    }

    @Override
    public void initialize() {
        timer.restart();
        shooter.spinUp();
    }

    @Override
    public void execute() {
        shooter.shoot();
    }

    @Override
    public void end(boolean interrupted) {
        shooter.stop();
    }

    @Override
    public boolean isFinished() {
        return timer.hasElapsed(2.0);
    }
}`,
      "lines": [
        {
          "note": "匯入計時器，等等用來量射球經過了多久。"
        },
        {
          "note": "匯入指令的基礎類別，等等要繼承它。"
        },
        {
          "note": "空一行，讓匯入區和類別本體分開，比較好讀。"
        },
        {
          "note": "宣告射球指令，繼承指令的基礎類別。"
        },
        {
          "note": "記住傳進來的射手機構，之後的操作都要透過它。"
        },
        {
          "note": "建立一個計時器，等等用來判斷射球時間到了沒。"
        },
        {
          "note": "空一行，分開屬性和建構子。"
        },
        {
          "note": "建構子：拿到射手機構並存起來。",
          "fn": "ShootCommand"
        },
        {
          "note": "把傳進來的射手機構存到屬性裡。"
        },
        {
          "note": "宣告這個指令獨佔射手機構，排程器就不會讓別的指令同時動它。"
        },
        {
          "note": "建構子結束。"
        },
        {
          "note": "空一行，分開不同的方法。"
        },
        {
          "note": "標示接下來要覆寫指令的初始化方法。"
        },
        {
          "note": "初始化方法：指令剛開始時只會跑一次。",
          "fn": "initialize"
        },
        {
          "note": "把計時器歸零並重新開始計時。"
        },
        {
          "note": "讓射手開始加速，準備射球。"
        },
        {
          "note": "初始化方法結束。"
        },
        {
          "note": "空一行，分開不同的方法。"
        },
        {
          "note": "標示接下來要覆寫指令的執行方法。"
        },
        {
          "note": "執行方法：指令進行中，每二十毫秒會被呼叫一次。",
          "fn": "execute"
        },
        {
          "note": "讓射手持續射球。"
        },
        {
          "note": "執行方法結束。"
        },
        {
          "note": "空一行，分開不同的方法。"
        },
        {
          "note": "標示接下來要覆寫指令的結束方法。"
        },
        {
          "note": "結束方法：指令結束或被中斷時都會跑一次，負責收尾。",
          "fn": "end"
        },
        {
          "note": "讓射手停下來，避免馬達一直空轉。"
        },
        {
          "note": "結束方法結束。"
        },
        {
          "note": "空一行，分開不同的方法。"
        },
        {
          "note": "標示接下來要覆寫指令的完成條件方法。"
        },
        {
          "note": "完成條件：回傳真假值，告訴排程器這個指令做完了沒。",
          "fn": "isFinished"
        },
        {
          "note": "射球滿兩秒就回傳真，指令結束。"
        },
        {
          "note": "完成條件方法結束。"
        },
        {
          "note": "類別結束。"
        }
      ],
      "functions": [
        {
          "name": "ShootCommand",
          "summary": "建構子：接收射手機構並存起來，同時宣告這個指令獨佔射手機構。"
        },
        {
          "name": "initialize",
          "summary": "指令開始時只跑一次：把計時器歸零重計，讓射手開始加速。"
        },
        {
          "name": "execute",
          "summary": "指令進行中每二十毫秒跑一次：讓射手持續射球。"
        },
        {
          "name": "end",
          "summary": "指令結束或被中斷時跑一次：讓射手停下來，避免馬達空轉。"
        },
        {
          "name": "isFinished",
          "summary": "每個週期被問一次：射球滿兩秒就回傳真，告訴排程器可以結束了。"
        }
      ]
    }
  },
  {
    "id": "command-2",
    "stageId": "command",
    "number": 11,
    "title": "Command 組合與排程",
    "summary": "用 SequentialCommandGroup 與 ParallelCommandGroup 把小動作組合成完整流程。",
    "content": [
      "一個指令只做一件事很好寫，但比賽要的是一整串流程：前進、取球、轉身、加速、射球。如果把這整串寫成一個巨大的指令，又會回到全部擠在一起的老問題。組合群組就是用來把小指令拼成大流程的工具。",
      "依序群組會讓指令一個接一個執行，前一個結束才換下一個。自動模式最常用它，因為自動流程本來就有先後順序：先開到定點，再瞄準，最後射球，順序亂掉就得分不了。",
      "平行群組會讓裡面的指令同時執行，適合本來就該一起做的事，例如邊開邊取球。要注意的是，同時執行的指令必須操作不同的子系統，否則建構群組時就會檢查出需求衝突、直接拋出例外，整個群組根本建不起來，而不是等到執行時才取消其中一個。",
      "除了同時開始、同時結束的平行群組，還有兩種變化。截止群組以第一個指令為主，主指令結束時整個群組就結束；競速群組則是誰先結束，整個群組就跟著結束，常用來幫一個動作加上時間上限。",
      "群組裡面還可以再放群組。一個自動流程可以是依序群組，裡面第一步是一個平行群組（邊開邊取球），第二步是瞄準，第三步是射球。這種巢狀組合讓複雜流程也能保持清楚的結構。",
      "什麼時候用哪一種群組，看的是動作之間的關係：有先後順序就用依序，本來就該同時做就用平行，想讓某個動作當主角、其他動作陪跑就用截止，想加時間上限就用競速。先想關係，再選群組。",
      "群組什麼時候結束，取決於裡面的指令。依序群組要等最後一個指令結束；平行群組要等全部指令都結束；截止群組看主指令；競速群組看誰先結束。所以每個小指令的完成條件都要寫清楚，否則群組會卡住不動。",
      "一個常見的陷阱是把永遠不結束的指令放進依序群組。預設的開車指令就是永遠不結束的，放進依序群組會讓流程永遠停在那一步，後面的射球永遠排不到。依序群組裡的每一步都必須是會結束的指令。",
      "組合群組不只是自動模式的工具。手動模式也可以用群組，例如按下一個按鈕就執行一串組合：先加速飛輪、等轉速到了再射球。把流程寫成群組，比在按鈕處理裡寫一堆判斷清楚得多。",
      "練熟組合之後，寫自動模式的思考方式會改變：不再想我要寫多少行程式，而是想流程有哪幾個步驟、步驟之間是先後還是同時、每一步什麼時候算做完。流程想清楚了，程式通常只有十幾行。"
    ],
    "starterCode": `import edu.wpi.first.wpilibj2.command.SequentialCommandGroup;
import edu.wpi.first.wpilibj2.command.ParallelCommandGroup;

public class AutoRoutine extends SequentialCommandGroup {
    public AutoRoutine(Drivetrain drive, Shooter shooter) {
        // 練習：用 addCommands 依序加入 DriveCommand 與 ShootCommand
        // 練習：用 new ParallelCommandGroup 包住同時執行的指令
    }
}`,
    "checks": [
      {
        "id": "c1",
        "label": "繼承 SequentialCommandGroup",
        "pattern": "extends\\s+SequentialCommandGroup",
        "hint": "AutoRoutine 要寫 extends SequentialCommandGroup。"
      },
      {
        "id": "c2",
        "label": "使用 addCommands",
        "pattern": "addCommands\\s*\\(",
        "hint": "在建構子裡呼叫 addCommands(...) 加入指令。"
      },
      {
        "id": "c3",
        "label": "使用 ParallelCommandGroup",
        "pattern": "ParallelCommandGroup",
        "hint": "用 new ParallelCommandGroup(...) 包住要同時執行的指令。"
      }
    ],
    "quiz": [
      {
        "question": "想讓機器人「先前進、再射球」，該用哪一種群組？",
        "options": [
          "ParallelCommandGroup",
          "SequentialCommandGroup",
          "InstantCommand",
          "WaitCommand"
        ],
        "answerIndex": 1,
        "explanation": "SequentialCommandGroup 會依序執行指令，適合有先後順序的流程。"
      },
      {
        "question": "想讓機器人「邊開邊射球」，該用哪一種群組？",
        "options": [
          "SequentialCommandGroup",
          "ParallelCommandGroup",
          "RunCommand",
          "ConditionalCommand"
        ],
        "answerIndex": 1,
        "explanation": "ParallelCommandGroup 會同時執行裡面的指令，適合複合動作。"
      }
    ],
    "simulation": null,
    "details": [
      {
        "kind": "concept",
        "title": "依序群組：一個接一個",
        "body": "依序群組裡的指令照加入的順序執行，前一個的完成條件成立、結束方法跑完之後，才換下一個開始。適合自動模式的步驟流程，也適合任何有先後順序的動作組合。"
      },
      {
        "kind": "concept",
        "title": "平行群組：同時進行",
        "body": "平行群組裡的指令同時開始，要等全部指令都結束，群組才算結束。適合邊開邊取球這類本來就該一起做的事，但裡面的指令必須操作不同的子系統，否則需求衝突會讓其中一個被取消。"
      },
      {
        "kind": "table",
        "title": "四種群組對照",
        "headers": [
          "群組",
          "怎麼執行",
          "什麼時候結束",
          "適合用在哪裡"
        ],
        "rows": [
          [
            "依序群組",
            "一個接一個",
            "最後一個指令結束時",
            "自動模式的步驟流程"
          ],
          [
            "平行群組",
            "全部同時",
            "全部指令都結束時",
            "邊開邊取球"
          ],
          [
            "截止群組",
            "全部同時",
            "主指令結束時",
            "主動作結束就不用陪跑了"
          ],
          [
            "競速群組",
            "全部同時",
            "任一個指令結束時",
            "幫動作加上時間上限"
          ]
        ]
      },
      {
        "kind": "steps",
        "title": "組出自動流程的四個步驟",
        "items": [
          "把流程拆成一步一步的小動作，每一步寫成一個指令。",
          "判斷步驟之間是先後順序還是同時進行，選對群組。",
          "檢查每一步的完成條件，確保每一步都會結束，不會卡住流程。",
          "檢查同時執行的指令是不是操作不同的子系統，避免需求衝突。"
        ]
      },
      {
        "kind": "mistake",
        "title": "平行指令搶同一個子系統，結果被取消",
        "body": "把兩個都需要底盤的指令放進同一個平行群組，是最常見的組合錯誤。群組在建構時就會檢查需求，發現重疊會直接拋出例外，程式在建立群組的那一刻就失敗，連執行都不會開始。平行群組裡的指令一定要操作不同的子系統，真的需要同一個子系統時，改用依序群組分開做。注意：新指令搶走子系統、舊指令被中斷，只會發生在群組外面兩個獨立指令競爭時，不是群組內部的行為。"
      }
    ],
    "exercises": [
      {
        "id": "ex1",
        "title": "自動流程：先開過去，再射球",
        "scenario": "自動模式開始後，機器人要先向前開到射擊位置，稍微等待讓射手準備，最後射球。請用依序群組把這三步串起來。",
        "exampleCode": `import edu.wpi.first.wpilibj2.command.SequentialCommandGroup;
import edu.wpi.first.wpilibj2.command.WaitCommand;

public class ScoreAuto extends SequentialCommandGroup {
    public ScoreAuto(Drivetrain drive, Shooter shooter) {
        addCommands(
            new DriveCommand(drive),
            new WaitCommand(0.5),
            new ShootCommand(shooter)
        );
    }
}`,
        "exampleNote": "範例示範依序群組的基本寫法：用加入指令的方法把三個步驟依序排好，中間用等待指令留一點準備時間，每一步結束才換下一步。",
        "starterCode": `import edu.wpi.first.wpilibj2.command.SequentialCommandGroup;

public class ScoreAuto extends SequentialCommandGroup {
    public ScoreAuto(Drivetrain drive, Shooter shooter) {
        // 練習：先加入向前開的指令，再加入射球的指令，依序執行
        // 練習：兩個步驟之間加一點等待，讓射手有時間準備
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "使用加入指令的方法",
            "pattern": "addCommands\\s*\\(",
            "hint": "在建構子裡用加入指令的方法把步驟排進群組。"
          },
          {
            "id": "c2",
            "label": "加入向前開的指令",
            "pattern": "new\\s+DriveCommand\\s*\\(",
            "hint": "加入一個向前開的指令當作第一步。"
          },
          {
            "id": "c3",
            "label": "加入等待指令",
            "pattern": "new\\s+WaitCommand\\s*\\(",
            "hint": "在兩個步驟之間加入一個等待指令。"
          },
          {
            "id": "c4",
            "label": "加入射球的指令",
            "pattern": "new\\s+ShootCommand\\s*\\(",
            "hint": "加入一個射球的指令當作最後一步。"
          }
        ],
        "solution": `import edu.wpi.first.wpilibj2.command.SequentialCommandGroup;
import edu.wpi.first.wpilibj2.command.WaitCommand;

public class ScoreAuto extends SequentialCommandGroup {
    public ScoreAuto(Drivetrain drive, Shooter shooter) {
        addCommands(
            new DriveCommand(drive),
            new WaitCommand(0.5),
            new ShootCommand(shooter)
        );
    }
}`
      },
      {
        "id": "ex2",
        "title": "邊開邊取球：截止群組",
        "scenario": "自動模式要邊向前開邊取球，但取球是配角，開到定點就該停下，不用等取球機構自己結束。請用截止群組組合這兩個指令，讓向前開的指令當主角，主角結束時整個群組一起結束。截止群組的主角要寫在建構子的第一個參數，只用 addCommands 加入是設不到主角的。",
        "exampleCode": `import edu.wpi.first.wpilibj2.command.ParallelDeadlineGroup;

public class CollectWhileDriving extends ParallelDeadlineGroup {
    public CollectWhileDriving(Drivetrain drive, Intake intake) {
        super(new DriveCommand(drive), new IntakeCommand(intake));
    }
}`,
        "exampleNote": "範例示範截止群組：加入指令的方法裡第一個指令就是主角，向前開的指令結束時，取球指令也會跟著被取消，整個群組一起結束。",
        "starterCode": `import edu.wpi.first.wpilibj2.command.ParallelDeadlineGroup;

public class CollectWhileDriving extends ParallelDeadlineGroup {
    public CollectWhileDriving(Drivetrain drive, Intake intake) {
        // 練習：把向前開和取球兩個指令包在一起同時執行
        // 練習：指定向前開的指令為主角，主角結束時整個群組一起結束
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "用建構子指定主角指令",
            "pattern": "super\\s*\\(\\s*new\\s+DriveCommand\\s*\\(",
            "hint": "截止群組的主角要寫在建構子的第一個參數：super(new DriveCommand(drive), ...)。"
          },
          {
            "id": "c2",
            "label": "加入向前開的指令",
            "pattern": "new\\s+DriveCommand\\s*\\(",
            "hint": "加入一個向前開的指令當作主角。"
          },
          {
            "id": "c3",
            "label": "加入取球的指令",
            "pattern": "new\\s+IntakeCommand\\s*\\(",
            "hint": "加入一個取球的指令，和向前開同時執行。"
          }
        ],
        "solution": `import edu.wpi.first.wpilibj2.command.ParallelDeadlineGroup;

public class CollectWhileDriving extends ParallelDeadlineGroup {
    public CollectWhileDriving(Drivetrain drive, Intake intake) {
        super(new DriveCommand(drive), new IntakeCommand(intake));
    }
}`
      },
      {
        "id": "ex3",
        "title": "取球加上時間上限：競速群組",
        "scenario": "取球指令會在拿到球時結束，但如果場上沒球，它會一直跑下去，卡住後面的流程。請用競速群組把取球指令和一個三秒的等待指令包在一起，誰先結束整個群組就結束，幫取球加上時間上限。",
        "exampleCode": `import edu.wpi.first.wpilibj2.command.ParallelRaceGroup;
import edu.wpi.first.wpilibj2.command.WaitCommand;

public class TimedIntake extends ParallelRaceGroup {
    public TimedIntake(Intake intake) {
        addCommands(
            new IntakeCommand(intake),
            new WaitCommand(3)
        );
    }
}`,
        "exampleNote": "範例示範競速群組：取球指令和三秒等待同時跑，拿到球就提早結束，沒拿到球三秒一到也會結束，流程永遠不會卡在這一步。",
        "starterCode": `import edu.wpi.first.wpilibj2.command.ParallelRaceGroup;

public class TimedIntake extends ParallelRaceGroup {
    public TimedIntake(Intake intake) {
        // 練習：把取球指令和計時等待包在一起，誰先結束就全部結束
        // 練習：設定等待時間為三秒，避免取不到球時一直卡在這一步
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "使用加入指令的方法",
            "pattern": "addCommands\\s*\\(",
            "hint": "在建構子裡用加入指令的方法把兩個指令排進群組。"
          },
          {
            "id": "c2",
            "label": "加入取球的指令",
            "pattern": "new\\s+IntakeCommand\\s*\\(",
            "hint": "加入一個取球的指令。"
          },
          {
            "id": "c3",
            "label": "加入三秒的等待指令",
            "pattern": "new\\s+WaitCommand\\s*\\(\\s*3",
            "hint": "加入一個等待三秒的指令，當作取球的時間上限。"
          }
        ],
        "solution": `import edu.wpi.first.wpilibj2.command.ParallelRaceGroup;
import edu.wpi.first.wpilibj2.command.WaitCommand;

public class TimedIntake extends ParallelRaceGroup {
    public TimedIntake(Intake intake) {
        addCommands(
            new IntakeCommand(intake),
            new WaitCommand(3)
        );
    }
}`
      }
    ],
    "annotatedExample": {
      "title": "自動流程：邊開邊取球，再射球",
      "code": `import edu.wpi.first.wpilibj2.command.ParallelCommandGroup;
import edu.wpi.first.wpilibj2.command.SequentialCommandGroup;
import edu.wpi.first.wpilibj2.command.WaitCommand;

public class AutoRoutine extends SequentialCommandGroup {
    public AutoRoutine(Drivetrain drive, Shooter shooter, Intake intake) {
        addCommands(
            new ParallelCommandGroup(
                new DriveCommand(drive),
                new IntakeCommand(intake)
            ),
            new WaitCommand(0.5),
            new SpinUpCommand(shooter),
            new ShootCommand(shooter)
        );
    }
}`,
      "lines": [
        {
          "note": "匯入平行群組，等等用來讓兩個指令同時執行。"
        },
        {
          "note": "匯入依序群組，這堂課的主角，負責把步驟一個接一個排好。"
        },
        {
          "note": "匯入等待指令，用來在步驟之間留一點準備時間。"
        },
        {
          "note": "空一行，讓匯入區和類別本體分開，比較好讀。"
        },
        {
          "note": "宣告自動流程，繼承依序群組，所以它本身也是一個可以被排程的指令。"
        },
        {
          "note": "建構子：拿到底盤、射手、取球機構，準備把它們排成流程。",
          "fn": "AutoRoutine"
        },
        {
          "note": "用加入指令的方法，把所有步驟依序排進群組。"
        },
        {
          "note": "第一步是一個平行群組，裡面的指令會同時執行。"
        },
        {
          "note": "平行群組裡的第一個指令：讓底盤向前開。"
        },
        {
          "note": "平行群組裡的第二個指令：同時讓取球機構運轉，邊開邊取球。"
        },
        {
          "note": "平行群組結束，兩個指令都完成才會往下一步。"
        },
        {
          "note": "第二步是等待半秒，讓射手有時間準備。"
        },
        {
          "note": "第三步是射手預熱指令，把飛輪加速到目標轉速。"
        },
        {
          "note": "第四步是射球指令，轉速到了就可以射球得分。"
        },
        {
          "note": "加入指令的方法結束，所有步驟都排好了。"
        },
        {
          "note": "建構子結束。"
        },
        {
          "note": "類別結束。"
        }
      ],
      "functions": [
        {
          "name": "AutoRoutine",
          "summary": "建構子：把邊開邊取球、等待、預熱、射球四個步驟排成依序流程，第一步本身又是一個同時執行的平行群組。"
        }
      ]
    }
  },
  {
    "id": "command-3",
    "stageId": "command",
    "number": 12,
    "title": "Trigger、預設指令與排程器",
    "summary": "學會用條件觸發指令、設定子系統的預設行為，並理解排程器如何每二十毫秒協調所有指令。",
    "content": [
      "前面兩堂課學會了寫指令和組合指令，但還有一個問題沒解決：指令是誰叫出來的？手動模式時，總不能在程式裡寫死現在就射球。答案是觸發器，它負責監看某個條件，條件成立時就叫出對應的指令。",
      "觸發器可以綁在搖桿按鈕上，也可以綁在感測器條件上，例如飛輪轉速到了、感測器看到球了。條件本身只是一個會回傳真或假的判斷，觸發器的工作就是在條件變成真的那一刻採取行動。",
      "綁定方式決定了指令怎麼跑。按下瞬間執行一次適合射球；按住期間持續執行、放開就停，適合取球；按下切換開關、再按一次切換回來，適合切換某個模式。同一顆按鈕可以同時綁按下和放開兩種反應，做一組完整的開始與收尾。",
      "預設指令是子系統在沒事做時的預設行為，最典型的例子就是底盤：沒有其他指令在用底盤時，底盤就應該跟著搖桿開車。設定預設指令之後，駕駛不用一直按著某個按鈕才能開車，放開搖桿機器人就停在原地。",
      "預設指令也是一個普通的指令，所以它同樣要宣告需求。排程器就是靠這個宣告來判斷子系統現在是不是空閒的：有別的指令需要這個子系統時，預設指令會先讓位，等那個指令結束後，預設指令會自動回來繼續執行。",
      "排程器是整個架構的大腦，但它做的事其實很單純。機器人主程式每個週期會呼叫排程器一次，預設是每二十毫秒，也就是每秒五十次。每一次排程器都會做同一套固定的工作：檢查觸發條件、執行進行中的指令、檢查完成條件、處理需求衝突。",
      "先看一個週期裡發生了什麼。排程器每個週期先跑各個子系統的 periodic()，更新感測器讀值與共用狀態；接著輪詢所有觸發器的條件，剛變成真的就排入對應的指令——如果新指令跟進行中的指令搶同一個子系統，排程器會先呼叫舊指令的結束方法（標示被中斷），再呼叫新指令的初始化方法；然後對每個進行中的指令呼叫執行方法；再問每個指令是不是完成了，完成的就呼叫結束方法並釋放子系統；最後讓空閒子系統的預設指令回來執行。",
      "需求衝突的處理方式很直接：新的指令贏，舊的指令輸。當一個新指令需要某個子系統，而那個子系統正在被另一個指令使用時，排程器會先取消舊指令，呼叫它的結束方法並標示是被中斷的，然後才開始新指令。這就是為什麼結束方法一定要寫好收尾。",
      "為什麼子系統同一時間只能被一個指令使用？因為子系統代表的是真實的硬體，一顆馬達在同一個瞬間只能收到一個速度命令。如果兩個指令同時寫入，馬達聽到的就是兩邊輪流的命令，機器人會抖動、亂跑，行為完全無法預測。一次只讓一個指令說話，是為了讓行為確定。",
      "常見的誤解是綁好了按鈕卻忘記讓排程器運作。觸發器和指令本身都不會自己動，一定要有人在每個週期呼叫排程器，它才會檢查條件、執行指令。機器人主程式的週期方法就是做這件事的地方，少了這一行，所有綁定都會靜悄悄地沒反應。",
      "另一個常見誤解是把預設指令當成永遠在跑的背景程式，以為它可以跟其他指令同時執行。其實預設指令只有在子系統空閒時才跑，而且它一樣會被需要同一個子系統的新指令打斷。理解讓位和回來的規則，就理解了手動操作為什麼可以跟自動流程共用同一套指令。",
      "從這堂課開始，整套架構就完整了：子系統管硬體，指令管動作，群組管流程，觸發器管什麼時候開始，預設指令管沒事做時做什麼，排程器管全部的協調。下一階段的感測器與控制，就是在這套架構上加裝眼睛和大腦。"
    ],
    "details": [
      {
        "kind": "concept",
        "title": "觸發器是什麼",
        "body": "觸發器監看一個會回傳真或假的條件，條件成立時就採取綁定好的行動。它可以接搖桿按鈕，也可以接任何感測器條件，例如轉速到了或感測器看到球。觸發器本身不做動作，它只是決定什麼時候該叫出哪個指令。"
      },
      {
        "kind": "concept",
        "title": "預設指令是什麼",
        "body": "預設指令是子系統在空閒時的預設行為，例如底盤沒事做時就跟著搖桿開車。它是一個普通的指令，同樣要宣告需求；有別的指令需要這個子系統時，預設指令會先讓位，那個指令結束後，預設指令會自動回來繼續執行。"
      },
      {
        "kind": "steps",
        "title": "排程器一個週期做的事",
        "items": [
          "先跑每個子系統的 periodic()，更新感測器讀值與共用狀態。",
          "輪詢所有觸發器的條件，剛變成真的就排入對應的指令；新指令與進行中的指令搶同一子系統時，先呼叫舊指令的 end(true) 中斷，再呼叫新指令的 initialize()。",
          "對每個進行中的指令呼叫執行方法，讓動作持續進行。",
          "問每個進行中的指令是不是完成了，完成的就呼叫結束方法並釋放子系統。",
          "檢查哪些子系統現在是空閒的，讓它們的預設指令回來執行。"
        ]
      },
      {
        "kind": "table",
        "title": "常用的按鈕綁定方法對照",
        "headers": [
          "綁定方法",
          "什麼時候執行",
          "適合用在哪裡"
        ],
        "rows": [
          [
            "按下時執行一次",
            "條件剛變成真的那一刻",
            "射球、切換模式"
          ],
          [
            "按住期間持續執行",
            "條件成立的整段時間，放開就取消",
            "取球、持續瞄準"
          ],
          [
            "放開時執行一次",
            "條件剛變成假的那一刻",
            "放開後收尾、停下機構"
          ],
          [
            "按下切換開關",
            "每次按下就換一次狀態",
            "開關燈號、切換檔位"
          ]
        ]
      },
      {
        "kind": "mistake",
        "title": "綁好了按鈕，機器人卻完全沒反應",
        "body": "最常見的錯誤是忘記讓排程器在每個週期運作。觸發器、指令、預設指令都不會自己動，一定要由機器人主程式的週期方法在每二十毫秒呼叫排程器一次，它才會檢查條件並執行指令。檢查綁定之前，先確認排程器是不是真的有在跑。"
      }
    ],
    "starterCode": `import edu.wpi.first.wpilibj.XboxController;
import edu.wpi.first.wpilibj2.command.CommandScheduler;
import edu.wpi.first.wpilibj2.command.InstantCommand;
import edu.wpi.first.wpilibj2.command.RunCommand;
import edu.wpi.first.wpilibj2.command.button.Trigger;

public class RobotContainer {
    private final Drivetrain drivetrain = new Drivetrain();
    private final Shooter shooter = new Shooter();
    private final Intake intake = new Intake();
    private final XboxController controller = new XboxController(0);

    public RobotContainer() {
        // 練習：把底盤的預設指令設為跟著搖桿開車
        // 練習：按下按鈕時執行一次射球指令
        // 練習：按住另一個按鈕期間持續執行取球指令
    }

    public void cancelAllCommands() {
        // 練習：用排程器取消所有正在執行的指令
    }
}`,
    "checks": [
      {
        "id": "c1",
        "label": "設定底盤的預設指令",
        "pattern": "setDefaultCommand\\s*\\(",
        "hint": "對底盤設定預設指令，讓它沒事做時跟著搖桿開車。"
      },
      {
        "id": "c2",
        "label": "按下按鈕時執行射球指令",
        "pattern": "new\\s+Trigger\\s*\\([^)]*\\)\\.onTrue\\s*\\(",
        "hint": "建立一個觸發器，綁定按下時執行一次射球指令。"
      },
      {
        "id": "c3",
        "label": "按住按鈕期間執行取球指令",
        "pattern": "whileTrue\\s*\\(",
        "hint": "用按住期間持續執行的綁定方式，讓取球指令在按住時一直跑。"
      },
      {
        "id": "c4",
        "label": "用排程器取消所有指令",
        "pattern": "CommandScheduler\\.getInstance\\(\\)\\.cancelAll\\s*\\(\\s*\\)",
        "hint": "透過排程器取消所有正在執行的指令。"
      }
    ],
    "quiz": [
      {
        "question": "預設指令會在什麼時候執行？",
        "options": [
          "沒有其他指令使用這個子系統時",
          "程式一啟動就永遠執行，不會停",
          "只有在自動模式時",
          "只有在按下按鈕時"
        ],
        "answerIndex": 0,
        "explanation": "預設指令只在子系統空閒時執行；有別的指令需要這個子系統時，預設指令會先讓位，等那個指令結束後再回來。"
      },
      {
        "question": "按下時執行一次和按住期間持續執行，最大的差別是什麼？",
        "options": [
          "沒有差別",
          "前者只在按下的瞬間觸發一次，後者在按住的整段時間都執行、放開就取消",
          "前者比較快",
          "後者只能用在自動模式"
        ],
        "answerIndex": 1,
        "explanation": "按下時執行一次適合射球這種做一次就好的動作；按住期間持續執行適合取球這種需要一直做的動作，放開按鈕指令就會被取消。"
      },
      {
        "question": "兩個指令同時需要同一個子系統，排程器會怎麼做？",
        "options": [
          "讓兩個指令同時執行",
          "取消舊指令，開始新指令",
          "機器人當機",
          "把新指令排隊，等舊指令結束才執行"
        ],
        "answerIndex": 1,
        "explanation": "排程器會取消正在使用該子系統的舊指令，並呼叫它的結束方法做收尾，然後才開始新指令，所以結束方法一定要寫好。"
      },
      {
        "question": "排程器大約多久運作一次？",
        "options": [
          "每 1 秒",
          "每 20 毫秒",
          "每 1 分鐘",
          "只在程式啟動時跑一次"
        ],
        "answerIndex": 1,
        "explanation": "機器人主程式的週期方法每 20 毫秒呼叫排程器一次，也就是每秒 50 次，排程器每次都會檢查觸發條件、執行指令並處理完成與衝突。"
      }
    ],
    "simulation": null,
    "exercises": [
      {
        "id": "ex1",
        "title": "預設開車，按鈕射球",
        "scenario": "手動模式時，底盤沒事做就要跟著搖桿開車；按下按鈕時執行一次射球指令。請在機器人容器裡設定預設指令，並綁定射球按鈕。",
        "exampleCode": `import edu.wpi.first.wpilibj.XboxController;
import edu.wpi.first.wpilibj2.command.RunCommand;
import edu.wpi.first.wpilibj2.command.button.Trigger;

public class RobotContainer {
    private final Drivetrain drivetrain = new Drivetrain();
    private final Shooter shooter = new Shooter();
    private final XboxController controller = new XboxController(0);

    public RobotContainer() {
        drivetrain.setDefaultCommand(
            new RunCommand(
                () -> drivetrain.arcadeDrive(-controller.getLeftY(), -controller.getRightX()),
                drivetrain
            )
        );
        new Trigger(controller::getAButton).onTrue(new ShootCommand(shooter));
    }
}`,
        "exampleNote": "範例示範最常見的機器人容器寫法：用持續執行的指令當底盤預設行為，讓底盤跟著搖桿開車；用觸發器把按鈕和射球指令綁在一起，按下就射一次。",
        "starterCode": `import edu.wpi.first.wpilibj.XboxController;
import edu.wpi.first.wpilibj2.command.RunCommand;
import edu.wpi.first.wpilibj2.command.button.Trigger;

public class RobotContainer {
    private final Drivetrain drivetrain = new Drivetrain();
    private final Shooter shooter = new Shooter();
    private final XboxController controller = new XboxController(0);

    public RobotContainer() {
        // 練習：把底盤的預設指令設為跟著搖桿開車
        // 練習：按下按鈕時執行一次射球指令
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "設定底盤的預設指令",
            "pattern": "setDefaultCommand\\s*\\(",
            "hint": "對底盤設定預設指令，讓它沒事做時跟著搖桿開車。"
          },
          {
            "id": "c2",
            "label": "使用持續執行的指令當預設行為",
            "pattern": "new\\s+RunCommand\\s*\\(",
            "hint": "用一個持續執行的指令當作預設行為，裡面寫跟著搖桿開車的邏輯。"
          },
          {
            "id": "c3",
            "label": "按下按鈕時執行射球指令",
            "pattern": "new\\s+Trigger\\s*\\([^)]*\\)\\.onTrue\\s*\\(",
            "hint": "建立一個觸發器，綁定按下時執行一次射球指令。"
          },
          {
            "id": "c4",
            "label": "轉向取負號，往右推往右轉",
            "pattern": "-\\s*controller\\.getRightX\\s*\\(\\s*\\)",
            "hint": "右搖桿往右推是正值，但轉向正值是往左轉，一定要取負號。"
          }
        ],
        "solution": `import edu.wpi.first.wpilibj.XboxController;
import edu.wpi.first.wpilibj2.command.RunCommand;
import edu.wpi.first.wpilibj2.command.button.Trigger;

public class RobotContainer {
    private final Drivetrain drivetrain = new Drivetrain();
    private final Shooter shooter = new Shooter();
    private final XboxController controller = new XboxController(0);

    public RobotContainer() {
        drivetrain.setDefaultCommand(
            new RunCommand(
                () -> drivetrain.arcadeDrive(-controller.getLeftY(), -controller.getRightX()),
                drivetrain
            )
        );
        new Trigger(controller::getAButton).onTrue(new ShootCommand(shooter));
    }
}`
      },
      {
        "id": "ex2",
        "title": "按住才取球，放開就停",
        "scenario": "取球不該一直轉，駕駛按住按鈕時才取球，放開按鈕時取球機構就要停下來。請綁定一個按鈕：按住期間執行取球指令，放開時執行讓機構停下來的指令。",
        "exampleCode": `import edu.wpi.first.wpilibj.XboxController;
import edu.wpi.first.wpilibj2.command.InstantCommand;
import edu.wpi.first.wpilibj2.command.button.Trigger;

public class RobotContainer {
    private final Intake intake = new Intake();
    private final XboxController controller = new XboxController(0);

    public RobotContainer() {
        new Trigger(controller::getBButton).whileTrue(new IntakeCommand(intake));
        new Trigger(controller::getBButton).onFalse(new InstantCommand(intake::stop, intake));
    }
}`,
        "exampleNote": "範例示範一顆按鈕的兩種綁定：按住期間持續執行取球指令，放開時用立即執行的指令讓機構停下來，開始和收尾都交給觸發器處理。",
        "starterCode": `import edu.wpi.first.wpilibj.XboxController;
import edu.wpi.first.wpilibj2.command.InstantCommand;
import edu.wpi.first.wpilibj2.command.button.Trigger;

public class RobotContainer {
    private final Intake intake = new Intake();
    private final XboxController controller = new XboxController(0);

    public RobotContainer() {
        // 練習：按住按鈕期間持續執行取球指令
        // 練習：放開按鈕時執行讓取球機構停下來的指令
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "按住期間執行取球指令",
            "pattern": "whileTrue\\s*\\(",
            "hint": "用按住期間持續執行的綁定方式，讓取球指令在按住時一直跑。"
          },
          {
            "id": "c2",
            "label": "加入取球的指令",
            "pattern": "new\\s+IntakeCommand\\s*\\(",
            "hint": "按住時執行的指令應該是取球指令。"
          },
          {
            "id": "c3",
            "label": "放開時執行收尾指令",
            "pattern": "onFalse\\s*\\(",
            "hint": "用放開時執行一次的綁定方式，讓取球機構在放開按鈕時停下來。"
          }
        ],
        "solution": `import edu.wpi.first.wpilibj.XboxController;
import edu.wpi.first.wpilibj2.command.InstantCommand;
import edu.wpi.first.wpilibj2.command.button.Trigger;

public class RobotContainer {
    private final Intake intake = new Intake();
    private final XboxController controller = new XboxController(0);

    public RobotContainer() {
        new Trigger(controller::getBButton).whileTrue(new IntakeCommand(intake));
        new Trigger(controller::getBButton).onFalse(new InstantCommand(intake::stop, intake));
    }
}`
      },
      {
        "id": "ex3",
        "title": "緊急停止：取消所有指令",
        "scenario": "比賽中如果機器人行為異常，駕駛要能立刻讓所有指令停下來。請綁定一個按鈕：按下的瞬間透過排程器取消所有正在執行的指令，讓每個指令的結束方法跑一次收尾。",
        "exampleCode": `import edu.wpi.first.wpilibj.XboxController;
import edu.wpi.first.wpilibj2.command.CommandScheduler;
import edu.wpi.first.wpilibj2.command.InstantCommand;
import edu.wpi.first.wpilibj2.command.button.Trigger;

public class RobotContainer {
    private final XboxController controller = new XboxController(0);

    public RobotContainer() {
        new Trigger(controller::getYButton).onTrue(
            new InstantCommand(() -> CommandScheduler.getInstance().cancelAll())
        );
    }
}`,
        "exampleNote": "範例示範緊急停止的做法：按鈕觸發一個立即執行的指令，裡面請排程器取消所有指令，每個被取消的指令都會跑結束方法收尾，子系統接著回到預設行為。",
        "starterCode": `import edu.wpi.first.wpilibj.XboxController;
import edu.wpi.first.wpilibj2.command.CommandScheduler;
import edu.wpi.first.wpilibj2.command.InstantCommand;
import edu.wpi.first.wpilibj2.command.button.Trigger;

public class RobotContainer {
    private final XboxController controller = new XboxController(0);

    public RobotContainer() {
        // 練習：按下指定按鈕時取消所有正在執行的指令
        // 練習：讓這個取消動作在按鈕按下的瞬間觸發一次就好
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "建立按鈕觸發器",
            "pattern": "new\\s+Trigger\\s*\\(",
            "hint": "建立一個觸發器，監看指定的按鈕。"
          },
          {
            "id": "c2",
            "label": "按下時觸發一次",
            "pattern": "onTrue\\s*\\(",
            "hint": "用按下時執行一次的綁定方式，讓取消動作只觸發一次。"
          },
          {
            "id": "c3",
            "label": "透過排程器取消所有指令",
            "pattern": "CommandScheduler\\.getInstance\\(\\)\\.cancelAll\\s*\\(\\s*\\)",
            "hint": "請排程器取消所有正在執行的指令。"
          }
        ],
        "solution": `import edu.wpi.first.wpilibj.XboxController;
import edu.wpi.first.wpilibj2.command.CommandScheduler;
import edu.wpi.first.wpilibj2.command.InstantCommand;
import edu.wpi.first.wpilibj2.command.button.Trigger;

public class RobotContainer {
    private final XboxController controller = new XboxController(0);

    public RobotContainer() {
        new Trigger(controller::getYButton).onTrue(
            new InstantCommand(() -> CommandScheduler.getInstance().cancelAll())
        );
    }
}`
      }
    ],
    "annotatedExample": {
      "title": "機器人容器：預設開車、按鈕射球與取球",
      "code": `import edu.wpi.first.wpilibj.TimedRobot;
import edu.wpi.first.wpilibj.XboxController;
import edu.wpi.first.wpilibj2.command.CommandScheduler;
import edu.wpi.first.wpilibj2.command.RunCommand;
import edu.wpi.first.wpilibj2.command.button.Trigger;

public class Robot extends TimedRobot {
    private final RobotContainer container = new RobotContainer();

    @Override
    public void robotPeriodic() {
        CommandScheduler.getInstance().run();
    }

    @Override
    public void teleopInit() {
        CommandScheduler.getInstance().cancelAll();
    }
}

class RobotContainer {
    private final Drivetrain drivetrain = new Drivetrain();
    private final Shooter shooter = new Shooter();
    private final Intake intake = new Intake();
    private final XboxController controller = new XboxController(0);

    public RobotContainer() {
        drivetrain.setDefaultCommand(new RunCommand(() -> drivetrain.arcadeDrive(-controller.getLeftY(), -controller.getRightX()), drivetrain));
        new Trigger(controller::getAButton).onTrue(new ShootCommand(shooter));
        new Trigger(controller::getBButton).whileTrue(new IntakeCommand(intake));
    }
}`,
      "lines": [
        {
          "note": "匯入定時機器人基礎類別，主程式要繼承它。"
        },
        {
          "note": "匯入搖桿控制器，等等用來讀按鈕和搖桿。"
        },
        {
          "note": "匯入排程器，等等要在每個週期呼叫它。"
        },
        {
          "note": "匯入持續執行的指令，適合當作底盤的預設行為。"
        },
        {
          "note": "匯入觸發器，等等用來把按鈕和指令綁在一起。"
        },
        {
          "note": "空一行，讓匯入區和類別本體分開，比較好讀。"
        },
        {
          "note": "宣告機器人主程式，繼承定時機器人基礎類別。"
        },
        {
          "note": "建立機器人容器，裡面放子系統和按鈕綁定。"
        },
        {
          "note": "空一行，分開屬性和方法。"
        },
        {
          "note": "標示接下來要覆寫機器人的週期方法。"
        },
        {
          "note": "週期方法：機器人每二十毫秒會跑一次。",
          "fn": "robotPeriodic"
        },
        {
          "note": "呼叫排程器，讓它跑一個週期：檢查觸發條件、執行進行中的指令、收尾已完成的指令。"
        },
        {
          "note": "週期方法結束。"
        },
        {
          "note": "空一行，分開不同的方法。"
        },
        {
          "note": "標示接下來要覆寫手動模式開始時的方法。"
        },
        {
          "note": "手動模式開始時的方法：只會在手動模式剛開始時跑一次。",
          "fn": "teleopInit"
        },
        {
          "note": "取消所有正在執行的指令，避免自動模式的指令繼續跑。"
        },
        {
          "note": "手動模式開始方法結束。"
        },
        {
          "note": "機器人主程式類別結束。"
        },
        {
          "note": "空一行，分開機器人主程式和機器人容器。"
        },
        {
          "note": "宣告機器人容器，負責放子系統和按鈕綁定。正式專案裡它應該是獨立的 RobotContainer.java 檔案，程式進入點則是另外的 Main.java；這裡為了方便閱讀，把它寫在同一個檔案裡。"
        },
        {
          "note": "建立底盤子系統。"
        },
        {
          "note": "建立射手子系統。"
        },
        {
          "note": "建立取球機構子系統。"
        },
        {
          "note": "建立搖桿控制器，接在零號連接埠。"
        },
        {
          "note": "空一行，分開屬性和建構子。"
        },
        {
          "note": "建構子：建立容器時就把預設指令和按鈕綁定一次設定好。",
          "fn": "RobotContainer"
        },
        {
          "note": "把底盤的預設指令設為跟著搖桿開車，沒事做時底盤就聽搖桿的；注意左右轉向也要取負號，否則右搖桿往右推會往左轉。"
        },
        {
          "note": "按下第一顆按鈕時執行一次射球指令。"
        },
        {
          "note": "按住第二顆按鈕期間持續執行取球指令，放開就取消。"
        },
        {
          "note": "建構子結束。"
        },
        {
          "note": "類別結束。"
        }
      ],
      "functions": [
        {
          "name": "robotPeriodic",
          "summary": "機器人每個週期跑一次的方法：呼叫排程器，讓它檢查觸發條件、執行指令並處理完成與衝突。"
        },
        {
          "name": "teleopInit",
          "summary": "手動模式剛開始時只跑一次：取消所有正在執行的指令，避免自動模式的指令繼續跑。"
        },
        {
          "name": "RobotContainer",
          "summary": "建構子：設定底盤的預設開車行為，並把兩顆按鈕分別綁定射球和取球指令。"
        }
      ]
    }
  },
  {
    "id": "sensors-1",
    "stageId": "sensors",
    "number": 13,
    "title": "編碼器與感測器",
    "summary": "用編碼器量距離、用陀螺儀量角度，讓機器人知道自己在哪裡。",
    "content": [
      "機器人如果沒有感測器，就像閉著眼睛開車：馬達轉了，卻不知道自己走了多遠、轉向了哪裡。感測器的任務就是把物理世界變成程式讀得到的數字。",
      "編碼器裝在馬達或傳動軸上，每轉一圈會送出固定數量的脈衝。程式數脈衝，就知道馬達轉了多少，再乘上每一圈對應的距離，就能換算出行走距離。",
      "換算的關鍵是每一脈衝對應的距離：先算輪子周長，再除以一圈的脈衝數。用編碼器的方法設定好這個數值之後，讀到的距離就直接是公尺，不用每次自己乘。",
      "陀螺儀量的是角度變化，開機時它以當下的朝向當作零度。比賽開始前一定要把機器人擺正再歸零，否則全場的角度基準都會歪掉。",
      "陀螺儀用久了會漂移，角度慢慢跑掉。校正會在建立陀螺儀物件時自動進行，大約需要五秒，期間機器人一定要靜止不動；想重新把目前朝向定為零度，用的是 reset()，不是再呼叫一次校正。自動模式的關鍵轉向後，可以用已知的場地特徵或視覺再對一次角度。",
      "視覺感測器會回報三個最常用的數值：是否看到目標、目標的水平偏移角、目標的垂直偏移角。瞄準主要看水平偏移角，垂直偏移角則和距離估算有關。",
      "是否看到目標那個數值只有兩種狀態：看到是一，沒看到是零。寫程式時一定要先檢查這個數值，沒看到目標就不要拿偏移角去算轉向，否則會拿舊資料或零去亂轉。",
      "感測器數值一定有雜訊，單次讀值跳動是正常的。重要的不是消除雜訊，而是知道它存在：做判斷時用範圍而不是等於，做控制時不要對每一次跳動都大動作反應。",
      "單位是感測器程式最常見的陷阱。編碼器預設給的是脈衝數，陀螺儀給的是度，視覺給的也是度；混用單位或忘記換算，機器人就會走兩倍遠或轉一半就停。",
      "好的感測器程式習慣是：開機先校正與歸零，讀值先檢查是否有效，換算先確認單位，最後才把數字交給控制邏輯。這四步做扎實，後面的 PID 才調得動。"
    ],
    "starterCode": `import edu.wpi.first.wpilibj.Encoder;
import edu.wpi.first.wpilibj.ADXRS450_Gyro;

public class Sensors {
    private Encoder encoder = new Encoder(0, 1);
    private ADXRS450_Gyro gyro = new ADXRS450_Gyro();

    public double getDistanceMeters() {
        // 練習：用 encoder.getDistance() 取得行走距離並回傳
        return 0;
    }

    public double getHeadingDegrees() {
        // 練習：用 gyro.getAngle() 取得朝向角度並回傳
        return 0;
    }
}`,
    "checks": [
      {
        "id": "c1",
        "label": "讀取編碼器距離",
        "pattern": "getDistance\\s*\\(\\s*\\)",
        "hint": "用 encoder.getDistance() 取得距離。"
      },
      {
        "id": "c2",
        "label": "讀取陀螺儀角度",
        "pattern": "getAngle\\s*\\(\\s*\\)",
        "hint": "用 gyro.getAngle() 取得朝向角度。"
      },
      {
        "id": "c3",
        "label": "方法回傳感測器的實際讀值",
        "pattern": "return\\s+encoder\\.getDistance\\s*\\(\\s*\\)|return\\s+gyro\\.getAngle\\s*\\(\\s*\\)",
        "hint": "讀取方法要回傳編碼器的距離或陀螺儀的角度，而不是回傳固定的零。"
      }
    ],
    "quiz": [
      {
        "question": "編碼器主要用來量測什麼？",
        "options": [
          "機器人重量",
          "馬達轉動量與行走距離",
          "電池電壓",
          "場地溫度"
        ],
        "answerIndex": 1,
        "explanation": "編碼器計算馬達轉了多少圈，再換算成行走距離。"
      },
      {
        "question": "Limelight 的 tx 代表什麼？",
        "options": [
          "目標的水平偏移角",
          "機器人速度",
          "電池電量",
          "馬達溫度"
        ],
        "answerIndex": 0,
        "explanation": "tx 是目標相對鏡頭中心的水平偏移角，是瞄準控制的輸入。"
      }
    ],
    "simulation": "limelight",
    "details": [
      {
        "kind": "concept",
        "title": "編碼器：數脈衝，換算成距離",
        "body": "編碼器每轉一圈送出固定數量的脈衝，例如 REV Through Bore 編碼器每圈 2048 個脈衝（四倍頻計數時是每圈 8192 個計數）。程式設定每一脈衝對應的距離後，讀到的數值就直接是公尺。輪子直徑、齒輪比改變時，這個設定也要跟著改，否則距離會系統性地偏掉。"
      },
      {
        "kind": "steps",
        "title": "讓編碼器距離準確的四個步驟",
        "items": [
          "量輪子直徑，算出輪子周長。",
          "查編碼器每圈脈衝數，考慮齒輪比換算到輪子一圈的脈衝數。",
          "用周長除以每圈脈衝數，得到每一脈衝對應的距離，設定給編碼器。",
          "實地推機器人走一公尺，比對讀值，誤差超過一公分就重新檢查設定。"
        ]
      },
      {
        "kind": "table",
        "title": "三種感測器對照",
        "headers": [
          "感測器",
          "量到什麼",
          "單位",
          "最常用在"
        ],
        "rows": [
          [
            "編碼器",
            "馬達轉動量",
            "脈衝換算成公尺",
            "走多遠、走多快"
          ],
          [
            "陀螺儀",
            "朝向角度變化",
            "度",
            "轉幾度、走直線"
          ],
          [
            "視覺感測器",
            "目標相對位置",
            "度、是否看到",
            "瞄準、找目標"
          ]
        ]
      },
      {
        "kind": "mistake",
        "title": "常見錯誤：忘記歸零就開始量",
        "body": "編碼器與陀螺儀的數值都是從開機或上次歸零開始累積的。如果自動模式開始前沒有歸零，讀到的距離與角度會包含之前手動操作或上一場的殘值，機器人第一步就走錯。正確做法是在自動模式開始時歸零一次，歸零用 reset()，隨時可以呼叫；需要靜止的是開機時陀螺儀的自動校正，不是歸零，兩件事不要混在一起。"
      },
      {
        "kind": "tip",
        "title": "小提醒：先在主控台印出讀值",
        "body": "不確定感測器有沒有接對時，先把讀值印到主控台，再用手慢慢轉動輪子或轉動機器人，看數字是否跟著合理變化。數字不動或亂跳，通常是接線或通道編號錯了，比直接寫控制邏輯更快找到問題。"
      }
    ],
    "exercises": [
      {
        "id": "ex1",
        "title": "設定編碼器，讓讀值直接是公尺",
        "scenario": "底盤編碼器裝好了，但讀到的只是脈衝數。請設定每一脈衝對應的距離，讓讀值直接是公尺，並且提供歸零方法，讓自動模式開始前可以把距離歸零。",
        "exampleCode": `import edu.wpi.first.wpilibj.Encoder;

public class DistanceTracker {
    private Encoder encoder = new Encoder(0, 1);

    public DistanceTracker() {
        encoder.setDistancePerPulse(0.48 / 2048);
    }

    public double readDistance() {
        return encoder.getDistance();
    }

    public void resetDistance() {
        encoder.reset();
    }
}`,
        "exampleNote": "範例先在建構子設定每一脈衝對應的距離（六吋輪子周長約零點四八公尺除以每圈 2048 個脈衝），再用讀取方法回傳換算後的公尺數，歸零方法則把計數清掉。",
        "starterCode": `import edu.wpi.first.wpilibj.Encoder;

public class DistanceTracker {
    private Encoder encoder = new Encoder(0, 1);

    public DistanceTracker() {
        // 練習：設定每一圈脈衝對應的行走距離，讓讀到的數值直接是公尺
    }

    public double readDistance() {
        // 練習：讀取編碼器換算後的行走距離並回傳
        return 0;
    }

    public void resetDistance() {
        // 練習：在這裡把編碼器的計數歸零
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "設定每一脈衝對應的距離",
            "pattern": "setDistancePerPulse\\s*\\(",
            "hint": "在建構子裡設定每一脈衝對應的距離：六吋輪子周長約零點四八公尺，除以每圈 2048 個脈衝。"
          },
          {
            "id": "c2",
            "label": "讀取換算後的行走距離",
            "pattern": "getDistance\\s*\\(\\s*\\)",
            "hint": "用編碼器讀取換算後的距離並回傳。"
          },
          {
            "id": "c3",
            "label": "提供歸零方法",
            "pattern": "\\.reset\\s*\\(\\s*\\)",
            "hint": "在歸零方法裡把編碼器的計數清掉。"
          }
        ],
        "solution": `import edu.wpi.first.wpilibj.Encoder;

public class DistanceTracker {
    private Encoder encoder = new Encoder(0, 1);

    public DistanceTracker() {
        encoder.setDistancePerPulse(0.48 / 2048);
    }

    public double readDistance() {
        return encoder.getDistance();
    }

    public void resetDistance() {
        encoder.reset();
    }
}`
      },
      {
        "id": "ex2",
        "title": "陀螺儀讀角度與歸零",
        "scenario": "機器人要轉向指定角度，必須先知道目前朝向。陀螺儀建立時會自動校正一次（約五秒、期間要靜止），所以這裡只要完成角度讀取與歸零，讓轉向控制有正確的起點。",
        "exampleCode": `import edu.wpi.first.wpilibj.ADXRS450_Gyro;

public class HeadingReader {
    private ADXRS450_Gyro gyro = new ADXRS450_Gyro();

    public double readHeading() {
        return gyro.getAngle();
    }

    public void resetHeading() {
        gyro.reset();
    }
}`,
        "exampleNote": "範例讀角度時直接回傳目前朝向，歸零時把角度基準重設為正前方；陀螺儀的校正由建構子自動完成，不用另外寫。",
        "starterCode": `import edu.wpi.first.wpilibj.ADXRS450_Gyro;

public class HeadingReader {
    private ADXRS450_Gyro gyro = new ADXRS450_Gyro();

    public double readHeading() {
        // 練習：讀取目前的朝向角度並回傳
        return 0;
    }

    public void resetHeading() {
        // 練習：在這裡把角度歸零，重新定為正前方
    }
}`,
        "checks": [
          {
            "id": "c2",
            "label": "讀取朝向角度",
            "pattern": "getAngle\\s*\\(\\s*\\)",
            "hint": "用陀螺儀讀取目前的朝向角度並回傳。"
          },
          {
            "id": "c3",
            "label": "提供角度歸零",
            "pattern": "\\.reset\\s*\\(\\s*\\)",
            "hint": "在歸零方法裡把陀螺儀的角度重設為零。"
          }
        ],
        "solution": `import edu.wpi.first.wpilibj.ADXRS450_Gyro;

public class HeadingReader {
    private ADXRS450_Gyro gyro = new ADXRS450_Gyro();

    public double readHeading() {
        return gyro.getAngle();
    }

    public void resetHeading() {
        gyro.reset();
    }
}`
      },
      {
        "id": "ex3",
        "title": "先確認有看到目標，再讀偏移角",
        "scenario": "視覺感測器回報的偏移角只有在看到目標時才有意義。請寫一個檢查器：先確認是否看到目標，再讀取水平偏移角，沒看到目標時偏移角回傳零。",
        "exampleCode": `import edu.wpi.first.networktables.NetworkTableInstance;
import edu.wpi.first.networktables.NetworkTable;

public class TargetChecker {
    private NetworkTable table;

    public TargetChecker() {
        table = NetworkTableInstance.getDefault().getTable("limelight");
    }

    public boolean hasTarget() {
        return table.getEntry("tv").getDouble(0.0) >= 1.0;
    }

    public double readHorizontalOffset() {
        if (!hasTarget()) {
            return 0.0;
        }
        return table.getEntry("tx").getDouble(0.0);
    }
}`,
        "exampleNote": "範例先取得視覺感測器的資料表格，用代表是否看到目標的數值做判斷，確認看到才讀取水平偏移角。",
        "starterCode": `import edu.wpi.first.networktables.NetworkTableInstance;
import edu.wpi.first.networktables.NetworkTable;

public class TargetChecker {
    private NetworkTable table;

    public TargetChecker() {
        // 練習：在這裡取得視覺感測器的資料表格
    }

    public boolean hasTarget() {
        // 練習：讀取代表是否看到目標的數值，看到時回傳真，沒看到回傳假
        return false;
    }

    public double readHorizontalOffset() {
        // 練習：確認有看到目標才讀取水平偏移角，沒看到時回傳零
        return 0;
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "取得視覺感測器的資料表格",
            "pattern": "getTable\\s*\\(\\s*\"limelight\"\\s*\\)",
            "hint": "用預設的資料表格實例取得視覺感測器的表格。"
          },
          {
            "id": "c2",
            "label": "讀取是否看到目標的數值",
            "pattern": "getEntry\\s*\\(\\s*\"tv\"\\s*\\)",
            "hint": "讀取代表是否看到目標的那個數值。"
          },
          {
            "id": "c3",
            "label": "讀取水平偏移角",
            "pattern": "getEntry\\s*\\(\\s*\"tx\"\\s*\\)",
            "hint": "讀取目標的水平偏移角數值。"
          }
        ],
        "solution": `import edu.wpi.first.networktables.NetworkTableInstance;
import edu.wpi.first.networktables.NetworkTable;

public class TargetChecker {
    private NetworkTable table;

    public TargetChecker() {
        table = NetworkTableInstance.getDefault().getTable("limelight");
    }

    public boolean hasTarget() {
        return table.getEntry("tv").getDouble(0.0) >= 1.0;
    }

    public double readHorizontalOffset() {
        if (!hasTarget()) {
            return 0.0;
        }
        return table.getEntry("tx").getDouble(0.0);
    }
}`
      }
    ],
    "annotatedExample": {
      "title": "讀取編碼器距離與陀螺儀角度",
      "code": `import edu.wpi.first.wpilibj.Encoder;
import edu.wpi.first.wpilibj.ADXRS450_Gyro;

public class SensorReader {
    private Encoder encoder = new Encoder(0, 1);
    private ADXRS450_Gyro gyro = new ADXRS450_Gyro();

    public SensorReader() {
        encoder.setDistancePerPulse(0.48 / 2048);
    }

    public double readDistance() {
        return encoder.getDistance();
    }

    public double readHeading() {
        return gyro.getAngle();
    }

    public void resetAll() {
        encoder.reset();
        gyro.reset();
    }
}`,
      "lines": [
        {
          "note": "引入編碼器類別，之後才能建立編碼器物件。"
        },
        {
          "note": "引入陀螺儀類別，之後才能建立陀螺儀物件。"
        },
        {
          "note": "空行，讓引入區與類別本體分開，比較好讀。"
        },
        {
          "note": "宣告一個讀取感測器的類別，把兩種感測器包在一起。"
        },
        {
          "note": "建立編碼器物件，指定它接在零號與一號數位通道上。"
        },
        {
          "note": "建立陀螺儀物件，它走 SPI 介面接在專用插槽上，不用指定通道；建立時會自動校正，大約五秒，期間機器人要靜止。"
        },
        {
          "note": "空行，讓屬性區與建構子分開。"
        },
        {
          "note": "建構子：建立物件時會先跑這裡，做初始化。",
          "fn": "SensorReader"
        },
        {
          "note": "設定每一脈衝對應的距離：六吋輪子周長約零點四八公尺，除以 REV Through Bore 編碼器每圈 2048 個脈衝，之後讀值就直接是公尺。"
        },
        {
          "note": "建構子的結尾大括號。"
        },
        {
          "note": "空行，讓方法與方法之間留白。"
        },
        {
          "note": "宣告一個回傳小數的方法，用來讀取行走距離。",
          "fn": "readDistance"
        },
        {
          "note": "讀取編碼器換算後的距離，並回傳給呼叫的人。"
        },
        {
          "note": "方法的結尾大括號。"
        },
        {
          "note": "空行，讓方法與方法之間留白。"
        },
        {
          "note": "宣告一個回傳小數的方法，用來讀取朝向角度。",
          "fn": "readHeading"
        },
        {
          "note": "讀取陀螺儀目前的角度，並回傳給呼叫的人。"
        },
        {
          "note": "方法的結尾大括號。"
        },
        {
          "note": "空行，讓方法與方法之間留白。"
        },
        {
          "note": "宣告一個沒有回傳值的方法，用來一次歸零兩種感測器。",
          "fn": "resetAll"
        },
        {
          "note": "把編碼器的計數歸零，下次讀值從零開始算。"
        },
        {
          "note": "把陀螺儀的角度歸零，重新把正前方定為零度。"
        },
        {
          "note": "方法的結尾大括號。"
        },
        {
          "note": "類別的結尾大括號。"
        }
      ],
      "functions": [
        {
          "name": "SensorReader",
          "summary": "建構子：建立編碼器與陀螺儀物件，並設定距離換算。陀螺儀的校正由建構子自動完成，不需要、也不應該在程式裡再呼叫一次。"
        },
        {
          "name": "readDistance",
          "summary": "回傳編碼器換算後的行走距離，單位是公尺。"
        },
        {
          "name": "readHeading",
          "summary": "回傳陀螺儀目前的朝向角度，單位是度。"
        },
        {
          "name": "resetAll",
          "summary": "同時把編碼器計數與陀螺儀角度歸零，適合自動模式開始前呼叫一次。"
        }
      ]
    }
  },
  {
    "id": "sensors-3",
    "stageId": "sensors",
    "number": 14,
    "title": "回授控制入門：從誤差到修正",
    "summary": "先搞懂回授迴路：用誤差決定修正量，比較開迴路與閉迴路，再用手寫比例控制體會為什麼最後需要 PID。",
    "content": [
      "回授控制的核心迴圈只有四步：量測現況、算出誤差、決定修正量、執行修正，然後再量一次。機器人每一圈都在重複這四步，直到誤差小到可以接受。",
      "誤差是目標值減去目前值，這個減法就是整個迴路的起點。沒有誤差，控制器不知道該往哪裡修正；誤差算錯方向，修正就會越修越遠。",
      "開迴路控制是事先寫死出力，完全不看結果：例如叫馬達以零點五的速度跑兩秒，不管實際走了多遠。電池電量、地面摩擦一變，結果就跟著變。",
      "閉迴路控制是邊做邊看：每一圈都量測現況，再根據誤差調整出力。走太慢就加力，走太快就減力，結果比開迴路穩定得多，因為它會自己修正。",
      "同樣的任務，兩種做法的差別在比賽中最明顯：開迴路的自動模式在練習場跑得好好的，到比賽場地換了地板或電池，就可能停錯位置；閉迴路會自己補回來。",
      "最簡單的閉迴路就是比例控制：修正量等於誤差乘上一個比例增益。誤差兩公尺、增益零點三，輸出就是零點六；誤差剩零點二公尺，輸出自動降到零點零六，越接近目標越溫柔。",
      "比例控制有一個天生的毛病：越接近目標出力越小，最後那一點點誤差永遠推不動。摩擦力、重力或飛輪的阻力會把小出力吃掉，機器人停在離目標差一點點的地方，這就是穩態誤差。",
      "只靠比例控制時，增益調大可以減少殘差，但增益太大又會衝過頭、來回搖擺。增益調小不會搖擺，但殘差更大、到達更慢。單一增益顧不了兩邊，這正是需要更多工具的原因。",
      "積分項就是為了補比例控制的殘差而存在的：它把每一圈的小誤差累積起來，時間一久，累積的出力足以推過摩擦力，把最後那一點點誤差消除。",
      "微分項則是為了壓住比例控制的搖擺：它看誤差縮小的速度，預判快要衝過頭了就先減力。比例、積分、微分三項各補一塊短板，合起來才是完整的 PID。"
    ],
    "details": [
      {
        "kind": "concept",
        "title": "回授迴路：量測、比較、修正、再量測",
        "body": "回授的意思是把量測結果送回控制器當作下一次修正的依據。迴路每二十毫秒跑一圈：感測器量現況，程式算誤差，控制器決定出力，馬達執行，下一圈再量一次。迴路跑得越快，修正越即時。"
      },
      {
        "kind": "table",
        "title": "開迴路 vs 閉迴路",
        "headers": [
          "",
          "開迴路",
          "閉迴路"
        ],
        "rows": [
          [
            "看量測結果嗎",
            "不看，事先寫死出力",
            "每圈都看，再決定出力"
          ],
          [
            "遇到摩擦或電池變化",
            "結果跟著跑掉",
            "自己修正回來"
          ],
          [
            "寫起來",
            "簡單直接",
            "要多寫量測與誤差計算"
          ],
          [
            "適合什麼",
            "時間很短、不怕誤差的動作",
            "要停準、要穩定的任務"
          ]
        ]
      },
      {
        "kind": "steps",
        "title": "手寫比例控制的四個步驟",
        "items": [
          "用目標值減去感測器量到的目前值，得到誤差。",
          "把誤差乘上比例增益，得到修正量。",
          "把修正量限制在安全範圍內，例如正負零點六。",
          "把結果交給馬達，下一圈重新量測、重新計算。"
        ]
      },
      {
        "kind": "mistake",
        "title": "常見錯誤：把開迴路的計時當成到達判斷",
        "body": "用跑兩秒來猜機器人走了兩公尺，是開迴路的典型寫法：電池滿電與快沒電時速度不同，結果每次都不一樣。正確做法是看編碼器的實際距離，誤差小於容許範圍才算到達，而不是看時間到了沒。"
      },
      {
        "kind": "tip",
        "title": "小提醒：比例增益先從小開始試",
        "body": "第一次調比例控制時，增益先設小一點，例如零點零二，觀察機器人是否朝正確方向、慢慢接近目標。方向對了再慢慢加大增益；方向錯了，先檢查誤差的正負號，而不是繼續加大增益。"
      }
    ],
    "starterCode": `import edu.wpi.first.math.MathUtil;

public class ProportionalControl {
    private double gain = 0.02;

    public double correct(double targetMeters, double measuredMeters) {
        // 練習：算出目標與目前位置之間的誤差
        // 練習：把誤差乘上比例增益得到輸出
        // 練習：把輸出限制在正負零點六之間再回傳
        return 0;
    }
}`,
    "checks": [
      {
        "id": "c1",
        "label": "算出目標與目前位置的誤差",
        "pattern": "targetMeters\\s*-\\s*measuredMeters",
        "hint": "用目標減去目前位置，算出誤差。"
      },
      {
        "id": "c2",
        "label": "誤差乘上比例增益",
        "pattern": "(gain\\s*\\*\\s*error|error\\s*\\*\\s*gain)",
        "hint": "把誤差乘上比例增益，得到修正量。"
      },
      {
        "id": "c3",
        "label": "輸出有做範圍限制",
        "pattern": "MathUtil\\.clamp\\s*\\(",
        "hint": "用範圍限制工具把輸出夾在正負零點六之間。"
      },
      {
        "id": "c4",
        "label": "輸出限制在正負零點六",
        "pattern": "0\\.6",
        "hint": "範圍限制的上下限要寫正負零點六。"
      }
    ],
    "quiz": [
      {
        "question": "誤差的定義是什麼？",
        "options": [
          "目前值減去目標值",
          "目標值減去目前值",
          "目標值加上目前值",
          "目標值除以目前值"
        ],
        "answerIndex": 1,
        "explanation": "誤差是目標值減去目前值，正負號代表修正的方向。"
      },
      {
        "question": "開迴路與閉迴路最大的差別是？",
        "options": [
          "開迴路比較快",
          "閉迴路會看量測結果再修正",
          "開迴路不用馬達",
          "閉迴路不能用在自動模式"
        ],
        "answerIndex": 1,
        "explanation": "閉迴路每一圈都量測現況、根據誤差調整出力；開迴路事先寫死出力，不看結果。"
      },
      {
        "question": "只靠比例控制，最常見的收尾問題是？",
        "options": [
          "永遠停在離目標差一點點的地方",
          "馬達完全不動",
          "感測器故障",
          "程式無法編譯"
        ],
        "answerIndex": 0,
        "explanation": "越接近目標出力越小，最後一點誤差推不動摩擦力，留下穩態誤差，需要積分項來消除。"
      }
    ],
    "simulation": null,
    "exercises": [
      {
        "id": "ex1",
        "title": "算誤差，判斷是否夠接近目標",
        "scenario": "寫比例控制之前，先把誤差算對。請完成誤差計算，並判斷誤差的絕對值是否小於零點零五公尺，小於就算是已經到達目標。",
        "exampleCode": `public class ErrorChecker {
    public double computeError(double targetMeters, double measuredMeters) {
        return targetMeters - measuredMeters;
    }

    public boolean isCloseEnough(double targetMeters, double measuredMeters) {
        return Math.abs(targetMeters - measuredMeters) < 0.05;
    }
}`,
        "exampleNote": "範例先用目標減去目前位置算出誤差，再用絕對值判斷誤差是否小於零點零五公尺。",
        "starterCode": `public class ErrorChecker {
    public double computeError(double targetMeters, double measuredMeters) {
        // 練習：算出目標與目前位置之間的誤差並回傳
        return 0;
    }

    public boolean isCloseEnough(double targetMeters, double measuredMeters) {
        // 練習：判斷誤差的絕對值是否小於零點零五
        return false;
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "算出目標與目前位置的誤差",
            "pattern": "targetMeters\\s*-\\s*measuredMeters",
            "hint": "用目標減去目前位置，算出誤差。"
          },
          {
            "id": "c2",
            "label": "用絕對值判斷誤差大小",
            "pattern": "Math\\.abs\\s*\\(",
            "hint": "用絕對值算出誤差的大小，再跟容許範圍比較。"
          },
          {
            "id": "c3",
            "label": "容許誤差為零點零五公尺",
            "pattern": "0\\.05",
            "hint": "判斷時用的容許範圍要寫零點零五。"
          }
        ],
        "solution": `public class ErrorChecker {
    public double computeError(double targetMeters, double measuredMeters) {
        return targetMeters - measuredMeters;
    }

    public boolean isCloseEnough(double targetMeters, double measuredMeters) {
        return Math.abs(targetMeters - measuredMeters) < 0.05;
    }
}`
      },
      {
        "id": "ex2",
        "title": "手寫比例控制：誤差越大，出力越大",
        "scenario": "不用現成的控制器，自己寫一次比例控制。請算出誤差，乘上比例增益得到輸出，並把輸出限制在正負零點六之間，體會閉迴路每一圈都在修正的感覺。",
        "exampleCode": `import edu.wpi.first.math.MathUtil;

public class ManualProportional {
    private double gain = 0.03;

    public double correct(double targetMeters, double measuredMeters) {
        double error = targetMeters - measuredMeters;
        double output = gain * error;
        return MathUtil.clamp(output, -0.6, 0.6);
    }
}`,
        "exampleNote": "範例先算誤差，再乘上比例增益得到輸出，最後把輸出限制在正負零點六之間，就是最簡單的閉迴路控制。",
        "starterCode": `import edu.wpi.first.math.MathUtil;

public class ManualProportional {
    private double gain = 0.03;

    public double correct(double targetMeters, double measuredMeters) {
        // 練習：算出目標與目前位置之間的誤差
        // 練習：把誤差乘上比例增益得到輸出
        // 練習：把輸出限制在正負零點六之間再回傳
        return 0;
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "算出目標與目前位置的誤差",
            "pattern": "targetMeters\\s*-\\s*measuredMeters",
            "hint": "用目標減去目前位置，算出誤差。"
          },
          {
            "id": "c2",
            "label": "誤差乘上比例增益",
            "pattern": "(gain\\s*\\*\\s*error|error\\s*\\*\\s*gain)",
            "hint": "把誤差乘上比例增益，得到修正量。"
          },
          {
            "id": "c3",
            "label": "輸出有做範圍限制",
            "pattern": "MathUtil\\.clamp\\s*\\(",
            "hint": "用範圍限制工具把輸出夾在正負零點六之間。"
          }
        ],
        "solution": `import edu.wpi.first.math.MathUtil;

public class ManualProportional {
    private double gain = 0.03;

    public double correct(double targetMeters, double measuredMeters) {
        double error = targetMeters - measuredMeters;
        double output = gain * error;
        return MathUtil.clamp(output, -0.6, 0.6);
    }
}`
      }
    ],
    "annotatedExample": {
      "title": "手動比例控制：用誤差算出修正量",
      "code": `import edu.wpi.first.math.MathUtil;

public class ProportionalDrive {
    private double gain = 0.02;

    public double correct(double targetMeters, double measuredMeters) {
        double error = targetMeters - measuredMeters;
        double output = gain * error;
        return MathUtil.clamp(output, -0.6, 0.6);
    }

    public boolean isCloseEnough(double targetMeters, double measuredMeters) {
        return Math.abs(targetMeters - measuredMeters) < 0.05;
    }

    public void setGain(double newGain) {
        gain = newGain;
    }
}`,
      "lines": [
        {
          "note": "引入數學工具類別，之後用它來限制輸出範圍。"
        },
        {
          "note": "空行，讓引入區與類別本體分開，比較好讀。"
        },
        {
          "note": "宣告一個手寫比例控制的類別。"
        },
        {
          "note": "宣告比例增益屬性，初始值為零點零二，代表每一公尺誤差換多少出力。"
        },
        {
          "note": "空行，讓屬性區與方法分開。"
        },
        {
          "note": "宣告修正方法：傳入目標距離與目前距離，回傳要輸出的驅動量。",
          "fn": "correct"
        },
        {
          "note": "用目標減去目前位置，算出誤差：正的代表還沒走夠，負的代表走過頭。"
        },
        {
          "note": "把誤差乘上比例增益，得到修正量：誤差越大，出力越大。"
        },
        {
          "note": "把修正量限制在正負零點六之間再回傳，避免起步暴衝。"
        },
        {
          "note": "方法的結尾大括號。"
        },
        {
          "note": "空行，讓方法與方法之間留白。"
        },
        {
          "note": "宣告判斷方法：傳入目標與目前距離，回傳是否已經夠接近目標。",
          "fn": "isCloseEnough"
        },
        {
          "note": "誤差的絕對值小於零點零五公尺，就算是到達目標。"
        },
        {
          "note": "方法的結尾大括號。"
        },
        {
          "note": "空行，讓方法與方法之間留白。"
        },
        {
          "note": "宣告設定方法：讓外面可以調整比例增益，不用改程式碼。",
          "fn": "setGain"
        },
        {
          "note": "把傳入的新增益存到屬性裡，下一次修正就用新的增益。"
        },
        {
          "note": "方法的結尾大括號。"
        },
        {
          "note": "類別的結尾大括號。"
        }
      ],
      "functions": [
        {
          "name": "correct",
          "summary": "比例控制的核心：算出誤差，乘上增益，再限制輸出範圍，每一圈呼叫一次。"
        },
        {
          "name": "isCloseEnough",
          "summary": "判斷誤差絕對值是否小於零點零五公尺，自動模式用它決定要不要進入下一步。"
        },
        {
          "name": "setGain",
          "summary": "調整比例增益，調參數時不用重新編譯整個類別邏輯，只改這個數值就好。"
        }
      ]
    }
  },
  {
    "id": "sensors-2",
    "stageId": "sensors",
    "number": 15,
    "title": "PID 控制",
    "summary": "用 P、I、D 三個增益把誤差越調越小，讓飛輪轉速穩定在目標值。",
    "content": [
      "PID 是讓機器人自己修正自己的方法：先算出目標與現況差多少，再根據這個差值決定要出多少力，然後不斷重複，直到差值小到可以接受。",
      "誤差的定義只有一句話：目標值減去目前值。目標是三千五百轉、目前是三千轉，誤差就是五百轉；目標是兩公尺、目前是一點八公尺，誤差就是零點二公尺。",
      "誤差的正負號就是方向。誤差是正的，代表還不夠，要往前加力；誤差是負的，代表已經超過，要減力或往回修正。把正負號弄反，控制器會越修正越遠。",
      "比例項是最直覺的一項：誤差越大，出力越大。增益調得太小，機器人爬得慢，拖很久才到目標；調得太大，出力過猛，衝過目標又衝回來，來回搖擺。",
      "積分項負責收尾：它把過去的誤差一點一點累積起來，專門處理比例項到不了的殘差。例如飛輪摩擦力讓轉速永遠差一點點，積分項會慢慢把這一點點補起來。不過 WPILib 官方建議盡量少用積分增益：飛輪這類有固定摩擦力的系統，用前饋直接補償摩擦力通常更穩定，積分項留作最後手段，而且要記得設定積分範圍、避免飽和。",
      "積分項的麻煩是累積太多會失控：機器人被卡住動不了時，誤差一直累積，等到障礙排除，累積的出力一次爆發，造成大幅超調。這叫積分飽和，要靠限制累積或及時重設來避免。",
      "微分項看的是誤差變化的速度：誤差縮小得很快，代表快要到目標了，微分項會先踩一點煞車，減少衝過頭的機會。它像是一個提前預判的緩衝。補充：WPILib 的微分項是對「量測值」的變化率做微分，而不是對誤差——目標突然改變時，微分項不會因為誤差跳變而暴衝，這是它刻意這樣設計的原因。",
      "微分項的弱點是怕雜訊：感測器數值一跳動，誤差變化率就會被放大，輸出跟著亂抖。所以微分增益通常調得保守，或者先把感測器數值平滑處理再餵給控制器。",
      "調參數有一個好用的順序：先把積分與微分歸零，只調比例項，調到反應快但有一點搖擺；再加一點微分壓住搖擺；最後加一點積分消除殘差。一次只動一個增益，才知道是哪個在起作用。",
      "不管增益怎麼調，輸出一定要限制範圍。飛輪電壓限制在零到十二伏特，底盤輸出限制在正負一之間；沒有上限的輸出，遇到感測器異常或目標跳變時會直接失控。"
    ],
    "starterCode": `import edu.wpi.first.math.controller.PIDController;

public class FlywheelPID {
    private PIDController pid = new PIDController(0.0005, 0.0, 0.0);
    private double currentRpm = 0;

    public double update(double targetRpm, double measuredRpm) {
        // 練習：用 pid.calculate(measuredRpm, targetRpm) 算出輸出
        // 練習：把輸出限制在 0 到 12 之間再回傳
        return 0;
    }
}`,
    "checks": [
      {
        "id": "c1",
        "label": "計算時先放目前轉速、再放目標轉速",
        "pattern": "pid\\.calculate\\s*\\(\\s*measuredRpm\\s*,\\s*targetRpm\\s*\\)",
        "hint": "用 pid.calculate(measuredRpm, targetRpm) 算出輸出，注意順序是目前轉速在前、目標轉速在後。"
      },
      {
        "id": "c2",
        "label": "呼叫 pid.calculate",
        "pattern": "pid\\.calculate\\s*\\(",
        "hint": "呼叫 pid.calculate(measuredRpm, targetRpm) 計算輸出。"
      },
      {
        "id": "c3",
        "label": "輸出有做範圍限制",
        "pattern": "(Math\\.max|Math\\.min|MathUtil\\.clamp)",
        "hint": "用 MathUtil.clamp(output, 0, 12) 或 Math.max / Math.min 限制輸出範圍。"
      }
    ],
    "quiz": [
      {
        "question": "PID 的 P 項與什麼成正比？",
        "options": [
          "誤差累積",
          "目前誤差",
          "誤差變化率",
          "時間"
        ],
        "answerIndex": 1,
        "explanation": "P 項輸出 = Kp × 目前誤差，誤差越大出力越大。"
      },
      {
        "question": "Kp 調得太大，最常見的現象是？",
        "options": [
          "永遠到不了目標",
          "系統震盪、來回超過目標",
          "馬達完全不動",
          "感測器故障"
        ],
        "answerIndex": 1,
        "explanation": "Kp 太大會讓輸出過衝，系統在目標附近來回震盪。"
      },
      {
        "question": "I 項的主要作用是什麼？",
        "options": [
          "消除穩態誤差",
          "加快開機速度",
          "降低電池消耗",
          "過濾雜訊"
        ],
        "answerIndex": 0,
        "explanation": "I 項累積誤差，可以補足 P 項留下的穩態誤差。"
      }
    ],
    "simulation": "flywheel",
    "details": [
      {
        "kind": "concept",
        "title": "誤差：目標減去目前值",
        "body": "控制器每一圈都在做同一件事：用目標值減去感測器量到的目前值，得到誤差。誤差是正的就加力，誤差是負的就減力，誤差接近零就維持。所有 PID 的行為，都是從這個減法長出來的。"
      },
      {
        "kind": "table",
        "title": "P、I、D 三項對照",
        "headers": [
          "項目",
          "看什麼",
          "主要作用",
          "調太大的後果"
        ],
        "rows": [
          [
            "比例項",
            "目前誤差",
            "誤差越大出力越大",
            "衝過目標、來回搖擺"
          ],
          [
            "積分項",
            "過去誤差的累積",
            "消除到不了的殘差",
            "積分飽和、大幅超調"
          ],
          [
            "微分項",
            "誤差變化的速度",
            "提前煞車、壓住超調",
            "放大感測器雜訊、輸出抖動"
          ]
        ]
      },
      {
        "kind": "steps",
        "title": "調 PID 的建議順序",
        "items": [
          "把積分與微分增益設為零，只留比例項。",
          "慢慢加大比例增益，直到反應夠快、但出現一點點搖擺為止。",
          "加一點微分增益，壓住搖擺，讓系統穩定下來。",
          "最後加一點積分增益，消除比例項留下的殘差。",
          "每次只改一個增益，改完實際跑一次再決定下一步。"
        ]
      },
      {
        "kind": "mistake",
        "title": "常見錯誤：量測值與目標值寫反",
        "body": "控制器計算方法的輸入順序是先放目前量測值，再放目標值，寫反了誤差正負號會顛倒，機器人會往反方向跑。另一個常見錯誤是把轉速的目標值當成電壓直接輸出，單位不同，數字看起來合理，行為卻完全錯誤。"
      },
      {
        "kind": "tip",
        "title": "小提醒：先看誤差，再調增益",
        "body": "系統表現不好時，先把誤差印出來看：誤差一直不動，可能是感測器沒讀到；誤差震盪，可能是比例增益太大；誤差停在一個固定值下不去，可能是少了積分項。看懂誤差的形狀，再決定調哪一項。"
      }
    ],
    "exercises": [
      {
        "id": "ex1",
        "title": "飛輪 PID：算出輸出並限制電壓",
        "scenario": "飛輪目標轉速三千五百轉，控制器已經建好。請完成更新方法：用控制器算出輸出，再把輸出限制在零到十二伏特之間回傳，交給馬達使用。",
        "exampleCode": `import edu.wpi.first.math.controller.PIDController;
import edu.wpi.first.math.MathUtil;

public class FlywheelVoltage {
    private PIDController pid = new PIDController(0.0005, 0.0, 0.0);

    public double update(double targetRpm, double measuredRpm) {
        double output = pid.calculate(measuredRpm, targetRpm);
        return MathUtil.clamp(output, 0.0, 12.0);
    }
}`,
        "exampleNote": "範例先用控制器算出輸出，注意輸入順序是目前轉速在前、目標轉速在後，再把輸出限制在零到十二伏特之間。",
        "starterCode": `import edu.wpi.first.math.controller.PIDController;
import edu.wpi.first.math.MathUtil;

public class FlywheelVoltage {
    private PIDController pid = new PIDController(0.0005, 0.0, 0.0);

    public double update(double targetRpm, double measuredRpm) {
        // 練習：用控制器算出輸出，輸入是目前轉速與目標轉速
        // 練習：把輸出限制在零到十二伏特之間再回傳
        return 0;
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "用控制器計算輸出",
            "pattern": "pid\\.calculate\\s*\\(",
            "hint": "呼叫控制器的計算方法，傳入目前轉速與目標轉速。"
          },
          {
            "id": "c2",
            "label": "輸出有做範圍限制",
            "pattern": "MathUtil\\.clamp\\s*\\(",
            "hint": "用範圍限制工具把輸出夾在上下限之間。"
          },
          {
            "id": "c3",
            "label": "輸出上限為十二伏特",
            "pattern": "12\\.0",
            "hint": "範圍限制的上限要寫十二伏特。"
          }
        ],
        "solution": `import edu.wpi.first.math.controller.PIDController;
import edu.wpi.first.math.MathUtil;

public class FlywheelVoltage {
    private PIDController pid = new PIDController(0.0005, 0.0, 0.0);

    public double update(double targetRpm, double measuredRpm) {
        double output = pid.calculate(measuredRpm, targetRpm);
        return MathUtil.clamp(output, 0.0, 12.0);
    }
}`
      },
      {
        "id": "ex2",
        "title": "位置 PID：走到指定距離",
        "scenario": "底盤要走到距離起點兩公尺的位置。請用編碼器讀取目前距離，交給控制器算出驅動輸出，並把輸出限制在正負零點六之間，避免起步暴衝。",
        "exampleCode": `import edu.wpi.first.math.controller.PIDController;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.Encoder;

public class DriveToDistance {
    private PIDController pid = new PIDController(0.3, 0.0, 0.0);
    private Encoder encoder = new Encoder(0, 1);

    public double update(double targetMeters) {
        double measured = encoder.getDistance();
        double output = pid.calculate(measured, targetMeters);
        return MathUtil.clamp(output, -0.6, 0.6);
    }
}`,
        "exampleNote": "範例先讀編碼器的行走距離當作目前值，再交給控制器算輸出，最後把輸出限制在正負零點六之間。",
        "starterCode": `import edu.wpi.first.math.controller.PIDController;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.Encoder;

public class DriveToDistance {
    private PIDController pid = new PIDController(0.3, 0.0, 0.0);
    private Encoder encoder = new Encoder(0, 1);

    public double update(double targetMeters) {
        // 練習：先讀取編碼器換算後的行走距離
        // 練習：用控制器算出驅動輸出，輸入是目前距離與目標距離
        // 練習：把輸出限制在正負零點六之間再回傳
        return 0;
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "讀取編碼器行走距離",
            "pattern": "getDistance\\s*\\(\\s*\\)",
            "hint": "先用編碼器讀取目前的行走距離。"
          },
          {
            "id": "c2",
            "label": "用控制器計算輸出",
            "pattern": "pid\\.calculate\\s*\\(",
            "hint": "把目前距離與目標距離交給控制器計算。"
          },
          {
            "id": "c3",
            "label": "輸出有做範圍限制",
            "pattern": "MathUtil\\.clamp\\s*\\(",
            "hint": "用範圍限制工具把輸出夾在正負零點六之間。"
          }
        ],
        "solution": `import edu.wpi.first.math.controller.PIDController;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.wpilibj.Encoder;

public class DriveToDistance {
    private PIDController pid = new PIDController(0.3, 0.0, 0.0);
    private Encoder encoder = new Encoder(0, 1);

    public double update(double targetMeters) {
        double measured = encoder.getDistance();
        double output = pid.calculate(measured, targetMeters);
        return MathUtil.clamp(output, -0.6, 0.6);
    }
}`
      },
      {
        "id": "ex3",
        "title": "設定容許誤差，判斷是否到達目標",
        "scenario": "位置控制不能要求誤差剛好等於零，感測器雜訊會讓它永遠到不了。請設定容許誤差為零點零五公尺，並用控制器內建的到達判斷回傳是否已經到達目標。",
        "exampleCode": `import edu.wpi.first.math.controller.PIDController;

public class PositionChecker {
    private PIDController pid = new PIDController(0.3, 0.0, 0.0);

    public PositionChecker() {
        pid.setTolerance(0.05);
    }

    public boolean atGoal(double measuredMeters, double targetMeters) {
        pid.calculate(measuredMeters, targetMeters);
        return pid.atSetpoint();
    }
}`,
        "exampleNote": "範例先設定容許誤差，再用控制器算一次輸出以更新內部狀態，最後用內建的到達判斷回傳結果。",
        "starterCode": `import edu.wpi.first.math.controller.PIDController;

public class PositionChecker {
    private PIDController pid = new PIDController(0.3, 0.0, 0.0);

    public PositionChecker() {
        // 練習：設定容許誤差，讓控制器知道多接近目標算到達
    }

    public boolean atGoal(double measuredMeters, double targetMeters) {
        // 練習：用控制器算一次輸出，更新內部狀態
        // 練習：回傳控制器是否判斷已經到達目標
        return false;
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "設定容許誤差",
            "pattern": "setTolerance\\s*\\(",
            "hint": "在建構子裡設定容許誤差，例如零點零五公尺。"
          },
          {
            "id": "c2",
            "label": "用控制器計算輸出",
            "pattern": "pid\\.calculate\\s*\\(",
            "hint": "在判斷前先用控制器算一次輸出，更新內部狀態。"
          },
          {
            "id": "c3",
            "label": "使用內建的到達判斷",
            "pattern": "atSetpoint\\s*\\(\\s*\\)",
            "hint": "用控制器內建的到達判斷方法回傳結果。"
          }
        ],
        "solution": `import edu.wpi.first.math.controller.PIDController;

public class PositionChecker {
    private PIDController pid = new PIDController(0.3, 0.0, 0.0);

    public PositionChecker() {
        pid.setTolerance(0.05);
    }

    public boolean atGoal(double measuredMeters, double targetMeters) {
        pid.calculate(measuredMeters, targetMeters);
        return pid.atSetpoint();
    }
}`
      }
    ],
    "annotatedExample": {
      "title": "飛輪轉速的 PID 控制迴圈",
      "code": `import edu.wpi.first.math.controller.PIDController;
import edu.wpi.first.math.MathUtil;

public class FlywheelController {
    private PIDController pid = new PIDController(0.001, 0.0001, 0.0);
    private double voltage = 0;

    public double update(double targetRpm, double measuredRpm) {
        double output = pid.calculate(measuredRpm, targetRpm);
        voltage = MathUtil.clamp(output, 0.0, 12.0);
        return voltage;
    }

    public boolean atTarget(double targetRpm, double measuredRpm) {
        return Math.abs(measuredRpm - targetRpm) < 50.0;
    }

    public void reset() {
        pid.reset();
        voltage = 0.0;
    }
}`,
      "lines": [
        {
          "note": "引入控制器類別，之後才能建立控制器物件。"
        },
        {
          "note": "引入數學工具類別，之後用它來限制輸出範圍。"
        },
        {
          "note": "空行，讓引入區與類別本體分開，比較好讀。"
        },
        {
          "note": "宣告一個控制飛輪轉速的類別。"
        },
        {
          "note": "建立控制器物件，依序設定比例、積分、微分三個增益。"
        },
        {
          "note": "宣告一個屬性，記錄目前要輸出的電壓，初始為零。"
        },
        {
          "note": "空行，讓屬性區與方法分開。"
        },
        {
          "note": "宣告更新方法：傳入目標轉速與目前轉速，回傳要輸出的電壓。",
          "fn": "update"
        },
        {
          "note": "用控制器算出輸出，輸入順序是目前轉速在前、目標轉速在後。"
        },
        {
          "note": "把輸出限制在零到十二伏特之間，存到電壓屬性裡。"
        },
        {
          "note": "把限制後的電壓回傳給呼叫的人，交給馬達使用。"
        },
        {
          "note": "方法的結尾大括號。"
        },
        {
          "note": "空行，讓方法與方法之間留白。"
        },
        {
          "note": "宣告判斷方法：傳入目標與目前轉速，回傳是否已經到達目標。",
          "fn": "atTarget"
        },
        {
          "note": "轉速差的絕對值小於五十轉就算是到達目標，回傳真假值。"
        },
        {
          "note": "方法的結尾大括號。"
        },
        {
          "note": "空行，讓方法與方法之間留白。"
        },
        {
          "note": "宣告重設方法：清除控制器的內部狀態，準備下一次使用。",
          "fn": "reset"
        },
        {
          "note": "清除控制器累積的積分與微分狀態，避免舊資料影響下一次控制。"
        },
        {
          "note": "把電壓屬性歸零，讓飛輪停下來。"
        },
        {
          "note": "方法的結尾大括號。"
        },
        {
          "note": "類別的結尾大括號。"
        }
      ],
      "functions": [
        {
          "name": "update",
          "summary": "每一個控制週期呼叫一次：用控制器算出輸出，限制在零到十二伏特之間後回傳。"
        },
        {
          "name": "atTarget",
          "summary": "判斷目前轉速是否落在目標正負五十轉以內，射球前用它確認飛輪是否就緒。"
        },
        {
          "name": "reset",
          "summary": "清除控制器的內部累積狀態並把電壓歸零，換新目標或重新開始控制前呼叫。"
        }
      ]
    }
  },
  {
    "id": "sensors-4",
    "stageId": "sensors",
    "number": 16,
    "title": "Limelight 視覺瞄準實作",
    "summary": "用視覺感測器的水平偏移角當誤差，做比例轉向瞄準：先確認看到目標、加上容許誤差與死區，再理解增益太大為什麼會搖擺。",
    "content": [
      "視覺瞄準的想法很直接：目標不在正前方，機器人就轉向，直到目標回到正前方。水平偏移角就是這個任務的誤差，接近零度代表已經對準。",
      "視覺感測器透過資料表格把數值交給程式：是否看到目標、水平偏移角、垂直偏移角。程式每圈讀一次，就能知道目標現在偏左還是偏右、偏多少。",
      "是否看到目標是最先檢查的數值。沒看到目標時，偏移角可能是舊資料或零，拿它去算轉向會讓機器人亂轉；正確做法是沒看到就停下來，等看到再瞄準。",
      "水平偏移角的正負號代表方向：目標在右邊是正的，在左邊是負的。轉向輸出的正負號要跟它對上，符號弄反會越轉越偏，第一次實測先確認方向對不對，比調增益重要。",
      "瞄準本身就是比例控制：轉向速度等於偏移角乘上一個增益。偏移角二十度、增益零點零二，轉速就是零點四；偏移角剩兩度，轉速自動降到零點零四，越接近越慢。",
      "容許誤差與死區是為了對付雜訊：偏移角在正負一度以內就視為對準，直接輸出零。沒有死區，機器人會為了零點一度一直微調，永遠停不下來。",
      "增益太大是瞄準最常見的失敗：轉速太快，衝過正前方，下一圈發現偏另一邊又衝回來，左右搖擺停不下來。解法是調小增益，或改用完整的控制器加上微分項壓住搖擺。",
      "增益太小則是另一種失敗：轉得太慢，自動模式的十五秒一下就過了，還沒對準。瞄準增益的目標是轉得夠快、又不會衝過頭，實測時從小往大慢慢試。",
      "瞄準與 PID 的關係是：比例轉向就是只有比例項的 PID。如果搖擺壓不下來，可以把轉向交給完整的控制器，用微分項煞車、用積分項消除殘差，概念與飛輪控制完全一樣。",
      "上場前要做的檢查有四件：鏡頭角度與目標高度是否對好、沒看到目標時會不會亂轉、死區會不會太大導致射不準、增益在實地測試有沒有搖擺。這四件都通過，瞄準才算真的能用。"
    ],
    "details": [
      {
        "kind": "concept",
        "title": "三個數值：是否看到、水平偏移、垂直偏移",
        "body": "是否看到目標只有一與零兩種狀態，是一切判斷的前提。水平偏移角是瞄準的誤差，正的代表目標在右邊，負的代表在左邊。垂直偏移角和目標的高度差有關，可以用來估算距離，但瞄準轉向主要看水平偏移角。"
      },
      {
        "kind": "steps",
        "title": "比例瞄準每一圈做的事",
        "items": [
          "讀取是否看到目標的數值，沒看到就輸出零並結束這一圈。",
          "讀取水平偏移角，當作這次瞄準的誤差。",
          "誤差絕對值小於死區，例如一度，就輸出零，視為已經對準。",
          "把誤差乘上比例增益，得到轉向速度，限制在安全範圍內再輸出。"
        ]
      },
      {
        "kind": "table",
        "title": "瞄準增益調太大 vs 調太小",
        "headers": [
          "情況",
          "現象",
          "解法"
        ],
        "rows": [
          [
            "增益太大",
            "衝過目標、左右搖擺停不下來",
            "調小增益，或加上微分項煞車"
          ],
          [
            "增益太小",
            "轉得慢，自動模式時間不夠用",
            "慢慢加大增益，直到接近搖擺為止"
          ],
          [
            "沒有死區",
            "為了零點一度一直微調",
            "設定一度左右的死區"
          ],
          [
            "沒檢查是否看到目標",
            "沒看到也亂轉",
            "先檢查，沒看到就輸出零"
          ]
        ]
      },
      {
        "kind": "mistake",
        "title": "常見錯誤：拿舊的偏移角繼續轉",
        "body": "目標離開視野後，偏移角不會自動變成零，它可能停在最後一次的數值。如果程式不檢查是否看到目標，就會拿著舊的偏移角繼續轉，機器人越轉越偏。正確做法是每一圈先檢查是否看到目標，沒看到就輸出零、原地等待。"
      },
      {
        "kind": "tip",
        "title": "小提醒：先確認轉向符號，再調增益",
        "body": "第一次測試瞄準時，把增益設得很小，例如零點零一，讓機器人慢慢轉，確認目標在右邊時機器人是往右轉。符號反了要先修正符號，絕對不要用加大增益去蓋掉方向錯誤。"
      }
    ],
    "starterCode": `import edu.wpi.first.networktables.NetworkTableInstance;
import edu.wpi.first.networktables.NetworkTable;
import edu.wpi.first.math.MathUtil;

public class LimelightAim {
    private NetworkTable table;
    private double gain = 0.02;

    public LimelightAim() {
        // 練習：在這裡取得視覺感測器的資料表格
    }

    public double aimTurn() {
        // 練習：先確認是否看到目標，沒看到就回傳零
        // 練習：讀取目標的水平偏移角
        // 練習：偏移角太小時視為已經對準，直接回傳零
        // 練習：把偏移角乘上比例增益，限制在正負零點五之間再回傳
        return 0;
    }
}`,
    "checks": [
      {
        "id": "c1",
        "label": "取得視覺感測器的資料表格",
        "pattern": "getTable\\s*\\(\\s*\"limelight\"\\s*\\)",
        "hint": "用預設的資料表格實例取得視覺感測器的表格。"
      },
      {
        "id": "c2",
        "label": "讀取是否看到目標的數值",
        "pattern": "getEntry\\s*\\(\\s*\"tv\"\\s*\\)",
        "hint": "讀取代表是否看到目標的那個數值，先確認有看到再瞄準。"
      },
      {
        "id": "c3",
        "label": "讀取水平偏移角",
        "pattern": "getEntry\\s*\\(\\s*\"tx\"\\s*\\)",
        "hint": "讀取目標的水平偏移角，當作瞄準的誤差。"
      },
      {
        "id": "c4",
        "label": "轉向輸出有做範圍限制",
        "pattern": "MathUtil\\.clamp\\s*\\(",
        "hint": "用範圍限制工具把轉向速度夾在正負零點五之間。"
      }
    ],
    "quiz": [
      {
        "question": "視覺瞄準時，水平偏移角接近多少代表已經對準？",
        "options": [
          "九十度",
          "零度",
          "一百八十度",
          "負四十五度"
        ],
        "answerIndex": 1,
        "explanation": "水平偏移角是目標相對鏡頭中心的偏移，接近零代表目標就在正前方。"
      },
      {
        "question": "瞄準的比例增益調太大，最常見的現象是？",
        "options": [
          "轉得太慢",
          "衝過目標、左右搖擺",
          "鏡頭看不到目標",
          "馬達完全不動"
        ],
        "answerIndex": 1,
        "explanation": "增益太大會讓轉速過快，衝過正前方後又衝回來，在目標兩邊來回搖擺。"
      },
      {
        "question": "為什麼瞄準要設定死區？",
        "options": [
          "為了省電",
          "避免為了零點一度的雜訊一直微調",
          "為了讓程式跑快一點",
          "規則要求一定要有"
        ],
        "answerIndex": 1,
        "explanation": "感測器數值有雜訊，偏移角很小時視為對準、直接輸出零，機器人才停得下來。"
      }
    ],
    "simulation": "limelight",
    "exercises": [
      {
        "id": "ex1",
        "title": "讀取視覺感測器的三個數值",
        "scenario": "瞄準之前，先把視覺感測器的數值讀對。請取得資料表格，並分別讀取是否看到目標、水平偏移角與垂直偏移角，沒看到目標時偏移角回傳零。",
        "exampleCode": `import edu.wpi.first.networktables.NetworkTableInstance;
import edu.wpi.first.networktables.NetworkTable;

public class TargetInfo {
    private NetworkTable table;

    public TargetInfo() {
        table = NetworkTableInstance.getDefault().getTable("limelight");
    }

    public boolean hasTarget() {
        return table.getEntry("tv").getDouble(0.0) >= 1.0;
    }

    public double readHorizontalOffset() {
        if (!hasTarget()) {
            return 0.0;
        }
        return table.getEntry("tx").getDouble(0.0);
    }

    public double readVerticalOffset() {
        if (!hasTarget()) {
            return 0.0;
        }
        return table.getEntry("ty").getDouble(0.0);
    }
}`,
        "exampleNote": "範例先取得資料表格，再分別讀取三個數值；讀偏移角之前都先確認有看到目標，沒看到就回傳零。",
        "starterCode": `import edu.wpi.first.networktables.NetworkTableInstance;
import edu.wpi.first.networktables.NetworkTable;

public class TargetInfo {
    private NetworkTable table;

    public TargetInfo() {
        // 練習：在這裡取得視覺感測器的資料表格
    }

    public boolean hasTarget() {
        // 練習：讀取代表是否看到目標的數值，看到時回傳真，沒看到回傳假
        return false;
    }

    public double readHorizontalOffset() {
        // 練習：確認有看到目標才讀取水平偏移角，沒看到時回傳零
        return 0;
    }

    public double readVerticalOffset() {
        // 練習：確認有看到目標才讀取垂直偏移角，沒看到時回傳零
        return 0;
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "取得視覺感測器的資料表格",
            "pattern": "getTable\\s*\\(\\s*\"limelight\"\\s*\\)",
            "hint": "用預設的資料表格實例取得視覺感測器的表格。"
          },
          {
            "id": "c2",
            "label": "讀取是否看到目標的數值",
            "pattern": "getEntry\\s*\\(\\s*\"tv\"\\s*\\)",
            "hint": "讀取代表是否看到目標的那個數值。"
          },
          {
            "id": "c3",
            "label": "讀取水平偏移角",
            "pattern": "getEntry\\s*\\(\\s*\"tx\"\\s*\\)",
            "hint": "讀取目標的水平偏移角數值。"
          },
          {
            "id": "c4",
            "label": "讀取垂直偏移角",
            "pattern": "getEntry\\s*\\(\\s*\"ty\"\\s*\\)",
            "hint": "讀取目標的垂直偏移角數值。"
          }
        ],
        "solution": `import edu.wpi.first.networktables.NetworkTableInstance;
import edu.wpi.first.networktables.NetworkTable;

public class TargetInfo {
    private NetworkTable table;

    public TargetInfo() {
        table = NetworkTableInstance.getDefault().getTable("limelight");
    }

    public boolean hasTarget() {
        return table.getEntry("tv").getDouble(0.0) >= 1.0;
    }

    public double readHorizontalOffset() {
        if (!hasTarget()) {
            return 0.0;
        }
        return table.getEntry("tx").getDouble(0.0);
    }

    public double readVerticalOffset() {
        if (!hasTarget()) {
            return 0.0;
        }
        return table.getEntry("ty").getDouble(0.0);
    }
}`
      },
      {
        "id": "ex2",
        "title": "比例轉向瞄準：加上死區",
        "scenario": "目標偏右十度，機器人要往右轉；偏左十度，要往左轉。請寫出比例轉向：先確認看到目標，偏移角絕對值小於二度就視為對準，否則把偏移角乘上比例增益並限制在正負零點五之間。",
        "exampleCode": `import edu.wpi.first.networktables.NetworkTableInstance;
import edu.wpi.first.networktables.NetworkTable;
import edu.wpi.first.math.MathUtil;

public class AimTurn {
    private NetworkTable table;
    private double gain = 0.025;

    public AimTurn() {
        table = NetworkTableInstance.getDefault().getTable("limelight");
    }

    public double turnSpeed() {
        double hasTarget = table.getEntry("tv").getDouble(0.0);
        if (hasTarget < 1.0) {
            return 0.0;
        }
        double offset = table.getEntry("tx").getDouble(0.0);
        if (Math.abs(offset) < 2.0) {
            return 0.0;
        }
        return MathUtil.clamp(gain * offset, -0.5, 0.5);
    }
}`,
        "exampleNote": "範例先確認看到目標，再讀偏移角；偏移角絕對值小於二度就視為對準，否則把偏移角乘上比例增益並限制輸出範圍。（這裡用二度，比主範例的一度寬鬆，是練習用的設定；實際上場要依實測決定。）",
        "starterCode": `import edu.wpi.first.networktables.NetworkTableInstance;
import edu.wpi.first.networktables.NetworkTable;
import edu.wpi.first.math.MathUtil;

public class AimTurn {
    private NetworkTable table;
    private double gain = 0.025;

    public AimTurn() {
        // 練習：在這裡取得視覺感測器的資料表格
    }

    public double turnSpeed() {
        // 練習：先確認是否看到目標，沒看到就回傳零
        // 練習：讀取目標的水平偏移角
        // 練習：偏移角絕對值小於二度時視為對準，回傳零
        // 練習：把偏移角乘上比例增益並限制範圍再回傳
        return 0;
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "讀取是否看到目標的數值",
            "pattern": "getEntry\\s*\\(\\s*\"tv\"\\s*\\)",
            "hint": "先讀取代表是否看到目標的那個數值。"
          },
          {
            "id": "c2",
            "label": "讀取水平偏移角",
            "pattern": "getEntry\\s*\\(\\s*\"tx\"\\s*\\)",
            "hint": "讀取目標的水平偏移角，當作瞄準的誤差。"
          },
          {
            "id": "c3",
            "label": "用絕對值判斷是否在死區內",
            "pattern": "Math\\.abs\\s*\\(",
            "hint": "用絕對值判斷偏移角是否小於死區。"
          },
          {
            "id": "c4",
            "label": "轉向輸出有做範圍限制",
            "pattern": "MathUtil\\.clamp\\s*\\(",
            "hint": "用範圍限制工具把轉向速度夾在正負零點五之間。"
          }
        ],
        "solution": `import edu.wpi.first.networktables.NetworkTableInstance;
import edu.wpi.first.networktables.NetworkTable;
import edu.wpi.first.math.MathUtil;

public class AimTurn {
    private NetworkTable table;
    private double gain = 0.025;

    public AimTurn() {
        table = NetworkTableInstance.getDefault().getTable("limelight");
    }

    public double turnSpeed() {
        double hasTarget = table.getEntry("tv").getDouble(0.0);
        if (hasTarget < 1.0) {
            return 0.0;
        }
        double offset = table.getEntry("tx").getDouble(0.0);
        if (Math.abs(offset) < 2.0) {
            return 0.0;
        }
        return MathUtil.clamp(gain * offset, -0.5, 0.5);
    }
}`
      },
      {
        "id": "ex3",
        "title": "瞄準鎖定：連續對準才算完成",
        "scenario": "單次量測可能被雜訊騙過，偏移角瞬間小於一度不代表真的對準。請寫一個鎖定判斷：偏移角絕對值小於一度時把連續對準次數加一，否則歸零；連續五次都對準才回傳真。",
        "exampleCode": `public class AimLock {
    private int steadyCount = 0;

    public boolean update(double offsetDegrees) {
        if (Math.abs(offsetDegrees) < 1.0) {
            steadyCount++;
        } else {
            steadyCount = 0;
        }
        return steadyCount >= 5;
    }
}`,
        "exampleNote": "範例用計數器記錄連續對準的次數：對準就加一，偏掉就歸零，連續五次都對準才認定鎖定完成。",
        "starterCode": `public class AimLock {
    private int steadyCount = 0;

    public boolean update(double offsetDegrees) {
        // 練習：偏移角絕對值小於一度時把連續對準次數加一，否則歸零
        // 練習：連續對準次數達到五次時回傳真，否則回傳假
        return false;
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "用絕對值判斷偏移角大小",
            "pattern": "Math\\.abs\\s*\\(",
            "hint": "用絕對值算出偏移角的大小，再跟一度比較。"
          },
          {
            "id": "c2",
            "label": "連續對準次數加一",
            "pattern": "steadyCount\\s*\\+\\+",
            "hint": "對準時把連續對準次數加一。"
          },
          {
            "id": "c3",
            "label": "連續五次對準才算鎖定",
            "pattern": "steadyCount\\s*>=\\s*5",
            "hint": "回傳連續對準次數是否達到五次。"
          }
        ],
        "solution": `public class AimLock {
    private int steadyCount = 0;

    public boolean update(double offsetDegrees) {
        if (Math.abs(offsetDegrees) < 1.0) {
            steadyCount++;
        } else {
            steadyCount = 0;
        }
        return steadyCount >= 5;
    }
}`
      }
    ],
    "annotatedExample": {
      "title": "讀取 Limelight 並做比例轉向瞄準",
      "code": `import edu.wpi.first.networktables.NetworkTableInstance;
import edu.wpi.first.networktables.NetworkTable;
import edu.wpi.first.math.MathUtil;

public class LimelightAim {
    private NetworkTable table = NetworkTableInstance.getDefault().getTable("limelight");
    private double gain = 0.02;

    public double aimTurn() {
        double hasTarget = table.getEntry("tv").getDouble(0.0);
        if (hasTarget < 1.0) {
            return 0.0;
        }
        double offset = table.getEntry("tx").getDouble(0.0);
        if (Math.abs(offset) < 1.0) {
            return 0.0;
        }
        return MathUtil.clamp(gain * offset, -0.5, 0.5);
    }

    public boolean isAimed() {
        double hasTarget = table.getEntry("tv").getDouble(0.0);
        if (hasTarget < 1.0) {
            return false;
        }
        double offset = table.getEntry("tx").getDouble(0.0);
        return Math.abs(offset) < 1.0;
    }
}`,
      "lines": [
        {
          "note": "引入資料表格實例類別，用它取得視覺感測器的資料表格。"
        },
        {
          "note": "引入資料表格類別，之後用它讀取表格裡的數值。"
        },
        {
          "note": "引入數學工具類別，之後用它來限制轉向輸出範圍。"
        },
        {
          "note": "空行，讓引入區與類別本體分開，比較好讀。"
        },
        {
          "note": "宣告一個視覺瞄準的類別。"
        },
        {
          "note": "建立時就取得視覺感測器的資料表格，之後直接用這個表格讀數值。"
        },
        {
          "note": "宣告比例增益屬性，初始值為零點零二，代表每一度偏移換多少轉速。"
        },
        {
          "note": "空行，讓屬性區與方法分開。"
        },
        {
          "note": "宣告瞄準方法：不需傳參數，回傳這一圈該用的轉向速度。",
          "fn": "aimTurn"
        },
        {
          "note": "讀取是否看到目標的數值，看到是一，沒看到是零，預設值為零。"
        },
        {
          "note": "如果沒看到目標，進到這個分支，下一行直接回傳零。"
        },
        {
          "note": "回傳零，不要拿舊資料去亂轉。"
        },
        {
          "note": "這個判斷式的結尾大括號。"
        },
        {
          "note": "讀取目標的水平偏移角，當作這次瞄準的誤差，預設值為零。"
        },
        {
          "note": "偏移角絕對值小於一度，進到這個分支，視為已經對準。"
        },
        {
          "note": "直接回傳零，不再轉向。"
        },
        {
          "note": "這個判斷式的結尾大括號。"
        },
        {
          "note": "把偏移角乘上比例增益，限制在正負零點五之間再回傳，越偏轉越快。"
        },
        {
          "note": "方法的結尾大括號。"
        },
        {
          "note": "空行，讓方法與方法之間留白。"
        },
        {
          "note": "宣告判斷方法：回傳目前是否已經對準目標。",
          "fn": "isAimed"
        },
        {
          "note": "先讀是否看到目標，沒看到的話下一行直接回傳假。"
        },
        {
          "note": "如果沒看到目標，進到這個分支，下一行直接回傳假。"
        },
        {
          "note": "沒看到目標就回傳假，不要拿舊的偏移角判斷。"
        },
        {
          "note": "這個判斷式的結尾大括號。"
        },
        {
          "note": "有看到目標時再讀一次水平偏移角，確認目前的最新狀態。"
        },
        {
          "note": "偏移角絕對值小於一度就回傳真，代表可以射球了。"
        },
        {
          "note": "方法的結尾大括號。"
        },
        {
          "note": "類別的結尾大括號。"
        }
      ],
      "functions": [
        {
          "name": "aimTurn",
          "summary": "每一圈呼叫一次：沒看到目標或已經對準就回傳零，否則用偏移角乘上增益算出轉向速度並限制範圍。"
        },
        {
          "name": "isAimed",
          "summary": "先檢查是否看到目標，沒看到就回傳假；有看到時再檢查水平偏移角絕對值是否小於一度，對準時回傳真，自動模式用它決定要不要進入射球步驟。"
        }
      ]
    }
  },
  {
    "id": "ir-1",
    "stageId": "infinite-recharge",
    "number": 17,
    "title": "2020 射手與飛輪系統",
    "summary": "以 Infinite Recharge 為例，整合進球、飛輪加速與射球，挑戰內側目標。",
    "content": [
      "Infinite Recharge 的任務，是把動力電池（Power Cell，七吋黃色泡棉球）射進場地另一端高處的目標。目標分三層：底層、內側與外側，內側最難命中，分數也最高；手動模式底層一分、外側兩分、內側三分，自動模式分別是兩分、四分、六分。場上總共有 48 顆球，每隊開場最多預載 3 顆；場地大約是 8.2 公尺 × 16 公尺。",
      "射手的核心是一顆高速旋轉的飛輪。飛輪轉得越快，球離開射手時的速度越快，飛得越遠；轉速不夠，球還沒碰到目標就掉下來了。",
      "飛輪不是一通電就馬上達到目標轉速。從靜止加速到 3500 RPM 需要時間，而且馬達出力、電池電壓、摩擦力都會影響加速過程，所以程式必須主動把轉速拉上去並守住它。這裡以前饋補償為例，假設飛輪由 NEO 馬達直驅：NEO 空載轉速約 5676 RPM，換算約每伏特 473 轉；如果用減速比或別種馬達，前饋增益要照實際傳動重新算。",
      "守住轉速靠的是 PID 控制：每一圈量一次實際轉速，算出與目標的誤差，再調整輸出電壓。誤差大就多給一點電，誤差小就收一點，讓轉速穩定在目標附近。",
      "轉速到了目標值還不能馬上射球，要等它穩定下來。我們用一個就緒窗口來判斷：連續量測都落在目標正負 50 RPM 以內，才算真正就緒。",
      "為什麼要連續量測？因為感測器讀值會有雜訊，單次達標可能是剛好跳上去的數字。只看一次就射，很容易射出第一顆球後轉速立刻掉下來，後面的球全部失準。",
      "飛輪就緒之後，輸送帶才把球推進飛輪。順序絕對不能反過來：球太早送進去，飛輪會被球拖慢轉速，球速不夠、射不進，嚴重的話球還會卡在射手裡面。",
      "同一個道理也適用在連續射擊上。每射出一顆球，飛輪轉速都會掉一點，程式要等轉速回到就緒窗口再送下一顆球，而不是把五顆球一口氣全部推進去。",
      "電池電壓也會影響飛輪。比賽打到後半段，電壓下降、馬達出力變弱，飛輪加速變慢、穩住轉速變難，射球前要留更多等待時間，不要用練習時的節奏硬套比賽。",
      "常見的誤解是轉速越高越好。其實超過目標太多一樣會失準，球會飛過頭；而且轉速越高，馬達耗電越大、飛輪煞停越慢。瞄準目標轉速、穩穩守住，比一味拉高更重要。"
    ],
    "starterCode": `public class InfiniteRechargeShooter {
    private double targetRpm = 3500;
    private double currentRpm = 0;

    public boolean isReadyToShoot() {
        // 練習：判斷 currentRpm 是否落在 targetRpm 正負 50 以內
        return false;
    }

    public void shoot() {
        // 練習：如果 isReadyToShoot() 為真，就印出 "發射！得分"
    }
}`,
    "checks": [
      {
        "id": "c1",
        "label": "目標轉速設為 3500",
        "pattern": "targetRpm\\s*=\\s*3500",
        "hint": "把 targetRpm 設為 3500。"
      },
      {
        "id": "c2",
        "label": "判斷轉速在容許範圍內",
        "pattern": "(Math\\.abs\\s*\\(\\s*currentRpm\\s*-\\s*targetRpm\\s*\\)\\s*<=\\s*50|currentRpm\\s*>=\\s*targetRpm\\s*-\\s*50\\s*&&\\s*currentRpm\\s*<=\\s*targetRpm\\s*\\+\\s*50)",
        "hint": "用 Math.abs(currentRpm - targetRpm) <= 50，或用區間比較 currentRpm >= targetRpm - 50 && currentRpm <= targetRpm + 50 判斷是否就緒。"
      },
      {
        "id": "c3",
        "label": "射球前檢查是否就緒",
        "pattern": "isReadyToShoot\\s*\\(\\s*\\)",
        "hint": "在 shoot() 裡先呼叫 isReadyToShoot() 確認轉速足夠。"
      }
    ],
    "quiz": [
      {
        "question": "Infinite Recharge 的射擊目標中，哪一個分數最高？",
        "options": [
          "外側目標",
          "內側目標",
          "低處目標",
          "任意目標分數相同"
        ],
        "answerIndex": 1,
        "explanation": "內側目標最難命中，分數最高，手動模式一球可得 3 分，自動模式一球可得 6 分。"
      },
      {
        "question": "為什麼射球前要等飛輪轉速穩定？",
        "options": [
          "為了省電",
          "轉速不足會讓球掉落、命中率下降",
          "為了讓裁判看清楚",
          "規則要求"
        ],
        "answerIndex": 1,
        "explanation": "飛輪轉速不足時球速不夠，命中率會大幅下降，甚至掉球。"
      }
    ],
    "simulation": "shooter",
    "details": [
      {
        "kind": "concept",
        "title": "飛輪如何把轉速變成球速",
        "body": "飛輪是一個有重量的圓盤，高速旋轉時帶有很大的動能。球被推進飛輪與壓板之間時，飛輪表面的摩擦力把球加速推出去。飛輪轉速決定球的初速，初速決定球飛多遠；所以控制射程的方法，就是控制飛輪轉速。"
      },
      {
        "kind": "why",
        "title": "為什麼射球前要等轉速穩定",
        "body": "球離開射手的瞬間，速度幾乎完全由當下飛輪轉速決定。轉速還在爬升時射球，每顆球的初速都不一樣，落點自然忽高忽低。等轉速穩定在就緒窗口內再射，每顆球的初速才一致，命中率才會穩定。"
      },
      {
        "kind": "steps",
        "title": "從瞄準到射球的四個步驟",
        "items": [
          "設定目標轉速，啟動飛輪並用 PID 把轉速拉上去。",
          "持續量測實際轉速，等到連續落在目標正負 50 RPM 以內，標記為就緒。",
          "就緒後才啟動輸送帶，把一顆球推進飛輪。",
          "射出一顆球後暫停送球，等轉速回到就緒窗口，再送下一顆。"
        ]
      },
      {
        "kind": "table",
        "title": "三層目標的比較",
        "headers": [
          "項目",
          "內側目標",
          "外側目標",
          "底層目標"
        ],
        "rows": [
          [
            "手動模式分數",
            "3 分",
            "2 分",
            "1 分"
          ],
          [
            "自動模式分數",
            "6 分",
            "4 分",
            "2 分"
          ],
          [
            "開口大小",
            "較小，較難命中",
            "較大，較好命中",
            "最大，最容易命中"
          ],
          [
            "需要的轉速",
            "較高且要穩定",
            "較低，容許誤差較大",
            "最低，近距離即可"
          ],
          [
            "建議策略",
            "轉速穩定後再射",
            "可以先求命中再求準",
            "自動模式起手可先求穩拿分"
          ]
        ]
      },
      {
        "kind": "mistake",
        "title": "看到轉速達標一次就立刻射球",
        "body": "很多人寫程式時只判斷一次轉速有沒有到目標，到了就馬上送球。問題是飛輪轉速在加速過程中會上下跳動，單次達標常常只是雜訊或短暫衝過目標。正確做法是連續幾次量測都落在正負 50 RPM 以內才算就緒，寧可多等半秒，也不要浪費一顆球。"
      }
    ],
    "exercises": [
      {
        "id": "ex1",
        "title": "判斷飛輪是否就緒",
        "scenario": "射手子系統已經知道目標轉速與目前轉速，請寫出就緒判斷：目前轉速落在目標正負 50 以內才算就緒，否則不射。",
        "exampleCode": `public class ShooterReady {
    private double targetRpm = 3500;
    private double currentRpm = 3480;

    public boolean isReady() {
        return Math.abs(currentRpm - targetRpm) <= 50;
    }
}`,
        "exampleNote": "範例用目前轉速與目標轉速的差值絕對值來判斷是否落在就緒窗口內。",
        "starterCode": `public class ShooterReady {
    private double targetRpm = 3500;
    private double currentRpm = 3480;

    public boolean isReady() {
        // 練習：判斷目前轉速與目標轉速的差距是否在容許範圍內
        // 練習：差距在容許範圍內時回傳真，否則回傳假
        return false;
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "用差值絕對值判斷轉速差距",
            "pattern": "Math\\.abs\\s*\\(\\s*currentRpm\\s*-\\s*targetRpm\\s*\\)",
            "hint": "用 Math.abs(currentRpm - targetRpm) 算出轉速差距。"
          },
          {
            "id": "c2",
            "label": "差距小於等於 50 才算就緒",
            "pattern": "<=\\s*50",
            "hint": "差距要小於等於 50 才回傳真，寫成 Math.abs(...) <= 50。"
          }
        ],
        "solution": `public class ShooterReady {
    private double targetRpm = 3500;
    private double currentRpm = 3480;

    public boolean isReady() {
        return Math.abs(currentRpm - targetRpm) <= 50;
    }
}`
      },
      {
        "id": "ex2",
        "title": "就緒後才射球",
        "scenario": "寫出射球方法：只有在飛輪就緒時才真的射球並印出得分訊息，轉速不夠時什麼都不做，避免把球浪費掉。",
        "exampleCode": `public class ShooterFire {
    public void shoot() {
        if (isReadyToShoot()) {
            System.out.println("發射！得分");
        }
    }

    public boolean isReadyToShoot() {
        return true;
    }
}`,
        "exampleNote": "範例在射球前先檢查就緒狀態，只有就緒時才印出發射訊息。",
        "starterCode": `public class ShooterFire {
    public void shoot() {
        // 練習：先檢查飛輪是否就緒，就緒時才印出發射訊息
        // 練習：轉速不夠時不要印出任何發射訊息
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "射球前檢查是否就緒",
            "pattern": "isReadyToShoot\\s*\\(\\s*\\)",
            "hint": "在 shoot() 裡先呼叫 isReadyToShoot() 確認轉速足夠。"
          },
          {
            "id": "c2",
            "label": "就緒時印出發射訊息",
            "pattern": "System\\.out\\.println\\s*\\(\\s*\"發射",
            "hint": "就緒時用 System.out.println 印出發射訊息。"
          }
        ],
        "solution": `public class ShooterFire {
    public void shoot() {
        if (isReadyToShoot()) {
            System.out.println("發射！得分");
        }
    }

    public boolean isReadyToShoot() {
        return true;
    }
}`
      },
      {
        "id": "ex3",
        "title": "用控制器把飛輪轉速拉到目標",
        "scenario": "飛輪轉速由控制器調節：每一圈讀一次實際轉速，算出輸出，再把輸出限制在安全範圍內，避免電壓失控。",
        "exampleCode": `import edu.wpi.first.math.controller.PIDController;
import edu.wpi.first.math.controller.SimpleMotorFeedforward;
import edu.wpi.first.math.MathUtil;

public class FlywheelSpeed {
    private PIDController pid = new PIDController(0.0005, 0.0, 0.0);
    private SimpleMotorFeedforward feedforward = new SimpleMotorFeedforward(0.0, 1.0 / 473.0);

    public double update(double targetRpm, double measuredRpm) {
        double output = feedforward.calculate(targetRpm) + pid.calculate(measuredRpm, targetRpm);
        return MathUtil.clamp(output, 0, 12);
    }
}`,
        "exampleNote": "範例每一圈先用前饋算出維持目標轉速需要的電壓（NEO 直驅，前饋增益是 1 除以 473），再加上控制器算出的修正量，最後把輸出限制在 0 到 12 之間才回傳。",
        "starterCode": `import edu.wpi.first.math.controller.PIDController;
import edu.wpi.first.math.MathUtil;

public class FlywheelSpeed {
    private PIDController pid = new PIDController(0.0005, 0.0, 0.0);

    public double update(double targetRpm, double measuredRpm) {
        // 練習：用控制器根據實際轉速與目標轉速算出輸出
        // 練習：把輸出限制在安全範圍內再回傳
        return 0;
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "用控制器算出輸出",
            "pattern": "pid\\.calculate\\s*\\(\\s*measuredRpm\\s*,\\s*targetRpm\\s*\\)",
            "hint": "呼叫 pid.calculate(measuredRpm, targetRpm) 計算輸出。"
          },
          {
            "id": "c2",
            "label": "輸出有做範圍限制",
            "pattern": "MathUtil\\.clamp\\s*\\(",
            "hint": "用 MathUtil.clamp(output, 0, 12) 把輸出限制在 0 到 12 之間。"
          }
        ],
        "solution": `import edu.wpi.first.math.controller.PIDController;
import edu.wpi.first.math.controller.SimpleMotorFeedforward;
import edu.wpi.first.math.MathUtil;

public class FlywheelSpeed {
    private PIDController pid = new PIDController(0.0005, 0.0, 0.0);
    private SimpleMotorFeedforward feedforward = new SimpleMotorFeedforward(0.0, 1.0 / 473.0);

    public double update(double targetRpm, double measuredRpm) {
        double output = feedforward.calculate(targetRpm) + pid.calculate(measuredRpm, targetRpm);
        return MathUtil.clamp(output, 0, 12);
    }
}`
      }
    ],
    "annotatedExample": {
      "title": "飛輪射手：加速、等穩、射球",
      "code": `import edu.wpi.first.math.controller.PIDController;
import edu.wpi.first.math.controller.SimpleMotorFeedforward;
import edu.wpi.first.math.MathUtil;
public class Shooter {
    private PIDController flywheelPid = new PIDController(0.0005, 0.0, 0.0);
    private SimpleMotorFeedforward feedforward = new SimpleMotorFeedforward(0.0, 1.0 / 473.0);
    private double targetRpm = 3500;
    private double currentRpm = 0;
    private double flywheelVoltage = 0;
    private int steadyCount = 0;
    public boolean isReady() {
        if (Math.abs(currentRpm - targetRpm) <= 50) {
            steadyCount = steadyCount + 1;
        } else {
            steadyCount = 0;
        }
        return steadyCount >= 10;
    }
    public void setTargetRpm(double rpm) {
        targetRpm = rpm;
    }
    public void update(double measuredRpm) {
        currentRpm = measuredRpm;
        double output = feedforward.calculate(targetRpm) + flywheelPid.calculate(measuredRpm, targetRpm);
        flywheelVoltage = MathUtil.clamp(output, 0, 12);
    }
    public void shoot() {
        if (isReady()) {
            System.out.println("發射！得分");
        }
    }
    public double getFlywheelVoltage() {
        return flywheelVoltage;
    }
}`,
      "lines": [
        {
          "note": "引入控制器類別，用來調節飛輪轉速。"
        },
        {
          "note": "引入前饋控制器類別，用來直接算出維持目標轉速大概需要的電壓。"
        },
        {
          "note": "引入數學工具類別，用來限制輸出範圍。"
        },
        {
          "note": "宣告一個射手類別，負責管理飛輪與射球。"
        },
        {
          "note": "建立一個轉速控制器，設定三個調節參數的初始值。"
        },
        {
          "note": "建立一個前饋控制器：NEO 馬達直驅時每轉一圈約 473 轉／伏特，前饋增益就是 1 除以 473。"
        },
        {
          "note": "設定目標轉速為 3500，飛輪要加速到這個速度。"
        },
        {
          "note": "記錄飛輪目前的實際轉速，一開始是 0。"
        },
        {
          "note": "記錄目前輸出給飛輪的電壓，一開始是 0。"
        },
        {
          "note": "記錄轉速連續落在就緒窗口內的次數，一開始是 0。"
        },
        {
          "note": "定義一個方法，判斷飛輪是不是已經就緒可以射球。",
          "fn": "isReady"
        },
        {
          "note": "先檢查目前轉速與目標轉速的差距是不是在 50 以內。"
        },
        {
          "note": "在範圍內就把連續次數加一。"
        },
        {
          "note": "不在範圍內就進到另一邊，把連續次數歸零。"
        },
        {
          "note": "把連續次數歸零，重新開始算。"
        },
        {
          "note": "這個條件判斷結束。"
        },
        {
          "note": "連續十次都落在範圍內才回傳真，代表轉速真的穩住了。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "定義一個方法，讓外面可以改目標轉速。",
          "fn": "setTargetRpm"
        },
        {
          "note": "把傳進來的新目標轉速存起來。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "定義一個方法，每一圈更新一次飛輪狀態。",
          "fn": "update"
        },
        {
          "note": "把量到的實際轉速存起來，當作目前轉速。"
        },
        {
          "note": "前饋先算出維持目標轉速需要的電壓，再加上控制器算出的修正量，兩者合起來才是這一圈的輸出。"
        },
        {
          "note": "把輸出限制在 0 到 12 之間，當作飛輪電壓。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "定義一個射球方法。",
          "fn": "shoot"
        },
        {
          "note": "先檢查飛輪是不是已經就緒。"
        },
        {
          "note": "就緒時印出發射訊息，代表成功射出一顆球。"
        },
        {
          "note": "條件判斷結束。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "定義一個方法，讓外面可以查詢目前的飛輪電壓。",
          "fn": "getFlywheelVoltage"
        },
        {
          "note": "把目前的飛輪電壓回傳給呼叫端。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "類別結束。"
        }
      ],
      "functions": [
        {
          "name": "isReady",
          "summary": "判斷飛輪是否就緒：目前轉速與目標轉速的差距在 50 以內，連續十次都達標才回傳真，否則回傳假。射球前一定要先問它。"
        },
        {
          "name": "setTargetRpm",
          "summary": "改寫目標轉速。打內側目標與外側目標需要的轉速不同，比賽中可以隨時調整。"
        },
        {
          "name": "update",
          "summary": "每一圈執行一次：更新目前轉速、前饋算出維持目標轉速的電壓、控制器補上修正量，再把輸出限制在 0 到 12 伏特之間，避免電壓失控。"
        },
        {
          "name": "shoot",
          "summary": "射球的唯一入口。先檢查是否就緒，就緒才印出發射訊息；轉速不夠時什麼都不做，避免浪費球。"
        },
        {
          "name": "getFlywheelVoltage",
          "summary": "回傳目前輸出給飛輪的電壓，方便在儀表板上監看，或在除錯時確認控制器有沒有正常出力。"
        }
      ]
    }
  },
  {
    "id": "ir-3",
    "stageId": "infinite-recharge",
    "number": 18,
    "title": "進球機構與輸送帶協調",
    "summary": "用狀態機協調進球、輸送帶與飛輪：球數管理、卡球處理，以及為什麼飛輪就緒前不能送球。",
    "content": [
      "射手再強，也要有人把球送到它嘴邊。進球機構負責把地上的球撿起來，輸送帶負責把球一路送到飛輪，飛輪負責把球射出去；三個機構要像接力賽一樣配合，缺一不可。",
      "三個機構不能各做各的，一定要由一個協調者統一指揮。最清楚的做法是狀態機：系統在任何時刻只處於一個狀態，例如待命、取球、 holding 等球、送球，每個狀態規定哪些馬達可以轉、哪些一定要停。",
      "狀態機最大的好處，是讓不可能的組合直接消失。例如送球狀態只在飛輪就緒時才進得去，程式不用在每個地方重複檢查轉速，狀態本身就保證了順序正確。",
      "球數管理是輸送帶協調的核心。機器人最多只能帶 5 顆球，程式要靠感測器數進來的球：每有一顆球通過入口，球數加一；每射出一顆球，球數減一，數字永遠要和場上實際球數一致。",
      "數球要靠感測器，不能靠猜。最常見的做法是在輸送帶入口裝一個感測器，球經過時觸發一次就加一。只用時間估算球數很容易錯，球一卡住，時間到了球卻沒進來，數字就全亂了。",
      "球滿 5 顆時，進球機構一定要停下來。規則限制的是同時控制超過 5 顆球：帶著第 6 顆球被看到會被判犯規，而且第六顆球還可能卡在入口，連輸送帶都動不了。狀態機裡要有一個滿球狀態：停下進球、停下輸送帶，等射掉幾顆再恢復取球。",
      "飛輪就緒前不能送球，是這堂課最重要的規則。球一推進飛輪，飛輪轉速立刻被拖慢；轉速不夠時球速不夠，球可能直接掉在目標前面，浪費一顆球不說，還可能卡在射手裡。",
      "正確的送球節奏是：一顆一顆送。送一顆、等飛輪轉速回到就緒窗口、再送下一顆。輸送帶一次推太多球，飛輪會被連續拖慢，後面的球一顆比一顆沒力。",
      "卡球是比賽中最常見的意外。球在輸送帶裡歪掉、兩顆球擠在一起、球卡在轉彎處，都會讓輸送帶轉不動。程式要能偵測到卡球：輸送帶馬達在轉，但感測器長時間沒有球通過，就是卡住了。",
      "處理卡球的第一步永遠是停下來，再短暫反轉輸送帶把球退出來。反轉時間要短，大約半秒就好，反轉太久會把球直接退出機器人外面。退出來之後再正轉一次，確認球路暢通才繼續比賽。",
      "寫協調程式時，要把每個機構的動作寫成小方法，再由狀態機決定什麼時候呼叫哪一個。機構方法只管自己的馬達，狀態機只管順序與條件，兩層分開，程式才好除錯、好測試。"
    ],
    "details": [
      {
        "kind": "concept",
        "title": "狀態機：同一時間只有一個狀態",
        "body": "狀態機就是把系統的行為切成幾個狀態，並規定狀態之間可以怎麼切換。例如待命只能切到取球，取球可以切到等球或滿球，送球只能從等球切過去，而且只有飛輪就緒時才能切。寫程式時先畫出狀態與切換條件，再照著寫，邏輯就不會打結。"
      },
      {
        "kind": "why",
        "title": "為什麼飛輪就緒前不能送球",
        "body": "飛輪的動能來自轉速，球推進去的瞬間會吃掉一部分動能，轉速立刻下降。如果飛輪還沒加速到目標就送球，轉速會掉到更低，球速不夠、射不進目標，還可能因為球速太慢而卡在射手出口。等飛輪就緒再送球，飛輪有足夠的動能餘裕，被拖慢一點還是夠快，球才能穩定命中。"
      },
      {
        "kind": "steps",
        "title": "從取球到射球的完整流程",
        "items": [
          "進球機構啟動，把地上的球吸進輸送帶入口，感測器數到一顆球。",
          "輸送帶把球往上送，球數加一；球滿 5 顆就停下進球機構。",
          "飛輪開始加速，用控制器把轉速拉到目標並等它穩定在就緒窗口內。",
          "飛輪就緒後，輸送帶送一顆球進飛輪，球數減一，射出一顆球。",
          "等飛輪轉速回到就緒窗口，再送下一顆球，直到球打完或操作員停下。"
        ]
      },
      {
        "kind": "table",
        "title": "四個狀態的行為對照",
        "headers": [
          "狀態",
          "進球機構",
          "輸送帶",
          "飛輪"
        ],
        "rows": [
          [
            "待命",
            "停止",
            "停止",
            "停止"
          ],
          [
            "取球",
            "運轉",
            "運轉",
            "停止"
          ],
          [
            "等球",
            "停止",
            "停止",
            "加速到目標"
          ],
          [
            "送球",
            "停止",
            "短暫運轉送一顆",
            "維持目標轉速"
          ]
        ]
      },
      {
        "kind": "mistake",
        "title": "輸送帶一直轉，不停下來",
        "body": "有人把輸送帶寫成只要有球就一直轉，結果球在輸送帶末端一直頂著飛輪，飛輪轉速被拖慢，球還沒射就先卡住。輸送帶應該只在需要移動球的時候轉：取球時轉、送球時轉一小段，其他時間停下來等指令。會停的輸送帶，才是聽話的輸送帶。"
      }
    ],
    "starterCode": `public class BallSystem {
    private int ballCount = 0;
    private boolean flywheelReady = false;

    public void startIntake() {
        // 練習：把系統切換到取球狀態
    }

    public void onBallDetected() {
        // 練習：球數加一，滿五顆時切換到等球狀態
    }

    public void feedToShooter() {
        // 練習：飛輪就緒而且還有球時，才送一顆球並把球數減一
    }
}`,
    "checks": [
      {
        "id": "c1",
        "label": "取球時切換到取球狀態",
        "pattern": "state\\s*=\\s*BallSystemState\\.INTAKING",
        "hint": "在 startIntake 裡把狀態設為取球狀態。"
      },
      {
        "id": "c2",
        "label": "偵測到球時球數加一",
        "pattern": "ballCount\\s*=\\s*ballCount\\s*\\+\\s*1|ballCount\\+\\+",
        "hint": "在 onBallDetected 裡把球數加一。"
      },
      {
        "id": "c3",
        "label": "送球前檢查飛輪就緒且有球",
        "pattern": "flywheelReady\\s*&&\\s*ballCount\\s*>\\s*0",
        "hint": "送球前同時檢查飛輪就緒而且球數大於 0。"
      },
      {
        "id": "c4",
        "label": "送球後球數減一",
        "pattern": "ballCount\\s*=\\s*ballCount\\s*-\\s*1|ballCount--",
        "hint": "送出一顆球後把球數減一。"
      }
    ],
    "quiz": [
      {
        "question": "為什麼飛輪還沒就緒時不能送球？",
        "options": [
          "會浪費電池",
          "球速不夠可能掉球或卡住",
          "輸送帶會過熱",
          "規則禁止飛輪轉動"
        ],
        "answerIndex": 1,
        "explanation": "飛輪轉速不足時球速不夠，球可能射不進目標，甚至卡在射手裡。"
      },
      {
        "question": "球滿 5 顆時，進球機構應該怎麼做？",
        "options": [
          "繼續吸球",
          "停下來，等射掉幾顆再恢復",
          "加快速度",
          "把球全部射出去"
        ],
        "answerIndex": 1,
        "explanation": "帶球上限是 5 顆，滿了就要停下進球，避免多吸球卡住入口。"
      },
      {
        "question": "輸送帶疑似卡球時，第一步應該做什麼？",
        "options": [
          "加大馬達出力硬推",
          "停下來再短暫反轉退出",
          "直接關機重開",
          "忽略它繼續射球"
        ],
        "answerIndex": 1,
        "explanation": "先停下避免馬達空轉燒壞，再短暫反轉把卡住的球退出來。"
      }
    ],
    "simulation": null,
    "exercises": [
      {
        "id": "ex1",
        "title": "取球狀態切換",
        "scenario": "寫出開始取球的方法：只有在待命狀態時才能切換到取球狀態，避免在送球途中突然開始吸球。",
        "exampleCode": `public class IntakeStart {
    private BallSystemState state = BallSystemState.IDLE;

    public void startIntake() {
        if (state == BallSystemState.IDLE) {
            state = BallSystemState.INTAKING;
        }
    }
}`,
        "exampleNote": "範例先檢查目前是不是待命狀態，是的話才切換到取球狀態。",
        "starterCode": `public class IntakeStart {
    private BallSystemState state = BallSystemState.IDLE;

    public void startIntake() {
        // 練習：只有在待命狀態時才切換到取球狀態
        // 練習：切換後進球機構就可以開始吸球
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "檢查目前是待命狀態",
            "pattern": "state\\s*==\\s*BallSystemState\\.IDLE",
            "hint": "先判斷目前狀態是不是待命狀態。"
          },
          {
            "id": "c2",
            "label": "切換到取球狀態",
            "pattern": "state\\s*=\\s*BallSystemState\\.INTAKING",
            "hint": "條件成立時把狀態設為取球狀態。"
          }
        ],
        "solution": `public class IntakeStart {
    private BallSystemState state = BallSystemState.IDLE;

    public void startIntake() {
        if (state == BallSystemState.IDLE) {
            state = BallSystemState.INTAKING;
        }
    }
}`
      },
      {
        "id": "ex2",
        "title": "球數管理與滿球停止",
        "scenario": "感測器每偵測到一顆球就呼叫一次這個方法：球數加一，滿 5 顆時切換到等球狀態，提醒操作員該射球了。",
        "exampleCode": `public class BallCounter {
    private int ballCount = 0;
    private BallSystemState state = BallSystemState.INTAKING;

    public void onBallDetected() {
        ballCount = ballCount + 1;
        if (ballCount >= 5) {
            state = BallSystemState.HOLDING;
        }
    }
}`,
        "exampleNote": "範例先把球數加一，再檢查是不是已經滿 5 顆，滿了就切換到等球狀態。",
        "starterCode": `public class BallCounter {
    private int ballCount = 0;
    private BallSystemState state = BallSystemState.INTAKING;

    public void onBallDetected() {
        // 練習：球數加一
        // 練習：滿五顆時切換到等球狀態
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "球數加一",
            "pattern": "ballCount\\s*=\\s*ballCount\\s*\\+\\s*1|ballCount\\+\\+",
            "hint": "偵測到球時把球數加一。"
          },
          {
            "id": "c2",
            "label": "滿五顆時切換到等球狀態",
            "pattern": "ballCount\\s*>=\\s*5",
            "hint": "用球數大於等於 5 判斷是不是滿了。"
          },
          {
            "id": "c3",
            "label": "狀態切換到等球",
            "pattern": "state\\s*=\\s*BallSystemState\\.HOLDING",
            "hint": "滿球時把狀態設為等球狀態。"
          }
        ],
        "solution": `public class BallCounter {
    private int ballCount = 0;
    private BallSystemState state = BallSystemState.INTAKING;

    public void onBallDetected() {
        ballCount = ballCount + 1;
        if (ballCount >= 5) {
            state = BallSystemState.HOLDING;
        }
    }
}`
      },
      {
        "id": "ex3",
        "title": "卡球時反轉輸送帶",
        "scenario": "輸送帶疑似卡住時，寫出排除方法：先讓輸送帶反轉半秒把球退出來，再停下輸送帶，等操作員確認球路暢通。",
        "exampleCode": `import edu.wpi.first.wpilibj.Timer;

public class JamClear {
    private Conveyor conveyor = new Conveyor();

    public void clearJam() {
        conveyor.set(-0.5);
        Timer.delay(0.5);
        conveyor.stop();
    }
}`,
        "exampleNote": "範例先用負值讓輸送帶反轉半秒、把卡住的球退出來，再停下輸送帶等待下一步；立刻停下等於沒反轉，所以中間一定要等半秒。",
        "starterCode": `import edu.wpi.first.wpilibj.Timer;

public class JamClear {
    private Conveyor conveyor = new Conveyor();

    public void clearJam() {
        // 練習：讓輸送帶短暫反轉，把卡住的球退出來
        // 練習：等半秒，讓反轉真的發生
        // 練習：反轉後停下輸送帶
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "輸送帶反轉",
            "pattern": "conveyor\\.set\\s*\\(\\s*-",
            "hint": "用負的速度值讓輸送帶反轉。"
          },
          {
            "id": "c2",
            "label": "反轉後停下輸送帶",
            "pattern": "conveyor\\.stop\\s*\\(\\s*\\)",
            "hint": "反轉後呼叫停止方法讓輸送帶停下來。"
          },
          {
            "id": "c3",
            "label": "反轉半秒再停下",
            "pattern": "Timer\\.delay\\s*\\(\\s*0\\.5\\s*\\)",
            "hint": "反轉與停下之間要等半秒，用 Timer.delay(0.5)。"
          }
        ],
        "solution": `import edu.wpi.first.wpilibj.Timer;

public class JamClear {
    private Conveyor conveyor = new Conveyor();

    public void clearJam() {
        conveyor.set(-0.5);
        Timer.delay(0.5);
        conveyor.stop();
    }
}`
      }
    ],
    "annotatedExample": {
      "title": "球路狀態機：取球、數球、送球",
      "code": `public enum BallSystemState {
    IDLE,
    INTAKING,
    HOLDING,
    FEEDING
}
public class BallSystem {
    private BallSystemState state = BallSystemState.IDLE;
    private int ballCount = 0;
    private boolean flywheelReady = false;
    public void setFlywheelReady(boolean ready) {
        flywheelReady = ready;
    }
    public void startIntake() {
        if (state == BallSystemState.IDLE || (state == BallSystemState.HOLDING && ballCount < 5)) {
            state = BallSystemState.INTAKING;
        }
    }
    public void onBallDetected() {
        if (ballCount >= 5) {
            return;
        }
        ballCount = ballCount + 1;
        if (ballCount >= 5) {
            state = BallSystemState.HOLDING;
        }
    }
    public void feedToShooter() {
        if (flywheelReady && ballCount > 0) {
            state = BallSystemState.FEEDING;
        }
    }
    public void onBallShot() {
        if (state == BallSystemState.FEEDING && ballCount > 0) {
            ballCount = ballCount - 1;
        }
        if (ballCount > 0) {
            state = BallSystemState.HOLDING;
        } else {
            state = BallSystemState.IDLE;
        }
    }
    public void stopAll() {
        state = BallSystemState.IDLE;
    }
    public int getBallCount() {
        return ballCount;
    }
    public BallSystemState getState() {
        return state;
    }
}`,
      "lines": [
        {
          "note": "宣告一個列舉，列出球路系統所有可能的狀態。"
        },
        {
          "note": "待命狀態：所有機構都停著，等指令。"
        },
        {
          "note": "取球狀態：進球機構與輸送帶正在把球吸進來。"
        },
        {
          "note": "等球狀態：球已經備好，在等飛輪就緒。"
        },
        {
          "note": "送球狀態：輸送帶正在把一顆球推進飛輪。"
        },
        {
          "note": "列舉結束。"
        },
        {
          "note": "宣告一個球路系統類別，負責協調三個機構。"
        },
        {
          "note": "記錄目前的狀態，一開始是待命。"
        },
        {
          "note": "記錄目前帶著幾顆球，一開始是 0。"
        },
        {
          "note": "記錄飛輪是不是已經就緒，一開始還沒就緒。"
        },
        {
          "note": "定義一個方法，讓外面回報飛輪的就緒狀態。",
          "fn": "setFlywheelReady"
        },
        {
          "note": "把傳進來的就緒狀態存起來。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "定義一個開始取球的方法。",
          "fn": "startIntake"
        },
        {
          "note": "待命時可以開始取球；等球狀態、而且球還沒滿 5 顆時也可以繼續取球。"
        },
        {
          "note": "把狀態切換到取球。"
        },
        {
          "note": "條件判斷結束。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "定義一個方法，感測器偵測到一顆球時呼叫它。",
          "fn": "onBallDetected"
        },
        {
          "note": "球已經滿 5 顆時先進到這個分支，後面直接離開。"
        },
        {
          "note": "直接離開，不再數球，避免球數超過上限。"
        },
        {
          "note": "這個條件判斷結束。"
        },
        {
          "note": "把球數加一。"
        },
        {
          "note": "檢查球數是不是已經滿 5 顆。"
        },
        {
          "note": "滿了就切換到等球狀態，停下進球機構。"
        },
        {
          "note": "條件判斷結束。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "定義一個把球送進飛輪的方法。",
          "fn": "feedToShooter"
        },
        {
          "note": "同時檢查兩個條件：飛輪已經就緒，而且還有球可以送。"
        },
        {
          "note": "條件成立才把狀態切換到送球。"
        },
        {
          "note": "條件判斷結束。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "定義一個方法，球真正射出去之後呼叫它。",
          "fn": "onBallShot"
        },
        {
          "note": "只有在送球狀態、而且還有球時才扣球數。"
        },
        {
          "note": "球數減一，代表一顆球已經離開機器人。"
        },
        {
          "note": "這個條件判斷結束。"
        },
        {
          "note": "檢查射完之後還有沒有球剩下。"
        },
        {
          "note": "還有球就回到等球狀態，等飛輪就緒再送下一顆。"
        },
        {
          "note": "沒有球剩下時進到另一邊。"
        },
        {
          "note": "把狀態切回待命，全部停下來。"
        },
        {
          "note": "這個條件判斷結束。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "定義一個全部停下的方法。",
          "fn": "stopAll"
        },
        {
          "note": "把狀態切回待命，所有機構都停下來。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "定義一個方法，讓外面查詢目前有幾顆球。",
          "fn": "getBallCount"
        },
        {
          "note": "把目前的球數回傳給呼叫端。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "定義一個方法，讓外面查詢目前的狀態。",
          "fn": "getState"
        },
        {
          "note": "把目前的狀態回傳給呼叫端。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "類別結束。"
        }
      ],
      "functions": [
        {
          "name": "setFlywheelReady",
          "summary": "接收飛輪的就緒狀態並存起來。送球邏輯只看這個旗標，不直接去問飛輪，協調層與射手層因此分開。"
        },
        {
          "name": "startIntake",
          "summary": "開始取球的入口。待命時可以開始取球；等球狀態、而且球還沒滿 5 顆時也可以繼續取球，避免在送球途中突然開始吸球打亂流程。"
        },
        {
          "name": "onBallDetected",
          "summary": "感測器每偵測到一顆球就呼叫一次：球數加一，滿 5 顆時切換到等球狀態，讓進球機構停下來；球數已經滿 5 顆時直接離開，球數永遠不會超過上限。"
        },
        {
          "name": "feedToShooter",
          "summary": "送球的唯一入口。同時檢查飛輪就緒且球數大於 0，條件成立才切換到送球狀態；球數要等球真正射出去、由 onBallShot 扣，條件不成立就什麼都不做。"
        },
        {
          "name": "onBallShot",
          "summary": "球真正射出去之後呼叫：只有在送球狀態才把球數減一，還有球就回到等球狀態，沒球了就切回待命。"
        },
        {
          "name": "stopAll",
          "summary": "緊急停止：把狀態切回待命。所有機構的動作都由狀態決定，回到待命就等於全部停下。"
        },
        {
          "name": "getBallCount",
          "summary": "回傳目前的球數，方便顯示在儀表板上，讓操作員隨時知道還剩幾顆球可以射。"
        },
        {
          "name": "getState",
          "summary": "回傳目前的狀態，方便除錯時確認狀態機走到哪裡，或在儀表板上顯示目前的流程階段。"
        }
      ]
    }
  },
  {
    "id": "ir-2",
    "stageId": "infinite-recharge",
    "number": 19,
    "title": "自動模式與 Limelight 瞄準",
    "summary": "寫出完整自動模式：前進取球、Limelight 瞄準、射球得分，一氣呵成。",
    "content": [
      "自動模式只有 15 秒，卻是整場比賽最容易穩定拿分的一段時間。沒有人操作、沒有臨場慌亂，只要程式寫得對，機器人每一次都能照表操課。",
      "一場好的自動模式是先排好流程再寫程式：先取球、再移動到射擊位置、接著瞄準、最後射球。每一步都要有明確的完成條件，否則下一步不知道什麼時候開始。",
      "瞄準靠的是 Limelight 視覺感測器。它會回報兩個關鍵數字：有沒有看到目標，以及目標的水平偏移角。偏移角接近 0，代表目標就在機器人正前方。",
      "瞄準的控制邏輯和飛輪一樣是回授控制：把偏移角當作誤差，算出轉向輸出，驅動底盤慢慢轉向，直到誤差接近 0。誤差越大轉越快，誤差越小轉越慢。",
      "瞄準時最忌諱轉太快。增益調太大，機器人會在目標左右來回搖擺，永遠停不下來；增益太小，又會轉半天還沒對準，浪費寶貴的自動時間。",
      "所以瞄準要加一個容許範圍：偏移角小於 1 度就視為對準，直接進入射球，不要追求完美的 0 度。場上有一點誤差是正常的，射得出去比對得完美重要。",
      "也要處理看不到目標的情況。感測器回報沒看到目標時，程式不能亂轉，應該慢慢原地掃描尋找，或是直接跳過瞄準、先執行下一步，避免整段自動模式卡在原地。",
      "完整流程用循序指令群組串起來最清楚：取球、瞄準、射球依序執行，每一步完成才走下一步。如果某一步出問題，後面的步驟也不會跟著亂跑。",
      "每一步還要加上超時保護。例如瞄準最多給 3 秒，時間到了就算沒完全對準也要往下走，否則自動模式 15 秒結束時可能一顆球都還沒射出去。",
      "自動模式最難的不是寫程式，而是測試。沒有場地時可以用模擬先驗流程，到了場地再微調增益與等待時間；每改一個數字就測一次，記下哪一組數字在實場最穩。"
    ],
    "starterCode": `import edu.wpi.first.wpilibj2.command.SequentialCommandGroup;

public class FullAutoRoutine extends SequentialCommandGroup {
    public FullAutoRoutine(Drivetrain drive, Shooter shooter) {
        // 練習：第一步加入 DriveCommand，前進取球
        // 練習：第二步加入 AimCommand，用 Limelight 瞄準目標
        // 練習：第三步加入 ShootCommand，射球得分
    }
}`,
    "checks": [
      {
        "id": "c1",
        "label": "繼承 SequentialCommandGroup",
        "pattern": "extends\\s+SequentialCommandGroup",
        "hint": "FullAutoRoutine 要寫 extends SequentialCommandGroup。"
      },
      {
        "id": "c2",
        "label": "使用 addCommands",
        "pattern": "addCommands\\s*\\(",
        "hint": "在建構子裡呼叫 addCommands(...) 串起三個步驟。"
      },
      {
        "id": "c3",
        "label": "包含瞄準步驟",
        "pattern": "AimCommand",
        "hint": "加入一個名稱含有 Aim 的瞄準指令，例如 AimCommand。"
      },
      {
        "id": "c4",
        "label": "包含射球步驟",
        "pattern": "ShootCommand",
        "hint": "加入一個名稱含有 Shoot 的射球指令，例如 ShootCommand。"
      }
    ],
    "quiz": [
      {
        "question": "自動模式一開始最優先的任務通常是？",
        "options": [
          "原地不動等時間到",
          "取球並移動到射擊位置",
          "一直轉圈",
          "關閉所有感測器"
        ],
        "answerIndex": 1,
        "explanation": "自動模式時間有限，先取球、移動到好位置，才能爭取射擊機會。"
      },
      {
        "question": "用 Limelight 瞄準時，tx 接近多少代表已經對準？",
        "options": [
          "90 度",
          "0 度",
          "180 度",
          "-45 度"
        ],
        "answerIndex": 1,
        "explanation": "tx 是目標的水平偏移角，接近 0 代表目標就在正前方。"
      }
    ],
    "simulation": "autonomous",
    "details": [
      {
        "kind": "concept",
        "title": "偏移角與是否看到目標",
        "body": "Limelight 會回報目標的水平偏移角，單位是度，正值代表目標在右邊，負值代表在左邊，0 代表就在正前方。另外還會回報有沒有看到目標，沒看到時偏移角的數字沒有意義，程式要先確認有看到目標再開始瞄準。"
      },
      {
        "kind": "steps",
        "title": "自動模式的標準流程",
        "items": [
          "從起始位置前進，同時啟動進球機構取球。",
          "移動到射擊位置，停下來並讓飛輪開始加速。",
          "用視覺感測器瞄準，等偏移角小於 1 度。",
          "飛輪就緒後射球，射完檢查時間，決定要不要再取一輪球。"
        ]
      },
      {
        "kind": "table",
        "title": "瞄準增益調太大、太小、剛好的差別",
        "headers": [
          "情況",
          "場上表現",
          "該怎麼調"
        ],
        "rows": [
          [
            "增益太大",
            "左右搖擺，停不下來",
            "把增益調小，或加一點阻尼"
          ],
          [
            "增益太小",
            "轉向很慢，對不準就超時",
            "把增益調大一點"
          ],
          [
            "增益剛好",
            "平滑轉向，快速停在目標前",
            "記下這組數字，場地微調就好"
          ]
        ]
      },
      {
        "kind": "mistake",
        "title": "瞄準時讓底盤全速轉向",
        "body": "有人為了瞄準快，直接把轉向輸出設成固定最大值，結果機器人轉過頭、再轉回來、又轉過頭，來回震盪浪費時間。瞄準輸出一定要跟著誤差縮小而變小，誤差接近 0 時輸出也要接近 0，機器人才能平穩停在目標前面。"
      },
      {
        "kind": "tip",
        "title": "小提醒：自動模式要留備案",
        "body": "永遠準備一個最簡單的備用自動模式，例如只前進再射一顆球。萬一主流程的某個感測器在場上失靈，備案至少能拿到基本分數，不會整段自動模式掛零。"
      }
    ],
    "exercises": [
      {
        "id": "ex1",
        "title": "讀取偏移角並算出轉向",
        "scenario": "瞄準指令每一圈要讀取目標的水平偏移角，算出轉向輸出，驅動底盤轉向。沒看到目標時不要亂轉。",
        "exampleCode": `import edu.wpi.first.networktables.NetworkTableInstance;

public class AimTurn {
    public double getOffset() {
        return NetworkTableInstance.getDefault().getTable("limelight").getEntry("tx").getDouble(0.0);
    }

    public void aim(Drivetrain drive, double turn) {
        drive.arcadeDrive(0, turn);
    }
}`,
        "exampleNote": "範例把轉向輸出交給底盤，前進速度設為 0，只做原地轉向瞄準。",
        "starterCode": `public class AimTurn {
    public double getOffset() {
        // 練習：回傳目標的水平偏移角
        return 0;
    }

    public void aim(Drivetrain drive, double turn) {
        // 練習：讓底盤原地轉向，不要前進
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "讀取水平偏移角數值",
            "pattern": "\"tx\"",
            "hint": "從視覺感測器的資料表讀取代表水平偏移角的那一項。"
          },
          {
            "id": "c2",
            "label": "底盤原地轉向",
            "pattern": "arcadeDrive\\s*\\(\\s*0\\s*,",
            "hint": "呼叫 arcadeDrive，第一個參數給 0 只轉向不前進。"
          }
        ],
        "solution": `import edu.wpi.first.networktables.NetworkTableInstance;

public class AimTurn {
    public double getOffset() {
        return NetworkTableInstance.getDefault().getTable("limelight").getEntry("tx").getDouble(0.0);
    }

    public void aim(Drivetrain drive, double turn) {
        drive.arcadeDrive(0, turn);
    }
}`
      },
      {
        "id": "ex2",
        "title": "寫出瞄準完成的條件",
        "scenario": "瞄準指令不能一直轉下去，要有明確的結束條件：有看到目標，而且偏移角已經小到可以接受，才算對準完成。",
        "exampleCode": `public class AimDone {
    public boolean hasTarget() {
        return true;
    }

    public double getOffset() {
        return 0.5;
    }

    public boolean isFinished() {
        return hasTarget() && Math.abs(getOffset()) < 1.0;
    }
}`,
        "exampleNote": "範例同時檢查兩個條件：有看到目標，而且偏移角的絕對值小於 1 度。",
        "starterCode": `public class AimDone {
    public boolean isFinished() {
        // 練習：同時檢查有看到目標而且偏移角已經夠小
        // 練習：兩個條件都成立時才回傳真
        return false;
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "檢查有看到目標",
            "pattern": "hasTarget\\s*\\(\\s*\\)",
            "hint": "完成條件要先確認有看到目標。"
          },
          {
            "id": "c2",
            "label": "偏移角小於 1 度",
            "pattern": "Math\\.abs\\s*\\(\\s*getOffset\\s*\\(\\s*\\)\\s*\\)\\s*<\\s*1\\.0",
            "hint": "用偏移角的絕對值小於 1.0 當作對準完成的條件。"
          }
        ],
        "solution": `public class AimDone {
    public boolean hasTarget() {
        return true;
    }

    public double getOffset() {
        return 0.5;
    }

    public boolean isFinished() {
        return hasTarget() && Math.abs(getOffset()) < 1.0;
    }
}`
      },
      {
        "id": "ex3",
        "title": "用循序群組串起自動流程",
        "scenario": "把取球、瞄準、射球三個步驟串成一段自動模式，依序執行。每一步都要在群組裡出現，順序不能亂。",
        "exampleCode": `import edu.wpi.first.wpilibj2.command.SequentialCommandGroup;

public class AutoSteps extends SequentialCommandGroup {
    public AutoSteps(Drivetrain drive, Shooter shooter) {
        addCommands(new DriveCommand(drive), new AimCommand(drive), new ShootCommand(shooter));
    }
}`,
        "exampleNote": "範例用循序群組把三個指令依序排好：先開去取球，再瞄準，最後射球。",
        "starterCode": `import edu.wpi.first.wpilibj2.command.SequentialCommandGroup;

public class AutoSteps extends SequentialCommandGroup {
    public AutoSteps(Drivetrain drive, Shooter shooter) {
        // 練習：第一步先加入取球的指令
        // 練習：接著加入瞄準的指令，最後加入射球的指令
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "使用循序群組加入指令",
            "pattern": "addCommands\\s*\\(",
            "hint": "在建構子裡呼叫 addCommands(...) 把步驟串起來。"
          },
          {
            "id": "c2",
            "label": "包含瞄準步驟",
            "pattern": "AimCommand",
            "hint": "加入一個瞄準指令，例如 AimCommand。"
          },
          {
            "id": "c3",
            "label": "包含射球步驟",
            "pattern": "ShootCommand",
            "hint": "加入一個射球指令，例如 ShootCommand。"
          }
        ],
        "solution": `import edu.wpi.first.wpilibj2.command.SequentialCommandGroup;

public class AutoSteps extends SequentialCommandGroup {
    public AutoSteps(Drivetrain drive, Shooter shooter) {
        addCommands(new DriveCommand(drive), new AimCommand(drive), new ShootCommand(shooter));
    }
}`
      }
    ],
    "annotatedExample": {
      "title": "瞄準指令：看見目標、轉向、對準停下",
      "code": `import edu.wpi.first.math.controller.PIDController;
import edu.wpi.first.networktables.NetworkTableInstance;
import edu.wpi.first.wpilibj.Timer;
import edu.wpi.first.wpilibj2.command.Command;
public class AimCommand extends Command {
    private PIDController aimPid = new PIDController(0.05, 0.0, 0.0);
    private Timer timer = new Timer();
    private Drivetrain drivetrain;
    public AimCommand(Drivetrain drivetrain) {
        this.drivetrain = drivetrain;
        addRequirements(drivetrain);
    }
    @Override
    public void initialize() {
        timer.restart();
    }
    public double getTargetOffset() {
        return NetworkTableInstance.getDefault().getTable("limelight").getEntry("tx").getDouble(0.0);
    }
    public boolean hasTarget() {
        return NetworkTableInstance.getDefault().getTable("limelight").getEntry("tv").getDouble(0.0) == 1.0;
    }
    @Override
    public void execute() {
        if (hasTarget()) {
            double turn = aimPid.calculate(getTargetOffset(), 0.0);
            drivetrain.arcadeDrive(0, turn);
        }
    }
    @Override
    public boolean isFinished() {
        return timer.hasElapsed(3.0) || (hasTarget() && Math.abs(getTargetOffset()) < 1.0);
    }
    @Override
    public void end(boolean interrupted) {
        drivetrain.arcadeDrive(0, 0);
    }
}`,
      "lines": [
        {
          "note": "引入控制器類別，用來根據偏移角算出轉向輸出。"
        },
        {
          "note": "引入網路資料表類別，用來讀取視覺感測器的數值。"
        },
        {
          "note": "引入計時器類別，用來幫瞄準加上超時保護。"
        },
        {
          "note": "引入指令類別，這個瞄準動作要寫成一個指令。"
        },
        {
          "note": "宣告一個瞄準指令類別，繼承指令基底。"
        },
        {
          "note": "建立一個瞄準用的控制器，設定轉向增益的初始值。"
        },
        {
          "note": "建立一個計時器，記錄瞄準從開始到現在花了多久。"
        },
        {
          "note": "宣告一個底盤物件的存放位置，之後由建構子傳進來。"
        },
        {
          "note": "定義建構子，接收一個底盤物件。",
          "fn": "AimCommand"
        },
        {
          "note": "把傳進來的底盤存起來，之後瞄準時要驅動它。"
        },
        {
          "note": "宣告這個指令獨佔底盤，避免其他指令同時搶著開。"
        },
        {
          "note": "建構子結束。"
        },
        {
          "note": "標示下面這個方法是覆寫指令基底的初始化方法。"
        },
        {
          "note": "定義指令開始時執行一次的方法。",
          "fn": "initialize"
        },
        {
          "note": "重新啟動計時器，從零開始計算瞄準花費的時間。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "定義一個方法，讀取目標的水平偏移角。",
          "fn": "getTargetOffset"
        },
        {
          "note": "從視覺感測器的資料表讀出偏移角，沒讀到就當作 0。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "定義一個方法，判斷現在有沒有看到目標。",
          "fn": "hasTarget"
        },
        {
          "note": "讀出是否看到目標的旗標，數值是 1 代表有看到。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "標示下面這個方法是覆寫指令基底的執行方法。"
        },
        {
          "note": "定義每一圈都會執行的方法。",
          "fn": "execute"
        },
        {
          "note": "先確認現在有看到目標，沒看到就不亂轉。"
        },
        {
          "note": "用控制器算出轉向輸出，目標是把偏移角變成 0。"
        },
        {
          "note": "驅動底盤原地轉向，前進速度給 0。"
        },
        {
          "note": "條件判斷結束。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "標示下面這個方法是覆寫指令基底的完成判斷。"
        },
        {
          "note": "定義一個方法，判斷瞄準是不是完成了。",
          "fn": "isFinished"
        },
        {
          "note": "三秒超時或同時滿足兩個條件都算完成：有看到目標，而且偏移角小於 1 度；超時也要往下走，否則自動模式會卡在這一步。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "標示下面這個方法是覆寫指令基底的結束方法。"
        },
        {
          "note": "定義指令結束時執行的方法，接收是否被中斷的旗標。",
          "fn": "end"
        },
        {
          "note": "把底盤停下來，前進與轉向都給 0。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "類別結束。"
        }
      ],
      "functions": [
        {
          "name": "AimCommand",
          "summary": "建構子：接收底盤物件並存起來，同時宣告獨佔底盤，讓排程器在瞄準期間不會把底盤交給別的指令。"
        },
        {
          "name": "initialize",
          "summary": "指令開始時執行一次：重新啟動計時器，讓超時保護從零開始計算。"
        },
        {
          "name": "getTargetOffset",
          "summary": "從視覺感測器的資料表讀出目標水平偏移角。偏移角是瞄準控制的誤差來源，正值代表目標在右邊。"
        },
        {
          "name": "hasTarget",
          "summary": "判斷現在有沒有看到目標。沒看到目標時偏移角沒有意義，瞄準邏輯要先問它再動作。"
        },
        {
          "name": "execute",
          "summary": "每一圈執行一次：有看到目標時，用控制器把偏移角換算成轉向輸出，驅動底盤原地轉向，慢慢把偏移角收到 0。"
        },
        {
          "name": "isFinished",
          "summary": "判斷瞄準是否完成：三秒超時，或同時有看到目標而且偏移角絕對值小於 1 度。條件成立時排程器會結束這個指令，流程往下一步走。"
        },
        {
          "name": "end",
          "summary": "指令結束時執行：把底盤停下來。無論是正常完成還是被中斷，都要確保底盤不會繼續轉。"
        }
      ]
    }
  },
  {
    "id": "ir-4",
    "stageId": "infinite-recharge",
    "number": 20,
    "title": "比賽日：自動與手動銜接",
    "summary": "全課程收尾：自動模式結束如何交接給手動操作、比賽流程時間軸、場上常見問題排查清單與賽前檢查表。",
    "content": [
      "自動模式結束的那一刻，比賽並沒有停下來，只是控制權從程式交到操作員手上。這 15 秒與接下來 2 分 15 秒的手動時間是同一場比賽，交接做得好，手動一開始就能繼續得分；交接做不好，操作員要花十幾秒才搞清楚機器人現在是什麼狀態。",
      "交接的第一個任務，是把狀態同步給操作員。自動模式結束時機器人可能還在瞄準、飛輪可能還在轉、輸送帶可能還有一顆球卡在半路，這些狀態都要在手動開始前整理好，不能留一個爛攤子給操作員。",
      "最簡單可靠的交接做法，是在手動開始時把所有機構回到已知的安全狀態：底盤停下、輸送帶停下、飛輪維持在目標轉速或先停下等指令。操作員從一個乾淨的狀態開始，比從一個不明狀態開始安全得多。",
      "飛輪要不要在交接時維持轉速，要看隊伍的策略。維持轉速可以讓手動一開始馬上射球，但會持續耗電；先停下再重新加速比較省電，但要等幾秒才能射。兩種做法都可以，重點是全隊要講好，不能每次都不一樣。",
      "比賽流程的時間軸要全隊背起來：開場前檢查、自動模式 15 秒、手動模式 2 分 15 秒、最後 30 秒的爬升或防守階段。每個階段開始前，操作員與程式都要知道自己該做什麼，而不是到了當下才想。最後 30 秒的結束階段分數要記清楚：掛在發電機開關上是 25 分，停在指定區域是 5 分，開關保持水平再加 15 分；結束階段總分達到 65 分，聯盟就能拿到 1 個排名積分。",
      "自動模式的最後幾秒，程式應該主動收尾：停止取球、把底盤開到一個手動好接手的位置、讓飛輪維持轉速。不要讓自動模式在場地正中央、面對牆壁的狀態下結束，操作員接手的第一件事就是先轉向，浪費時間。",
      "場上出問題時，排查要照順序來，不要憑感覺亂調。先看電源與接線，再看感測器讀值，最後才懷疑程式邏輯。經驗上很多場上問題是接線鬆脫或電池沒充飽，不是程式寫錯，所以永遠先從最基本的地方開始查。",
      "排查清單要寫在紙上、貼在操作台旁邊，不要只記在腦子裡。緊張的時候人會忘記最基本的步驟，有清單照著勾，才能在 30 秒內判斷問題出在哪裡、該不該叫暫停、能不能繼續打。",
      "賽前檢查表是比賽日的第一道防線。每一場上場前都要照表檢查：電池電壓、接線、保險絲、感測器讀值、飛輪空轉、通訊連線，全部打勾才能上場。跳過檢查上場，省下 2 分鐘，代價可能是整場比賽掛零。",
      "學完這五個階段，你已經走完一台比賽機器人的完整程式：從 Java 語法、馬達控制、指令架構、感測器與 PID，一路做到自動模式、瞄準、球路協調與比賽交接。接下來可以往三個方向進修：更精準的軌跡控制、更聰明的自動策略、以及把程式寫得讓學弟妹也看得懂。",
      "最後一個建議：把每一場比賽的數據與問題記下來。哪一場自動模式失靈、哪一場飛輪轉速掉下來、哪一場卡球，記下來、修掉、再測一次。比賽機器人的程式不是寫完就沒事，是靠一場一場修出來的。"
    ],
    "details": [
      {
        "kind": "concept",
        "title": "交接：控制權換手，狀態不能斷",
        "body": "自動模式與手動模式由不同的程式入口控制，但機器人是同一台，狀態是連續的。交接的意思是：自動模式結束時留下的狀態，手動模式要能正確接手。做法是在手動開始時讀取自動模式留下的資訊，例如最後停在哪一步、還剩幾顆球、飛輪轉速多少，再把機構整理到操作員預期的狀態。"
      },
      {
        "kind": "steps",
        "title": "比賽流程時間軸",
        "items": [
          "上場前：照賽前檢查表逐項檢查，全部打勾才能上場。",
          "自動模式 15 秒：程式照流程取球、瞄準、射球，最後幾秒主動收尾到好接手的位置。",
          "手動模式開始：程式把機構回到安全狀態，操作員接手繼續取球與射球。",
          "最後 30 秒：依策略決定要繼續得分、防守，或移動到指定位置準備爬升（掛上得 25 分、停在指定區域得 5 分、開關水平再加 15 分，結束階段滿 65 分拿 1 個排名積分）。",
          "比賽結束：停下所有機構，記錄數據與問題，回到維修區檢查。"
        ]
      },
      {
        "kind": "table",
        "title": "場上常見問題排查清單",
        "headers": [
          "症狀",
          "先檢查什麼",
          "可能原因"
        ],
        "rows": [
          [
            "機器人完全沒反應",
            "電池接線與電源開關",
            "電池沒接好或沒電"
          ],
          [
            "飛輪轉速上不去",
            "電池電壓與馬達接線",
            "電壓不足或接線鬆脫"
          ],
          [
            "瞄準一直左右搖擺",
            "瞄準增益設定",
            "增益太大造成震盪"
          ],
          [
            "球卡在輸送帶",
            "輸送帶與球路",
            "球歪掉或兩顆球擠在一起"
          ],
          [
            "感測器讀值是 0",
            "感測器接線與初始化",
            "接線鬆脫或沒有歸零"
          ]
        ]
      },
      {
        "kind": "mistake",
        "title": "以為自動結束後手動會自動接手",
        "body": "很多人以為自動模式一結束，程式就會自動把一切整理好，操作員只要開始打就好。實際上如果沒有寫交接邏輯，手動開始時底盤可能還在轉、輸送帶可能還在送球、飛輪可能還在全速運轉，操作員一推搖桿，機器人就往意想不到的方向衝。手動開始的方法裡一定要寫清楚：哪些機構停下、哪些維持、操作員從什麼狀態開始。"
      },
      {
        "kind": "tip",
        "title": "小提醒：賽前檢查表要印出來",
        "body": "檢查表放在腦子裡等於沒有檢查表。把它印出來、貼在操作台旁邊，每一場上場前由一個人念、一個人檢查、一個人打勾。三個人互相確認，比一個人憑記憶檢查可靠得多。"
      }
    ],
    "starterCode": `public class MatchManager {
    private boolean autoFinished = false;
    private double autoEndTime = 0;

    public void onAutoEnd(double timeSeconds) {
        // 練習：記錄自動模式已經結束，以及結束的時間
    }

    public void teleopInit() {
        // 練習：手動開始時先確認自動模式已經結束，再把機構回到安全狀態
    }

    public void printChecklist() {
        // 練習：依序印出賽前檢查項目
    }
}`,
    "checks": [
      {
        "id": "c1",
        "label": "記錄自動模式已結束",
        "pattern": "autoFinished\\s*=\\s*true",
        "hint": "在 onAutoEnd 裡把自動結束的旗標設為真。"
      },
      {
        "id": "c2",
        "label": "記錄自動結束時間",
        "pattern": "autoEndTime\\s*=\\s*timeSeconds",
        "hint": "把傳進來的結束時間存到自動結束時間的欄位。"
      },
      {
        "id": "c3",
        "label": "手動開始時檢查自動已結束",
        "pattern": "isReadyForTeleop\\s*\\(\\s*\\)",
        "hint": "在 teleopInit 裡呼叫檢查方法，確認自動模式已經結束再整理機構狀態。"
      },
      {
        "id": "c4",
        "label": "印出檢查項目",
        "pattern": "System\\.out\\.println\\s*\\(",
        "hint": "用 System.out.println 印出賽前檢查項目。"
      }
    ],
    "quiz": [
      {
        "question": "自動模式結束、交接給手動操作時，最重要的事是什麼？",
        "options": [
          "立刻把飛輪轉速拉到最高",
          "把機構回到已知的安全狀態再交給操作員",
          "關閉所有感測器",
          "重新啟動機器人程式"
        ],
        "answerIndex": 1,
        "explanation": "交接時要把機構整理到操作員預期的狀態，操作員才能馬上接手繼續得分。"
      },
      {
        "question": "場上機器人突然沒反應，第一步應該檢查什麼？",
        "options": [
          "重寫自動模式程式",
          "電池接線與電源",
          "瞄準增益",
          "輸送帶速度"
        ],
        "answerIndex": 1,
        "explanation": "場上問題很多是電源與接線造成的，排查永遠先從最基本的地方開始。"
      },
      {
        "question": "賽前檢查表最重要的作用是什麼？",
        "options": [
          "讓裁判覺得專業",
          "確保上場前每個關鍵項目都被確認過",
          "拖延上場時間",
          "取代程式測試"
        ],
        "answerIndex": 1,
        "explanation": "檢查表把容易漏掉的項目變成逐項確認，避免帶著隱患上場。"
      }
    ],
    "simulation": null,
    "exercises": [
      {
        "id": "ex1",
        "title": "寫出手動開始的交接邏輯",
        "scenario": "手動模式開始時，程式要先確認自動模式已經結束，再把底盤停下來，讓操作員從一個乾淨的狀態接手。",
        "exampleCode": `public class TeleopHandoff {
    private boolean autoFinished = true;
    private Drivetrain drivetrain = new Drivetrain();

    public void teleopInit() {
        if (autoFinished) {
            drivetrain.arcadeDrive(0, 0);
        }
    }
}`,
        "exampleNote": "範例先確認自動模式已經結束，再把底盤速度歸零，交出乾淨的狀態。",
        "starterCode": `public class TeleopHandoff {
    private boolean autoFinished = true;
    private Drivetrain drivetrain = new Drivetrain();

    public void teleopInit() {
        // 練習：確認自動模式已經結束
        // 練習：把底盤停下來再交給操作員
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "檢查自動模式已結束",
            "pattern": "if\\s*\\(\\s*autoFinished\\s*\\)",
            "hint": "先用 if 判斷自動模式是不是已經結束。"
          },
          {
            "id": "c2",
            "label": "底盤停下來",
            "pattern": "arcadeDrive\\s*\\(\\s*0\\s*,\\s*0\\s*\\)",
            "hint": "把底盤的前進與轉向都設為 0 停下來。"
          }
        ],
        "solution": `public class TeleopHandoff {
    private boolean autoFinished = true;
    private Drivetrain drivetrain = new Drivetrain();

    public void teleopInit() {
        if (autoFinished) {
            drivetrain.arcadeDrive(0, 0);
        }
    }
}`
      },
      {
        "id": "ex2",
        "title": "賽前檢查：電池電壓",
        "scenario": "寫出賽前檢查的一部分：讀取電池電壓，電壓高於 12.5 才算通過，低於 12.5 要印出警告，提醒換電池再上場。",
        "exampleCode": `public class BatteryCheck {
    public boolean checkBattery(double voltage) {
        if (voltage > 12.5) {
            return true;
        }
        System.out.println("電壓不足，請更換電池");
        return false;
    }
}`,
        "exampleNote": "範例用電壓是否高於 12.5 判斷電池能不能上場，不通過時印出警告並回傳假。",
        "starterCode": `public class BatteryCheck {
    public boolean checkBattery(double voltage) {
        // 練習：判斷電壓是否高於十二點五
        // 練習：電壓不足時印出警告訊息
        return false;
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "判斷電壓高於 12.5",
            "pattern": "voltage\\s*>\\s*12\\.5",
            "hint": "用 voltage > 12.5 判斷電池電壓夠不夠上場。（充飽的電池靜置時約 12.6 伏特以上，用 12 當門檻太低，會把快沒電的電池也放行。）"
          },
          {
            "id": "c2",
            "label": "電壓不足時印出警告",
            "pattern": "System\\.out\\.println\\s*\\(",
            "hint": "電壓不足時用 System.out.println 印出警告訊息。"
          }
        ],
        "solution": `public class BatteryCheck {
    public boolean checkBattery(double voltage) {
        if (voltage > 12.5) {
            return true;
        }
        System.out.println("電壓不足，請更換電池");
        return false;
    }
}`
      },
      {
        "id": "ex3",
        "title": "感測器無讀值時停下並提示",
        "scenario": "比賽中感測器突然沒有讀值，程式不能繼續用舊數字亂開：寫出保護邏輯，感測器無讀值時停下機構並印出提示。",
        "exampleCode": `public class SensorGuard {
    private Drivetrain drivetrain = new Drivetrain();

    public void driveSafely(boolean sensorOk) {
        if (sensorOk) {
            drivetrain.arcadeDrive(0.5, 0);
        } else {
            drivetrain.arcadeDrive(0, 0);
            System.out.println("感測器無讀值，已停下");
        }
    }
}`,
        "exampleNote": "範例先檢查感測器是不是正常，正常才開，異常就停下並印出提示。",
        "starterCode": `public class SensorGuard {
    private Drivetrain drivetrain = new Drivetrain();

    public void driveSafely(boolean sensorOk) {
        // 練習：感測器正常時才開動底盤
        // 練習：感測器異常時停下底盤並印出提示
    }
}`,
        "checks": [
          {
            "id": "c1",
            "label": "感測器正常時開動",
            "pattern": "arcadeDrive\\s*\\(\\s*0\\.5",
            "hint": "感測器正常時用 arcadeDrive 讓底盤前進。"
          },
          {
            "id": "c2",
            "label": "感測器異常時停下",
            "pattern": "arcadeDrive\\s*\\(\\s*0\\s*,\\s*0\\s*\\)",
            "hint": "感測器異常時把前進與轉向都設為 0 停下底盤。"
          },
          {
            "id": "c3",
            "label": "異常時印出提示",
            "pattern": "System\\.out\\.println\\s*\\(",
            "hint": "感測器異常時用 System.out.println 印出提示訊息。"
          }
        ],
        "solution": `public class SensorGuard {
    private Drivetrain drivetrain = new Drivetrain();

    public void driveSafely(boolean sensorOk) {
        if (sensorOk) {
            drivetrain.arcadeDrive(0.5, 0);
        } else {
            drivetrain.arcadeDrive(0, 0);
            System.out.println("感測器無讀值，已停下");
        }
    }
}`
      }
    ],
    "annotatedExample": {
      "title": "比賽管理員：記錄自動結束、交接、檢查表",
      "code": `public class MatchManager {
    private boolean autoFinished = false;
    private double autoEndTime = 0;
    private String lastAutoStep = "尚未開始";
    public void onAutoEnd(double timeSeconds) {
        autoFinished = true;
        autoEndTime = timeSeconds;
    }
    public void recordAutoStep(String step) {
        lastAutoStep = step;
    }
    public boolean isReadyForTeleop() {
        return autoFinished;
    }
    public void teleopInit() {
        if (isReadyForTeleop()) {
            System.out.println("手動模式開始，上一步：");
            System.out.println(lastAutoStep);
        }
    }
    public void printChecklist() {
        System.out.println("檢查電池電壓");
        System.out.println("檢查接線與保險絲");
        System.out.println("檢查感測器讀值");
    }
    public double getAutoEndTime() {
        return autoEndTime;
    }
}`,
      "lines": [
        {
          "note": "宣告一個比賽管理員類別，負責記錄比賽流程與交接狀態。"
        },
        {
          "note": "記錄自動模式是不是已經結束，一開始還沒結束。"
        },
        {
          "note": "記錄自動模式結束的時間，一開始是 0。"
        },
        {
          "note": "記錄自動模式最後停在哪一步，一開始還沒開始。"
        },
        {
          "note": "定義一個方法，自動模式結束時呼叫它，傳入結束時間。",
          "fn": "onAutoEnd"
        },
        {
          "note": "把自動結束的旗標設為真。"
        },
        {
          "note": "把傳進來的結束時間存起來。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "定義一個方法，記錄自動模式目前做到哪一步。",
          "fn": "recordAutoStep"
        },
        {
          "note": "把傳進來的步驟名稱存起來。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "定義一個方法，判斷是不是已經可以交接給手動模式。",
          "fn": "isReadyForTeleop"
        },
        {
          "note": "回傳自動模式是不是已經結束。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "定義手動模式開始時執行的方法。",
          "fn": "teleopInit"
        },
        {
          "note": "先確認自動模式已經結束，可以交接。"
        },
        {
          "note": "印出手動模式開始的訊息，提醒操作員注意。"
        },
        {
          "note": "印出自動模式最後停下的步驟，讓操作員知道接手的位置。"
        },
        {
          "note": "條件判斷結束。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "定義一個印出賽前檢查表的方法。",
          "fn": "printChecklist"
        },
        {
          "note": "印出第一項檢查：電池電壓。"
        },
        {
          "note": "印出第二項檢查：接線與保險絲。"
        },
        {
          "note": "印出第三項檢查：感測器讀值。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "定義一個方法，讓外面查詢自動模式結束的時間。",
          "fn": "getAutoEndTime"
        },
        {
          "note": "把自動結束時間回傳給呼叫端。"
        },
        {
          "note": "方法結束。"
        },
        {
          "note": "類別結束。"
        }
      ],
      "functions": [
        {
          "name": "onAutoEnd",
          "summary": "自動模式結束時呼叫：把結束旗標設為真，並記錄結束時間。交接邏輯的起點，沒有它，手動模式不知道自動模式結束了沒有。"
        },
        {
          "name": "recordAutoStep",
          "summary": "記錄自動模式目前做到哪一步。交接時把最後一步印出來，操作員一眼就知道該從哪裡接手。"
        },
        {
          "name": "isReadyForTeleop",
          "summary": "判斷是不是可以交接給手動模式：只要自動模式已經結束就回傳真。手動開始的方法會先問它，確認後才整理機構。"
        },
        {
          "name": "teleopInit",
          "summary": "手動模式開始時執行：確認可以交接後，印出開始訊息與自動模式的最後一步，讓操作員清楚接手位置。"
        },
        {
          "name": "printChecklist",
          "summary": "印出賽前檢查表的項目：電池電壓、接線與保險絲、感測器讀值。上場前照著逐項確認，全部通過才能上場。"
        },
        {
          "name": "getAutoEndTime",
          "summary": "回傳自動模式結束的時間，方便賽後分析自動模式花了多久、哪一步超時，作為下次調整的依據。"
        }
      ]
    }
  }
];

export function getLesson(id: string): Lesson | null {
  return LESSONS.find((lesson) => lesson.id === id) || null;
}

export function getLessonsByStage(stageId: string): Lesson[] {
  return LESSONS.filter((lesson) => lesson.stageId === stageId);
}

export function countSimulations(): number {
  return LESSONS.filter((lesson) => lesson.simulation).length;
}

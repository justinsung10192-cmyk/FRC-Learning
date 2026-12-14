// 課程練習判題題庫：20 課 56 題練習轉成的 ZeroJudge 式題目（id = lesson-<lessonId>-<exerciseId>）。
// tests（隱藏測資）與 solution（參考解）只能存在 Worker 端，API 回傳經 ojPublicProblem 過濾。
// 部署 Worker 時必須連同本模組一起上傳。題目 id 穩定，不要改（送出紀錄以 id 對應）。

export const LESSON_PROBLEMS = [
 {
  "id": "lesson-java-1-ex1",
  "title": "記錄球數與射手速度",
  "category": "java",
  "difficulty": "簡單",
  "tags": [
   "變數",
   "型別",
   "輸出"
  ],
  "statement": "比賽開始前，場上準備了幾顆球，射手速度也已設定好。請讀入目前的球數與射手速度，分別存入整數（int）與小數（double）變數，再依序印到主控台確認。射手速度以 0 到 1 之間的小數表示（例如 0.8 表示 80% 輸出），輸出時固定顯示小數點後兩位。",
  "inputSpec": "一行兩個數，以空白分隔：整數 ballCount（球數）與小數 shooterSpeed（射手速度）。",
  "outputSpec": "共兩行：第一行印出 ballCount（整數）；第二行印出 shooterSpeed，固定顯示小數點後兩位（例如 0.80）。",
  "constraints": "0 ≤ ballCount ≤ 100；0.0 ≤ shooterSpeed ≤ 1.0，且 shooterSpeed 最多小數點後兩位。",
  "samples": [
   {
    "input": "3 0.8\n",
    "output": "3\n0.80\n"
   },
   {
    "input": "0 0\n",
    "output": "0\n0.00\n"
   }
  ],
  "tests": [
   {
    "input": "5 1.0\n",
    "output": "5\n1.00\n"
   },
   {
    "input": "1 0.5\n",
    "output": "1\n0.50\n"
   },
   {
    "input": "10 0.25\n",
    "output": "10\n0.25\n"
   },
   {
    "input": "2 0.75\n",
    "output": "2\n0.75\n"
   },
   {
    "input": "100 0.99\n",
    "output": "100\n0.99\n"
   },
   {
    "input": "0 1.0\n",
    "output": "0\n1.00\n"
   },
   {
    "input": "7 0.05\n",
    "output": "7\n0.05\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int ballCount = sc.nextInt();\n        double shooterSpeed = sc.nextDouble();\n        System.out.println(ballCount);\n        System.out.printf(Locale.US, \"%.2f%n\", shooterSpeed);\n    }\n}\n",
  "kind": "direct"
 },
 {
  "id": "lesson-java-1-ex2",
  "title": "算出平均得分",
  "category": "java",
  "difficulty": "簡單",
  "tags": [
   "型別轉換",
   "除法",
   "小數"
  ],
  "statement": "幾場比賽總共得到一些分數，請算出平均每場得幾分。總分與場次都是整數，但平均可能出現小數，相除前要先把型別轉換好（例如先轉成 double），否則小數部分會被丟掉、平均就會算錯。平均分輸出時固定顯示小數點後兩位（四捨五入）。",
  "inputSpec": "一行兩個整數，以空白分隔：totalScore（總分）與 games（場次）。",
  "outputSpec": "一行：平均每場得分，固定顯示小數點後兩位（四捨五入），例如 40.00。",
  "constraints": "0 ≤ totalScore ≤ 100000；1 ≤ games ≤ 1000（場次不會是 0，不需處理除以零）。",
  "samples": [
   {
    "input": "120 3\n",
    "output": "40.00\n"
   },
   {
    "input": "100 3\n",
    "output": "33.33\n"
   }
  ],
  "tests": [
   {
    "input": "0 5\n",
    "output": "0.00\n"
   },
   {
    "input": "1 3\n",
    "output": "0.33\n"
   },
   {
    "input": "2 3\n",
    "output": "0.67\n"
   },
   {
    "input": "85 2\n",
    "output": "42.50\n"
   },
   {
    "input": "1000 7\n",
    "output": "142.86\n"
   },
   {
    "input": "59 1\n",
    "output": "59.00\n"
   },
   {
    "input": "7 8\n",
    "output": "0.88\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int totalScore = sc.nextInt();\n        int games = sc.nextInt();\n        double average = (double) totalScore / games;\n        System.out.printf(Locale.US, \"%.2f%n\", average);\n    }\n}\n",
  "kind": "direct"
 },
 {
  "id": "lesson-java-1-ex3",
  "title": "判斷射手是否就緒",
  "category": "java",
  "difficulty": "簡單",
  "tags": [
   "布林值",
   "比較運算",
   "變數"
  ],
  "statement": "飛輪轉速達到 3000 轉（含）以上，射手才算就緒、可以射球。請讀入目前的飛輪轉速，用一個真假值（boolean）變數記錄射手是否已經就緒（轉速大於等於 3000 為就緒，剛好 3000 也算就緒），再把這個真假值印出來。",
  "inputSpec": "一行一個整數 rpm，表示目前的飛輪轉速。",
  "outputSpec": "一行：就緒印出 true，未就緒印出 false（全小寫）。",
  "constraints": "0 ≤ rpm ≤ 10000；就緒門檻固定為 3000 轉（含）。",
  "samples": [
   {
    "input": "3200\n",
    "output": "true\n"
   },
   {
    "input": "2500\n",
    "output": "false\n"
   }
  ],
  "tests": [
   {
    "input": "0\n",
    "output": "false\n"
   },
   {
    "input": "2999\n",
    "output": "false\n"
   },
   {
    "input": "3000\n",
    "output": "true\n"
   },
   {
    "input": "3001\n",
    "output": "true\n"
   },
   {
    "input": "10000\n",
    "output": "true\n"
   },
   {
    "input": "1\n",
    "output": "false\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int rpm = sc.nextInt();\n        boolean isReady = rpm >= 3000;\n        System.out.println(isReady);\n    }\n}\n",
  "kind": "direct"
 },
 {
  "id": "lesson-java-2-ex1",
  "title": "依分數給出不同評價",
  "category": "java",
  "difficulty": "簡單",
  "tags": [
   "條件判斷",
   "if-else",
   "區間判斷"
  ],
  "statement": "一場比賽得到一個分數，請用條件判斷一層一層問，依分數給出評價：90 分以上（含 90）印出「優秀」，60 分以上（含 60）但未滿 90 分印出「及格」，其他情況（未滿 60 分）印出「需要加強」。",
  "inputSpec": "一行一個整數 score，表示本次比賽的分數。",
  "outputSpec": "一行評價文字：「優秀」、「及格」或「需要加強」三者之一。",
  "constraints": "0 ≤ score ≤ 100；門檻 90 與 60 都含在較高一級的區間內。",
  "samples": [
   {
    "input": "85\n",
    "output": "及格\n"
   },
   {
    "input": "95\n",
    "output": "優秀\n"
   }
  ],
  "tests": [
   {
    "input": "90\n",
    "output": "優秀\n"
   },
   {
    "input": "89\n",
    "output": "及格\n"
   },
   {
    "input": "60\n",
    "output": "及格\n"
   },
   {
    "input": "59\n",
    "output": "需要加強\n"
   },
   {
    "input": "0\n",
    "output": "需要加強\n"
   },
   {
    "input": "100\n",
    "output": "優秀\n"
   },
   {
    "input": "61\n",
    "output": "及格\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int score = sc.nextInt();\n        if (score >= 90) {\n            System.out.println(\"優秀\");\n        } else if (score >= 60) {\n            System.out.println(\"及格\");\n        } else {\n            System.out.println(\"需要加強\");\n        }\n    }\n}\n",
  "kind": "direct"
 },
 {
  "id": "lesson-java-2-ex2",
  "title": "用迴圈累加五顆球的分數",
  "category": "java",
  "difficulty": "簡單",
  "tags": [
   "for 迴圈",
   "累加",
   "輸出"
  ],
  "statement": "每顆球可以得到固定分數，場上有若干顆球。請用迴圈一顆一顆累加總分，每加一顆就印出目前的總分（例如 5 顆球、每顆 10 分，依序印出 10、20、30、40、50）。如果球數是 0，沒有任何一顆可加，只印出一行 0（目前總分）。",
  "inputSpec": "一行兩個整數，以空白分隔：n（球數）與 p（每顆球的分數）。",
  "outputSpec": "每加一顆球印一行目前的累計總分，共 n 行；n 為 0 時只印一行 0。",
  "constraints": "0 ≤ n ≤ 100；0 ≤ p ≤ 100。",
  "samples": [
   {
    "input": "5 10\n",
    "output": "10\n20\n30\n40\n50\n"
   },
   {
    "input": "3 7\n",
    "output": "7\n14\n21\n"
   }
  ],
  "tests": [
   {
    "input": "0 10\n",
    "output": "0\n"
   },
   {
    "input": "1 10\n",
    "output": "10\n"
   },
   {
    "input": "4 0\n",
    "output": "0\n0\n0\n0\n"
   },
   {
    "input": "6 15\n",
    "output": "15\n30\n45\n60\n75\n90\n"
   },
   {
    "input": "10 3\n",
    "output": "3\n6\n9\n12\n15\n18\n21\n24\n27\n30\n"
   },
   {
    "input": "2 100\n",
    "output": "100\n200\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        int p = sc.nextInt();\n        int totalScore = 0;\n        if (n == 0) {\n            System.out.println(0);\n            return;\n        }\n        for (int i = 1; i <= n; i++) {\n            totalScore = totalScore + p;\n            System.out.println(totalScore);\n        }\n    }\n}\n",
  "kind": "direct"
 },
 {
  "id": "lesson-java-2-ex3",
  "title": "飛輪加速直到達標",
  "category": "java",
  "difficulty": "簡單",
  "tags": [
   "while 迴圈",
   "條件迴圈",
   "累加"
  ],
  "statement": "飛輪要加速到目標轉速，每加速一次增加固定轉速。請用條件型迴圈反覆加速：只要目前轉速還小於目標，就加速一次並印出加速後的目前轉速，直到轉速大於等於目標為止。加速後可以超過目標（例如目標 3000、每次加 700，會印到 3500 才停）。如果一開始轉速就已經大於等於目標，不需要加速，只印出一行目前轉速。",
  "inputSpec": "一行三個整數，以空白分隔：rpm（目前轉速）、target（目標轉速）與 step（每次加速增加的轉速）。",
  "outputSpec": "每次加速後印一行目前轉速，直到轉速大於等於 target 為止；一開始就達標時只印一行 rpm。",
  "constraints": "0 ≤ rpm ≤ 10000；0 ≤ target ≤ 10000；1 ≤ step ≤ 10000（step 保證為正，不會無限迴圈）。",
  "samples": [
   {
    "input": "0 3000 500\n",
    "output": "500\n1000\n1500\n2000\n2500\n3000\n"
   },
   {
    "input": "2500 3000 500\n",
    "output": "3000\n"
   }
  ],
  "tests": [
   {
    "input": "3000 3000 500\n",
    "output": "3000\n"
   },
   {
    "input": "3500 3000 500\n",
    "output": "3500\n"
   },
   {
    "input": "0 3000 700\n",
    "output": "700\n1400\n2100\n2800\n3500\n"
   },
   {
    "input": "0 1 1\n",
    "output": "1\n"
   },
   {
    "input": "0 0 500\n",
    "output": "0\n"
   },
   {
    "input": "1000 3000 250\n",
    "output": "1250\n1500\n1750\n2000\n2250\n2500\n2750\n3000\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int rpm = sc.nextInt();\n        int target = sc.nextInt();\n        int step = sc.nextInt();\n        if (rpm >= target) {\n            System.out.println(rpm);\n            return;\n        }\n        while (rpm < target) {\n            rpm = rpm + step;\n            System.out.println(rpm);\n        }\n    }\n}\n",
  "kind": "direct"
 },
 {
  "id": "lesson-java-3-ex1",
  "title": "完成射手類別的存取方法",
  "category": "java",
  "difficulty": "中等",
  "tags": [
   "類別與物件",
   "封裝",
   "方法"
  ],
  "statement": "射手類別 Shooter 有一個不公開（private）的屬性 rpm 記錄目前轉速，建構子把轉速初始化為 0；設定方法 setRpm 接收目標轉速並存進屬性，讀取方法 getRpm 把目前轉速回傳給呼叫的人。本題用操作指令模擬呼叫這兩個方法：SET x 表示呼叫 setRpm(x)（不輸出，之後的轉速就是 x，重複 SET 會覆蓋前一次的值）；GET 表示呼叫 getRpm() 並印出回傳的轉速。在任何 SET 之前 GET，印出初始值 0.0。轉速印出時固定顯示小數點後一位。",
  "inputSpec": "第一行一個整數 n，表示操作次數；接下來 n 行，每行是一個操作：「SET x」（x 為小數）或「GET」。",
  "outputSpec": "每個 GET 操作印一行目前轉速，固定顯示小數點後一位（例如 3200.0）；SET 操作不輸出。",
  "constraints": "1 ≤ n ≤ 100；0.0 ≤ x ≤ 10000.0，且 x 最多小數點後一位；輸入保證至少有一個 GET 操作。",
  "samples": [
   {
    "input": "3\nGET\nSET 3200\nGET\n",
    "output": "0.0\n3200.0\n"
   },
   {
    "input": "2\nSET 2750.5\nGET\n",
    "output": "2750.5\n"
   }
  ],
  "tests": [
   {
    "input": "1\nGET\n",
    "output": "0.0\n"
   },
   {
    "input": "4\nSET 1000\nSET 2000\nGET\nGET\n",
    "output": "2000.0\n2000.0\n"
   },
   {
    "input": "4\nSET 3000\nGET\nSET 0\nGET\n",
    "output": "3000.0\n0.0\n"
   },
   {
    "input": "2\nSET 10000\nGET\n",
    "output": "10000.0\n"
   },
   {
    "input": "5\nSET 500.5\nGET\nSET 600.5\nGET\nGET\n",
    "output": "500.5\n600.5\n600.5\n"
   },
   {
    "input": "3\nGET\nGET\nSET 1234.5\n",
    "output": "0.0\n0.0\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    static class Shooter {\n        private double rpm = 0;\n\n        public Shooter() {\n            rpm = 0;\n        }\n\n        public void setRpm(double targetRpm) {\n            rpm = targetRpm;\n        }\n\n        public double getRpm() {\n            return rpm;\n        }\n    }\n\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        Shooter shooter = new Shooter();\n        int n = sc.nextInt();\n        for (int i = 0; i < n; i++) {\n            String op = sc.next();\n            if (op.equals(\"SET\")) {\n                double targetRpm = sc.nextDouble();\n                shooter.setRpm(targetRpm);\n            } else if (op.equals(\"GET\")) {\n                System.out.printf(Locale.US, \"%.1f%n\", shooter.getRpm());\n            }\n        }\n    }\n}\n",
  "kind": "direct"
 },
 {
  "id": "lesson-java-3-ex2",
  "title": "計球器：進球與查詢",
  "category": "java",
  "difficulty": "中等",
  "tags": [
   "類別與物件",
   "狀態",
   "方法"
  ],
  "statement": "場上需要一個計球器 BallCounter，記錄目前手上有幾顆球：屬性 count 一開始是 0，進球方法 addBall() 讓球數加一，查詢方法 getCount() 回傳目前的球數，狀態的改變只透過方法發生。本題用操作指令模擬呼叫這兩個方法：ADD 表示呼叫 addBall()（不輸出）；GET 表示呼叫 getCount() 並印出回傳的球數。在任何 ADD 之前 GET，印出 0。",
  "inputSpec": "第一行一個整數 n，表示操作次數；接下來 n 行，每行是一個操作：「ADD」或「GET」。",
  "outputSpec": "每個 GET 操作印一行目前球數（整數）；ADD 操作不輸出。",
  "constraints": "1 ≤ n ≤ 1000；輸入保證至少有一個 GET 操作。",
  "samples": [
   {
    "input": "5\nADD\nADD\nGET\nADD\nGET\n",
    "output": "2\n3\n"
   },
   {
    "input": "1\nGET\n",
    "output": "0\n"
   }
  ],
  "tests": [
   {
    "input": "4\nADD\nADD\nADD\nGET\n",
    "output": "3\n"
   },
   {
    "input": "6\nGET\nADD\nGET\nADD\nADD\nGET\n",
    "output": "0\n1\n3\n"
   },
   {
    "input": "2\nADD\nGET\n",
    "output": "1\n"
   },
   {
    "input": "10\nADD\nADD\nADD\nADD\nADD\nADD\nADD\nADD\nADD\nGET\n",
    "output": "9\n"
   },
   {
    "input": "4\nGET\nGET\nADD\nGET\n",
    "output": "0\n0\n1\n"
   },
   {
    "input": "7\nADD\nGET\nADD\nGET\nADD\nGET\nGET\n",
    "output": "1\n2\n3\n3\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    static class BallCounter {\n        private int count = 0;\n\n        public void addBall() {\n            count = count + 1;\n        }\n\n        public int getCount() {\n            return count;\n        }\n    }\n\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        BallCounter counter = new BallCounter();\n        int n = sc.nextInt();\n        for (int i = 0; i < n; i++) {\n            String op = sc.next();\n            if (op.equals(\"ADD\")) {\n                counter.addBall();\n            } else if (op.equals(\"GET\")) {\n                System.out.println(counter.getCount());\n            }\n        }\n    }\n}\n",
  "kind": "direct"
 },
 {
  "id": "lesson-java-3-ex3",
  "title": "射球方法要先檢查轉速",
  "category": "java",
  "difficulty": "簡單",
  "tags": [
   "類別與物件",
   "條件判斷",
   "射手轉速"
  ],
  "statement": "射手（Shooter）物件建立時轉速為 0 RPM。你可以用指令設定目前轉速，也可以下令射球；射球前必須先檢查轉速：轉速大於或等於 3000 RPM（剛好等於 3000 也算達標）才能發射，否則只能印出轉速不足的提醒，不能發射。\n輸入一串指令，依序模擬設定轉速與射球，每次射球依當下轉速印出一行結果。",
  "inputSpec": "第一行一個整數 N，代表指令數量。接下來 N 行，每行一條指令：\nSET x：把目前轉速設為 x（小數，可為負數），不印出任何東西。\nSHOOT：嘗試射球，依目前轉速印出一行結果。",
  "outputSpec": "每次 SHOOT 印出一行：轉速 >= 3000 時印「發射！」；轉速 < 3000 時印「轉速不足，請先加速」。",
  "constraints": "1 <= N <= 100；-10000 <= x <= 10000。初始轉速為 0。",
  "samples": [
   {
    "input": "3\nSET 3500\nSHOOT\nSHOOT\n",
    "output": "發射！\n發射！\n"
   },
   {
    "input": "2\nSET 2500\nSHOOT\n",
    "output": "轉速不足，請先加速\n"
   }
  ],
  "tests": [
   {
    "input": "1\nSHOOT\n",
    "output": "轉速不足，請先加速\n"
   },
   {
    "input": "2\nSET 3000\nSHOOT\n",
    "output": "發射！\n"
   },
   {
    "input": "2\nSET 2999.99\nSHOOT\n",
    "output": "轉速不足，請先加速\n"
   },
   {
    "input": "4\nSET 4000\nSHOOT\nSET 1000\nSHOOT\n",
    "output": "發射！\n轉速不足，請先加速\n"
   },
   {
    "input": "3\nSET -500\nSHOOT\nSHOOT\n",
    "output": "轉速不足，請先加速\n轉速不足，請先加速\n"
   },
   {
    "input": "5\nSET 0\nSHOOT\nSET 3000.01\nSHOOT\nSHOOT\n",
    "output": "轉速不足，請先加速\n發射！\n發射！\n"
   },
   {
    "input": "2\nSET 10000\nSHOOT\n",
    "output": "發射！\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    static class Shooter {\n        private double rpm = 0;\n        public Shooter() { rpm = 0; }\n        public void setRpm(double targetRpm) { rpm = targetRpm; }\n        public void shoot() {\n            if (rpm >= 3000) {\n                System.out.println(\"發射！\");\n            } else {\n                System.out.println(\"轉速不足，請先加速\");\n            }\n        }\n    }\n\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        if (!sc.hasNextInt()) return;\n        int n = sc.nextInt();\n        Shooter shooter = new Shooter();\n        for (int i = 0; i < n; i++) {\n            String cmd = sc.next();\n            if (cmd.equals(\"SET\")) {\n                shooter.setRpm(sc.nextDouble());\n            } else if (cmd.equals(\"SHOOT\")) {\n                shooter.shoot();\n            }\n        }\n    }\n}\n",
  "kind": "direct"
 },
 {
  "id": "lesson-java-4-ex1",
  "title": "寫一個判斷轉速是否達標的方法",
  "category": "java",
  "difficulty": "簡單",
  "tags": [
   "方法與回傳值",
   "布林判斷",
   "射手轉速"
  ],
  "statement": "射球門檻是 3000 RPM。請寫一個判斷方法：接收目前轉速，轉速大於或等於 3000（剛好等於 3000 也算達標）就回傳 true，否則回傳 false。主程式讀入一個轉速，呼叫這個方法並印出回傳的判斷結果。",
  "inputSpec": "一行一個小數，代表目前轉速（RPM），可為負數。",
  "outputSpec": "印出一行：達標印 true，未達標印 false（全小寫）。",
  "constraints": "-10000 <= 轉速 <= 10000。",
  "samples": [
   {
    "input": "3200\n",
    "output": "true\n"
   },
   {
    "input": "2500\n",
    "output": "false\n"
   }
  ],
  "tests": [
   {
    "input": "3000\n",
    "output": "true\n"
   },
   {
    "input": "2999.99\n",
    "output": "false\n"
   },
   {
    "input": "0\n",
    "output": "false\n"
   },
   {
    "input": "-100\n",
    "output": "false\n"
   },
   {
    "input": "10000\n",
    "output": "true\n"
   },
   {
    "input": "3000.01\n",
    "output": "true\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    static class ReadinessCheck {\n        public boolean isReady(double currentRpm) {\n            return currentRpm >= 3000;\n        }\n    }\n\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        if (!sc.hasNextDouble()) return;\n        double rpm = sc.nextDouble();\n        ReadinessCheck checker = new ReadinessCheck();\n        System.out.println(checker.isReady(rpm));\n    }\n}\n",
  "kind": "direct"
 },
 {
  "id": "lesson-java-4-ex2",
  "title": "方法多載：兩種設定速度的方式",
  "category": "java",
  "difficulty": "簡單",
  "tags": [
   "方法多載",
   "參數",
   "底盤速度"
  ],
  "statement": "底盤速度有兩種設定方式，用同一個方法名字 setSpeed 寫兩個版本（方法多載）：只給前進速度的版本，以及同時給前進速度與轉向速度的版本。程式依呼叫時傳入的參數個數自動選擇版本，並把收到的速度印出來確認。\n輸入中每筆呼叫先給參數個數 k：k=1 代表呼叫一個參數的版本，k=2 代表呼叫兩個參數的版本。",
  "inputSpec": "第一行一個整數 T，代表呼叫次數。接下來 T 行，每行一筆呼叫：\n1 forward：只設定前進速度。\n2 forward turn：同時設定前進速度與轉向速度。\nforward 與 turn 都是小數，可為負數。",
  "outputSpec": "每筆呼叫印出一行，數值固定印到小數點後兩位（-0.00 一律印成 0.00）：\n一個參數的版本印「forward X」；兩個參數的版本印「forward X turn Y」。",
  "constraints": "1 <= T <= 100；-10 <= forward, turn <= 10。",
  "samples": [
   {
    "input": "2\n1 0.5\n2 0.5 -0.25\n",
    "output": "forward 0.50\nforward 0.50 turn -0.25\n"
   },
   {
    "input": "1\n1 -0.8\n",
    "output": "forward -0.80\n"
   }
  ],
  "tests": [
   {
    "input": "1\n1 0\n",
    "output": "forward 0.00\n"
   },
   {
    "input": "2\n2 0 0\n1 1\n",
    "output": "forward 0.00 turn 0.00\nforward 1.00\n"
   },
   {
    "input": "3\n1 -1\n2 -0.5 0.75\n1 0.333\n",
    "output": "forward -1.00\nforward -0.50 turn 0.75\nforward 0.33\n"
   },
   {
    "input": "2\n2 1 -1\n2 -0.001 0.004\n",
    "output": "forward 1.00 turn -1.00\nforward 0.00 turn 0.00\n"
   },
   {
    "input": "4\n1 0.25\n1 -0.25\n2 0.6 0.4\n2 -0.6 -0.4\n",
    "output": "forward 0.25\nforward -0.25\nforward 0.60 turn 0.40\nforward -0.60 turn -0.40\n"
   },
   {
    "input": "1\n2 10 -10\n",
    "output": "forward 10.00 turn -10.00\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    static class DriveSpeed {\n        public void setSpeed(double forward) {\n            System.out.println(\"forward \" + fmt(forward));\n        }\n        public void setSpeed(double forward, double turn) {\n            System.out.println(\"forward \" + fmt(forward) + \" turn \" + fmt(turn));\n        }\n        private String fmt(double v) {\n            String s = String.format(Locale.US, \"%.2f\", v);\n            return s.equals(\"-0.00\") ? \"0.00\" : s;\n        }\n    }\n\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        if (!sc.hasNextInt()) return;\n        int t = sc.nextInt();\n        DriveSpeed drive = new DriveSpeed();\n        for (int i = 0; i < t; i++) {\n            int k = sc.nextInt();\n            if (k == 1) {\n                drive.setSpeed(sc.nextDouble());\n            } else {\n                double forward = sc.nextDouble();\n                double turn = sc.nextDouble();\n                drive.setSpeed(forward, turn);\n            }\n        }\n    }\n}\n",
  "kind": "direct"
 },
 {
  "id": "lesson-java-4-ex3",
  "title": "靜態工具方法：限制速度範圍",
  "category": "java",
  "difficulty": "簡單",
  "tags": [
   "靜態方法",
   "clamp",
   "馬達輸出"
  ],
  "statement": "馬達輸出必須介於 -1.0 到 1.0 之間。請寫一個靜態工具方法 clampSpeed：接收一個速度，超過上限 1.0 就回傳 1.0，低於下限 -1.0 就回傳 -1.0，介於兩者之間（包含剛好等於 1.0 或 -1.0）就原樣回傳。主程式直接用類別名稱呼叫它，不需要先建立物件，並印出結果。",
  "inputSpec": "一行一個小數，代表要限制的速度，可為負數。",
  "outputSpec": "印出一行限制後的速度（小數）。判題容許 1e-6 的浮點誤差。",
  "constraints": "-100 <= 速度 <= 100。",
  "samples": [
   {
    "input": "1.5\n",
    "output": "1.0\n"
   },
   {
    "input": "0.5\n",
    "output": "0.5\n"
   }
  ],
  "tests": [
   {
    "input": "-2.0\n",
    "output": "-1.0\n"
   },
   {
    "input": "1.0\n",
    "output": "1.0\n"
   },
   {
    "input": "-1.0\n",
    "output": "-1.0\n"
   },
   {
    "input": "0\n",
    "output": "0.0\n"
   },
   {
    "input": "1.000001\n",
    "output": "1.0\n"
   },
   {
    "input": "-0.75\n",
    "output": "-0.75\n"
   },
   {
    "input": "100\n",
    "output": "1.0\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static double clampSpeed(double speed) {\n        if (speed > 1.0) {\n            return 1.0;\n        }\n        if (speed < -1.0) {\n            return -1.0;\n        }\n        return speed;\n    }\n\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        if (!sc.hasNextDouble()) return;\n        double speed = sc.nextDouble();\n        System.out.println(clampSpeed(speed));\n    }\n}\n",
  "floatTolerance": 0.000001,
  "kind": "direct"
 },
 {
  "id": "lesson-wpilib-1-ex1",
  "title": "建立機器人類別與生命週期方法",
  "category": "wpilib",
  "difficulty": "中等",
  "tags": [
   "TimedRobot",
   "生命週期",
   "狀態模擬"
  ],
  "statement": "這題在模擬 WPILib TimedRobot 的生命週期行為（判題環境不能真的跑 WPILib）：robotInit() 只在程式啟動時執行一次，負責建立底盤（Drivetrain）物件；teleopPeriodic() 在手動操作期間反覆執行，讓底盤跟著搖桿走；disabled 時底盤必須停止。\n輸入一串事件，依序模擬：INIT 代表 robotInit() 被呼叫，TELEOP x 代表一次 teleopPeriodic()，搖桿值為 x，DISABLED 代表進入 disabled。底盤還沒建立（尚未 INIT）時，TELEOP 與 DISABLED 都是錯誤；INIT 重複呼叫不會重建底盤。搖桿值超出 [-1, 1] 時先 clamp 到這個範圍再輸出。",
  "inputSpec": "第一行一個整數 N，代表事件數量。接下來 N 行，每行一個事件：\nINIT：呼叫 robotInit()。\nTELEOP x：呼叫一次 teleopPeriodic()，x 為搖桿值（小數，可為負數）。\nDISABLED：進入 disabled。",
  "outputSpec": "每個事件印出一行：\n第一次 INIT 印「robotInit: drivetrain created」；重複 INIT 印「robotInit: already initialized」。\n已初始化的 TELEOP 印「teleopPeriodic: drive X」，X 為 clamp 到 [-1, 1] 後的搖桿值，固定小數點後兩位（-0.00 印成 0.00）。\n已初始化的 DISABLED 印「disabled: stop」。\n尚未初始化時的 TELEOP 或 DISABLED 印「error: not initialized」。",
  "constraints": "1 <= N <= 100；-10 <= x <= 10。",
  "samples": [
   {
    "input": "3\nINIT\nTELEOP 0.5\nDISABLED\n",
    "output": "robotInit: drivetrain created\nteleopPeriodic: drive 0.50\ndisabled: stop\n"
   },
   {
    "input": "2\nTELEOP 0.5\nINIT\n",
    "output": "error: not initialized\nrobotInit: drivetrain created\n"
   }
  ],
  "tests": [
   {
    "input": "1\nDISABLED\n",
    "output": "error: not initialized\n"
   },
   {
    "input": "3\nINIT\nINIT\nTELEOP -0.25\n",
    "output": "robotInit: drivetrain created\nrobotInit: already initialized\nteleopPeriodic: drive -0.25\n"
   },
   {
    "input": "4\nINIT\nTELEOP 1.5\nTELEOP -2\nTELEOP 0\n",
    "output": "robotInit: drivetrain created\nteleopPeriodic: drive 1.00\nteleopPeriodic: drive -1.00\nteleopPeriodic: drive 0.00\n"
   },
   {
    "input": "5\nTELEOP 0.8\nDISABLED\nINIT\nTELEOP 1\nDISABLED\n",
    "output": "error: not initialized\nerror: not initialized\nrobotInit: drivetrain created\nteleopPeriodic: drive 1.00\ndisabled: stop\n"
   },
   {
    "input": "3\nINIT\nTELEOP -0.001\nTELEOP 0.333\n",
    "output": "robotInit: drivetrain created\nteleopPeriodic: drive 0.00\nteleopPeriodic: drive 0.33\n"
   },
   {
    "input": "2\nINIT\nDISABLED\n",
    "output": "robotInit: drivetrain created\ndisabled: stop\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        if (!sc.hasNextInt()) return;\n        int n = sc.nextInt();\n        boolean initialized = false;\n        for (int i = 0; i < n; i++) {\n            String cmd = sc.next();\n            if (cmd.equals(\"INIT\")) {\n                if (initialized) {\n                    System.out.println(\"robotInit: already initialized\");\n                } else {\n                    initialized = true;\n                    System.out.println(\"robotInit: drivetrain created\");\n                }\n            } else if (cmd.equals(\"TELEOP\")) {\n                double v = sc.nextDouble();\n                if (!initialized) {\n                    System.out.println(\"error: not initialized\");\n                } else {\n                    double clamped = Math.max(-1.0, Math.min(1.0, v));\n                    String s = String.format(Locale.US, \"%.2f\", clamped);\n                    if (s.equals(\"-0.00\")) s = \"0.00\";\n                    System.out.println(\"teleopPeriodic: drive \" + s);\n                }\n            } else if (cmd.equals(\"DISABLED\")) {\n                if (!initialized) {\n                    System.out.println(\"error: not initialized\");\n                } else {\n                    System.out.println(\"disabled: stop\");\n                }\n            }\n        }\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-wpilib-1-ex2",
  "title": "自動模式前進兩秒後停止",
  "category": "wpilib",
  "difficulty": "簡單",
  "tags": [
   "自動模式",
   "Timer",
   "時間差"
  ],
  "statement": "這題在模擬 WPILib 自動模式的計時邏輯（判題環境不能真的跑 WPILib）：autonomousInit() 在自動模式開始時用 Timer.getFPGATimestamp() 記錄開始時間；之後每次 autonomousPeriodic() 都用「目前時間 - 開始時間」判斷經過多久：經過時間小於 2.0 秒時以 0.5 的速度前進，經過時間大於或等於 2.0 秒（剛好等於 2.0 也算）就停止。\n輸入開始時間與一串目前時間，逐一判斷每個週期該前進還是停止。若目前時間早於開始時間（經過時間為負），視為無效時間。",
  "inputSpec": "第一行一個小數，代表 autonomousInit() 記錄的開始時間（秒）。\n第二行一個整數 N，代表 autonomousPeriodic() 的次數。\n接下來 N 行，每行一個小數，代表該次週期的目前時間（秒）。",
  "outputSpec": "每次週期印出一行：經過時間 < 0 印「error: invalid time」；0 <= 經過時間 < 2.0 印「forward 0.50」；經過時間 >= 2.0 印「stop 0.00」。",
  "constraints": "1 <= N <= 100；0 <= 開始時間、目前時間 <= 10000。",
  "samples": [
   {
    "input": "10.0\n3\n10.0\n11.5\n12.5\n",
    "output": "forward 0.50\nforward 0.50\nstop 0.00\n"
   },
   {
    "input": "0\n2\n1.0\n2.0\n",
    "output": "forward 0.50\nstop 0.00\n"
   }
  ],
  "tests": [
   {
    "input": "5.0\n1\n7.0\n",
    "output": "stop 0.00\n"
   },
   {
    "input": "5.0\n3\n6.999\n7.0\n7.001\n",
    "output": "forward 0.50\nstop 0.00\nstop 0.00\n"
   },
   {
    "input": "100.0\n2\n99.0\n100.0\n",
    "output": "error: invalid time\nforward 0.50\n"
   },
   {
    "input": "0\n4\n0\n0.02\n1.98\n15\n",
    "output": "forward 0.50\nforward 0.50\nforward 0.50\nstop 0.00\n"
   },
   {
    "input": "3.5\n3\n3.5\n5.49\n5.5\n",
    "output": "forward 0.50\nforward 0.50\nstop 0.00\n"
   },
   {
    "input": "0\n1\n0\n",
    "output": "forward 0.50\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        if (!sc.hasNextDouble()) return;\n        double autoStartTime = sc.nextDouble();\n        int n = sc.nextInt();\n        for (int i = 0; i < n; i++) {\n            double now = sc.nextDouble();\n            double elapsed = now - autoStartTime;\n            if (elapsed < 0) {\n                System.out.println(\"error: invalid time\");\n            } else if (elapsed < 2.0) {\n                System.out.println(\"forward 0.50\");\n            } else {\n                System.out.println(\"stop 0.00\");\n            }\n        }\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-git-1-ex1",
  "title": "第一次提交：把機器人程式存成版本",
  "category": "wpilib",
  "difficulty": "簡單",
  "tags": [
   "Git",
   "第一次提交",
   "狀態模擬"
  ],
  "statement": "這題在模擬 Git 儲存庫的狀態變化（判題環境不能真的執行 Git）：你剛用 WPILib 建立新的機器人專案，專案裡有 F 個檔案，底盤程式已經可以動了。正確流程是先 git init 把專案變成儲存庫，再 git add . 把全部檔案加入暫存區，最後 git commit -m \"訊息\" 存成第一個版本。\n輸入一串操作指令，依序模擬並印出每一步的結果。規則：還沒 INIT 就 ADD_ALL、COMMIT 或 STATUS 都是錯誤；重複 INIT 只會提示已初始化，不會重置狀態；COMMIT 時暫存區是空的（還沒 add）就不能提交；COMMIT 沒給訊息也不能提交；提交成功後暫存區清空，提交編號從 1 開始遞增，分支名稱固定為 main。",
  "inputSpec": "第一行兩個整數 F 與 N，F 為專案檔案數，N 為指令數量。接下來 N 行，每行一條指令：\nINIT：對應 git init。\nADD_ALL：對應 git add .，把全部 F 個檔案加入暫存區。\nCOMMIT 訊息：對應 git commit -m \"訊息\"，訊息是 COMMIT 之後的整段文字（可含空白，也可能完全沒有訊息）。\nSTATUS：對應 git status，查看目前狀態。",
  "outputSpec": "每條指令印出一行：\n第一次 INIT 印「initialized branch=main」；重複 INIT 印「already initialized」。\nADD_ALL 成功印「staged F files」（F 為檔案數）。\nCOMMIT 成功印「commit 編號: 訊息」；訊息為空印「error: empty message」；暫存區為空印「error: nothing to commit」。\nSTATUS 印「branch=main commits=C staged=S unstaged=U」，C 為提交數、S 為暫存區檔案數、U 為尚未加入暫存區的檔案數（第一次提交前 U = F - S；提交成功後 U = 0）。\n尚未 INIT 時的 ADD_ALL、COMMIT、STATUS 印「error: not a repository」。",
  "constraints": "1 <= F <= 1000；1 <= N <= 100。COMMIT 訊息長度不超過 100 個字元。",
  "samples": [
   {
    "input": "12 4\nINIT\nADD_ALL\nCOMMIT 第一版：底盤可以動了\nSTATUS\n",
    "output": "initialized branch=main\nstaged 12 files\ncommit 1: 第一版：底盤可以動了\nbranch=main commits=1 staged=0 unstaged=0\n"
   },
   {
    "input": "5 3\nADD_ALL\nINIT\nSTATUS\n",
    "output": "error: not a repository\ninitialized branch=main\nbranch=main commits=0 staged=0 unstaged=5\n"
   }
  ],
  "tests": [
   {
    "input": "3 3\nINIT\nCOMMIT 第一版\nSTATUS\n",
    "output": "initialized branch=main\nerror: nothing to commit\nbranch=main commits=0 staged=0 unstaged=3\n"
   },
   {
    "input": "8 5\nINIT\nINIT\nADD_ALL\nCOMMIT 第一版\nCOMMIT 第二版\n",
    "output": "initialized branch=main\nalready initialized\nstaged 8 files\ncommit 1: 第一版\nerror: nothing to commit\n"
   },
   {
    "input": "1 4\nINIT\nADD_ALL\nCOMMIT\nSTATUS\n",
    "output": "initialized branch=main\nstaged 1 files\nerror: empty message\nbranch=main commits=0 staged=1 unstaged=0\n"
   },
   {
    "input": "20 6\nSTATUS\nINIT\nSTATUS\nADD_ALL\nSTATUS\nCOMMIT 第一版：底盤可以動了\n",
    "output": "error: not a repository\ninitialized branch=main\nbranch=main commits=0 staged=0 unstaged=20\nstaged 20 files\nbranch=main commits=0 staged=20 unstaged=0\ncommit 1: 第一版：底盤可以動了\n"
   },
   {
    "input": "4 5\nINIT\nADD_ALL\nADD_ALL\nCOMMIT init robot code\nSTATUS\n",
    "output": "initialized branch=main\nstaged 4 files\nstaged 4 files\ncommit 1: init robot code\nbranch=main commits=1 staged=0 unstaged=0\n"
   },
   {
    "input": "6 2\nCOMMIT 第一版\nSTATUS\n",
    "output": "error: not a repository\nerror: not a repository\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        if (!sc.hasNextLine()) return;\n        String first = sc.nextLine().trim();\n        String[] parts = first.split(\"\\\\s+\");\n        int fileCount = Integer.parseInt(parts[0]);\n        int n = Integer.parseInt(parts[1]);\n        boolean initialized = false;\n        int staged = 0;\n        int commits = 0;\n        for (int i = 0; i < n; i++) {\n            String line = sc.nextLine().trim();\n            if (line.equals(\"INIT\")) {\n                if (initialized) {\n                    System.out.println(\"already initialized\");\n                } else {\n                    initialized = true;\n                    System.out.println(\"initialized branch=main\");\n                }\n            } else if (line.equals(\"ADD_ALL\")) {\n                if (!initialized) {\n                    System.out.println(\"error: not a repository\");\n                } else {\n                    staged = fileCount;\n                    System.out.println(\"staged \" + staged + \" files\");\n                }\n            } else if (line.equals(\"STATUS\")) {\n                if (!initialized) {\n                    System.out.println(\"error: not a repository\");\n                } else {\n                    int unstaged = (commits == 0) ? fileCount - staged : 0;\n                    System.out.println(\"branch=main commits=\" + commits\n                        + \" staged=\" + staged + \" unstaged=\" + unstaged);\n                }\n            } else if (line.equals(\"COMMIT\") || line.startsWith(\"COMMIT \")) {\n                String msg = line.length() > 6 ? line.substring(6).trim() : \"\";\n                if (!initialized) {\n                    System.out.println(\"error: not a repository\");\n                } else if (msg.isEmpty()) {\n                    System.out.println(\"error: empty message\");\n                } else if (staged == 0) {\n                    System.out.println(\"error: nothing to commit\");\n                } else {\n                    commits++;\n                    staged = 0;\n                    System.out.println(\"commit \" + commits + \": \" + msg);\n                }\n            }\n        }\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-git-1-ex2",
  "title": "改好飛輪參數，再提交一個版本",
  "category": "wpilib",
  "difficulty": "中等",
  "tags": [
   "Git",
   "暫存區",
   "提交訊息"
  ],
  "statement": "這題在模擬 Git 儲存庫的狀態變化（判題環境不能真的執行 Git）：儲存庫已經存在，分支為 main，已經有 1 個提交（第一版）。你把飛輪目標轉速從 3000 調到 3500，改了 Robot.java，測試後射球變穩了；正確流程是先 git add Robot.java 把改過的檔案加入暫存區，再 git commit -m \"訊息\" 存成新版本，訊息要寫清楚調了什麼。\n輸入一串操作指令，依序模擬。規則：MODIFY 讓檔案變成「已修改但未暫存」；ADD 只能把已修改的檔案移入暫存區，檔案沒有修改就 ADD 是錯誤；COMMIT 只提交暫存區裡的檔案，暫存區為空或訊息為空都不能提交；已暫存的檔案又被 MODIFY 時，它會同時出現在暫存區與已修改清單，提交後已修改的狀態保留；提交編號接續既有的 1，下一個成功提交是 2。",
  "inputSpec": "第一行一個整數 N，代表指令數量。接下來 N 行，每行一條指令：\nMODIFY 檔名：修改該檔案。\nADD 檔名：對應 git add 檔名，把該檔案加入暫存區。\nCOMMIT 訊息：對應 git commit -m \"訊息\"，訊息是 COMMIT 之後的整段文字（可含空白，也可能完全沒有訊息）。\nSTATUS：對應 git status，查看目前狀態。\n檔名不含空白。",
  "outputSpec": "每條指令印出一行：\nMODIFY 印「modified 檔名」。\nADD 成功印「staged 檔名」；檔案未修改印「error: no changes for 檔名」。\nCOMMIT 成功印「commit 編號: 訊息」；訊息為空印「error: empty message」；暫存區為空印「error: nothing to commit」。\nSTATUS 印「branch=main commits=C staged=S modified=M」，S 與 M 是以逗號連接、依檔名字母順序排列的清單，清單為空時印「-」。",
  "constraints": "1 <= N <= 100。檔名長度不超過 50 個字元；COMMIT 訊息長度不超過 100 個字元。",
  "samples": [
   {
    "input": "4\nMODIFY Robot.java\nADD Robot.java\nCOMMIT 飛輪目標轉速改為 3500，射球更穩定\nSTATUS\n",
    "output": "modified Robot.java\nstaged Robot.java\ncommit 2: 飛輪目標轉速改為 3500，射球更穩定\nbranch=main commits=2 staged=- modified=-\n"
   },
   {
    "input": "3\nSTATUS\nADD Robot.java\nCOMMIT 飛輪目標轉速改為 3500\n",
    "output": "branch=main commits=1 staged=- modified=-\nerror: no changes for Robot.java\nerror: nothing to commit\n"
   }
  ],
  "tests": [
   {
    "input": "5\nMODIFY Robot.java\nCOMMIT 飛輪改 3500\nADD Robot.java\nCOMMIT 飛輪目標轉速改為 3500\nSTATUS\n",
    "output": "modified Robot.java\nerror: nothing to commit\nstaged Robot.java\ncommit 2: 飛輪目標轉速改為 3500\nbranch=main commits=2 staged=- modified=-\n"
   },
   {
    "input": "6\nMODIFY Robot.java\nMODIFY Shooter.java\nADD Shooter.java\nSTATUS\nCOMMIT 只提交射手\nSTATUS\n",
    "output": "modified Robot.java\nmodified Shooter.java\nstaged Shooter.java\nbranch=main commits=1 staged=Shooter.java modified=Robot.java\ncommit 2: 只提交射手\nbranch=main commits=2 staged=- modified=Robot.java\n"
   },
   {
    "input": "4\nMODIFY Robot.java\nADD Robot.java\nMODIFY Robot.java\nSTATUS\n",
    "output": "modified Robot.java\nstaged Robot.java\nmodified Robot.java\nbranch=main commits=1 staged=Robot.java modified=Robot.java\n"
   },
   {
    "input": "7\nMODIFY Robot.java\nADD Robot.java\nMODIFY Robot.java\nCOMMIT 飛輪改 3500\nSTATUS\nADD Robot.java\nCOMMIT 飛輪再微調\n",
    "output": "modified Robot.java\nstaged Robot.java\nmodified Robot.java\ncommit 2: 飛輪改 3500\nbranch=main commits=2 staged=- modified=Robot.java\nstaged Robot.java\ncommit 3: 飛輪再微調\n"
   },
   {
    "input": "3\nMODIFY Constants.java\nADD Constants.java\nCOMMIT\n",
    "output": "modified Constants.java\nstaged Constants.java\nerror: empty message\n"
   },
   {
    "input": "5\nMODIFY B.java\nMODIFY A.java\nSTATUS\nADD A.java\nSTATUS\n",
    "output": "modified B.java\nmodified A.java\nbranch=main commits=1 staged=- modified=A.java,B.java\nstaged A.java\nbranch=main commits=1 staged=A.java modified=B.java\n"
   }
  ],
  "solution": "import java.util.Scanner;\nimport java.util.TreeSet;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        if (!sc.hasNextLine()) return;\n        int n = Integer.parseInt(sc.nextLine().trim());\n        int commits = 1;\n        TreeSet<String> modified = new TreeSet<>();\n        TreeSet<String> staged = new TreeSet<>();\n        for (int i = 0; i < n; i++) {\n            String line = sc.nextLine().trim();\n            if (line.startsWith(\"MODIFY \")) {\n                String file = line.substring(7).trim();\n                modified.add(file);\n                System.out.println(\"modified \" + file);\n            } else if (line.startsWith(\"ADD \")) {\n                String file = line.substring(4).trim();\n                if (!modified.contains(file)) {\n                    System.out.println(\"error: no changes for \" + file);\n                } else {\n                    modified.remove(file);\n                    staged.add(file);\n                    System.out.println(\"staged \" + file);\n                }\n            } else if (line.equals(\"STATUS\")) {\n                String s = staged.isEmpty() ? \"-\" : String.join(\",\", staged);\n                String m = modified.isEmpty() ? \"-\" : String.join(\",\", modified);\n                System.out.println(\"branch=main commits=\" + commits\n                    + \" staged=\" + s + \" modified=\" + m);\n            } else if (line.equals(\"COMMIT\") || line.startsWith(\"COMMIT \")) {\n                String msg = line.length() > 6 ? line.substring(6).trim() : \"\";\n                if (msg.isEmpty()) {\n                    System.out.println(\"error: empty message\");\n                } else if (staged.isEmpty()) {\n                    System.out.println(\"error: nothing to commit\");\n                } else {\n                    commits++;\n                    staged.clear();\n                    System.out.println(\"commit \" + commits + \": \" + msg);\n                }\n            }\n        }\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-git-1-ex3",
  "title": "檢查狀態與版本紀錄",
  "category": "wpilib",
  "difficulty": "簡單",
  "tags": [
   "Git",
   "狀態檢查",
   "版本紀錄"
  ],
  "kind": "logic",
  "statement": "練習結束後，你不確定剛才的修改到底有沒有存成版本。真實操作會先用 git status 查看工作區是否乾淨，再用 git log --oneline 查看版本紀錄。本題不執行真正的 Git，而是模擬這兩個查詢的結果：給你目前的提交歷史，以及尚未提交的改動數量，請判斷工作區是否乾淨，並由新到舊列出版本紀錄。只要有任何未暫存改動或已暫存改動，狀態就是 dirty；兩者都為 0 時才是 clean（代表所有改動都已提交）。",
  "inputSpec": "第一行整數 n，代表已有提交數量。接下來 n 行，每行是一個提交訊息（由舊到新排列，可包含空白，不為空行）。最後一行兩個整數 modified staged，分別是未暫存改動數與已暫存改動數。",
  "outputSpec": "第一行輸出「status: clean」或「status: dirty」。第二行輸出「latest: 」加上最新提交訊息；若 n=0 則輸出「latest: none」。第三行輸出「log:」。接著由新到舊，每行輸出「- 」加上一個提交訊息；n=0 時 log: 之後沒有任何行。",
  "constraints": "0 ≤ n ≤ 100；0 ≤ modified, staged ≤ 1000；提交訊息長度 1 到 100 個字元。",
  "samples": [
   {
    "input": "2\ninitial robot code\ntune shooter speed\n0 0\n",
    "output": "status: clean\nlatest: tune shooter speed\nlog:\n- tune shooter speed\n- initial robot code\n"
   },
   {
    "input": "1\ninitial robot code\n2 1\n",
    "output": "status: dirty\nlatest: initial robot code\nlog:\n- initial robot code\n"
   }
  ],
  "tests": [
   {
    "input": "0\n0 0\n",
    "output": "status: clean\nlatest: none\nlog:\n"
   },
   {
    "input": "0\n0 3\n",
    "output": "status: dirty\nlatest: none\nlog:\n"
   },
   {
    "input": "3\nfirst commit\nadd drivetrain\nfix turn sign\n0 0\n",
    "output": "status: clean\nlatest: fix turn sign\nlog:\n- fix turn sign\n- add drivetrain\n- first commit\n"
   },
   {
    "input": "2\nadd intake\ntune arm\n1 0\n",
    "output": "status: dirty\nlatest: tune arm\nlog:\n- tune arm\n- add intake\n"
   },
   {
    "input": "1\nonly commit\n0 1\n",
    "output": "status: dirty\nlatest: only commit\nlog:\n- only commit\n"
   },
   {
    "input": "4\na\nb c d\ne\nfinal version\n5 5\n",
    "output": "status: dirty\nlatest: final version\nlog:\n- final version\n- e\n- b c d\n- a\n"
   }
  ],
  "solution": "import java.io.*;\npublic class Main {\n    public static void main(String[] args) throws Exception {\n        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));\n        String line = br.readLine();\n        if (line == null) return;\n        int n = Integer.parseInt(line.trim());\n        String[] msgs = new String[n];\n        for (int i = 0; i < n; i++) msgs[i] = br.readLine();\n        String[] p = br.readLine().trim().split(\"\\\\s+\");\n        int modified = Integer.parseInt(p[0]);\n        int staged = Integer.parseInt(p[1]);\n        StringBuilder sb = new StringBuilder();\n        sb.append(\"status: \").append(modified == 0 && staged == 0 ? \"clean\" : \"dirty\").append('\\n');\n        sb.append(\"latest: \").append(n == 0 ? \"none\" : msgs[n - 1]).append('\\n');\n        sb.append(\"log:\\n\");\n        for (int i = n - 1; i >= 0; i--) sb.append(\"- \").append(msgs[i]).append('\\n');\n        System.out.print(sb);\n    }\n}\n"
 },
 {
  "id": "lesson-git-2-ex1",
  "title": "開分支調整射手，不動主線",
  "category": "wpilib",
  "difficulty": "簡單",
  "tags": [
   "Git",
   "分支",
   "切換分支"
  ],
  "kind": "logic",
  "statement": "射手目前在主線上跑得好好的，但你想試試把目標轉速調高。真實操作是先用 git branch 建立新分支，再用 git switch 切換過去，之後的提交都留在新分支、不影響主線。本題不執行真正的 Git，而是模擬這兩道指令依序執行的結果：目前位於 main 分支，給你現有分支清單與想建立的新分支名稱。若新分支已存在，建立會失敗（result 為 exists），但第二道切換指令仍會執行，所以目前分支仍會變成該分支；若不存在，則建立成功（result 為 created）並切換過去。",
  "inputSpec": "第一行整數 n，代表現有分支數量。第二行 n 個以空白分隔的分支名稱（互不重複，且包含 main）。第三行是想建立並切換過去的新分支名稱。分支名稱只含小寫英文字母、數字與連字號，不含空白。",
  "outputSpec": "第一行輸出「result: created」或「result: exists」。第二行輸出「current: 」加上切換後的目前分支名稱。第三行輸出「branches: 」加上執行後所有分支名稱，依字典序（ASCII）排序，以逗號分隔、不加空白。",
  "constraints": "1 ≤ n ≤ 50；分支名稱長度 1 到 50 個字元。",
  "samples": [
   {
    "input": "1\nmain\nshooter-tuning\n",
    "output": "result: created\ncurrent: shooter-tuning\nbranches: main,shooter-tuning\n"
   },
   {
    "input": "3\nmain intake arm-tuning\nintake\n",
    "output": "result: exists\ncurrent: intake\nbranches: arm-tuning,intake,main\n"
   }
  ],
  "tests": [
   {
    "input": "1\nmain\nmain\n",
    "output": "result: exists\ncurrent: main\nbranches: main\n"
   },
   {
    "input": "2\nmain dev\nfeature-1\n",
    "output": "result: created\ncurrent: feature-1\nbranches: dev,feature-1,main\n"
   },
   {
    "input": "4\nmain zeta alpha beta\ngamma\n",
    "output": "result: created\ncurrent: gamma\nbranches: alpha,beta,gamma,main,zeta\n"
   },
   {
    "input": "2\nshooter-tuning main\nshooter-tuning\n",
    "output": "result: exists\ncurrent: shooter-tuning\nbranches: main,shooter-tuning\n"
   },
   {
    "input": "5\nmain a b c d\naa\n",
    "output": "result: created\ncurrent: aa\nbranches: a,aa,b,c,d,main\n"
   },
   {
    "input": "1\nmain\na\n",
    "output": "result: created\ncurrent: a\nbranches: a,main\n"
   }
  ],
  "solution": "import java.util.*;\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        TreeSet<String> branches = new TreeSet<>();\n        for (int i = 0; i < n; i++) branches.add(sc.next());\n        String target = sc.next();\n        boolean exists = branches.contains(target);\n        branches.add(target);\n        System.out.println(\"result: \" + (exists ? \"exists\" : \"created\"));\n        System.out.println(\"current: \" + target);\n        System.out.println(\"branches: \" + String.join(\",\", branches));\n    }\n}\n"
 },
 {
  "id": "lesson-git-2-ex2",
  "title": "分支測試通過，合併回主線",
  "category": "wpilib",
  "difficulty": "中等",
  "tags": [
   "Git",
   "分支合併",
   "fast-forward"
  ],
  "kind": "logic",
  "statement": "射手調校分支上測試通過了。真實操作是先切回主線，再把工作分支合併進來。本題不執行真正的 Git，而是用簡化模型模擬合併結果：兩條分支從共同起點分開，主線之後多了 a 個提交，工作分支多了 b 個提交，共同起點之前（含起點）共有 base 個提交。合併規則如下：若 b=0，工作分支沒有新東西，結果是 up-to-date，主線提交數為 base+a；若 a=0 且 b>0，主線沒動過，可以直接快轉（fast-forward），主線提交數為 base+b，不產生合併提交；若 a>0 且 b>0，兩邊都前進過，需要一個合併提交，結果是 merge-commit，主線提交數為 base+a+b+1。",
  "inputSpec": "一行四個項目，以空白分隔：整數 base、整數 a（主線獨有的新提交數）、整數 b（工作分支獨有的新提交數）、工作分支名稱（只含小寫英文字母、數字與連字號）。",
  "outputSpec": "共四行：第一行「result: 」加上 up-to-date、fast-forward 或 merge-commit 其中之一；第二行固定「current: main」；第三行「branch: 」加上工作分支名稱；第四行「commits: 」加上合併後主線的提交總數。",
  "constraints": "0 ≤ base, a, b ≤ 10000。",
  "samples": [
   {
    "input": "10 0 3 shooter-tuning\n",
    "output": "result: fast-forward\ncurrent: main\nbranch: shooter-tuning\ncommits: 13\n"
   },
   {
    "input": "10 2 3 shooter-tuning\n",
    "output": "result: merge-commit\ncurrent: main\nbranch: shooter-tuning\ncommits: 16\n"
   }
  ],
  "tests": [
   {
    "input": "5 0 0 intake\n",
    "output": "result: up-to-date\ncurrent: main\nbranch: intake\ncommits: 5\n"
   },
   {
    "input": "5 4 0 intake\n",
    "output": "result: up-to-date\ncurrent: main\nbranch: intake\ncommits: 9\n"
   },
   {
    "input": "0 0 1 feature\n",
    "output": "result: fast-forward\ncurrent: main\nbranch: feature\ncommits: 1\n"
   },
   {
    "input": "100 1 1 arm-tuning\n",
    "output": "result: merge-commit\ncurrent: main\nbranch: arm-tuning\ncommits: 103\n"
   },
   {
    "input": "7 0 7 dev\n",
    "output": "result: fast-forward\ncurrent: main\nbranch: dev\ncommits: 14\n"
   },
   {
    "input": "10000 10000 10000 big-branch\n",
    "output": "result: merge-commit\ncurrent: main\nbranch: big-branch\ncommits: 30001\n"
   }
  ],
  "solution": "import java.util.*;\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        long base = sc.nextLong();\n        long a = sc.nextLong();\n        long b = sc.nextLong();\n        String name = sc.next();\n        String result;\n        long total;\n        if (b == 0) { result = \"up-to-date\"; total = base + a; }\n        else if (a == 0) { result = \"fast-forward\"; total = base + b; }\n        else { result = \"merge-commit\"; total = base + a + b + 1; }\n        System.out.println(\"result: \" + result);\n        System.out.println(\"current: main\");\n        System.out.println(\"branch: \" + name);\n        System.out.println(\"commits: \" + total);\n    }\n}\n"
 },
 {
  "id": "lesson-git-2-ex3",
  "title": "解決衝突，完成合併",
  "category": "wpilib",
  "difficulty": "中等",
  "tags": [
   "Git",
   "合併衝突",
   "暫存區"
  ],
  "kind": "logic",
  "statement": "合併時 Git 停下來，說有檔案衝突：你改了飛輪目標轉速，隊友改了同一行的射球條件。假設你已打開每個衝突檔案、刪掉衝突標記並存檔，剩下的是收尾步驟：把解決好的檔案逐一 git add 加入暫存區，全部加完後 git commit，合併才算完成。本題不執行真正的 Git，而是模擬這串操作指令的狀態變化。規則：add 某個衝突檔案會把它從未解決清單移除；add 不在清單中的檔案或重複 add 同一檔案都沒有效果；commit 只有在未解決清單為空時才成功並完成合併，否則失敗且狀態不變（之後仍可繼續操作）；合併完成後，後續所有指令都被忽略。",
  "inputSpec": "第一行整數 n，代表衝突檔案數量。第二行 n 個以空白分隔的檔案名稱（互不重複，不含空白）；n=0 時第二行為空行。第三行整數 m，代表操作指令數量。接下來 m 行，每行是「add 檔案名稱」或「commit」其中之一。",
  "outputSpec": "共四行：第一行「result: completed」或「result: incomplete」；第二行「remaining: 」加上尚未 add 的衝突檔案數量；第三行「files: 」加上尚未 add 的檔案名稱，依輸入順序以逗號分隔、不加空白，若沒有則輸出「files: none」；第四行「commits: 」加上成功提交次數（完成合併為 1，否則為 0）。",
  "constraints": "0 ≤ n ≤ 50；0 ≤ m ≤ 200；檔案名稱長度 1 到 50 個字元。",
  "samples": [
   {
    "input": "1\nRobot.java\n2\nadd Robot.java\ncommit\n",
    "output": "result: completed\nremaining: 0\nfiles: none\ncommits: 1\n"
   },
   {
    "input": "2\nRobot.java Shooter.java\n3\nadd Robot.java\ncommit\nadd Shooter.java\n",
    "output": "result: incomplete\nremaining: 0\nfiles: none\ncommits: 0\n"
   }
  ],
  "tests": [
   {
    "input": "2\nRobot.java Shooter.java\n4\ncommit\nadd Robot.java\nadd Shooter.java\ncommit\n",
    "output": "result: completed\nremaining: 0\nfiles: none\ncommits: 1\n"
   },
   {
    "input": "1\nRobot.java\n1\nadd Robot.java\n",
    "output": "result: incomplete\nremaining: 0\nfiles: none\ncommits: 0\n"
   },
   {
    "input": "2\nA.java B.java\n4\nadd C.java\nadd A.java\nadd A.java\ncommit\n",
    "output": "result: incomplete\nremaining: 1\nfiles: B.java\ncommits: 0\n"
   },
   {
    "input": "0\n\n1\ncommit\n",
    "output": "result: completed\nremaining: 0\nfiles: none\ncommits: 1\n"
   },
   {
    "input": "3\nA.java B.java C.java\n5\nadd B.java\nadd A.java\nadd C.java\ncommit\nadd A.java\n",
    "output": "result: completed\nremaining: 0\nfiles: none\ncommits: 1\n"
   },
   {
    "input": "1\nRobot.java\n0\n",
    "output": "result: incomplete\nremaining: 1\nfiles: Robot.java\ncommits: 0\n"
   }
  ],
  "solution": "import java.io.*;\nimport java.util.*;\npublic class Main {\n    public static void main(String[] args) throws Exception {\n        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));\n        int n = Integer.parseInt(br.readLine().trim());\n        String fileLine = br.readLine();\n        List<String> remaining = new ArrayList<>();\n        if (n > 0 && fileLine != null && !fileLine.trim().isEmpty()) {\n            for (String f : fileLine.trim().split(\"\\\\s+\")) remaining.add(f);\n        }\n        int m = Integer.parseInt(br.readLine().trim());\n        boolean completed = false;\n        int commits = 0;\n        for (int i = 0; i < m; i++) {\n            String op = br.readLine();\n            if (op == null || completed) continue;\n            String[] p = op.trim().split(\"\\\\s+\");\n            if (p[0].equals(\"add\") && p.length == 2) {\n                remaining.remove(p[1]);\n            } else if (p[0].equals(\"commit\")) {\n                if (remaining.isEmpty()) { completed = true; commits = 1; }\n            }\n        }\n        System.out.println(\"result: \" + (completed ? \"completed\" : \"incomplete\"));\n        System.out.println(\"remaining: \" + remaining.size());\n        System.out.println(\"files: \" + (remaining.isEmpty() ? \"none\" : String.join(\",\", remaining)));\n        System.out.println(\"commits: \" + commits);\n    }\n}\n"
 },
 {
  "id": "lesson-wpilib-2-ex1",
  "title": "用搖桿驅動底盤",
  "category": "wpilib",
  "difficulty": "簡單",
  "tags": [
   "搖桿",
   "差速驅動",
   "正負號"
  ],
  "kind": "logic",
  "statement": "底盤已接好左右馬達與差速驅動，搖桿插在零號埠。搖桿的原始讀值有個陷阱：往前推時 Y 軸讀值是負的，往右推時 X 軸讀值是正的。程式要先處理正負號：前進量 forward = -getY()（往前推得到正值），轉向量 turn = -getX()（往右推得到負值，配合 arcadeDrive 的轉向慣例），再交給 drive.arcadeDrive(forward, turn)。本題不執行 WPILib，而是模擬連續多個週期的搖桿讀值轉換：給你每個週期的原始 X、Y，請輸出轉換後的 forward 與 turn。",
  "inputSpec": "第一行整數 n，代表週期數。接下來 n 行，每行兩個小數 x y，分別是搖桿原始 X 軸與 Y 軸讀值，範圍都在 -1.0 到 1.0 之間。",
  "outputSpec": "輸出 n 行，每行兩個小數 forward turn，以空白分隔，固定輸出小數點後 2 位（四捨五入）。結果為 0 時輸出 0.00，不要輸出 -0.00。",
  "constraints": "1 ≤ n ≤ 1000；-1.0 ≤ x, y ≤ 1.0，輸入至多小數點後 2 位。",
  "samples": [
   {
    "input": "1\n0.00 -1.00\n",
    "output": "1.00 0.00\n"
   },
   {
    "input": "2\n0.50 -0.80\n-0.30 0.20\n",
    "output": "0.80 -0.50\n-0.20 0.30\n"
   }
  ],
  "tests": [
   {
    "input": "1\n0.00 0.00\n",
    "output": "0.00 0.00\n"
   },
   {
    "input": "1\n1.00 1.00\n",
    "output": "-1.00 -1.00\n"
   },
   {
    "input": "1\n-1.00 -1.00\n",
    "output": "1.00 1.00\n"
   },
   {
    "input": "3\n0.25 0.00\n0.00 0.75\n-0.60 -0.40\n",
    "output": "0.00 -0.25\n-0.75 0.00\n0.40 0.60\n"
   },
   {
    "input": "2\n0.10 -0.10\n-0.10 0.10\n",
    "output": "0.10 -0.10\n-0.10 0.10\n"
   },
   {
    "input": "4\n1.00 0.00\n-1.00 0.00\n0.00 1.00\n0.00 -1.00\n",
    "output": "0.00 -1.00\n0.00 1.00\n-1.00 0.00\n1.00 0.00\n"
   }
  ],
  "solution": "import java.util.*;\npublic class Main {\n    static String fmt(double v) {\n        String s = String.format(Locale.US, \"%.2f\", v);\n        return s.equals(\"-0.00\") ? \"0.00\" : s;\n    }\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        StringBuilder sb = new StringBuilder();\n        for (int i = 0; i < n; i++) {\n            double x = sc.nextDouble();\n            double y = sc.nextDouble();\n            sb.append(fmt(-y)).append(' ').append(fmt(-x)).append('\\n');\n        }\n        System.out.print(sb);\n    }\n}\n"
 },
 {
  "id": "lesson-wpilib-2-ex2",
  "title": "限制馬達速度並加上死區",
  "category": "wpilib",
  "difficulty": "簡單",
  "tags": [
   "馬達",
   "死區",
   "速度限制"
  ],
  "kind": "logic",
  "statement": "駕駛員的手有時會抖，搖桿放開後也可能停在很小的數值，機器人會慢慢蠕動。程式用兩層保護處理要交給馬達的速度：先用 MathUtil.clamp 把速度限制在 -1.0 到 1.0 之間，再套用死區——絕對值小於 0.05 的值直接當作 0（恰好等於 0.05 或 -0.05 時不歸零，保留原值），最後把同一個結果交給左右兩顆馬達。本題不執行 WPILib，而是模擬這段速度處理邏輯：給你多個原始速度，請輸出處理後左右馬達各自收到的值。",
  "inputSpec": "第一行整數 n，代表速度數量。接下來 n 個小數（以空白或換行分隔），是依序要處理的原始速度。",
  "outputSpec": "輸出 n 行，每行兩個小數 left right，以空白分隔，兩者相同（左右馬達收到同一個處理後的值），固定輸出小數點後 3 位（四捨五入）。結果為 0 時輸出 0.000，不要輸出 -0.000。",
  "constraints": "1 ≤ n ≤ 1000；原始速度介於 -10.0 到 10.0 之間，至多小數點後 3 位。",
  "samples": [
   {
    "input": "3\n0.50 0.03 1.50\n",
    "output": "0.500 0.500\n0.000 0.000\n1.000 1.000\n"
   },
   {
    "input": "2\n-0.80 -0.04\n",
    "output": "-0.800 -0.800\n0.000 0.000\n"
   }
  ],
  "tests": [
   {
    "input": "1\n0.00\n",
    "output": "0.000 0.000\n"
   },
   {
    "input": "2\n0.05 -0.05\n",
    "output": "0.050 0.050\n-0.050 -0.050\n"
   },
   {
    "input": "2\n0.049 -0.049\n",
    "output": "0.000 0.000\n0.000 0.000\n"
   },
   {
    "input": "2\n2.00 -2.00\n",
    "output": "1.000 1.000\n-1.000 -1.000\n"
   },
   {
    "input": "3\n1.00 -1.00 0.051\n",
    "output": "1.000 1.000\n-1.000 -1.000\n0.051 0.051\n"
   },
   {
    "input": "4\n0.00 0.01 -0.01 0.99\n",
    "output": "0.000 0.000\n0.000 0.000\n0.000 0.000\n0.990 0.990\n"
   }
  ],
  "solution": "import java.util.*;\npublic class Main {\n    static String fmt(double v) {\n        String s = String.format(Locale.US, \"%.3f\", v);\n        return s.equals(\"-0.000\") ? \"0.000\" : s;\n    }\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        StringBuilder sb = new StringBuilder();\n        for (int i = 0; i < n; i++) {\n            double speed = sc.nextDouble();\n            double limited = Math.max(-1.0, Math.min(1.0, speed));\n            if (Math.abs(limited) < 0.05) limited = 0.0;\n            sb.append(fmt(limited)).append(' ').append(fmt(limited)).append('\\n');\n        }\n        System.out.print(sb);\n    }\n}\n"
 },
 {
  "id": "lesson-wpilib-3-ex1",
  "title": "按鈕綁定射球",
  "category": "wpilib",
  "difficulty": "簡單",
  "tags": [
   "按鈕",
   "onTrue",
   "邊緣觸發"
  ],
  "kind": "logic",
  "statement": "駕駛員希望按一下搖桿扳機就射一顆球，放開後不要繼續射。程式用 JoystickButton 的 onTrue 綁定射球指令：它只在按鈕由放開變成按下的那一刻（上升邊緣）觸發一次，按住不放不會重複觸發，放開也不會觸發。本題不執行 WPILib，而是模擬連續多個週期的按鈕狀態：給你每個週期按鈕是按下（1）或放開（0），請算出射球指令被觸發幾次、分別在哪些週期。開始前按鈕視為放開（0），所以第一個週期就是 1 也算一次觸發。",
  "inputSpec": "第一行整數 n，代表週期數。第二行 n 個以空白分隔的整數，每個是 0（放開）或 1（按下），依週期順序排列。",
  "outputSpec": "第一行輸出觸發總次數。第二行輸出每次觸發的週期編號（從 1 開始），以空白分隔；若從未觸發，第二行輸出 none。",
  "constraints": "1 ≤ n ≤ 10000。",
  "samples": [
   {
    "input": "6\n0 1 1 0 1 0\n",
    "output": "2\n2 5\n"
   },
   {
    "input": "5\n0 0 0 0 0\n",
    "output": "0\nnone\n"
   }
  ],
  "tests": [
   {
    "input": "1\n1\n",
    "output": "1\n1\n"
   },
   {
    "input": "1\n0\n",
    "output": "0\nnone\n"
   },
   {
    "input": "4\n1 1 1 1\n",
    "output": "1\n1\n"
   },
   {
    "input": "6\n1 0 1 0 1 0\n",
    "output": "3\n1 3 5\n"
   },
   {
    "input": "7\n0 0 1 1 1 0 1\n",
    "output": "2\n3 7\n"
   },
   {
    "input": "8\n0 1 0 0 1 1 0 0\n",
    "output": "2\n2 5\n"
   }
  ],
  "solution": "import java.util.*;\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        int prev = 0;\n        List<Integer> idx = new ArrayList<>();\n        for (int i = 1; i <= n; i++) {\n            int s = sc.nextInt();\n            if (prev == 0 && s == 1) idx.add(i);\n            prev = s;\n        }\n        System.out.println(idx.size());\n        if (idx.isEmpty()) {\n            System.out.println(\"none\");\n        } else {\n            StringBuilder sb = new StringBuilder();\n            for (int i = 0; i < idx.size(); i++) {\n                if (i > 0) sb.append(' ');\n                sb.append(idx.get(i));\n            }\n            System.out.println(sb);\n        }\n    }\n}\n"
 },
 {
  "id": "lesson-wpilib-3-ex2",
  "title": "用儀表板調射手速度",
  "category": "wpilib",
  "difficulty": "中等",
  "tags": [
   "SmartDashboard",
   "調參",
   "就緒狀態"
  ],
  "kind": "logic",
  "statement": "射手速度每次都要重新編譯才能改，太花時間，所以程式用 SmartDashboard 調參：啟動時先 putNumber 放上預設速度 0.5，每個週期再用 getNumber 讀回（讀不到時用預設值 0.5），把讀到的速度限制在 0.0 到 1.0 之間後交給射手，並把目前速度與是否就緒（速度大於或等於 0.80 就算就緒，恰好 0.80 也算）顯示回儀表板。本題不執行 WPILib，而是模擬這個調參循環：儀表板上的值一開始是啟動時放的 0.5；每個週期，使用者可能改了儀表板上的值、沒改、或把該項目刪掉（之後就讀不到、要用預設值，直到使用者重新設定）。請輸出每個週期射手實際收到的速度與就緒狀態。",
  "inputSpec": "第一行整數 n，代表週期數。接下來 n 行，每行一個整數 op 與一個小數 value：op=1 代表使用者把儀表板的值改成 value；op=0 代表沒改（value 忽略）；op=-1 代表項目被刪除（value 忽略）。",
  "outputSpec": "輸出 n 行，每行先輸出射手實際收到的速度（限制在 0.0 到 1.0 之間後的值），固定小數點後 2 位，再以空白分隔輸出就緒狀態 true 或 false（速度 ≥ 0.80 為 true）。",
  "constraints": "1 ≤ n ≤ 1000；op 只會是 -1、0、1；value 介於 -5.0 到 5.0 之間，至多小數點後 2 位。",
  "samples": [
   {
    "input": "3\n0 0.00\n1 0.85\n0 0.00\n",
    "output": "0.50 false\n0.85 true\n0.85 true\n"
   },
   {
    "input": "2\n1 0.60\n-1 0.00\n",
    "output": "0.60 false\n0.50 false\n"
   }
  ],
  "tests": [
   {
    "input": "1\n0 0.00\n",
    "output": "0.50 false\n"
   },
   {
    "input": "2\n1 0.80\n1 0.79\n",
    "output": "0.80 true\n0.79 false\n"
   },
   {
    "input": "2\n1 1.50\n1 -0.20\n",
    "output": "1.00 true\n0.00 false\n"
   },
   {
    "input": "4\n1 0.90\n-1 0.00\n0 0.00\n1 0.85\n",
    "output": "0.90 true\n0.50 false\n0.50 false\n0.85 true\n"
   },
   {
    "input": "3\n-1 0.00\n0 0.00\n1 1.00\n",
    "output": "0.50 false\n0.50 false\n1.00 true\n"
   },
   {
    "input": "3\n1 0.00\n0 0.00\n1 0.81\n",
    "output": "0.00 false\n0.00 false\n0.81 true\n"
   }
  ],
  "solution": "import java.util.*;\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        Double stored = 0.5;\n        StringBuilder sb = new StringBuilder();\n        for (int i = 0; i < n; i++) {\n            int op = sc.nextInt();\n            double value = sc.nextDouble();\n            if (op == 1) stored = value;\n            else if (op == -1) stored = null;\n            double read = (stored == null) ? 0.5 : stored;\n            double speed = Math.max(0.0, Math.min(1.0, read));\n            sb.append(String.format(Locale.US, \"%.2f\", speed))\n              .append(' ').append(speed >= 0.80).append('\\n');\n        }\n        System.out.print(sb);\n    }\n}\n"
 },
 {
  "id": "lesson-command-1-ex1",
  "title": "寫一個會自己停的取球指令",
  "category": "command",
  "difficulty": "簡單",
  "tags": [
   "Command 生命週期",
   "isFinished",
   "感測器狀態"
  ],
  "statement": "本題模擬 WPILib 取球指令 IntakeCommand 的生命週期（不需真的跑 WPILib）。指令開始後，每個週期先在 execute() 讓取球機構運轉一次（collect），接著檢查 isFinished()：感測器回報拿到球（hasBall 為真）時指令就結束，結束時 end() 會讓取球機構停下來（stop），之後的感測器數值不再被讀取。如果所有週期都沒拿到球，指令仍在執行中，end() 尚未被呼叫，取球機構不會被停下。請依序模擬每個週期，輸出指令實際運轉的週期數、是否已結束、是否已停下取球機構。",
  "inputSpec": "第一行整數 n，代表要模擬的週期數。若 n > 0，第二行有 n 個整數，每個是 0 或 1，依序代表每個週期感測器是否回報拿到球（1 = 拿到球，0 = 還沒）。若 n = 0，沒有第二行。",
  "outputSpec": "輸出一行三個整數，以空白分隔：實際運轉的週期數、是否已結束（1 = 是，0 = 否）、是否已停下取球機構（1 = 是，0 = 否）。",
  "constraints": "0 <= n <= 10000；感測器數值只會是 0 或 1。",
  "samples": [
   {
    "input": "5\n0 0 1 0 1\n",
    "output": "3 1 1\n"
   },
   {
    "input": "4\n0 0 0 0\n",
    "output": "4 0 0\n"
   }
  ],
  "tests": [
   {
    "input": "0\n",
    "output": "0 0 0\n"
   },
   {
    "input": "1\n1\n",
    "output": "1 1 1\n"
   },
   {
    "input": "1\n0\n",
    "output": "1 0 0\n"
   },
   {
    "input": "6\n0 0 0 0 0 1\n",
    "output": "6 1 1\n"
   },
   {
    "input": "7\n1 0 0 0 0 0 0\n",
    "output": "1 1 1\n"
   },
   {
    "input": "10\n0 0 0 0 0 0 0 0 0 0\n",
    "output": "10 0 0\n"
   },
   {
    "input": "3\n0 1 1\n",
    "output": "2 1 1\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        int cycles = 0;\n        int finished = 0;\n        for (int i = 0; i < n; i++) {\n            int hasBall = sc.nextInt();\n            if (finished == 1) {\n                continue;\n            }\n            cycles++;\n            if (hasBall == 1) {\n                finished = 1;\n            }\n        }\n        int stopped = finished;\n        System.out.println(cycles + \" \" + finished + \" \" + stopped);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-command-1-ex2",
  "title": "射手預熱指令：轉速到了才結束",
  "category": "command",
  "difficulty": "簡單",
  "tags": [
   "initialize",
   "isFinished",
   "容許誤差"
  ],
  "statement": "本題模擬 WPILib 射手預熱指令 SpinUpCommand 的生命週期（不需真的跑 WPILib）。指令開始時，initialize() 只做一次：把射手目標轉速設為輸入的目標值（setRpm）。之後每個週期讀到一個目前轉速讀數，並檢查 isFinished() 是否成立：isAtSpeed() 的定義是目前轉速與目標轉速的差距絕對值不超過 50 RPM（含剛好差 50），轉速太低或太高都不算到達。一旦到達，指令立刻結束，之後的讀數不再被讀取；若所有讀數都沒到達，指令仍在執行中。即使沒有任何週期讀數，initialize() 仍會先執行一次、目標轉速仍會被設定。請輸出指令等待的週期數、是否已結束、以及被設定的目標轉速。",
  "inputSpec": "第一行兩個整數：目標轉速 target 與週期數 n。若 n > 0，第二行有 n 個整數，依序代表每個週期的目前轉速讀數（RPM）。若 n = 0，沒有第二行。",
  "outputSpec": "輸出一行三個整數，以空白分隔：等待的週期數、是否已結束（1 = 是，0 = 否）、被設定的目標轉速。",
  "constraints": "0 <= target <= 6000；0 <= n <= 10000；每個轉速讀數介於 -6000 與 6000 之間（含）。到達的判定為 |目前轉速 - target| <= 50。",
  "samples": [
   {
    "input": "3500 5\n0 1200 2600 3400 3490\n",
    "output": "5 1 3500\n"
   },
   {
    "input": "3500 4\n3600 3560 3551 3550\n",
    "output": "4 1 3500\n"
   }
  ],
  "tests": [
   {
    "input": "3000 0\n",
    "output": "0 0 3000\n"
   },
   {
    "input": "3500 3\n3450 0 0\n",
    "output": "1 1 3500\n"
   },
   {
    "input": "3500 4\n3700 3600 3551 3800\n",
    "output": "4 0 3500\n"
   },
   {
    "input": "2000 4\n-500 0 1000 2000\n",
    "output": "4 1 2000\n"
   },
   {
    "input": "0 1\n50\n",
    "output": "1 1 0\n"
   },
   {
    "input": "0 2\n51 -50\n",
    "output": "2 1 0\n"
   },
   {
    "input": "6000 3\n5000 5949 5950\n",
    "output": "3 1 6000\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int target = sc.nextInt();\n        int n = sc.nextInt();\n        int cycles = 0;\n        int finished = 0;\n        for (int i = 0; i < n; i++) {\n            int rpm = sc.nextInt();\n            if (finished == 1) {\n                continue;\n            }\n            cycles++;\n            if (Math.abs(rpm - target) <= 50) {\n                finished = 1;\n            }\n        }\n        System.out.println(cycles + \" \" + finished + \" \" + target);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-command-1-ex3",
  "title": "結束時一定要停下來",
  "category": "command",
  "difficulty": "中等",
  "tags": [
   "Timer",
   "end 收尾",
   "中斷處理"
  ],
  "statement": "本題模擬 WPILib 向前開兩秒指令 DriveForwardCommand 的生命週期（不需真的跑 WPILib）。排程器每個週期為 0.02 秒：每個週期 execute() 讓底盤以 0.5 的速度向前開，週期結束時經過時間增加 0.02 秒；isFinished() 在經過時間達到 2.0 秒時成立（也就是第 100 個週期執行完）。另一個指令可能在某個週期開始前打斷它：若中斷發生在第 k 個週期開始前（k 介於 1 與 100 之間含），該週期的 execute() 不會執行，指令以被中斷的方式結束。不論正常結束還是被中斷，end() 都會執行並讓底盤停下來，最終速度一律為 0。若中斷週期大於 100，指令早已正常結束，中斷不會發生。請模擬並輸出結果。",
  "inputSpec": "一行整數 interruptCycle：0 代表沒有中斷；大於 0 代表在第 interruptCycle 個週期開始前被打斷（週期編號從 1 開始）。",
  "outputSpec": "輸出一行四個值，以空白分隔：實際執行的週期數（整數）、經過時間（秒，固定小數點後兩位）、是否被中斷（1 = 是，0 = 否）、結束後底盤的最終速度（固定小數點後兩位）。",
  "constraints": "0 <= interruptCycle <= 1000000。每個週期 0.02 秒，目標時間 2.0 秒，因此正常結束需要執行滿 100 個週期。",
  "samples": [
   {
    "input": "0\n",
    "output": "100 2.00 0 0.00\n"
   },
   {
    "input": "51\n",
    "output": "50 1.00 1 0.00\n"
   }
  ],
  "tests": [
   {
    "input": "1\n",
    "output": "0 0.00 1 0.00\n"
   },
   {
    "input": "2\n",
    "output": "1 0.02 1 0.00\n"
   },
   {
    "input": "26\n",
    "output": "25 0.50 1 0.00\n"
   },
   {
    "input": "100\n",
    "output": "99 1.98 1 0.00\n"
   },
   {
    "input": "101\n",
    "output": "100 2.00 0 0.00\n"
   },
   {
    "input": "1000\n",
    "output": "100 2.00 0 0.00\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        long interruptCycle = sc.nextLong();\n        int executed;\n        int interrupted;\n        if (interruptCycle >= 1 && interruptCycle <= 100) {\n            executed = (int) interruptCycle - 1;\n            interrupted = 1;\n        } else {\n            executed = 100;\n            interrupted = 0;\n        }\n        double elapsed = executed * 0.02;\n        System.out.printf(Locale.ROOT, \"%d %.2f %d %.2f%n\",\n                executed, elapsed, interrupted, 0.0);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-command-2-ex1",
  "title": "自動流程：先開過去，再射球",
  "category": "command",
  "difficulty": "簡單",
  "tags": [
   "SequentialCommandGroup",
   "依序執行",
   "WaitCommand"
  ],
  "statement": "本題模擬 WPILib 依序群組 SequentialCommandGroup 的執行時間（不需真的跑 WPILib）。自動流程依序包含三步：先向前開到射擊位置（DriveCommand），接著等待 0.5 秒讓射手準備（WaitCommand(0.5)），最後射球（ShootCommand）。依序群組中每一步必須等前一步完全結束才開始，不會重疊。已知向前開與射球各需要的秒數，請輸出每一步的開始時間（以流程開始為 0 秒）與整個流程的總時間。",
  "inputSpec": "一行兩個小數：向前開需要的秒數 driveTime 與射球需要的秒數 shootTime。等待時間固定為 0.5 秒。",
  "outputSpec": "輸出四行，依序為「DRIVE 開始時間」、「WAIT 開始時間」、「SHOOT 開始時間」、「TOTAL 總時間」，時間單位為秒，固定小數點後兩位。",
  "constraints": "0 <= driveTime, shootTime <= 60，輸入至多小數點後兩位。",
  "samples": [
   {
    "input": "2.00 1.00\n",
    "output": "DRIVE 0.00\nWAIT 2.00\nSHOOT 2.50\nTOTAL 3.50\n"
   },
   {
    "input": "0.00 0.00\n",
    "output": "DRIVE 0.00\nWAIT 0.00\nSHOOT 0.50\nTOTAL 0.50\n"
   }
  ],
  "tests": [
   {
    "input": "1.25 0.75\n",
    "output": "DRIVE 0.00\nWAIT 1.25\nSHOOT 1.75\nTOTAL 2.50\n"
   },
   {
    "input": "0.00 2.50\n",
    "output": "DRIVE 0.00\nWAIT 0.00\nSHOOT 0.50\nTOTAL 3.00\n"
   },
   {
    "input": "3.50 0.00\n",
    "output": "DRIVE 0.00\nWAIT 3.50\nSHOOT 4.00\nTOTAL 4.00\n"
   },
   {
    "input": "10.25 5.75\n",
    "output": "DRIVE 0.00\nWAIT 10.25\nSHOOT 10.75\nTOTAL 16.50\n"
   },
   {
    "input": "0.25 0.25\n",
    "output": "DRIVE 0.00\nWAIT 0.25\nSHOOT 0.75\nTOTAL 1.00\n"
   },
   {
    "input": "60.00 60.00\n",
    "output": "DRIVE 0.00\nWAIT 60.00\nSHOOT 60.50\nTOTAL 120.50\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double driveTime = sc.nextDouble();\n        double shootTime = sc.nextDouble();\n        double waitStart = driveTime;\n        double shootStart = driveTime + 0.5;\n        double total = shootStart + shootTime;\n        System.out.printf(Locale.ROOT, \"DRIVE %.2f%n\", 0.0);\n        System.out.printf(Locale.ROOT, \"WAIT %.2f%n\", waitStart);\n        System.out.printf(Locale.ROOT, \"SHOOT %.2f%n\", shootStart);\n        System.out.printf(Locale.ROOT, \"TOTAL %.2f%n\", total);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-command-2-ex2",
  "title": "邊開邊取球：截止群組",
  "category": "command",
  "difficulty": "中等",
  "tags": [
   "ParallelDeadlineGroup",
   "截止群組",
   "中斷"
  ],
  "statement": "本題模擬 WPILib 截止群組 ParallelDeadlineGroup 的執行時間（不需真的跑 WPILib）。群組同時執行兩個指令：向前開（DriveCommand）是主角（deadline），取球（IntakeCommand）是配角，兩者都在時間 0 同時開始。主角一結束，整個群組立刻結束：若取球在此之前（或剛好同時）已經自己結束，它是正常完成；若取球還沒結束（包含永遠不會自己結束的情況），它會被取消中斷。取球結束得再早，群組也要等主角結束才結束。請輸出群組總時間、取球實際運轉的時間，以及取球最後是正常完成還是被中斷。",
  "inputSpec": "一行兩個數：向前開需要的秒數 driveTime，與取球需要的秒數 intakeTime。intakeTime 為 -1 代表取球永遠不會自己結束（例如一直沒拿到球）。",
  "outputSpec": "輸出一行：群組總時間、取球實際運轉時間（皆為秒，固定小數點後兩位），以及取球狀態 FINISHED（正常完成）或 INTERRUPTED（被中斷），以空白分隔。",
  "constraints": "0 <= driveTime <= 60；intakeTime 為 -1，或介於 0 與 60 之間；小數至多小數點後兩位。取球與主角剛好同時結束時，視為取球正常完成。",
  "samples": [
   {
    "input": "4.00 1.50\n",
    "output": "4.00 1.50 FINISHED\n"
   },
   {
    "input": "3.00 -1\n",
    "output": "3.00 3.00 INTERRUPTED\n"
   }
  ],
  "tests": [
   {
    "input": "2.50 2.50\n",
    "output": "2.50 2.50 FINISHED\n"
   },
   {
    "input": "2.00 5.00\n",
    "output": "2.00 2.00 INTERRUPTED\n"
   },
   {
    "input": "0.00 0.00\n",
    "output": "0.00 0.00 FINISHED\n"
   },
   {
    "input": "0.00 1.00\n",
    "output": "0.00 0.00 INTERRUPTED\n"
   },
   {
    "input": "0.00 -1\n",
    "output": "0.00 0.00 INTERRUPTED\n"
   },
   {
    "input": "5.25 5.50\n",
    "output": "5.25 5.25 INTERRUPTED\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double driveTime = sc.nextDouble();\n        double intakeTime = sc.nextDouble();\n        double intakeRun;\n        String status;\n        if (intakeTime >= 0 && intakeTime <= driveTime) {\n            intakeRun = intakeTime;\n            status = \"FINISHED\";\n        } else {\n            intakeRun = driveTime;\n            status = \"INTERRUPTED\";\n        }\n        System.out.printf(Locale.ROOT, \"%.2f %.2f %s%n\",\n                driveTime, intakeRun, status);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-command-2-ex3",
  "title": "取球加上時間上限：競速群組",
  "category": "command",
  "difficulty": "簡單",
  "tags": [
   "ParallelRaceGroup",
   "競速群組",
   "時間上限"
  ],
  "statement": "本題模擬 WPILib 競速群組 ParallelRaceGroup 的執行時間（不需真的跑 WPILib）。群組同時執行取球指令與一個 3 秒的等待指令（WaitCommand(3)），兩者都在時間 0 同時開始，誰先結束整個群組就結束。取球會在拿到球的時刻結束；若一直沒拿到球，3 秒一到等待指令結束，群組也跟著結束，不會卡住後面的流程。若拿到球的時刻剛好是 3.00 秒，視為取球先結束（取球在群組中排在等待指令之前檢查）。請輸出群組總時間與結束原因。",
  "inputSpec": "一行一個數 ballTime：拿到球的時刻（秒）。-1 代表永遠拿不到球。",
  "outputSpec": "輸出一行：群組總時間（秒，固定小數點後兩位）與結束原因，BALL 代表因為拿到球而結束，TIMEOUT 代表因為 3 秒時間上限到而結束，以空白分隔。",
  "constraints": "ballTime 為 -1，或介於 0 與 60 之間；小數至多小數點後兩位。ballTime 剛好等於 3.00 時原因為 BALL。",
  "samples": [
   {
    "input": "1.25\n",
    "output": "1.25 BALL\n"
   },
   {
    "input": "-1\n",
    "output": "3.00 TIMEOUT\n"
   }
  ],
  "tests": [
   {
    "input": "0.00\n",
    "output": "0.00 BALL\n"
   },
   {
    "input": "3.00\n",
    "output": "3.00 BALL\n"
   },
   {
    "input": "3.01\n",
    "output": "3.00 TIMEOUT\n"
   },
   {
    "input": "2.99\n",
    "output": "2.99 BALL\n"
   },
   {
    "input": "60.00\n",
    "output": "3.00 TIMEOUT\n"
   },
   {
    "input": "0.50\n",
    "output": "0.50 BALL\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double ballTime = sc.nextDouble();\n        if (ballTime >= 0 && ballTime <= 3.0) {\n            System.out.printf(Locale.ROOT, \"%.2f BALL%n\", ballTime);\n        } else {\n            System.out.printf(Locale.ROOT, \"%.2f TIMEOUT%n\", 3.0);\n        }\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-command-3-ex1",
  "title": "預設開車，按鈕射球",
  "category": "command",
  "difficulty": "中等",
  "tags": [
   "預設指令",
   "Trigger onTrue",
   "搖桿正負號"
  ],
  "statement": "本題模擬 WPILib RobotContainer 中底盤預設指令與射球按鈕綁定的行為（不需真的跑 WPILib）。底盤的預設指令每個週期都執行 arcadeDrive(-leftY, -rightX)：左搖桿往前推 leftY 是負值，取負號後前進速度為正；右搖桿往右推 rightX 是正值，取負號後轉向為負（往右轉）。射球按鈕用 onTrue 綁定：只有在按鈕由放開變成按下的那個週期（上升邊緣）才啟動一次射球指令，按住不放不會重複啟動。開始模擬前按鈕視為放開狀態。射球指令使用的是射手機構，與底盤不同，因此不會打斷底盤預設指令，預設指令每個週期照常執行。請逐週期輸出前進速度、轉向速度與該週期是否啟動射球，最後輸出射球總啟動次數。",
  "inputSpec": "第一行整數 n，代表週期數。接下來 n 行，每行依序是左搖桿 Y 值 leftY、右搖桿 X 值 rightX（小數）與射球按鈕狀態（1 = 按下，0 = 放開）。",
  "outputSpec": "每個週期輸出一行：前進速度（-leftY）、轉向速度（-rightX），皆固定小數點後兩位（0 要輸出 0.00，不可輸出 -0.00），以及該週期是否啟動射球（1 = 是，0 = 否），以空白分隔。最後一行輸出射球總啟動次數（整數）。若 n = 0，只輸出總次數那一行。",
  "constraints": "0 <= n <= 10000；-1 <= leftY, rightX <= 1，輸入至多小數點後兩位；按鈕狀態只會是 0 或 1。",
  "samples": [
   {
    "input": "4\n-0.50 0.25 0\n-0.50 0.25 1\n0.00 0.00 1\n0.75 -1.00 0\n",
    "output": "0.50 -0.25 0\n0.50 -0.25 1\n0.00 0.00 0\n-0.75 1.00 0\n1\n"
   },
   {
    "input": "3\n0.00 0.00 1\n0.00 0.00 1\n0.00 0.00 1\n",
    "output": "0.00 0.00 1\n0.00 0.00 0\n0.00 0.00 0\n1\n"
   }
  ],
  "tests": [
   {
    "input": "0\n",
    "output": "0\n"
   },
   {
    "input": "7\n0.00 0.00 0\n0.00 0.00 1\n0.00 0.00 0\n0.00 0.00 1\n0.00 0.00 1\n0.00 0.00 0\n0.00 0.00 1\n",
    "output": "0.00 0.00 0\n0.00 0.00 1\n0.00 0.00 0\n0.00 0.00 1\n0.00 0.00 0\n0.00 0.00 0\n0.00 0.00 1\n3\n"
   },
   {
    "input": "2\n1.00 -1.00 0\n-1.00 1.00 0\n",
    "output": "-1.00 1.00 0\n1.00 -1.00 0\n0\n"
   },
   {
    "input": "3\n0.50 -0.50 0\n0.50 -0.50 0\n0.50 -0.50 0\n",
    "output": "-0.50 0.50 0\n-0.50 0.50 0\n-0.50 0.50 0\n0\n"
   },
   {
    "input": "2\n-0.25 0.00 1\n-0.25 0.00 0\n",
    "output": "0.25 0.00 1\n0.25 0.00 0\n1\n"
   },
   {
    "input": "5\n0.00 0.00 1\n0.00 0.00 0\n0.00 0.00 1\n0.00 0.00 0\n0.00 0.00 1\n",
    "output": "0.00 0.00 1\n0.00 0.00 0\n0.00 0.00 1\n0.00 0.00 0\n0.00 0.00 1\n3\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        int prevButton = 0;\n        int totalShots = 0;\n        for (int i = 0; i < n; i++) {\n            double leftY = sc.nextDouble();\n            double rightX = sc.nextDouble();\n            int button = sc.nextInt();\n            double forward = -leftY;\n            double rotation = -rightX;\n            if (forward == 0) {\n                forward = 0;\n            }\n            if (rotation == 0) {\n                rotation = 0;\n            }\n            int shootStarted = (button == 1 && prevButton == 0) ? 1 : 0;\n            totalShots += shootStarted;\n            prevButton = button;\n            System.out.printf(Locale.ROOT, \"%.2f %.2f %d%n\",\n                    forward, rotation, shootStarted);\n        }\n        System.out.println(totalShots);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-command-3-ex2",
  "title": "按住才取球，放開就停",
  "category": "command",
  "difficulty": "中等",
  "tags": [
   "Trigger",
   "whileTrue",
   "onFalse"
  ],
  "statement": "本題模擬 WPILib Trigger 按鈕綁定的行為（不需真的跑 WPILib）：取球按鈕用 whileTrue 綁定取球指令，並用 onFalse 綁定讓取球機構停下來的立即指令。每個週期先讀取按鈕狀態再決定行為，規則如下：按鈕由放開變成按下的週期（上升邊緣），取球指令啟動並在該週期運轉；按鈕持續按住的週期，取球指令繼續運轉；按鈕由按下變成放開的週期（下降邊緣），取球指令在該週期運轉前就被取消，且停下指令在該週期執行一次；按鈕持續放開的週期，什麼都不發生，停下指令不會重複執行。開始模擬前按鈕視為放開狀態；模擬結束時若按鈕仍按住，取球指令仍在運轉，停下指令尚未執行。請逐週期輸出取球是否運轉與該週期是否執行停下指令，最後輸出統計。",
  "inputSpec": "第一行整數 n，代表週期數。若 n > 0，第二行有 n 個整數，每個是 0 或 1，依序代表每個週期的按鈕狀態（1 = 按下，0 = 放開）。若 n = 0，沒有第二行。",
  "outputSpec": "每個週期輸出一行兩個整數：該週期取球是否運轉（1 = 是，0 = 否）、該週期是否執行停下指令（1 = 是，0 = 否），以空白分隔。最後一行輸出三個整數：取球指令啟動次數、停下指令執行次數、取球總運轉週期數。若 n = 0，只輸出最後統計那一行。",
  "constraints": "0 <= n <= 10000；按鈕狀態只會是 0 或 1。",
  "samples": [
   {
    "input": "6\n0 1 1 1 0 0\n",
    "output": "0 0\n1 0\n1 0\n1 0\n0 1\n0 0\n1 1 3\n"
   },
   {
    "input": "4\n1 1 0 1\n",
    "output": "1 0\n1 0\n0 1\n1 0\n2 1 3\n"
   }
  ],
  "tests": [
   {
    "input": "0\n",
    "output": "0 0 0\n"
   },
   {
    "input": "4\n0 0 0 0\n",
    "output": "0 0\n0 0\n0 0\n0 0\n0 0 0\n"
   },
   {
    "input": "3\n1 1 1\n",
    "output": "1 0\n1 0\n1 0\n1 0 3\n"
   },
   {
    "input": "4\n1 0 1 0\n",
    "output": "1 0\n0 1\n1 0\n0 1\n2 2 2\n"
   },
   {
    "input": "3\n0 0 1\n",
    "output": "0 0\n0 0\n1 0\n1 0 1\n"
   },
   {
    "input": "4\n1 0 0 0\n",
    "output": "1 0\n0 1\n0 0\n0 0\n1 1 1\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        int prevButton = 0;\n        int running = 0;\n        int starts = 0;\n        int stops = 0;\n        int runCycles = 0;\n        for (int i = 0; i < n; i++) {\n            int button = sc.nextInt();\n            int stopExecuted = 0;\n            if (button == 1 && prevButton == 0) {\n                running = 1;\n                starts++;\n            } else if (button == 0 && prevButton == 1) {\n                running = 0;\n                stopExecuted = 1;\n                stops++;\n            }\n            if (running == 1) {\n                runCycles++;\n            }\n            System.out.println(running + \" \" + stopExecuted);\n            prevButton = button;\n        }\n        System.out.println(starts + \" \" + stops + \" \" + runCycles);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-command-3-ex3",
  "title": "緊急停止：取消所有指令",
  "category": "command",
  "difficulty": "中等",
  "tags": [
   "指令排程",
   "觸發器",
   "狀態模擬"
  ],
  "statement": "比賽中如果機器人行為異常，駕駛要能立刻讓所有指令停下來。原課程的做法是把一個按鈕綁到 Trigger.onTrue，按下的瞬間執行 InstantCommand，裡面呼叫 CommandScheduler.getInstance().cancelAll()，讓每個正在執行的指令跑一次 end(true) 收尾。\n本題不執行 WPILib，而是用 stdin 模擬排程器的狀態變化，請依序處理一串操作：\nSCHEDULE <name>：把指令 name 排入排程器開始執行。若同名指令已在執行中，忽略這次操作（不重複排程，順序也不變）。\nFINISH <name>：指令 name 自然執行完畢。若它正在執行，將它移除並輸出 END <name> false（對應 end(false)）；若它不在執行中，忽略，不輸出。\nBUTTON <v>：緊急停止按鈕目前的狀態，v 為 0（放開）或 1（按下），按鈕一開始為放開（0）。只有在狀態由 0 變成 1 的那一刻（onTrue 的上升邊緣）才觸發 cancelAll：依指令被排程的先後順序，逐一輸出 END <name> true（對應每個指令的 end(true)），把它們全部移除，接著輸出一行 CANCELLED <k>，k 為這次被取消的指令數。若觸發時沒有任何指令在執行，只輸出 CANCELLED 0。按鈕維持按下（連續的 1）不會重複觸發；放開後再按下才會再次觸發。\n全部操作處理完後，輸出最後一行 RUNNING <k>，k 為仍在執行的指令數；若 k 大於 0，後面以空白分隔依排程順序列出這些指令名稱。",
  "inputSpec": "第一行整數 Q，表示操作數。接下來 Q 行，每行一種操作：SCHEDULE <name>、FINISH <name> 或 BUTTON <v>（v 為 0 或 1）。name 為不含空白的字串。",
  "outputSpec": "依操作順序輸出：自然結束的指令輸出 END <name> false；每次 cancelAll 觸發時先逐行輸出 END <name> true，再輸出 CANCELLED <k>；最後一行輸出 RUNNING <k>，k 大於 0 時後接仍在執行中的指令名稱（空白分隔）。",
  "constraints": "0 <= Q <= 1000；name 由英文字母、數字與底線組成，長度 1 到 30；v 為 0 或 1",
  "samples": [
   {
    "input": "6\nSCHEDULE Drive\nSCHEDULE Intake\nBUTTON 1\nBUTTON 1\nBUTTON 0\nBUTTON 1\n",
    "output": "END Drive true\nEND Intake true\nCANCELLED 2\nCANCELLED 0\nRUNNING 0\n"
   },
   {
    "input": "6\nSCHEDULE Shooter\nFINISH Shooter\nSCHEDULE Arm\nSCHEDULE Arm\nBUTTON 0\nFINISH Intake\n",
    "output": "END Shooter false\nRUNNING 1 Arm\n"
   }
  ],
  "tests": [
   {
    "input": "0\n",
    "output": "RUNNING 0\n"
   },
   {
    "input": "5\nBUTTON 1\nBUTTON 0\nSCHEDULE Drive\nBUTTON 1\nBUTTON 0\n",
    "output": "CANCELLED 0\nEND Drive true\nCANCELLED 1\nRUNNING 0\n"
   },
   {
    "input": "5\nSCHEDULE Intake\nSCHEDULE Arm\nFINISH Intake\nBUTTON 1\nBUTTON 0\n",
    "output": "END Intake false\nEND Arm true\nCANCELLED 1\nRUNNING 0\n"
   },
   {
    "input": "7\nSCHEDULE Drive\nBUTTON 1\nSCHEDULE Drive\nBUTTON 1\nBUTTON 0\nBUTTON 1\nBUTTON 0\n",
    "output": "END Drive true\nCANCELLED 1\nEND Drive true\nCANCELLED 1\nRUNNING 0\n"
   },
   {
    "input": "7\nSCHEDULE Drive\nSCHEDULE Intake\nSCHEDULE Arm\nBUTTON 0\nFINISH Intake\nBUTTON 1\nBUTTON 0\n",
    "output": "END Intake false\nEND Drive true\nEND Arm true\nCANCELLED 2\nRUNNING 0\n"
   },
   {
    "input": "5\nSCHEDULE Arm\nFINISH Arm\nFINISH Arm\nSCHEDULE Climber\nBUTTON 0\n",
    "output": "END Arm false\nRUNNING 1 Climber\n"
   },
   {
    "input": "4\nBUTTON 1\nBUTTON 1\nBUTTON 0\nBUTTON 1\n",
    "output": "CANCELLED 0\nCANCELLED 0\nRUNNING 0\n"
   },
   {
    "input": "6\nSCHEDULE Drive\nSCHEDULE Intake\nSCHEDULE Arm\nSCHEDULE Shooter\nBUTTON 1\nBUTTON 0\n",
    "output": "END Drive true\nEND Intake true\nEND Arm true\nEND Shooter true\nCANCELLED 4\nRUNNING 0\n"
   }
  ],
  "solution": "import java.util.LinkedHashSet;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int q = sc.nextInt();\n        LinkedHashSet<String> running = new LinkedHashSet<>();\n        int prevButton = 0;\n        StringBuilder sb = new StringBuilder();\n        for (int i = 0; i < q; i++) {\n            String op = sc.next();\n            if (op.equals(\"SCHEDULE\")) {\n                running.add(sc.next());\n            } else if (op.equals(\"FINISH\")) {\n                String name = sc.next();\n                if (running.remove(name)) {\n                    sb.append(\"END \").append(name).append(\" false\\n\");\n                }\n            } else if (op.equals(\"BUTTON\")) {\n                int v = sc.nextInt();\n                if (prevButton == 0 && v == 1) {\n                    for (String name : running) {\n                        sb.append(\"END \").append(name).append(\" true\\n\");\n                    }\n                    sb.append(\"CANCELLED \").append(running.size()).append(\"\\n\");\n                    running.clear();\n                }\n                prevButton = v;\n            }\n        }\n        sb.append(\"RUNNING \").append(running.size());\n        for (String name : running) {\n            sb.append(' ').append(name);\n        }\n        sb.append(\"\\n\");\n        System.out.print(sb);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-sensors-1-ex1",
  "title": "設定編碼器，讓讀值直接是公尺",
  "category": "sensors",
  "difficulty": "簡單",
  "tags": [
   "編碼器",
   "單位換算",
   "狀態模擬"
  ],
  "statement": "底盤編碼器裝好了，但讀到的只是脈衝數。原課程用 encoder.setDistancePerPulse(0.48 / 2048) 設定每一脈衝對應的距離（六吋輪子周長約 0.48 公尺、每圈 2048 個脈衝），之後 encoder.getDistance() 直接回傳公尺，encoder.reset() 則把計數歸零。\n本題不執行 WPILib，而是用 stdin 模擬編碼器計數的變化，請依序處理一串操作：\nPULSE <d>：編碼器計數增加 d 個脈衝，d 可為正（前進）、負（後退）或 0。\nRESET：把脈衝計數歸零（對應 reset()）。\nREAD：輸出目前距離，距離（公尺）= 目前脈衝計數 × (0.48 / 2048)（對應 getDistance()）。\n編碼器一開始的計數為 0。",
  "inputSpec": "第一行整數 Q，表示操作數。接下來 Q 行，每行一種操作：PULSE <d>（d 為整數）、RESET 或 READ。輸入保證至少有一個 READ。",
  "outputSpec": "每個 READ 輸出一行目前距離（公尺），四捨五入到小數點後 6 位（例如 0.480000）。若結果四捨五入後為零，輸出 0.000000，不要輸出 -0.000000。",
  "constraints": "1 <= Q <= 10000；-1000000 <= d <= 1000000；累計脈衝計數的絕對值不超過 10^9",
  "samples": [
   {
    "input": "6\nPULSE 2048\nREAD\nPULSE -1024\nREAD\nRESET\nREAD\n",
    "output": "0.480000\n0.240000\n0.000000\n"
   },
   {
    "input": "5\nREAD\nPULSE 1\nREAD\nPULSE -1\nREAD\n",
    "output": "0.000000\n0.000234\n0.000000\n"
   }
  ],
  "tests": [
   {
    "input": "4\nRESET\nREAD\nPULSE -2048\nREAD\n",
    "output": "0.000000\n-0.480000\n"
   },
   {
    "input": "4\nPULSE 4096\nREAD\nPULSE 2048\nREAD\n",
    "output": "0.960000\n1.440000\n"
   },
   {
    "input": "4\nPULSE 333\nREAD\nPULSE -333\nREAD\n",
    "output": "0.078047\n0.000000\n"
   },
   {
    "input": "6\nPULSE 1024\nPULSE 1024\nREAD\nRESET\nPULSE 512\nREAD\n",
    "output": "0.480000\n0.120000\n"
   },
   {
    "input": "2\nPULSE -1\nREAD\n",
    "output": "-0.000234\n"
   },
   {
    "input": "6\nPULSE 20480\nREAD\nRESET\nREAD\nPULSE -4096\nREAD\n",
    "output": "4.800000\n0.000000\n-0.960000\n"
   },
   {
    "input": "4\nPULSE 0\nREAD\nPULSE 1000\nREAD\n",
    "output": "0.000000\n0.234375\n"
   },
   {
    "input": "7\nPULSE 2048\nREAD\nRESET\nPULSE 2048\nREAD\nRESET\nREAD\n",
    "output": "0.480000\n0.480000\n0.000000\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        sc.useLocale(Locale.US);\n        int q = sc.nextInt();\n        long pulses = 0;\n        double distancePerPulse = 0.48 / 2048;\n        StringBuilder sb = new StringBuilder();\n        for (int i = 0; i < q; i++) {\n            String op = sc.next();\n            if (op.equals(\"PULSE\")) {\n                pulses += sc.nextLong();\n            } else if (op.equals(\"RESET\")) {\n                pulses = 0;\n            } else if (op.equals(\"READ\")) {\n                String s = String.format(Locale.US, \"%.6f\", pulses * distancePerPulse);\n                if (s.equals(\"-0.000000\")) s = \"0.000000\";\n                sb.append(s).append(\"\\n\");\n            }\n        }\n        System.out.print(sb);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-sensors-1-ex2",
  "title": "陀螺儀讀角度與歸零",
  "category": "sensors",
  "difficulty": "簡單",
  "tags": [
   "陀螺儀",
   "角度",
   "狀態模擬"
  ],
  "statement": "機器人要轉向指定角度，必須先知道目前朝向。原課程用 gyro.getAngle() 讀取目前朝向角度，用 gyro.reset() 把角度歸零、重新定為正前方（陀螺儀建立時的自動校正不在本題範圍）。\n本題不執行 WPILib，而是用 stdin 模擬機器人的轉動與陀螺儀讀值，請依序處理一串操作：\nTURN <deg>：機器人轉動 deg 度，正值為順時針、負值為逆時針（與 WPILib 陀螺儀角度增加方向相同）。\nRESET：把目前朝向重新定為 0 度（對應 reset()），之後的讀值都以這個新基準計算。\nREAD：輸出目前陀螺儀讀值（度），即自上次歸零（或一開始）以來累計轉動的角度。\n注意讀值不會被正規化到 0 到 360 度之間：連續順時針轉兩圈，讀值就是 720 度；逆時針轉則讀值為負。機器人一開始的讀值為 0 度。",
  "inputSpec": "第一行整數 Q，表示操作數。接下來 Q 行，每行一種操作：TURN <deg>（deg 為小數）、RESET 或 READ。輸入保證至少有一個 READ。",
  "outputSpec": "每個 READ 輸出一行目前角度讀值（度），四捨五入到小數點後 2 位（例如 135.50）。若結果四捨五入後為零，輸出 0.00，不要輸出 -0.00。",
  "constraints": "1 <= Q <= 10000；-3600 <= deg <= 3600；累計角度絕對值不超過 10^6",
  "samples": [
   {
    "input": "6\nTURN 90\nREAD\nTURN 45.5\nREAD\nRESET\nREAD\n",
    "output": "90.00\n135.50\n0.00\n"
   },
   {
    "input": "7\nTURN -30\nREAD\nTURN -60\nREAD\nTURN 180\nREAD\nRESET\n",
    "output": "-30.00\n-90.00\n90.00\n"
   }
  ],
  "tests": [
   {
    "input": "6\nREAD\nTURN 360\nREAD\nTURN 360\nREAD\nRESET\n",
    "output": "0.00\n360.00\n720.00\n"
   },
   {
    "input": "5\nTURN -180\nREAD\nRESET\nTURN 30\nREAD\n",
    "output": "-180.00\n30.00\n"
   },
   {
    "input": "6\nTURN 45.25\nTURN 44.75\nREAD\nRESET\nTURN -0.5\nREAD\n",
    "output": "90.00\n-0.50\n"
   },
   {
    "input": "4\nRESET\nREAD\nTURN -720\nREAD\n",
    "output": "0.00\n-720.00\n"
   },
   {
    "input": "9\nTURN 10\nREAD\nRESET\nTURN 10\nREAD\nRESET\nTURN 10\nREAD\nRESET\n",
    "output": "10.00\n10.00\n10.00\n"
   },
   {
    "input": "4\nTURN -0.001\nREAD\nTURN 0.001\nREAD\n",
    "output": "0.00\n0.00\n"
   },
   {
    "input": "5\nTURN 270\nREAD\nRESET\nTURN -270\nREAD\n",
    "output": "270.00\n-270.00\n"
   },
   {
    "input": "6\nTURN 0\nREAD\nTURN -0.25\nREAD\nTURN 0.25\nREAD\n",
    "output": "0.00\n-0.25\n0.00\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        sc.useLocale(Locale.US);\n        int q = sc.nextInt();\n        double angle = 0.0;\n        double reference = 0.0;\n        StringBuilder sb = new StringBuilder();\n        for (int i = 0; i < q; i++) {\n            String op = sc.next();\n            if (op.equals(\"TURN\")) {\n                angle += sc.nextDouble();\n            } else if (op.equals(\"RESET\")) {\n                reference = angle;\n            } else if (op.equals(\"READ\")) {\n                String s = String.format(Locale.US, \"%.2f\", angle - reference);\n                if (s.equals(\"-0.00\")) s = \"0.00\";\n                sb.append(s).append(\"\\n\");\n            }\n        }\n        System.out.print(sb);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-sensors-1-ex3",
  "title": "先確認有看到目標，再讀偏移角",
  "category": "sensors",
  "difficulty": "簡單",
  "tags": [
   "視覺感測器",
   "條件判斷",
   "偏移角"
  ],
  "statement": "視覺感測器（Limelight）回報的偏移角只有在看到目標時才有意義。原課程先讀代表是否看到目標的數值 tv，tv >= 1.0 才算看到目標；確認看到後才讀水平偏移角 tx，沒看到目標時偏移角回傳 0。\n本題不執行 WPILib，而是用 stdin 模擬感測器每一幀回報的 tv 與 tx。給定 N 幀資料，逐幀判斷：若 tv >= 1.0（剛好等於 1.0 也算看到），輸出 1 與該幀的 tx；否則輸出 0 與 0.00，該幀的 tx 直接忽略、不論它是多少。",
  "inputSpec": "第一行整數 N，表示幀數。接下來 N 行，每行兩個小數 tv tx，以空白分隔。",
  "outputSpec": "共 N 行，每行輸出兩個值，以空白分隔：看到目標時輸出 1 與 tx（四捨五入到小數點後 2 位，若四捨五入後為零輸出 0.00，不要輸出 -0.00）；沒看到時輸出 0 0.00。",
  "constraints": "1 <= N <= 1000；-10 <= tv <= 10；-29.8 <= tx <= 29.8",
  "samples": [
   {
    "input": "3\n1 12.5\n0 8.0\n1 -3.25\n",
    "output": "1 12.50\n0 0.00\n1 -3.25\n"
   },
   {
    "input": "2\n0 -15.75\n1 0\n",
    "output": "0 0.00\n1 0.00\n"
   }
  ],
  "tests": [
   {
    "input": "1\n1 29.8\n",
    "output": "1 29.80\n"
   },
   {
    "input": "4\n0.999 10.0\n1.0 10.0\n1.5 -0.5\n-1 5.0\n",
    "output": "0 0.00\n1 10.00\n1 -0.50\n0 0.00\n"
   },
   {
    "input": "2\n0 0\n0 -29.8\n",
    "output": "0 0.00\n0 0.00\n"
   },
   {
    "input": "3\n1 -29.8\n1 29.8\n1 -0.01\n",
    "output": "1 -29.80\n1 29.80\n1 -0.01\n"
   },
   {
    "input": "1\n2 7.126\n",
    "output": "1 7.13\n"
   },
   {
    "input": "5\n1 0.5\n0 0.5\n1 -0.5\n0 -0.5\n1 0\n",
    "output": "1 0.50\n0 0.00\n1 -0.50\n0 0.00\n1 0.00\n"
   },
   {
    "input": "3\n0.5 20.0\n1.001 -20.0\n0 20.0\n",
    "output": "0 0.00\n1 -20.00\n0 0.00\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        sc.useLocale(Locale.US);\n        int n = sc.nextInt();\n        StringBuilder sb = new StringBuilder();\n        for (int i = 0; i < n; i++) {\n            double tv = sc.nextDouble();\n            double tx = sc.nextDouble();\n            if (tv >= 1.0) {\n                String s = String.format(Locale.US, \"%.2f\", tx);\n                if (s.equals(\"-0.00\")) s = \"0.00\";\n                sb.append(\"1 \").append(s).append(\"\\n\");\n            } else {\n                sb.append(\"0 0.00\\n\");\n            }\n        }\n        System.out.print(sb);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-sensors-3-ex1",
  "title": "算誤差，判斷是否夠接近目標",
  "category": "sensors",
  "difficulty": "簡單",
  "tags": [
   "誤差計算",
   "絕對值",
   "容許誤差"
  ],
  "statement": "寫比例控制之前，先把誤差算對。給定目標位置與目前位置（單位：公尺），誤差 = 目標 - 目前；誤差為正表示還沒走到、要往前，誤差為負表示已經走過頭。當誤差的絕對值小於 0.05 公尺時，算是已經到達目標。\n注意判斷是嚴格小於：誤差絕對值剛好等於 0.05 公尺時不算到達。給定 N 組目標與目前位置，逐組輸出誤差與是否到達。",
  "inputSpec": "第一行整數 N，表示組數。接下來 N 行，每行兩個小數 target measured（目標與目前位置，公尺），以空白分隔。",
  "outputSpec": "共 N 行，每行輸出誤差（target - measured，四捨五入到小數點後 4 位，若四捨五入後為零輸出 0.0000，不要輸出 -0.0000）與判斷結果，以空白分隔：|誤差| < 0.05 輸出 YES，否則輸出 NO。",
  "constraints": "1 <= N <= 1000；-1000 <= target, measured <= 1000",
  "samples": [
   {
    "input": "3\n2.0 1.5\n2.0 1.97\n2.0 2.1\n",
    "output": "0.5000 NO\n0.0300 YES\n-0.1000 NO\n"
   },
   {
    "input": "2\n0 0\n1.0 0.95\n",
    "output": "0.0000 YES\n0.0500 NO\n"
   }
  ],
  "tests": [
   {
    "input": "4\n1.0 0.951\n1.0 0.95\n1.0 1.049\n1.0 1.05\n",
    "output": "0.0490 YES\n0.0500 NO\n-0.0490 YES\n-0.0500 NO\n"
   },
   {
    "input": "3\n-2.0 -2.04\n-2.0 -1.9\n-0.5 0.5\n",
    "output": "0.0400 YES\n-0.1000 NO\n-1.0000 NO\n"
   },
   {
    "input": "2\n0 0.049\n0 -0.049\n",
    "output": "-0.0490 YES\n0.0490 YES\n"
   },
   {
    "input": "3\n100.0 0\n100.0 99.99\n-100.0 100.0\n",
    "output": "100.0000 NO\n0.0100 YES\n-200.0000 NO\n"
   },
   {
    "input": "1\n3.141 3.141\n",
    "output": "0.0000 YES\n"
   },
   {
    "input": "4\n2.5 2.451\n2.5 2.549\n2.5 2.45\n2.5 2.55\n",
    "output": "0.0490 YES\n-0.0490 YES\n0.0500 YES\n-0.0500 YES\n"
   },
   {
    "input": "3\n0 0.05\n0 -0.05\n0 0.0499\n",
    "output": "-0.0500 NO\n0.0500 NO\n-0.0499 YES\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        sc.useLocale(Locale.US);\n        int n = sc.nextInt();\n        StringBuilder sb = new StringBuilder();\n        for (int i = 0; i < n; i++) {\n            double target = sc.nextDouble();\n            double measured = sc.nextDouble();\n            double error = target - measured;\n            String s = String.format(Locale.US, \"%.4f\", error);\n            if (s.equals(\"-0.0000\")) s = \"0.0000\";\n            sb.append(s).append(Math.abs(error) < 0.05 ? \" YES\\n\" : \" NO\\n\");\n        }\n        System.out.print(sb);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-sensors-3-ex2",
  "title": "手寫比例控制：誤差越大，出力越大",
  "category": "sensors",
  "difficulty": "簡單",
  "tags": [
   "比例控制",
   "誤差",
   "輸出限制"
  ],
  "statement": "不用現成的控制器，自己寫一次比例控制。比例增益固定為 gain = 0.03：先算誤差 = 目標 - 目前（公尺），輸出 = gain × 誤差，再把輸出限制（clamp）在 -0.6 到 0.6 之間，超出範圍就取邊界值。\n給定 N 組目標與目前位置，逐組輸出限制後的控制輸出。誤差越大出力越大、方向由誤差正負決定，這就是閉迴路每一圈都在修正的感覺。（為了測到 clamp 邊界，測資中的距離可能比真實場地大。）",
  "inputSpec": "第一行整數 N，表示組數。接下來 N 行，每行兩個小數 target measured（目標與目前位置，公尺），以空白分隔。",
  "outputSpec": "共 N 行，每行輸出 clamp(0.03 × (target - measured), -0.6, 0.6)，四捨五入到小數點後 4 位。若結果四捨五入後為零，輸出 0.0000，不要輸出 -0.0000。",
  "constraints": "1 <= N <= 1000；-1000 <= target, measured <= 1000",
  "samples": [
   {
    "input": "3\n2.0 0\n2.0 1.5\n0 2.0\n",
    "output": "0.0600\n0.0150\n-0.0600\n"
   },
   {
    "input": "2\n30.0 0\n-30.0 0\n",
    "output": "0.6000\n-0.6000\n"
   }
  ],
  "tests": [
   {
    "input": "4\n20.0 0\n20.01 0\n-20.0 0\n-20.01 0\n",
    "output": "0.6000\n0.6000\n-0.6000\n-0.6000\n"
   },
   {
    "input": "3\n0 0\n1.0 1.0\n0.5 0.25\n",
    "output": "0.0000\n0.0000\n0.0075\n"
   },
   {
    "input": "3\n10.0 9.99\n10.0 10.01\n100.0 -100.0\n",
    "output": "0.0003\n-0.0003\n0.6000\n"
   },
   {
    "input": "2\n-5.0 -10.0\n-10.0 -5.0\n",
    "output": "0.1500\n-0.1500\n"
   },
   {
    "input": "5\n2.0 0.5\n2.0 2.5\n0 0.5\n5.0 5.0\n-1.0 1.0\n",
    "output": "0.0450\n-0.0150\n-0.0150\n0.0000\n-0.0600\n"
   },
   {
    "input": "1\n0 0.01\n",
    "output": "-0.0003\n"
   },
   {
    "input": "3\n19.99 0\n-19.99 0\n0.1 0\n",
    "output": "0.5997\n-0.5997\n0.0030\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        sc.useLocale(Locale.US);\n        int n = sc.nextInt();\n        double gain = 0.03;\n        StringBuilder sb = new StringBuilder();\n        for (int i = 0; i < n; i++) {\n            double target = sc.nextDouble();\n            double measured = sc.nextDouble();\n            double error = target - measured;\n            double output = Math.max(-0.6, Math.min(0.6, gain * error));\n            String s = String.format(Locale.US, \"%.4f\", output);\n            if (s.equals(\"-0.0000\")) s = \"0.0000\";\n            sb.append(s).append(\"\\n\");\n        }\n        System.out.print(sb);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-sensors-2-ex1",
  "title": "飛輪 PID：算出輸出並限制電壓",
  "category": "sensors",
  "difficulty": "簡單",
  "tags": [
   "PID控制",
   "飛輪",
   "電壓限制"
  ],
  "statement": "飛輪目標轉速 3500 RPM，控制器已經建好：PIDController(0.0005, 0.0, 0.0)，也就是只有比例項 Kp = 0.0005、Ki 與 Kd 都是 0。原課程每圈呼叫 pid.calculate(measuredRpm, targetRpm)（注意順序：目前轉速在前、目標轉速在後），再用 MathUtil.clamp 把輸出限制在 0 到 12 伏特之間交給馬達。\n本題不執行 WPILib，而是模擬這個控制器的計算：因為 Ki = Kd = 0，輸出就是 Kp × (目標轉速 - 目前轉速)，再 clamp 到 [0, 12]。轉速超過目標時輸出為負、會被限制成 0 伏特（飛輪只往前轉，不給負電壓）。給定 N 組目標與目前轉速，逐組輸出限制後的電壓。（為了測到 12 伏特上限，測資中的轉速可能比真實飛輪高。）",
  "inputSpec": "第一行整數 N，表示組數。接下來 N 行，每行兩個整數 targetRpm measuredRpm（目標與目前轉速，RPM），以空白分隔。",
  "outputSpec": "共 N 行，每行輸出 clamp(0.0005 × (targetRpm - measuredRpm), 0, 12)（伏特），四捨五入到小數點後 4 位。",
  "constraints": "1 <= N <= 1000；0 <= targetRpm, measuredRpm <= 40000",
  "samples": [
   {
    "input": "3\n3500 0\n3500 3000\n3500 3500\n",
    "output": "1.7500\n0.2500\n0.0000\n"
   },
   {
    "input": "2\n3500 4000\n3500 3400\n",
    "output": "0.0000\n0.0500\n"
   }
  ],
  "tests": [
   {
    "input": "4\n0 0\n0 1000\n1000 0\n6000 1000\n",
    "output": "0.0000\n0.0000\n0.5000\n2.5000\n"
   },
   {
    "input": "3\n30000 0\n24000 0\n24001 0\n",
    "output": "12.0000\n12.0000\n12.0000\n"
   },
   {
    "input": "3\n3500 3499\n3500 3501\n1 0\n",
    "output": "0.0005\n0.0000\n0.0005\n"
   },
   {
    "input": "2\n12000 0\n12000 12000\n",
    "output": "6.0000\n0.0000\n"
   },
   {
    "input": "5\n3500 1000\n3500 2000\n3500 3000\n3500 3490\n3500 3510\n",
    "output": "1.2500\n0.7500\n0.2500\n0.0050\n0.0000\n"
   },
   {
    "input": "1\n0 40000\n",
    "output": "0.0000\n"
   },
   {
    "input": "3\n23999 0\n40000 40000\n40000 0\n",
    "output": "11.9995\n0.0000\n12.0000\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        sc.useLocale(Locale.US);\n        int n = sc.nextInt();\n        StringBuilder sb = new StringBuilder();\n        for (int i = 0; i < n; i++) {\n            double targetRpm = sc.nextDouble();\n            double measuredRpm = sc.nextDouble();\n            double output = 0.0005 * (targetRpm - measuredRpm);\n            output = Math.max(0.0, Math.min(12.0, output));\n            String s = String.format(Locale.US, \"%.4f\", output);\n            if (s.equals(\"-0.0000\")) s = \"0.0000\";\n            sb.append(s).append(\"\\n\");\n        }\n        System.out.print(sb);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-sensors-2-ex2",
  "title": "位置 PID：走到指定距離",
  "category": "sensors",
  "difficulty": "簡單",
  "tags": [
   "PID控制",
   "編碼器",
   "輸出限制"
  ],
  "statement": "底盤要走到距離起點指定公尺數的位置。原課程用編碼器 encoder.getDistance() 讀目前距離，交給 PIDController(0.3, 0.0, 0.0) 的 pid.calculate(measured, targetMeters) 算驅動輸出，再用 MathUtil.clamp 把輸出限制在 -0.6 到 0.6 之間，避免起步暴衝。\n本題不執行 WPILib，而是模擬這個控制迴路：因為 Ki = Kd = 0、只有 Kp = 0.3，每一圈的輸出就是 0.3 × (目標距離 - 編碼器目前距離)，再 clamp 到 [-0.6, 0.6]。給定目標距離與連續 N 圈的編碼器讀值，逐圈輸出限制後的驅動輸出；還沒到目標時輸出為正、走過頭時輸出為負（倒退修正）。",
  "inputSpec": "第一行一個小數 targetMeters，表示目標距離（公尺）。第二行整數 N，表示控制圈數。接下來 N 行，每行一個小數 measured，為該圈編碼器讀到的目前距離（公尺）。",
  "outputSpec": "共 N 行，每行輸出該圈的 clamp(0.3 × (targetMeters - measured), -0.6, 0.6)，四捨五入到小數點後 4 位。若結果四捨五入後為零，輸出 0.0000，不要輸出 -0.0000。",
  "constraints": "1 <= N <= 1000；-100 <= targetMeters, measured <= 100",
  "samples": [
   {
    "input": "2.0\n4\n0\n1.0\n1.5\n2.0\n",
    "output": "0.6000\n0.3000\n0.1500\n0.0000\n"
   },
   {
    "input": "-1.0\n3\n0\n-0.5\n-2.0\n",
    "output": "-0.3000\n-0.1500\n0.3000\n"
   }
  ],
  "tests": [
   {
    "input": "0\n3\n0\n1.0\n-1.0\n",
    "output": "0.0000\n-0.3000\n0.3000\n"
   },
   {
    "input": "2.0\n4\n-1.0\n0\n4.0\n5.0\n",
    "output": "0.6000\n0.6000\n-0.6000\n-0.6000\n"
   },
   {
    "input": "1.5\n4\n1.49\n1.51\n1.5\n0\n",
    "output": "0.0030\n-0.0030\n0.0000\n0.4500\n"
   },
   {
    "input": "-2.0\n3\n-2.0\n0\n-4.0\n",
    "output": "0.0000\n-0.6000\n0.6000\n"
   },
   {
    "input": "10.0\n3\n0\n9.0\n11.0\n",
    "output": "0.6000\n0.3000\n-0.3000\n"
   },
   {
    "input": "0.5\n5\n0\n0.25\n0.5\n0.75\n1.0\n",
    "output": "0.1500\n0.0750\n0.0000\n-0.0750\n-0.1500\n"
   },
   {
    "input": "2.0\n3\n2.01\n1.99\n2.0\n",
    "output": "-0.0030\n0.0030\n0.0000\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        sc.useLocale(Locale.US);\n        double targetMeters = sc.nextDouble();\n        int n = sc.nextInt();\n        StringBuilder sb = new StringBuilder();\n        for (int i = 0; i < n; i++) {\n            double measured = sc.nextDouble();\n            double output = 0.3 * (targetMeters - measured);\n            output = Math.max(-0.6, Math.min(0.6, output));\n            String s = String.format(Locale.US, \"%.4f\", output);\n            if (s.equals(\"-0.0000\")) s = \"0.0000\";\n            sb.append(s).append(\"\\n\");\n        }\n        System.out.print(sb);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-sensors-2-ex3",
  "title": "設定容許誤差，判斷是否到達目標",
  "category": "sensors",
  "difficulty": "簡單",
  "tags": [
   "PID",
   "容許誤差",
   "到達判斷"
  ],
  "statement": "本題模擬 WPILib PIDController 的到達判斷（判題環境無法執行 WPILib，請用純計算重現相同邏輯）：控制器以 pid.setTolerance(0.05) 設定容許誤差為 0.05 公尺，每次先以 pid.calculate(measuredMeters, targetMeters) 更新內部狀態，再以 pid.atSetpoint() 判斷是否到達。位置控制不能要求誤差剛好等於零，感測器雜訊會讓它永遠到不了；只要誤差絕對值嚴格小於 0.05 公尺就視為到達，誤差絕對值剛好等於 0.05 公尺時不算到達。給定量測位置與目標位置，請判斷是否已經到達目標。",
  "inputSpec": "一行，兩個小數 measuredMeters targetMeters（單位：公尺），以空白分隔。",
  "outputSpec": "輸出一行：到達目標輸出 true，否則輸出 false（全小寫）。",
  "constraints": "-100 <= measuredMeters, targetMeters <= 100",
  "samples": [
   {
    "input": "1.00 1.03\n",
    "output": "true\n"
   },
   {
    "input": "1.00 1.10\n",
    "output": "false\n"
   }
  ],
  "tests": [
   {
    "input": "0.00 0.00\n",
    "output": "true\n"
   },
   {
    "input": "0.00 0.05\n",
    "output": "false\n"
   },
   {
    "input": "0.00 -0.05\n",
    "output": "false\n"
   },
   {
    "input": "0.00 0.049\n",
    "output": "true\n"
   },
   {
    "input": "-1.50 -1.47\n",
    "output": "true\n"
   },
   {
    "input": "3.00 2.90\n",
    "output": "false\n"
   },
   {
    "input": "5.00 5.00\n",
    "output": "true\n"
   },
   {
    "input": "-0.02 0.02\n",
    "output": "true\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double measuredMeters = sc.nextDouble();\n        double targetMeters = sc.nextDouble();\n        double tolerance = 0.05;\n        boolean atGoal = Math.abs(targetMeters - measuredMeters) < tolerance;\n        System.out.println(atGoal);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-sensors-4-ex1",
  "title": "讀取視覺感測器的三個數值",
  "category": "sensors",
  "difficulty": "簡單",
  "tags": [
   "Limelight",
   "NetworkTables",
   "條件判斷"
  ],
  "statement": "本題模擬讀取 Limelight 視覺感測器在 NetworkTables 資料表格 \"limelight\" 中的三個數值（判題環境無法連接感測器，數值改由輸入給定）：tv 代表是否看到目標（tv >= 1.0 表示看到，tv < 1.0 表示沒看到），tx 是水平偏移角（度），ty 是垂直偏移角（度）。瞄準之前先把數值讀對：有看到目標時回報 true 以及 tx、ty 的原始值；沒看到目標時回報 false，且兩個偏移角一律回傳 0（不論輸入的 tx、ty 是多少）。",
  "inputSpec": "一行，三個小數 tv tx ty，以空白分隔。",
  "outputSpec": "輸出一行：是否看到目標（true 或 false）、水平偏移角、垂直偏移角，以空白分隔；兩個偏移角固定輸出到小數點後 2 位（四捨五入）。沒看到目標時兩個偏移角輸出 0.00。",
  "constraints": "0 <= tv <= 2；-30 <= tx <= 30；-25 <= ty <= 25",
  "samples": [
   {
    "input": "1 3.5 -2.25\n",
    "output": "true 3.50 -2.25\n"
   },
   {
    "input": "0 5.0 5.0\n",
    "output": "false 0.00 0.00\n"
   }
  ],
  "tests": [
   {
    "input": "1 0 0\n",
    "output": "true 0.00 0.00\n"
   },
   {
    "input": "0 -10 20\n",
    "output": "false 0.00 0.00\n"
   },
   {
    "input": "1 -27.5 15.25\n",
    "output": "true -27.50 15.25\n"
   },
   {
    "input": "0.5 4 4\n",
    "output": "false 0.00 0.00\n"
   },
   {
    "input": "1 12.34 -0.5\n",
    "output": "true 12.34 -0.50\n"
   },
   {
    "input": "2 -1.5 3.75\n",
    "output": "true -1.50 3.75\n"
   },
   {
    "input": "0 0 0\n",
    "output": "false 0.00 0.00\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double tv = sc.nextDouble();\n        double tx = sc.nextDouble();\n        double ty = sc.nextDouble();\n        boolean hasTarget = tv >= 1.0;\n        double horizontal = hasTarget ? tx : 0.0;\n        double vertical = hasTarget ? ty : 0.0;\n        System.out.printf(Locale.US, \"%b %.2f %.2f%n\", hasTarget, horizontal, vertical);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-sensors-4-ex2",
  "title": "比例轉向瞄準：加上死區",
  "category": "sensors",
  "difficulty": "中等",
  "tags": [
   "Limelight",
   "比例控制",
   "死區與限制"
  ],
  "statement": "本題模擬 Limelight 比例轉向瞄準（判題環境無法連接感測器，數值改由輸入給定）：tv 代表是否看到目標（tv >= 1.0 表示看到），tx 是目標的水平偏移角（度，正值代表目標偏右、機器人要往右轉，負值代表偏左）。轉向速度的計算規則如下：(1) 沒看到目標（tv < 1.0）時輸出 0；(2) 偏移角絕對值嚴格小於 2.0 度時視為已對準（死區），輸出 0，偏移角絕對值剛好等於 2.0 度時不算在死區內；(3) 否則轉向速度 = 0.025 * tx，並限制（clamp）在 -0.5 到 0.5 之間。",
  "inputSpec": "一行，兩個小數 tv tx，以空白分隔。",
  "outputSpec": "輸出一行轉向速度，固定輸出到小數點後 4 位（四捨五入）。",
  "constraints": "0 <= tv <= 2；-30 <= tx <= 30",
  "samples": [
   {
    "input": "1 10\n",
    "output": "0.2500\n"
   },
   {
    "input": "1 1.5\n",
    "output": "0.0000\n"
   }
  ],
  "tests": [
   {
    "input": "0 20\n",
    "output": "0.0000\n"
   },
   {
    "input": "1 2\n",
    "output": "0.0500\n"
   },
   {
    "input": "1 -2\n",
    "output": "-0.0500\n"
   },
   {
    "input": "1 -10\n",
    "output": "-0.2500\n"
   },
   {
    "input": "1 30\n",
    "output": "0.5000\n"
   },
   {
    "input": "1 -30\n",
    "output": "-0.5000\n"
   },
   {
    "input": "1 0\n",
    "output": "0.0000\n"
   },
   {
    "input": "1 1.99\n",
    "output": "0.0000\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double tv = sc.nextDouble();\n        double tx = sc.nextDouble();\n        double gain = 0.025;\n        double turnSpeed;\n        if (tv < 1.0) {\n            turnSpeed = 0.0;\n        } else if (Math.abs(tx) < 2.0) {\n            turnSpeed = 0.0;\n        } else {\n            turnSpeed = Math.max(-0.5, Math.min(0.5, gain * tx));\n        }\n        System.out.printf(Locale.US, \"%.4f%n\", turnSpeed);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-sensors-4-ex3",
  "title": "瞄準鎖定：連續對準才算完成",
  "category": "sensors",
  "difficulty": "簡單",
  "tags": [
   "Limelight",
   "計數器",
   "狀態模擬"
  ],
  "statement": "本題模擬瞄準鎖定判斷：單次量測可能被雜訊騙過，偏移角瞬間小於 1 度不代表真的對準。機器人每一圈讀到一個水平偏移角（度），並維護一個連續對準次數（初始為 0）：偏移角絕對值嚴格小於 1.0 度時次數加一，否則（包含剛好等於 1.0 度）次數歸零。當連續對準次數達到 5 次以上，該圈認定鎖定完成。給定一串偏移角，請逐圈輸出是否已鎖定。",
  "inputSpec": "第一行整數 n（量測圈數）；第二行 n 個小數，為每一圈的偏移角，以空白分隔。",
  "outputSpec": "輸出 n 行，每行對應一圈的判斷：已鎖定輸出 true，否則輸出 false（全小寫）。",
  "constraints": "1 <= n <= 1000；每個偏移角介於 -30 到 30 之間",
  "samples": [
   {
    "input": "5\n0.5 -0.5 0 0.9 -0.9\n",
    "output": "false\nfalse\nfalse\nfalse\ntrue\n"
   },
   {
    "input": "8\n0.2 0.2 3 0.2 0.2 0.2 0.2 0.2\n",
    "output": "false\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\ntrue\n"
   }
  ],
  "tests": [
   {
    "input": "1\n1.0\n",
    "output": "false\n"
   },
   {
    "input": "5\n-0.99 -0.99 -0.99 -0.99 -0.99\n",
    "output": "false\nfalse\nfalse\nfalse\ntrue\n"
   },
   {
    "input": "6\n0 0 0 0 0 0\n",
    "output": "false\nfalse\nfalse\nfalse\ntrue\ntrue\n"
   },
   {
    "input": "5\n0 0 0 0 1.0\n",
    "output": "false\nfalse\nfalse\nfalse\nfalse\n"
   },
   {
    "input": "6\n0 2 0 2 0 2\n",
    "output": "false\nfalse\nfalse\nfalse\nfalse\nfalse\n"
   },
   {
    "input": "9\n0 0 0 0 -1.0 0 0 0 0\n",
    "output": "false\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\nfalse\n"
   },
   {
    "input": "7\n2 0.5 0.5 0.5 0.5 0.5 0.5\n",
    "output": "false\nfalse\nfalse\nfalse\nfalse\ntrue\ntrue\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        int steadyCount = 0;\n        StringBuilder sb = new StringBuilder();\n        for (int i = 0; i < n; i++) {\n            double offsetDegrees = sc.nextDouble();\n            if (Math.abs(offsetDegrees) < 1.0) {\n                steadyCount++;\n            } else {\n                steadyCount = 0;\n            }\n            sb.append(steadyCount >= 5).append('\\n');\n        }\n        System.out.print(sb);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-ir-1-ex1",
  "title": "判斷飛輪是否就緒",
  "category": "infinite-recharge",
  "difficulty": "簡單",
  "tags": [
   "飛輪",
   "容許誤差",
   "條件判斷"
  ],
  "statement": "本題模擬 2020 Infinite Recharge 射手子系統的飛輪就緒判斷：射手已經知道目標轉速與目前轉速（單位 RPM），目前轉速落在目標轉速正負 50 RPM 以內才算就緒，差距剛好等於 50 RPM 也算就緒；差距超過 50 RPM 則不就緒、不射球。給定目標轉速與目前轉速，請判斷飛輪是否就緒。",
  "inputSpec": "一行，兩個整數 targetRpm currentRpm，以空白分隔。",
  "outputSpec": "輸出一行：就緒輸出 true，否則輸出 false（全小寫）。",
  "constraints": "0 <= targetRpm, currentRpm <= 6000",
  "samples": [
   {
    "input": "3500 3480\n",
    "output": "true\n"
   },
   {
    "input": "3500 3400\n",
    "output": "false\n"
   }
  ],
  "tests": [
   {
    "input": "3500 3550\n",
    "output": "true\n"
   },
   {
    "input": "3500 3450\n",
    "output": "true\n"
   },
   {
    "input": "3500 3551\n",
    "output": "false\n"
   },
   {
    "input": "3500 3500\n",
    "output": "true\n"
   },
   {
    "input": "0 0\n",
    "output": "true\n"
   },
   {
    "input": "0 51\n",
    "output": "false\n"
   },
   {
    "input": "5000 4900\n",
    "output": "false\n"
   },
   {
    "input": "3000 3049\n",
    "output": "true\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double targetRpm = sc.nextDouble();\n        double currentRpm = sc.nextDouble();\n        boolean ready = Math.abs(currentRpm - targetRpm) <= 50;\n        System.out.println(ready);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-ir-1-ex2",
  "title": "就緒後才射球",
  "category": "infinite-recharge",
  "difficulty": "簡單",
  "tags": [
   "飛輪",
   "條件判斷",
   "射球邏輯"
  ],
  "statement": "本題模擬 2020 Infinite Recharge 射手的射球方法：射球前先檢查飛輪是否就緒，就緒的定義與上一題相同——目前轉速與目標轉速的差距絕對值小於等於 50 RPM。只有就緒時才真的射球並印出「發射！得分」；轉速不夠時在機器人程式中什麼都不做、避免把球浪費掉，本題為了判題改為印出「等待飛輪就緒」。給定目標轉速與目前轉速（單位 RPM），請輸出射球方法的結果。",
  "inputSpec": "一行，兩個整數 targetRpm currentRpm，以空白分隔。",
  "outputSpec": "輸出一行：就緒時輸出「發射！得分」，否則輸出「等待飛輪就緒」（不含引號）。",
  "constraints": "0 <= targetRpm, currentRpm <= 6000",
  "samples": [
   {
    "input": "3500 3480\n",
    "output": "發射！得分\n"
   },
   {
    "input": "3500 3000\n",
    "output": "等待飛輪就緒\n"
   }
  ],
  "tests": [
   {
    "input": "3500 3550\n",
    "output": "發射！得分\n"
   },
   {
    "input": "3500 3450\n",
    "output": "發射！得分\n"
   },
   {
    "input": "3500 3551\n",
    "output": "等待飛輪就緒\n"
   },
   {
    "input": "0 0\n",
    "output": "發射！得分\n"
   },
   {
    "input": "4000 3949\n",
    "output": "等待飛輪就緒\n"
   },
   {
    "input": "4000 3950\n",
    "output": "發射！得分\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    static double targetRpm;\n    static double currentRpm;\n\n    public static boolean isReadyToShoot() {\n        return Math.abs(currentRpm - targetRpm) <= 50;\n    }\n\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        targetRpm = sc.nextDouble();\n        currentRpm = sc.nextDouble();\n        if (isReadyToShoot()) {\n            System.out.println(\"發射！得分\");\n        } else {\n            System.out.println(\"等待飛輪就緒\");\n        }\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-ir-1-ex3",
  "title": "用控制器把飛輪轉速拉到目標",
  "category": "infinite-recharge",
  "difficulty": "中等",
  "tags": [
   "飛輪",
   "PID",
   "前饋控制"
  ],
  "statement": "本題模擬用 PID 控制器加前饋（feedforward）調節飛輪轉速的每一圈計算（判題環境無法執行 WPILib，請用純計算重現相同邏輯）：控制器為 PIDController(0.0005, 0.0, 0.0)，只有比例項，所以 pid.calculate(measuredRpm, targetRpm) = 0.0005 * (targetRpm - measuredRpm)；前饋為 SimpleMotorFeedforward(0.0, 1.0 / 473.0)（NEO 直驅），feedforward.calculate(targetRpm) = targetRpm / 473.0。輸出電壓 = 前饋 + PID 修正量，再限制（clamp）在 0 到 12 伏特之間，避免電壓失控。給定目標轉速與實際轉速（單位 RPM），請算出這一圈的輸出電壓。",
  "inputSpec": "一行，兩個整數 targetRpm measuredRpm，以空白分隔。",
  "outputSpec": "輸出一行輸出電壓（伏特），固定輸出到小數點後 4 位（四捨五入）。",
  "constraints": "0 <= targetRpm, measuredRpm <= 6000",
  "samples": [
   {
    "input": "3500 3480\n",
    "output": "7.4096\n"
   },
   {
    "input": "3500 3500\n",
    "output": "7.3996\n"
   }
  ],
  "tests": [
   {
    "input": "0 0\n",
    "output": "0.0000\n"
   },
   {
    "input": "4730 4730\n",
    "output": "10.0000\n"
   },
   {
    "input": "6000 0\n",
    "output": "12.0000\n"
   },
   {
    "input": "0 1000\n",
    "output": "0.0000\n"
   },
   {
    "input": "3000 3200\n",
    "output": "6.2425\n"
   },
   {
    "input": "4000 3800\n",
    "output": "8.5567\n"
   },
   {
    "input": "2000 2500\n",
    "output": "3.9783\n"
   },
   {
    "input": "5676 5676\n",
    "output": "12.0000\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double targetRpm = sc.nextDouble();\n        double measuredRpm = sc.nextDouble();\n        double feedforward = targetRpm / 473.0;\n        double pidOutput = 0.0005 * (targetRpm - measuredRpm);\n        double output = Math.max(0.0, Math.min(12.0, feedforward + pidOutput));\n        System.out.printf(Locale.US, \"%.4f%n\", output);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-ir-3-ex1",
  "title": "取球狀態切換",
  "category": "infinite-recharge",
  "difficulty": "中等",
  "tags": [
   "狀態機",
   "進球機構",
   "狀態模擬"
  ],
  "statement": "本題模擬 2020 Infinite Recharge 進球機構與輸送帶的狀態切換。球路系統有三種狀態：IDLE（待命）、INTAKING（取球中）、FEEDING（送球中），初始狀態為 IDLE。依序執行一串指令，每個指令執行後輸出目前狀態。指令規則：START（開始取球）只有在 IDLE 時才能切換到 INTAKING，在其他狀態下忽略、狀態不變，避免在送球途中突然開始吸球；FEED（開始送球）只有在 INTAKING 時才能切換到 FEEDING，其他狀態下忽略；STOP（停止）不論目前狀態為何，一律回到 IDLE。",
  "inputSpec": "第一行整數 n（指令數量）；接下來 n 行，每行一個指令，只會是 START、FEED、STOP 其中之一。",
  "outputSpec": "輸出 n 行，每行是執行完該指令後的狀態：IDLE、INTAKING 或 FEEDING。",
  "constraints": "1 <= n <= 1000",
  "samples": [
   {
    "input": "3\nSTART\nSTART\nFEED\n",
    "output": "INTAKING\nINTAKING\nFEEDING\n"
   },
   {
    "input": "5\nSTART\nFEED\nSTART\nSTOP\nSTART\n",
    "output": "INTAKING\nFEEDING\nFEEDING\nIDLE\nINTAKING\n"
   }
  ],
  "tests": [
   {
    "input": "1\nFEED\n",
    "output": "IDLE\n"
   },
   {
    "input": "1\nSTOP\n",
    "output": "IDLE\n"
   },
   {
    "input": "2\nSTART\nSTART\n",
    "output": "INTAKING\nINTAKING\n"
   },
   {
    "input": "7\nSTART\nSTOP\nFEED\nSTART\nFEED\nFEED\nSTOP\n",
    "output": "INTAKING\nIDLE\nIDLE\nINTAKING\nFEEDING\nFEEDING\nIDLE\n"
   },
   {
    "input": "4\nFEED\nSTART\nFEED\nSTART\n",
    "output": "IDLE\nINTAKING\nFEEDING\nFEEDING\n"
   },
   {
    "input": "6\nSTART\nFEED\nSTOP\nFEED\nSTART\nFEED\n",
    "output": "INTAKING\nFEEDING\nIDLE\nIDLE\nINTAKING\nFEEDING\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        String state = \"IDLE\";\n        StringBuilder sb = new StringBuilder();\n        for (int i = 0; i < n; i++) {\n            String command = sc.next();\n            if (command.equals(\"START\") && state.equals(\"IDLE\")) {\n                state = \"INTAKING\";\n            } else if (command.equals(\"FEED\") && state.equals(\"INTAKING\")) {\n                state = \"FEEDING\";\n            } else if (command.equals(\"STOP\")) {\n                state = \"IDLE\";\n            }\n            sb.append(state).append('\\n');\n        }\n        System.out.print(sb);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-ir-3-ex2",
  "title": "球數管理與滿球停止",
  "category": "infinite-recharge",
  "difficulty": "簡單",
  "tags": [
   "狀態模擬",
   "條件判斷",
   "計數器"
  ],
  "statement": "本題模擬 Infinite Recharge 進球機構的球數管理邏輯，不需使用 WPILib。機器人一開始球數為 0，狀態為 INTAKING（進球中）。感測器每偵測到一顆球，就呼叫一次 onBallDetected()：球數先加一，接著若球數大於等於 5，狀態切換為 HOLDING（等球，提醒操作員該射球了）；球數小於 5 時狀態維持 INTAKING。即使已經滿 5 顆，之後再偵測到球，球數仍照樣加一，狀態維持 HOLDING。\n輸入一個整數 N，代表感測器總共偵測到球的次數。若 N 大於 0，請在每次偵測後各輸出一行，格式為「球數 狀態」，例如第 5 次偵測後輸出「5 HOLDING」。若 N 等於 0（完全沒偵測到球），只輸出初始狀態一行「0 INTAKING」。",
  "inputSpec": "一行，一個整數 N，代表偵測到球的次數。",
  "outputSpec": "N 大於 0 時共 N 行，每行格式為「球數 狀態」，狀態為 INTAKING 或 HOLDING；N 等於 0 時只輸出一行「0 INTAKING」。",
  "constraints": "0 <= N <= 20",
  "samples": [
   {
    "input": "3\n",
    "output": "1 INTAKING\n2 INTAKING\n3 INTAKING\n"
   },
   {
    "input": "6\n",
    "output": "1 INTAKING\n2 INTAKING\n3 INTAKING\n4 INTAKING\n5 HOLDING\n6 HOLDING\n"
   }
  ],
  "tests": [
   {
    "input": "0\n",
    "output": "0 INTAKING\n"
   },
   {
    "input": "1\n",
    "output": "1 INTAKING\n"
   },
   {
    "input": "4\n",
    "output": "1 INTAKING\n2 INTAKING\n3 INTAKING\n4 INTAKING\n"
   },
   {
    "input": "5\n",
    "output": "1 INTAKING\n2 INTAKING\n3 INTAKING\n4 INTAKING\n5 HOLDING\n"
   },
   {
    "input": "7\n",
    "output": "1 INTAKING\n2 INTAKING\n3 INTAKING\n4 INTAKING\n5 HOLDING\n6 HOLDING\n7 HOLDING\n"
   },
   {
    "input": "10\n",
    "output": "1 INTAKING\n2 INTAKING\n3 INTAKING\n4 INTAKING\n5 HOLDING\n6 HOLDING\n7 HOLDING\n8 HOLDING\n9 HOLDING\n10 HOLDING\n"
   },
   {
    "input": "20\n",
    "output": "1 INTAKING\n2 INTAKING\n3 INTAKING\n4 INTAKING\n5 HOLDING\n6 HOLDING\n7 HOLDING\n8 HOLDING\n9 HOLDING\n10 HOLDING\n11 HOLDING\n12 HOLDING\n13 HOLDING\n14 HOLDING\n15 HOLDING\n16 HOLDING\n17 HOLDING\n18 HOLDING\n19 HOLDING\n20 HOLDING\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        int ballCount = 0;\n        String state = \"INTAKING\";\n        if (n == 0) {\n            System.out.println(ballCount + \" \" + state);\n            return;\n        }\n        for (int i = 0; i < n; i++) {\n            ballCount = ballCount + 1;\n            if (ballCount >= 5) {\n                state = \"HOLDING\";\n            }\n            System.out.println(ballCount + \" \" + state);\n        }\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-ir-3-ex3",
  "title": "卡球時反轉輸送帶",
  "category": "infinite-recharge",
  "difficulty": "簡單",
  "tags": [
   "時間軸模擬",
   "條件判斷",
   "輸送帶"
  ],
  "statement": "本題模擬輸送帶卡球排除方法 clearJam() 執行後，輸送帶速度隨時間的變化，不需使用 WPILib 或 Timer。clearJam() 在時間 t = 0 被呼叫，依序做三件事：先讓輸送帶以速度 -0.5 反轉（負值代表反轉），持續 0.5 秒把卡住的球退出來；接著停下輸送帶，速度變為 0.0，之後一直維持停止，等待操作員確認。也就是說：當 0 <= t < 0.5 時速度為 -0.5；當 t >= 0.5 時速度為 0.0。注意 t 剛好等於 0.5 時反轉已經結束，速度是 0.0。\n輸入第一行是查詢次數 Q，接下來 Q 行每行一個小數 t，代表 clearJam() 被呼叫後經過的秒數。對每個查詢輸出一行當時的輸送帶速度，固定輸出到小數點後一位（-0.5 或 0.0）。",
  "inputSpec": "第一行整數 Q；接下來 Q 行，每行一個小數 t（秒）。",
  "outputSpec": "共 Q 行，每行輸出該時刻的輸送帶速度，固定小數點後一位：-0.5 或 0.0。",
  "constraints": "1 <= Q <= 20，0 <= t <= 10",
  "samples": [
   {
    "input": "3\n0\n0.25\n1\n",
    "output": "-0.5\n-0.5\n0.0\n"
   },
   {
    "input": "2\n0.5\n0.49\n",
    "output": "0.0\n-0.5\n"
   }
  ],
  "tests": [
   {
    "input": "1\n0\n",
    "output": "-0.5\n"
   },
   {
    "input": "1\n0.5\n",
    "output": "0.0\n"
   },
   {
    "input": "4\n0.1\n0.499\n0.5\n0.501\n",
    "output": "-0.5\n-0.5\n0.0\n0.0\n"
   },
   {
    "input": "3\n2\n5.5\n10\n",
    "output": "0.0\n0.0\n0.0\n"
   },
   {
    "input": "5\n0\n0.2\n0.4\n0.6\n0.8\n",
    "output": "-0.5\n-0.5\n-0.5\n0.0\n0.0\n"
   },
   {
    "input": "2\n0.4999\n0.5001\n",
    "output": "-0.5\n0.0\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int q = sc.nextInt();\n        for (int i = 0; i < q; i++) {\n            double t = sc.nextDouble();\n            double speed = (t < 0.5) ? -0.5 : 0.0;\n            System.out.printf(Locale.US, \"%.1f\\n\", speed);\n        }\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-ir-2-ex1",
  "title": "讀取偏移角並算出轉向",
  "category": "infinite-recharge",
  "difficulty": "中等",
  "tags": [
   "Limelight 瞄準",
   "比例控制",
   "數值限制"
  ],
  "statement": "本題模擬 Limelight 瞄準指令每一圈的轉向計算，不需使用 WPILib 或 NetworkTables。視覺感測器提供兩個數值：tv 代表是否看到目標（1 表示有看到，0 表示沒看到），tx 代表目標的水平偏移角（單位：度，正值代表目標在畫面右邊，負值代表在左邊）。瞄準時底盤只原地轉向、不前進，所以前進速度固定為 0。轉向輸出 turn 的算法如下：若 tv 為 0（沒看到目標），不要亂轉，turn = 0；若 tv 為 1，turn = tx * 0.02，但必須限制在 -0.5 到 0.5 之間（超過 0.5 就取 0.5，小於 -0.5 就取 -0.5）。\n輸入一行兩個數：整數 tv 與小數 tx。輸出一行兩個數「前進速度 轉向輸出」，皆固定輸出到小數點後兩位，四捨五入；若結果為零，輸出 0.00，不要輸出 -0.00。",
  "inputSpec": "一行，整數 tv（0 或 1）與小數 tx（偏移角，度），以空白分隔。",
  "outputSpec": "一行兩個小數「前進速度 轉向輸出」，固定小數點後兩位；零輸出 0.00，不輸出 -0.00。",
  "constraints": "tv 為 0 或 1，-30 <= tx <= 30",
  "samples": [
   {
    "input": "1 10\n",
    "output": "0.00 0.20\n"
   },
   {
    "input": "0 15\n",
    "output": "0.00 0.00\n"
   }
  ],
  "tests": [
   {
    "input": "1 0\n",
    "output": "0.00 0.00\n"
   },
   {
    "input": "1 -10\n",
    "output": "0.00 -0.20\n"
   },
   {
    "input": "1 30\n",
    "output": "0.00 0.50\n"
   },
   {
    "input": "1 -30\n",
    "output": "0.00 -0.50\n"
   },
   {
    "input": "1 25\n",
    "output": "0.00 0.50\n"
   },
   {
    "input": "1 -25\n",
    "output": "0.00 -0.50\n"
   },
   {
    "input": "0 -20\n",
    "output": "0.00 0.00\n"
   },
   {
    "input": "1 2.5\n",
    "output": "0.00 0.05\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int tv = sc.nextInt();\n        double tx = sc.nextDouble();\n        double turn = 0.0;\n        if (tv == 1) {\n            turn = tx * 0.02;\n            if (turn > 0.5) {\n                turn = 0.5;\n            }\n            if (turn < -0.5) {\n                turn = -0.5;\n            }\n        }\n        if (Math.abs(turn) < 0.005) {\n            turn = 0.0;\n        }\n        System.out.printf(Locale.US, \"%.2f %.2f\\n\", 0.0, turn);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-ir-2-ex2",
  "title": "寫出瞄準完成的條件",
  "category": "infinite-recharge",
  "difficulty": "簡單",
  "tags": [
   "Limelight 瞄準",
   "邏輯運算",
   "絕對值"
  ],
  "statement": "本題模擬瞄準指令的結束條件 isFinished()，不需使用 WPILib。瞄準指令不能一直轉下去，必須同時滿足兩個條件才算對準完成：第一，有看到目標（tv = 1）；第二，目標水平偏移角 tx 的絕對值小於 1.0 度。只要任一條件不成立（沒看到目標，或偏移角絕對值大於等於 1.0），就不算完成。特別注意：tx 剛好等於 1.0 或 -1.0 時，絕對值等於 1.0，不小於 1.0，所以不算完成；tv = 0 時即使 tx = 0 也不算完成。\n輸入第一行是查詢次數 Q，接下來 Q 行每行包含整數 tv 與小數 tx。對每個查詢輸出一行：對準完成輸出 YES，否則輸出 NO。",
  "inputSpec": "第一行整數 Q；接下來 Q 行，每行整數 tv（0 或 1）與小數 tx，以空白分隔。",
  "outputSpec": "共 Q 行，每行輸出 YES（對準完成）或 NO（尚未完成）。",
  "constraints": "1 <= Q <= 20，tv 為 0 或 1，-30 <= tx <= 30",
  "samples": [
   {
    "input": "2\n1 0.5\n1 3\n",
    "output": "YES\nNO\n"
   },
   {
    "input": "2\n0 0\n1 -0.99\n",
    "output": "NO\nYES\n"
   }
  ],
  "tests": [
   {
    "input": "1\n1 0\n",
    "output": "YES\n"
   },
   {
    "input": "1\n1 1.0\n",
    "output": "NO\n"
   },
   {
    "input": "1\n1 -1.0\n",
    "output": "NO\n"
   },
   {
    "input": "3\n1 0.99\n1 -0.99\n0 0.5\n",
    "output": "YES\nYES\nNO\n"
   },
   {
    "input": "4\n1 5\n1 -5\n0 0\n1 0.1\n",
    "output": "NO\nNO\nNO\nYES\n"
   },
   {
    "input": "2\n1 1.01\n1 -0.01\n",
    "output": "NO\nYES\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int q = sc.nextInt();\n        for (int i = 0; i < q; i++) {\n            int tv = sc.nextInt();\n            double tx = sc.nextDouble();\n            boolean finished = (tv == 1) && Math.abs(tx) < 1.0;\n            System.out.println(finished ? \"YES\" : \"NO\");\n        }\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-ir-2-ex3",
  "title": "用循序群組串起自動流程",
  "category": "infinite-recharge",
  "difficulty": "中等",
  "tags": [
   "循序指令群組",
   "時間軸模擬",
   "自動模式"
  ],
  "statement": "本題模擬 WPILib SequentialCommandGroup（循序指令群組）的執行方式，不需使用 WPILib。自動模式由三個步驟依序組成：DRIVE（開去取球）、AIM（瞄準）、SHOOT（射球），順序固定不能亂，而且必須等前一步完全結束，下一步才會開始，三個步驟不會同時執行。已知三個步驟各自需要 a、b、c 秒：DRIVE 在時間區間 [0, a) 執行，AIM 在 [a, a+b) 執行，SHOOT 在 [a+b, a+b+c) 執行；時間到達 a+b+c 之後，整個自動流程結束，狀態為 DONE。注意邊界：時間剛好等於 a 時，DRIVE 已經結束、AIM 正在執行；剛好等於 a+b 時是 SHOOT；剛好等於 a+b+c 時是 DONE。\n輸入第一行三個正整數 a b c，依序是 DRIVE、AIM、SHOOT 的秒數；第二行整數 Q；接下來 Q 行每行一個整數 t，代表自動模式開始後經過的秒數。對每個查詢輸出一行當時正在執行的步驟名稱（DRIVE、AIM、SHOOT 或 DONE）。",
  "inputSpec": "第一行三個正整數 a b c；第二行整數 Q；接下來 Q 行，每行一個整數 t。",
  "outputSpec": "共 Q 行，每行輸出 DRIVE、AIM、SHOOT 或 DONE 其中之一。",
  "constraints": "1 <= a, b, c <= 100，1 <= Q <= 20，0 <= t <= 1000",
  "samples": [
   {
    "input": "5 3 2\n4\n0\n5\n8\n10\n",
    "output": "DRIVE\nAIM\nSHOOT\nDONE\n"
   },
   {
    "input": "10 5 5\n3\n9\n14\n25\n",
    "output": "DRIVE\nAIM\nDONE\n"
   }
  ],
  "tests": [
   {
    "input": "1 1 1\n5\n0\n1\n2\n3\n100\n",
    "output": "DRIVE\nAIM\nSHOOT\nDONE\nDONE\n"
   },
   {
    "input": "15 3 2\n4\n14\n15\n17\n20\n",
    "output": "DRIVE\nAIM\nAIM\nDONE\n"
   },
   {
    "input": "2 2 2\n1\n0\n",
    "output": "DRIVE\n"
   },
   {
    "input": "30 10 5\n6\n29\n30\n39\n40\n44\n45\n",
    "output": "DRIVE\nAIM\nAIM\nSHOOT\nSHOOT\nDONE\n"
   },
   {
    "input": "1 100 1\n4\n0\n1\n100\n101\n",
    "output": "DRIVE\nAIM\nAIM\nSHOOT\n"
   },
   {
    "input": "7 7 7\n3\n7\n14\n21\n",
    "output": "AIM\nSHOOT\nDONE\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        long a = sc.nextLong();\n        long b = sc.nextLong();\n        long c = sc.nextLong();\n        int q = sc.nextInt();\n        for (int i = 0; i < q; i++) {\n            long t = sc.nextLong();\n            String step;\n            if (t < a) {\n                step = \"DRIVE\";\n            } else if (t < a + b) {\n                step = \"AIM\";\n            } else if (t < a + b + c) {\n                step = \"SHOOT\";\n            } else {\n                step = \"DONE\";\n            }\n            System.out.println(step);\n        }\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-ir-4-ex1",
  "title": "寫出手動開始的交接邏輯",
  "category": "infinite-recharge",
  "difficulty": "簡單",
  "tags": [
   "模式交接",
   "條件判斷",
   "底盤控制"
  ],
  "statement": "本題模擬比賽中手動模式（teleop）開始時的交接邏輯 teleopInit()，不需使用 WPILib。交接規則如下：先確認自動模式是否已經結束（autoFinished = 1 表示已結束，0 表示尚未結束）。若自動模式已結束，就把底盤停下來（前進速度與轉向速度都歸零），讓操作員從乾淨的狀態接手，狀態輸出 READY。若自動模式尚未結束，則什麼都不改，底盤維持原本的前進速度與轉向速度，狀態輸出 WAIT。\n輸入一行三個數：整數 autoFinished（0 或 1）、小數 forward（目前前進速度）、小數 turn（目前轉向速度）。輸出一行「前進速度 轉向速度 狀態」，速度固定輸出到小數點後兩位，四捨五入；若速度為零，輸出 0.00，不要輸出 -0.00；狀態為 READY 或 WAIT。",
  "inputSpec": "一行，整數 autoFinished（0 或 1）、小數 forward、小數 turn，以空白分隔。",
  "outputSpec": "一行「前進速度 轉向速度 狀態」，速度固定小數點後兩位（零輸出 0.00），狀態為 READY 或 WAIT。",
  "constraints": "autoFinished 為 0 或 1，-1 <= forward, turn <= 1",
  "samples": [
   {
    "input": "1 0.8 -0.3\n",
    "output": "0.00 0.00 READY\n"
   },
   {
    "input": "0 0.8 -0.3\n",
    "output": "0.80 -0.30 WAIT\n"
   }
  ],
  "tests": [
   {
    "input": "1 0 0\n",
    "output": "0.00 0.00 READY\n"
   },
   {
    "input": "0 0 0\n",
    "output": "0.00 0.00 WAIT\n"
   },
   {
    "input": "1 -1 1\n",
    "output": "0.00 0.00 READY\n"
   },
   {
    "input": "0 -0.55 0.25\n",
    "output": "-0.55 0.25 WAIT\n"
   },
   {
    "input": "0 1 -1\n",
    "output": "1.00 -1.00 WAIT\n"
   },
   {
    "input": "1 0.01 -0.01\n",
    "output": "0.00 0.00 READY\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int autoFinished = sc.nextInt();\n        double forward = sc.nextDouble();\n        double turn = sc.nextDouble();\n        String status;\n        if (autoFinished == 1) {\n            forward = 0.0;\n            turn = 0.0;\n            status = \"READY\";\n        } else {\n            status = \"WAIT\";\n        }\n        if (Math.abs(forward) < 0.005) {\n            forward = 0.0;\n        }\n        if (Math.abs(turn) < 0.005) {\n            turn = 0.0;\n        }\n        System.out.printf(Locale.US, \"%.2f %.2f %s\\n\", forward, turn, status);\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-ir-4-ex2",
  "title": "賽前檢查：電池電壓",
  "category": "infinite-recharge",
  "difficulty": "簡單",
  "tags": [
   "賽前檢查",
   "條件判斷",
   "電池電壓"
  ],
  "statement": "本題模擬賽前檢查中的電池電壓檢查，不需使用 WPILib。規則：電池電壓必須高於 12.5 伏特才算通過、可以上場；電壓小於等於 12.5 伏特都不通過。特別注意：電壓剛好等於 12.5 時，因為沒有「高於」12.5，所以不通過（充飽的電池靜置時約 12.6 伏特以上，門檻不能訂太低，否則快沒電的電池也會被放行）。\n輸入一行一個小數 voltage，代表電池電壓（伏特）。若通過，只輸出一行 PASS。若不通過，輸出兩行：第一行印出警告「電壓不足，請更換電池」，第二行輸出 FAIL。",
  "inputSpec": "一行，一個小數 voltage，代表電池電壓（伏特）。",
  "outputSpec": "通過時只輸出一行 PASS；不通過時輸出兩行，第一行「電壓不足，請更換電池」，第二行 FAIL。",
  "constraints": "0 <= voltage <= 20",
  "samples": [
   {
    "input": "12.8\n",
    "output": "PASS\n"
   },
   {
    "input": "12.1\n",
    "output": "電壓不足，請更換電池\nFAIL\n"
   }
  ],
  "tests": [
   {
    "input": "12.5\n",
    "output": "電壓不足，請更換電池\nFAIL\n"
   },
   {
    "input": "12.51\n",
    "output": "PASS\n"
   },
   {
    "input": "12.49\n",
    "output": "電壓不足，請更換電池\nFAIL\n"
   },
   {
    "input": "0\n",
    "output": "電壓不足，請更換電池\nFAIL\n"
   },
   {
    "input": "13.5\n",
    "output": "PASS\n"
   },
   {
    "input": "20\n",
    "output": "PASS\n"
   },
   {
    "input": "11.9\n",
    "output": "電壓不足，請更換電池\nFAIL\n"
   }
  ],
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double voltage = sc.nextDouble();\n        if (voltage > 12.5) {\n            System.out.println(\"PASS\");\n        } else {\n            System.out.println(\"電壓不足，請更換電池\");\n            System.out.println(\"FAIL\");\n        }\n    }\n}\n",
  "kind": "logic"
 },
 {
  "id": "lesson-ir-4-ex3",
  "title": "感測器無讀值時停下並提示",
  "category": "infinite-recharge",
  "difficulty": "簡單",
  "tags": [
   "感測器保護",
   "條件判斷",
   "底盤控制"
  ],
  "statement": "本題模擬比賽中感測器保護邏輯 driveSafely() 在連續多個控制週期的行為，不需使用 WPILib。每個週期先檢查感測器是否正常（sensorOk = 1 表示正常，0 表示無讀值）：感測器正常時，底盤以前進速度 0.5、轉向速度 0.0 前進；感測器無讀值時，不能繼續用舊數字亂開，必須把底盤停下（前進速度與轉向速度都為 0.0），並印出提示「感測器無讀值，已停下」。\n輸入第一行是週期數 Q，接下來 Q 行每行一個整數 sensorOk（0 或 1）。對每個週期依序輸出：先輸出一行「前進速度 轉向速度」，固定輸出到小數點後一位；若該週期感測器無讀值，緊接著再輸出一行提示「感測器無讀值，已停下」。",
  "inputSpec": "第一行整數 Q；接下來 Q 行，每行一個整數 sensorOk（0 或 1）。",
  "outputSpec": "每個週期先輸出一行「前進速度 轉向速度」（固定小數點後一位）；sensorOk 為 0 的週期再多輸出一行「感測器無讀值，已停下」。",
  "constraints": "1 <= Q <= 20，sensorOk 為 0 或 1",
  "samples": [
   {
    "input": "3\n1\n1\n0\n",
    "output": "0.5 0.0\n0.5 0.0\n0.0 0.0\n感測器無讀值，已停下\n"
   },
   {
    "input": "2\n0\n1\n",
    "output": "0.0 0.0\n感測器無讀值，已停下\n0.5 0.0\n"
   }
  ],
  "tests": [
   {
    "input": "1\n1\n",
    "output": "0.5 0.0\n"
   },
   {
    "input": "1\n0\n",
    "output": "0.0 0.0\n感測器無讀值，已停下\n"
   },
   {
    "input": "4\n1\n0\n1\n0\n",
    "output": "0.5 0.0\n0.0 0.0\n感測器無讀值，已停下\n0.5 0.0\n0.0 0.0\n感測器無讀值，已停下\n"
   },
   {
    "input": "3\n0\n0\n0\n",
    "output": "0.0 0.0\n感測器無讀值，已停下\n0.0 0.0\n感測器無讀值，已停下\n0.0 0.0\n感測器無讀值，已停下\n"
   },
   {
    "input": "5\n1\n1\n1\n1\n1\n",
    "output": "0.5 0.0\n0.5 0.0\n0.5 0.0\n0.5 0.0\n0.5 0.0\n"
   },
   {
    "input": "6\n0\n1\n0\n1\n0\n1\n",
    "output": "0.0 0.0\n感測器無讀值，已停下\n0.5 0.0\n0.0 0.0\n感測器無讀值，已停下\n0.5 0.0\n0.0 0.0\n感測器無讀值，已停下\n0.5 0.0\n"
   }
  ],
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int q = sc.nextInt();\n        for (int i = 0; i < q; i++) {\n            int sensorOk = sc.nextInt();\n            if (sensorOk == 1) {\n                System.out.printf(Locale.US, \"%.1f %.1f\\n\", 0.5, 0.0);\n            } else {\n                System.out.printf(Locale.US, \"%.1f %.1f\\n\", 0.0, 0.0);\n                System.out.println(\"感測器無讀值，已停下\");\n            }\n        }\n    }\n}\n",
  "kind": "logic"
 }
];

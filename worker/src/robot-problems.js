// 實戰主線階段一判題題庫：5 課共 14 題機器人情境 Java I/O 題（id = rb-<lessonId>-<序號>）。
// tests（隱藏測資）與 solution（參考解）只能存在 Worker 端，API 回傳經 ojPublicProblem 過濾。
// /api/oj/problems 列表仍只回 OJ 30 題，rb- 題不進列表；詳情與送出與 OJ 共用接口。
// 部署 Worker 時必須連同本模組一起上傳。題目 id 穩定，不要改（送出紀錄以 id 對應）。

export const ROBOT_PROBLEMS = [
 {
  "id": "rb-java-1-1",
  "lessonId": "java-1",
  "title": "馬達輸出百分比換算",
  "category": "robot",
  "difficulty": "簡單",
  "tags": [
   "變數",
   "型別",
   "double"
  ],
  "statement": "馬達控制器接受 -1.0 到 1.0 的輸出值（power），但駕駛習慣用百分比思考。請讀入整數百分比 percent 與電池電壓 batteryVoltage（double），把百分比換算成 power（percent 除以 100.0），再估算送到馬達的電壓 power * batteryVoltage（忽略線路壓降的估算值）。注意 percent 是整數，相除時要讓結果是小數，不要用整數除法。",
  "inputSpec": "一行兩個數，以空白分隔：整數 percent 與小數 batteryVoltage。",
  "outputSpec": "共兩行：第一行 power，第二行估算電壓，皆固定顯示小數點後兩位。",
  "constraints": "-100 ≤ percent ≤ 100；9.0 ≤ batteryVoltage ≤ 13.0",
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int percent = sc.nextInt();\n        double batteryVoltage = sc.nextDouble();\n        double power = percent / 100.0;\n        double motorVoltage = power * batteryVoltage;\n        System.out.printf(Locale.US, \"%.2f%n\", power);\n        System.out.printf(Locale.US, \"%.2f%n\", motorVoltage);\n    }\n}\n",
  "samples": [
   {
    "input": "60 12.0\n",
    "output": "0.60\n7.20\n"
   },
   {
    "input": "-40 11.5\n",
    "output": "-0.40\n-4.60\n"
   }
  ],
  "tests": [
   {
    "input": "0 12.6\n",
    "output": "0.00\n0.00\n"
   },
   {
    "input": "100 12.4\n",
    "output": "1.00\n12.40\n"
   },
   {
    "input": "-75 11.6\n",
    "output": "-0.75\n-8.70\n"
   },
   {
    "input": "35 12.0\n",
    "output": "0.35\n4.20\n"
   },
   {
    "input": "-15 10.8\n",
    "output": "-0.15\n-1.62\n"
   },
   {
    "input": "85 11.8\n",
    "output": "0.85\n10.03\n"
   },
   {
    "input": "5 9.6\n",
    "output": "0.05\n0.48\n"
   },
   {
    "input": "33 12.5\n",
    "output": "0.33\n4.13\n"
   },
   {
    "input": "-1 9.0\n",
    "output": "-0.01\n-0.09\n"
   },
   {
    "input": "99 13.0\n",
    "output": "0.99\n12.87\n"
   }
  ],
  "floatTolerance": null
 },
 {
  "id": "rb-java-1-2",
  "lessonId": "java-1",
  "title": "英吋換算公分與公尺",
  "category": "robot",
  "difficulty": "簡單",
  "tags": [
   "變數",
   "單位換算",
   "double"
  ],
  "statement": "FRC 的零件尺寸常用英吋（inch）標示，例如 6 英吋輪子；寫程式算距離時卻要用公尺。已知 1 英吋 = 2.54 公分。請讀入英吋數 inches（double），換算成公分與公尺並印出。",
  "inputSpec": "一行一個小數 inches。",
  "outputSpec": "共兩行：第一行公分（小數點後兩位），第二行公尺（小數點後四位）。",
  "constraints": "0 ≤ inches ≤ 200",
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double inches = sc.nextDouble();\n        double cm = inches * 2.54;\n        double meters = cm / 100.0;\n        System.out.printf(Locale.US, \"%.2f%n\", cm);\n        System.out.printf(Locale.US, \"%.4f%n\", meters);\n    }\n}\n",
  "samples": [
   {
    "input": "6\n",
    "output": "15.24\n0.1524\n"
   },
   {
    "input": "10\n",
    "output": "25.40\n0.2540\n"
   }
  ],
  "tests": [
   {
    "input": "0\n",
    "output": "0.00\n0.0000\n"
   },
   {
    "input": "1\n",
    "output": "2.54\n0.0254\n"
   },
   {
    "input": "3.5\n",
    "output": "8.89\n0.0889\n"
   },
   {
    "input": "12\n",
    "output": "30.48\n0.3048\n"
   },
   {
    "input": "2.5\n",
    "output": "6.35\n0.0635\n"
   },
   {
    "input": "0.5\n",
    "output": "1.27\n0.0127\n"
   },
   {
    "input": "100\n",
    "output": "254.00\n2.5400\n"
   },
   {
    "input": "200\n",
    "output": "508.00\n5.0800\n"
   },
   {
    "input": "7.5\n",
    "output": "19.05\n0.1905\n"
   }
  ],
  "floatTolerance": null
 },
 {
  "id": "rb-java-1-3",
  "lessonId": "java-1",
  "title": "平均每場得分",
  "category": "robot",
  "difficulty": "簡單",
  "tags": [
   "型別轉換",
   "整數除法",
   "餘數"
  ],
  "statement": "聯盟賽打了幾場，總分累積在 totalPoints。請算出平均每場得分（小數）、整數除法的商（每場至少幾分）與餘數。平均若用整數除法會把小數丟掉，相除前要先轉成 double。",
  "inputSpec": "一行兩個整數，以空白分隔：totalPoints 與 games。",
  "outputSpec": "共三行：平均分（小數點後兩位）、totalPoints / games 的商、totalPoints % games 的餘數。",
  "constraints": "0 ≤ totalPoints ≤ 100000；1 ≤ games ≤ 1000",
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int totalPoints = sc.nextInt();\n        int games = sc.nextInt();\n        double average = (double) totalPoints / games;\n        System.out.printf(Locale.US, \"%.2f%n\", average);\n        System.out.println(totalPoints / games);\n        System.out.println(totalPoints % games);\n    }\n}\n",
  "samples": [
   {
    "input": "125 4\n",
    "output": "31.25\n31\n1\n"
   },
   {
    "input": "90 3\n",
    "output": "30.00\n30\n0\n"
   }
  ],
  "tests": [
   {
    "input": "0 5\n",
    "output": "0.00\n0\n0\n"
   },
   {
    "input": "7 2\n",
    "output": "3.50\n3\n1\n"
   },
   {
    "input": "100 6\n",
    "output": "16.67\n16\n4\n"
   },
   {
    "input": "42 8\n",
    "output": "5.25\n5\n2\n"
   },
   {
    "input": "999 10\n",
    "output": "99.90\n99\n9\n"
   },
   {
    "input": "5 10\n",
    "output": "0.50\n0\n5\n"
   },
   {
    "input": "100000 1000\n",
    "output": "100.00\n100\n0\n"
   },
   {
    "input": "1 3\n",
    "output": "0.33\n0\n1\n"
   }
  ],
  "floatTolerance": null
 },
 {
  "id": "rb-java-2-1",
  "lessonId": "java-2",
  "title": "電池電壓狀態判斷",
  "category": "robot",
  "difficulty": "簡單",
  "tags": [
   "條件判斷",
   "if-else"
  ],
  "statement": "上場前要檢查電池電壓 voltage（double）：12.4V（含）以上輸出 READY；11.8V（含）以上、未滿 12.4V 輸出 OK；11.0V（含）以上、未滿 11.8V 輸出 LOW；未滿 11.0V 輸出 CHARGE（先去充電）。",
  "inputSpec": "一行一個小數 voltage。",
  "outputSpec": "一行：READY、OK、LOW 或 CHARGE。",
  "constraints": "0 ≤ voltage ≤ 15",
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double voltage = sc.nextDouble();\n        if (voltage >= 12.4) {\n            System.out.println(\"READY\");\n        } else if (voltage >= 11.8) {\n            System.out.println(\"OK\");\n        } else if (voltage >= 11.0) {\n            System.out.println(\"LOW\");\n        } else {\n            System.out.println(\"CHARGE\");\n        }\n    }\n}\n",
  "samples": [
   {
    "input": "12.6\n",
    "output": "READY\n"
   },
   {
    "input": "11.2\n",
    "output": "LOW\n"
   }
  ],
  "tests": [
   {
    "input": "12.4\n",
    "output": "READY\n"
   },
   {
    "input": "12.39\n",
    "output": "OK\n"
   },
   {
    "input": "11.8\n",
    "output": "OK\n"
   },
   {
    "input": "11.79\n",
    "output": "LOW\n"
   },
   {
    "input": "11.0\n",
    "output": "LOW\n"
   },
   {
    "input": "10.99\n",
    "output": "CHARGE\n"
   },
   {
    "input": "13.0\n",
    "output": "READY\n"
   },
   {
    "input": "0\n",
    "output": "CHARGE\n"
   },
   {
    "input": "15\n",
    "output": "READY\n"
   }
  ],
  "floatTolerance": null
 },
 {
  "id": "rb-java-2-2",
  "lessonId": "java-2",
  "title": "統計射球得分",
  "category": "robot",
  "difficulty": "簡單",
  "tags": [
   "迴圈",
   "累加",
   "計數"
  ],
  "statement": "練習時射了 n 球，每球得分依序記錄（0 分沒進；進球依位置給分，下層 1 分、外圈 2 分、內圈 3 分，自動階段加倍最高 6 分）。請用迴圈讀入每一球的分數，統計總分、進球數（得分大於 0）與沒進球數。",
  "inputSpec": "第一行整數 n；第二行 n 個整數，以空白分隔，為每球得分。",
  "outputSpec": "共三行：總分、進球數、沒進球數。",
  "constraints": "1 ≤ n ≤ 100；每球得分 0 到 6",
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        int total = 0;\n        int hits = 0;\n        int misses = 0;\n        for (int i = 0; i < n; i++) {\n            int score = sc.nextInt();\n            total += score;\n            if (score > 0) {\n                hits++;\n            } else {\n                misses++;\n            }\n        }\n        System.out.println(total);\n        System.out.println(hits);\n        System.out.println(misses);\n    }\n}\n",
  "samples": [
   {
    "input": "5\n4 0 2 4 0\n",
    "output": "10\n3\n2\n"
   },
   {
    "input": "3\n0 0 0\n",
    "output": "0\n0\n3\n"
   }
  ],
  "tests": [
   {
    "input": "1\n2\n",
    "output": "2\n1\n0\n"
   },
   {
    "input": "6\n2 2 2 2 2 2\n",
    "output": "12\n6\n0\n"
   },
   {
    "input": "4\n0 4 0 4\n",
    "output": "8\n2\n2\n"
   },
   {
    "input": "8\n4 4 0 2 0 4 2 0\n",
    "output": "16\n5\n3\n"
   },
   {
    "input": "2\n0 6\n",
    "output": "6\n1\n1\n"
   },
   {
    "input": "10\n1 0 1 0 1 0 1 0 1 0\n",
    "output": "5\n5\n5\n"
   },
   {
    "input": "7\n6 4 0 3 2 1 0\n",
    "output": "16\n5\n2\n"
   }
  ],
  "floatTolerance": null
 },
 {
  "id": "rb-java-2-3",
  "lessonId": "java-2",
  "title": "搖桿死區與限幅",
  "category": "robot",
  "difficulty": "簡單",
  "tags": [
   "條件判斷",
   "絕對值",
   "死區"
  ],
  "statement": "搖桿放開時常有小偏移，所以程式要加死區（deadband）：讀入搖桿值 x（double），若絕對值小於 0.08，視為 0；接著把值限制在 -1.0 到 1.0 之間（超過就取邊界值），最後印出處理後的值。（本題是簡化版死區：只把小值歸零、不重新縮放；課 7 的 WPILib MathUtil.applyDeadband 還會把死區外的範圍重新縮放回 0 到 1。）",
  "inputSpec": "一行一個小數 x。",
  "outputSpec": "一行：處理後的值，固定顯示小數點後兩位（四捨五入後為 0 時印 0.00，不要印 -0.00）。",
  "constraints": "-2 ≤ x ≤ 2",
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double x = sc.nextDouble();\n        if (Math.abs(x) < 0.08) {\n            x = 0.0;\n        }\n        if (x > 1.0) {\n            x = 1.0;\n        } else if (x < -1.0) {\n            x = -1.0;\n        }\n        if (Math.abs(x) < 0.005) {\n            x = 0.0;\n        }\n        System.out.printf(Locale.US, \"%.2f%n\", x);\n    }\n}\n",
  "samples": [
   {
    "input": "0.05\n",
    "output": "0.00\n"
   },
   {
    "input": "-0.65\n",
    "output": "-0.65\n"
   }
  ],
  "tests": [
   {
    "input": "0.08\n",
    "output": "0.08\n"
   },
   {
    "input": "-0.079\n",
    "output": "0.00\n"
   },
   {
    "input": "1.25\n",
    "output": "1.00\n"
   },
   {
    "input": "-1.5\n",
    "output": "-1.00\n"
   },
   {
    "input": "0\n",
    "output": "0.00\n"
   },
   {
    "input": "0.5\n",
    "output": "0.50\n"
   },
   {
    "input": "-0.08\n",
    "output": "-0.08\n"
   },
   {
    "input": "-0.001\n",
    "output": "0.00\n"
   },
   {
    "input": "0.999\n",
    "output": "1.00\n"
   }
  ],
  "floatTolerance": null
 },
 {
  "id": "rb-java-3-1",
  "lessonId": "java-3",
  "title": "建立 Motor 物件",
  "category": "robot",
  "difficulty": "簡單",
  "tags": [
   "類別",
   "物件",
   "建構子"
  ],
  "statement": "請定義一個 Motor 類別（與 Main 寫在同一個檔案，只有 Main 是 public）：private 欄位 name（String）與 powerPercent（int），建構子接收這兩個值，提供 getName()、getPowerPercent() 讀取，並有 direction() 方法：powerPercent 大於 0 回傳 \"FORWARD\"、小於 0 回傳 \"REVERSE\"、等於 0 回傳 \"STOP\"。主程式讀入馬達名稱與輸出百分比，建立 Motor 物件後用 getter 印出它的狀態與方向。",
  "inputSpec": "一行：馬達名稱（不含空白的英文）與整數百分比，以空白分隔。",
  "outputSpec": "共兩行：第一行「名稱: 百分比%」（例如 leftDrive: 60%），第二行 direction() 的回傳值。",
  "constraints": "名稱長度 1 到 20；-100 ≤ 百分比 ≤ 100",
  "solution": "import java.util.Scanner;\n\nclass Motor {\n    private String name;\n    private int powerPercent;\n\n    Motor(String name, int powerPercent) {\n        this.name = name;\n        this.powerPercent = powerPercent;\n    }\n\n    String getName() {\n        return name;\n    }\n\n    int getPowerPercent() {\n        return powerPercent;\n    }\n\n    String direction() {\n        if (powerPercent > 0) {\n            return \"FORWARD\";\n        } else if (powerPercent < 0) {\n            return \"REVERSE\";\n        } else {\n            return \"STOP\";\n        }\n    }\n}\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        String name = sc.next();\n        int powerPercent = sc.nextInt();\n        Motor motor = new Motor(name, powerPercent);\n        System.out.println(motor.getName() + \": \" + motor.getPowerPercent() + \"%\");\n        System.out.println(motor.direction());\n    }\n}\n",
  "samples": [
   {
    "input": "leftDrive 60\n",
    "output": "leftDrive: 60%\nFORWARD\n"
   },
   {
    "input": "intake -45\n",
    "output": "intake: -45%\nREVERSE\n"
   }
  ],
  "tests": [
   {
    "input": "rightDrive 0\n",
    "output": "rightDrive: 0%\nSTOP\n"
   },
   {
    "input": "shooter 100\n",
    "output": "shooter: 100%\nFORWARD\n"
   },
   {
    "input": "climber -100\n",
    "output": "climber: -100%\nREVERSE\n"
   },
   {
    "input": "indexer 1\n",
    "output": "indexer: 1%\nFORWARD\n"
   },
   {
    "input": "arm -1\n",
    "output": "arm: -1%\nREVERSE\n"
   },
   {
    "input": "lift 25\n",
    "output": "lift: 25%\nFORWARD\n"
   }
  ],
  "floatTolerance": null
 },
 {
  "id": "rb-java-3-2",
  "lessonId": "java-3",
  "title": "BallCounter 計數物件",
  "category": "robot",
  "difficulty": "中等",
  "tags": [
   "類別",
   "物件",
   "狀態"
  ],
  "statement": "機器人最多能裝 capacity 顆球（Infinite Recharge 上限 5 顆）。請定義 BallCounter 類別（與 Main 同一檔案，只有 Main 是 public），private 欄位記錄目前球數 count 與容量 capacity，提供 add()（球數加一，但不超過容量）、remove()（球數減一，但不低於 0）、getCount() 與 isFull() 方法。主程式讀入容量與一串操作（1 表示吸入一顆、-1 表示射出一顆），依序呼叫對應方法，最後印出球數與是否裝滿。",
  "inputSpec": "第一行兩個整數 capacity 與 n；第二行 n 個整數（每個為 1 或 -1），以空白分隔。n 可以是 0，此時沒有第二行。",
  "outputSpec": "共兩行：目前球數、是否裝滿（裝滿印 YES，否則印 NO）。",
  "constraints": "1 ≤ capacity ≤ 5；0 ≤ n ≤ 100",
  "solution": "import java.util.Scanner;\n\nclass BallCounter {\n    private int capacity;\n    private int count;\n\n    BallCounter(int capacity) {\n        this.capacity = capacity;\n        this.count = 0;\n    }\n\n    void add() {\n        if (count < capacity) {\n            count++;\n        }\n    }\n\n    void remove() {\n        if (count > 0) {\n            count--;\n        }\n    }\n\n    int getCount() {\n        return count;\n    }\n\n    boolean isFull() {\n        return count >= capacity;\n    }\n}\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int capacity = sc.nextInt();\n        int n = sc.nextInt();\n        BallCounter counter = new BallCounter(capacity);\n        for (int i = 0; i < n; i++) {\n            int op = sc.nextInt();\n            if (op == 1) {\n                counter.add();\n            } else if (op == -1) {\n                counter.remove();\n            }\n        }\n        System.out.println(counter.getCount());\n        System.out.println(counter.isFull() ? \"YES\" : \"NO\");\n    }\n}\n",
  "samples": [
   {
    "input": "5 6\n1 1 1 -1 1 1\n",
    "output": "4\nNO\n"
   },
   {
    "input": "3 5\n1 1 1 1 1\n",
    "output": "3\nYES\n"
   }
  ],
  "tests": [
   {
    "input": "5 0\n",
    "output": "0\nNO\n"
   },
   {
    "input": "5 3\n-1 -1 1\n",
    "output": "1\nNO\n"
   },
   {
    "input": "2 4\n1 1 -1 1\n",
    "output": "2\nYES\n"
   },
   {
    "input": "1 3\n1 -1 -1\n",
    "output": "0\nNO\n"
   },
   {
    "input": "5 10\n1 1 1 1 1 1 -1 -1 1 1\n",
    "output": "5\nYES\n"
   },
   {
    "input": "4 4\n-1 1 1 -1\n",
    "output": "1\nNO\n"
   }
  ],
  "floatTolerance": null
 },
 {
  "id": "rb-java-3-3",
  "lessonId": "java-3",
  "title": "Shooter 是否到速",
  "category": "robot",
  "difficulty": "簡單",
  "tags": [
   "類別",
   "物件",
   "方法"
  ],
  "statement": "射球前要等飛輪轉速接近目標。請定義 Shooter 類別（與 Main 同一檔案，只有 Main 是 public），private 欄位包含 targetRpm、currentRpm 與 tolerance（皆為 int），建構子接收這三個值，並有 error() 方法回傳 targetRpm - currentRpm、isReady() 方法在誤差絕對值小於等於 tolerance 時回傳 true。主程式讀入三個值建立物件，印出誤差與是否到速。",
  "inputSpec": "一行三個整數，以空白分隔：targetRpm、currentRpm、tolerance。",
  "outputSpec": "共兩行：誤差（整數，可為負）、到速印 READY，否則印 NOT_READY。",
  "constraints": "0 ≤ targetRpm, currentRpm ≤ 6000；0 ≤ tolerance ≤ 500",
  "solution": "import java.util.Scanner;\n\nclass Shooter {\n    private int targetRpm;\n    private int currentRpm;\n    private int tolerance;\n\n    Shooter(int targetRpm, int currentRpm, int tolerance) {\n        this.targetRpm = targetRpm;\n        this.currentRpm = currentRpm;\n        this.tolerance = tolerance;\n    }\n\n    int error() {\n        return targetRpm - currentRpm;\n    }\n\n    boolean isReady() {\n        return Math.abs(error()) <= tolerance;\n    }\n}\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        Shooter shooter = new Shooter(sc.nextInt(), sc.nextInt(), sc.nextInt());\n        System.out.println(shooter.error());\n        System.out.println(shooter.isReady() ? \"READY\" : \"NOT_READY\");\n    }\n}\n",
  "samples": [
   {
    "input": "3500 3480 50\n",
    "output": "20\nREADY\n"
   },
   {
    "input": "3500 3200 50\n",
    "output": "300\nNOT_READY\n"
   }
  ],
  "tests": [
   {
    "input": "3500 3450 50\n",
    "output": "50\nREADY\n"
   },
   {
    "input": "3500 3550 50\n",
    "output": "-50\nREADY\n"
   },
   {
    "input": "3500 3551 50\n",
    "output": "-51\nNOT_READY\n"
   },
   {
    "input": "0 0 0\n",
    "output": "0\nREADY\n"
   },
   {
    "input": "5000 4999 10\n",
    "output": "1\nREADY\n"
   },
   {
    "input": "3000 3100 50\n",
    "output": "-100\nNOT_READY\n"
   }
  ],
  "floatTolerance": null
 },
 {
  "id": "rb-java-4-1",
  "lessonId": "java-4",
  "title": "clamp 限幅方法",
  "category": "robot",
  "difficulty": "簡單",
  "tags": [
   "方法",
   "參數",
   "回傳值"
  ],
  "statement": "寫一個 static 方法 clamp(double value, double min, double max)：value 小於 min 回傳 min、大於 max 回傳 max、否則回傳 value 本身。主程式讀入 value、min、max，印出 clamp 的結果。馬達輸出、電壓等到處都要限幅，這個方法之後會一直用到。",
  "inputSpec": "一行三個小數，以空白分隔：value、min、max（保證 min ≤ max）。",
  "outputSpec": "一行：限幅後的值，固定顯示小數點後兩位（四捨五入後為 0 時印 0.00，不要印 -0.00）。",
  "constraints": "-100 ≤ value, min, max ≤ 100",
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    static double clamp(double value, double min, double max) {\n        if (value < min) {\n            return min;\n        }\n        if (value > max) {\n            return max;\n        }\n        return value;\n    }\n\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double value = sc.nextDouble();\n        double min = sc.nextDouble();\n        double max = sc.nextDouble();\n        double result = clamp(value, min, max);\n        if (Math.abs(result) < 0.005) {\n            result = 0.0;\n        }\n        System.out.printf(Locale.US, \"%.2f%n\", result);\n    }\n}\n",
  "samples": [
   {
    "input": "1.25 -1 1\n",
    "output": "1.00\n"
   },
   {
    "input": "0.35 -1 1\n",
    "output": "0.35\n"
   }
  ],
  "tests": [
   {
    "input": "-2.5 -1 1\n",
    "output": "-1.00\n"
   },
   {
    "input": "5 0 12\n",
    "output": "5.00\n"
   },
   {
    "input": "13.2 0 12\n",
    "output": "12.00\n"
   },
   {
    "input": "-0.5 0 12\n",
    "output": "0.00\n"
   },
   {
    "input": "7.25 0 12\n",
    "output": "7.25\n"
   },
   {
    "input": "-1 -1 1\n",
    "output": "-1.00\n"
   },
   {
    "input": "0 0 0\n",
    "output": "0.00\n"
   },
   {
    "input": "-0.001 -1 1\n",
    "output": "0.00\n"
   },
   {
    "input": "100 -100 100\n",
    "output": "100.00\n"
   }
  ],
  "floatTolerance": null
 },
 {
  "id": "rb-java-4-2",
  "lessonId": "java-4",
  "title": "Arcade Drive 混控方法",
  "category": "robot",
  "difficulty": "中等",
  "tags": [
   "方法",
   "參數",
   "混控"
  ],
  "statement": "Arcade Drive 用一支搖桿控制底盤：throttle 是前進量、turn 是轉向量（本題定義 turn 正值代表右轉，和搖桿 X 軸往右推為正一致；右轉時左輪較快）。左右馬達輸出為 left = throttle + turn、right = throttle - turn，兩者都要再限幅到 -1.0 到 1.0。請寫 clamp 方法並在主程式中算出左右輸出。（注意：WPILib arcadeDrive 的 zRotation 正值是左轉，與本題 turn 定義相反；課 7 還會學等比例縮放，本題先用限幅。）",
  "inputSpec": "一行兩個小數，以空白分隔：throttle 與 turn。",
  "outputSpec": "共兩行：left 與 right，皆固定顯示小數點後兩位（四捨五入後為 0 時印 0.00，不要印 -0.00）。",
  "constraints": "-1 ≤ throttle, turn ≤ 1",
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    static double clamp(double value, double min, double max) {\n        if (value < min) {\n            return min;\n        }\n        if (value > max) {\n            return max;\n        }\n        return value;\n    }\n\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double throttle = sc.nextDouble();\n        double turn = sc.nextDouble();\n        double left = clamp(throttle + turn, -1.0, 1.0);\n        double right = clamp(throttle - turn, -1.0, 1.0);\n        if (Math.abs(left) < 0.005) {\n            left = 0.0;\n        }\n        if (Math.abs(right) < 0.005) {\n            right = 0.0;\n        }\n        System.out.printf(Locale.US, \"%.2f%n\", left);\n        System.out.printf(Locale.US, \"%.2f%n\", right);\n    }\n}\n",
  "samples": [
   {
    "input": "0.6 0.2\n",
    "output": "0.80\n0.40\n"
   },
   {
    "input": "0.9 0.5\n",
    "output": "1.00\n0.40\n"
   }
  ],
  "tests": [
   {
    "input": "0 0\n",
    "output": "0.00\n0.00\n"
   },
   {
    "input": "-0.5 0.3\n",
    "output": "-0.20\n-0.80\n"
   },
   {
    "input": "0.2 -0.2\n",
    "output": "0.00\n0.40\n"
   },
   {
    "input": "-1 -0.5\n",
    "output": "-1.00\n-0.50\n"
   },
   {
    "input": "0.33 0.11\n",
    "output": "0.44\n0.22\n"
   },
   {
    "input": "-0.33 -0.11\n",
    "output": "-0.44\n-0.22\n"
   },
   {
    "input": "1 1\n",
    "output": "1.00\n0.00\n"
   },
   {
    "input": "-1 1\n",
    "output": "0.00\n-1.00\n"
   },
   {
    "input": "0.001 -0.002\n",
    "output": "0.00\n0.00\n"
   }
  ],
  "floatTolerance": null
 },
 {
  "id": "rb-java-4-3",
  "lessonId": "java-4",
  "title": "角度正規化方法",
  "category": "robot",
  "difficulty": "中等",
  "tags": [
   "方法",
   "參數",
   "陀螺儀"
  ],
  "statement": "陀螺儀讀到的角度可能一直累積（例如轉了兩圈變成 721 度），控制程式需要把它正規化到 -180 到 180 度之間。請寫 static 方法 normalizeAngle(int degrees)，回傳與 degrees 等效、且落在 (-180, 180] 範圍的角度（注意：180 保留 180，-180 也要變成 180）。主程式讀入角度並印出正規化結果。",
  "inputSpec": "一行一個整數 degrees。",
  "outputSpec": "一行：正規化後的角度（整數，-179 到 180 之間）。",
  "constraints": "-100000 ≤ degrees ≤ 100000",
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    static int normalizeAngle(int degrees) {\n        int angle = ((degrees + 180) % 360 + 360) % 360 - 180;\n        if (angle == -180) {\n            angle = 180;\n        }\n        return angle;\n    }\n\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int degrees = sc.nextInt();\n        System.out.println(normalizeAngle(degrees));\n    }\n}\n",
  "samples": [
   {
    "input": "270\n",
    "output": "-90\n"
   },
   {
    "input": "-270\n",
    "output": "90\n"
   }
  ],
  "tests": [
   {
    "input": "180\n",
    "output": "180\n"
   },
   {
    "input": "-180\n",
    "output": "180\n"
   },
   {
    "input": "360\n",
    "output": "0\n"
   },
   {
    "input": "540\n",
    "output": "180\n"
   },
   {
    "input": "-540\n",
    "output": "180\n"
   },
   {
    "input": "179\n",
    "output": "179\n"
   },
   {
    "input": "-181\n",
    "output": "179\n"
   },
   {
    "input": "721\n",
    "output": "1\n"
   },
   {
    "input": "-179\n",
    "output": "-179\n"
   },
   {
    "input": "100000\n",
    "output": "-80\n"
   },
   {
    "input": "-100000\n",
    "output": "80\n"
   },
   {
    "input": "0\n",
    "output": "0\n"
   }
  ],
  "floatTolerance": null
 },
 {
  "id": "rb-git-1-1",
  "lessonId": "git-1",
  "title": "Commit 訊息格式檢查",
  "category": "robot",
  "difficulty": "中等",
  "tags": [
   "Git",
   "字串",
   "條件判斷"
  ],
  "statement": "隊上約定 commit 訊息要用 Conventional Commits 簡化格式：以類型開頭（feat、fix、docs、refactor、test、chore 擇一，不支援 feat(scope) 這種寫法），接著「: 」（冒號加一個空格），再接非空白的說明（說明第一個字元不能是空白）；整句長度 10 到 50 個字元，且不能以句號「.」結尾。請讀入一整行 commit 訊息，依下列順序檢查並輸出結果：\n1. 長度小於 10：INVALID 與 TOO_SHORT\n2. 長度大於 50：INVALID 與 TOO_LONG\n3. 開頭是已知類型加冒號、但冒號後不是「: 」格式（例如 feat:add），或說明空白/以空白開頭：INVALID 與 BAD_FORMAT\n4. 開頭不是已知類型：INVALID 與 BAD_PREFIX\n5. 以句號結尾：INVALID 與 TRAILING_PERIOD\n6. 以上皆通過：VALID 與 OK",
  "inputSpec": "一整行文字（可能包含空白，也可能是空行），為 commit 訊息。",
  "outputSpec": "共兩行：第一行 VALID 或 INVALID，第二行原因代碼（OK、TOO_SHORT、TOO_LONG、BAD_FORMAT、BAD_PREFIX 或 TRAILING_PERIOD）。",
  "constraints": "訊息長度 0 到 100 個字元，只含英文字母、數字、空白與常見標點",
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        String message = sc.hasNextLine() ? sc.nextLine() : \"\";\n        String[] types = {\"feat\", \"fix\", \"docs\", \"refactor\", \"test\", \"chore\"};\n        String reason;\n        if (message.length() < 10) {\n            reason = \"TOO_SHORT\";\n        } else if (message.length() > 50) {\n            reason = \"TOO_LONG\";\n        } else {\n            boolean goodPrefix = false;\n            boolean badFormat = false;\n            for (String type : types) {\n                if (message.startsWith(type + \": \")) {\n                    goodPrefix = true;\n                } else if (message.startsWith(type + \":\")) {\n                    badFormat = true;\n                }\n            }\n            if (goodPrefix) {\n                String description = message.substring(message.indexOf(\": \") + 2);\n                if (description.isEmpty() || description.startsWith(\" \")) {\n                    badFormat = true;\n                    goodPrefix = false;\n                }\n            }\n            if (badFormat && !goodPrefix) {\n                reason = \"BAD_FORMAT\";\n            } else if (!goodPrefix) {\n                reason = \"BAD_PREFIX\";\n            } else if (message.endsWith(\".\")) {\n                reason = \"TRAILING_PERIOD\";\n            } else {\n                reason = \"OK\";\n            }\n        }\n        System.out.println(reason.equals(\"OK\") ? \"VALID\" : \"INVALID\");\n        System.out.println(reason);\n    }\n}\n",
  "samples": [
   {
    "input": "feat: add intake control\n",
    "output": "VALID\nOK\n"
   },
   {
    "input": "update code\n",
    "output": "INVALID\nBAD_PREFIX\n"
   }
  ],
  "tests": [
   {
    "input": "fix: shooter\n",
    "output": "VALID\nOK\n"
   },
   {
    "input": "feat:add intake\n",
    "output": "INVALID\nBAD_FORMAT\n"
   },
   {
    "input": "update intake code\n",
    "output": "INVALID\nBAD_PREFIX\n"
   },
   {
    "input": "docs: update README.\n",
    "output": "INVALID\nTRAILING_PERIOD\n"
   },
   {
    "input": "fix: x\n",
    "output": "INVALID\nTOO_SHORT\n"
   },
   {
    "input": "feat: add a very long description for the new intake subsystem control\n",
    "output": "INVALID\nTOO_LONG\n"
   },
   {
    "input": "test: add PID tests\n",
    "output": "VALID\nOK\n"
   },
   {
    "input": "\n",
    "output": "INVALID\nTOO_SHORT\n"
   },
   {
    "input": "refactor: \n",
    "output": "INVALID\nBAD_FORMAT\n"
   },
   {
    "input": "feat:  add intake\n",
    "output": "INVALID\nBAD_FORMAT\n"
   },
   {
    "input": "feat(intake): add control\n",
    "output": "INVALID\nBAD_PREFIX\n"
   },
   {
    "input": "chore: update deps\n",
    "output": "VALID\nOK\n"
   }
  ],
  "floatTolerance": null
 },
 {
  "id": "rb-git-1-2",
  "lessonId": "git-1",
  "title": "分支名稱檢查",
  "category": "robot",
  "difficulty": "中等",
  "tags": [
   "Git",
   "字串",
   "條件判斷"
  ],
  "statement": "隊上約定分支名稱格式為「類型/說明」：類型只能是 feature、fix、docs、chore 其中之一；說明長度 3 到 30 個字元，只能用小寫英文字母、數字與連字號「-」，不能以連字號開頭或結尾，也不能出現連續兩個連字號。請讀入分支名稱，判斷是否符合約定。",
  "inputSpec": "一行文字（不含空白），為分支名稱。",
  "outputSpec": "一行：符合印 VALID，否則印 INVALID。",
  "constraints": "分支名稱長度 1 到 60 個字元",
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        String branch = sc.hasNextLine() ? sc.nextLine().trim() : \"\";\n        String[] types = {\"feature\", \"fix\", \"docs\", \"chore\"};\n        String rest = null;\n        for (String type : types) {\n            if (branch.startsWith(type + \"/\")) {\n                rest = branch.substring(type.length() + 1);\n            }\n        }\n        boolean valid = rest != null\n            && rest.length() >= 3 && rest.length() <= 30\n            && !rest.startsWith(\"-\") && !rest.endsWith(\"-\")\n            && !rest.contains(\"--\");\n        if (valid) {\n            for (int i = 0; i < rest.length(); i++) {\n                char c = rest.charAt(i);\n                boolean ok = (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '-';\n                if (!ok) {\n                    valid = false;\n                }\n            }\n        }\n        System.out.println(valid ? \"VALID\" : \"INVALID\");\n    }\n}\n",
  "samples": [
   {
    "input": "feature/intake-control\n",
    "output": "VALID\n"
   },
   {
    "input": "Feature/intake\n",
    "output": "INVALID\n"
   }
  ],
  "tests": [
   {
    "input": "fix/shooter-pid\n",
    "output": "VALID\n"
   },
   {
    "input": "feature/a\n",
    "output": "INVALID\n"
   },
   {
    "input": "feature/-intake\n",
    "output": "INVALID\n"
   },
   {
    "input": "feature/intake-\n",
    "output": "INVALID\n"
   },
   {
    "input": "feature/intake--control\n",
    "output": "INVALID\n"
   },
   {
    "input": "feature/intake_control\n",
    "output": "INVALID\n"
   },
   {
    "input": "hotfix/intake\n",
    "output": "INVALID\n"
   },
   {
    "input": "chore/update-deps2\n",
    "output": "VALID\n"
   },
   {
    "input": "feature/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n",
    "output": "VALID\n"
   },
   {
    "input": "feature/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n",
    "output": "INVALID\n"
   },
   {
    "input": "fix/123\n",
    "output": "VALID\n"
   },
   {
    "input": "feature/abc/def\n",
    "output": "INVALID\n"
   },
   {
    "input": "docs/ab\n",
    "output": "INVALID\n"
   }
  ],
  "floatTolerance": null
 }
];

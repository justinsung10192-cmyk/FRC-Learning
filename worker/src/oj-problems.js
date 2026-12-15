// 線上判題題庫：題目、範例、隱藏測資與參考解。
// 注意：tests（隱藏測資）與 solution（參考解）只能存在 Worker 端，
// API 回傳時必須經 ojPublicProblem 過濾，絕不可進前端 bundle。
// 題目 id 穩定，新增題目往後加，不要改既有 id（送出紀錄以 id 對應）。
// 部署 Worker 時必須連同本模組一起上傳（main_module=index.js + 本檔）。

export const OJ_PROBLEMS = [
 {
  "id": "oj-java-01",
  "title": "四則運算",
  "category": "java",
  "difficulty": "簡單",
  "tags": [
   "輸入輸出",
   "算術運算",
   "整數除法"
  ],
  "statement": "讀入兩個整數 a 與 b（b 不為 0），依序輸出 a+b、a-b、a*b、a/b、a%b，每個結果各佔一行。\n其中 a/b 為整數除法，a%b 為餘數，皆依 Java 的整數運算語意：除法向零截斷，餘數的正負號與被除數 a 相同。例如 -7/3 = -2、-7%3 = -1。\n注意 a*b 可能超出 int 範圍，請使用 long 進行運算。",
  "inputSpec": "一行，包含兩個整數 a b，以空白分隔。b 不為 0。",
  "outputSpec": "共五行，依序輸出 a+b、a-b、a*b、a/b、a%b。",
  "constraints": "-10^9 <= a, b <= 10^9，b != 0",
  "samples": [
   {
    "input": "7 3\n",
    "output": "10\n4\n21\n2\n1\n"
   },
   {
    "input": "-7 3\n",
    "output": "-4\n-10\n-21\n-2\n-1\n"
   }
  ],
  "tests": [
   {
    "input": "0 5\n",
    "output": "5\n-5\n0\n0\n0\n"
   },
   {
    "input": "10 -3\n",
    "output": "7\n13\n-30\n-3\n1\n"
   },
   {
    "input": "-10 -3\n",
    "output": "-13\n-7\n30\n3\n-1\n"
   },
   {
    "input": "1000000000 1000000000\n",
    "output": "2000000000\n0\n1000000000000000000\n1\n0\n"
   },
   {
    "input": "-1000000000 7\n",
    "output": "-999999993\n-1000000007\n-7000000000\n-142857142\n-6\n"
   },
   {
    "input": "5 5\n",
    "output": "10\n0\n25\n1\n0\n"
   },
   {
    "input": "1 -1\n",
    "output": "0\n2\n-1\n-1\n0\n"
   },
   {
    "input": "-1 2\n",
    "output": "1\n-3\n-2\n0\n-1\n"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        long a = sc.nextLong();\n        long b = sc.nextLong();\n        System.out.println(a + b);\n        System.out.println(a - b);\n        System.out.println(a * b);\n        System.out.println(a / b);\n        System.out.println(a % b);\n    }\n}\n"
 },
 {
  "id": "oj-java-02",
  "title": "成績等第",
  "category": "java",
  "difficulty": "簡單",
  "tags": [
   "條件判斷",
   "if-else"
  ],
  "statement": "讀入一個整數分數，依下列標準輸出對應的等第字母：\n90 分（含）以上輸出 A；80 分（含）以上、未滿 90 分輸出 B；70 分（含）以上、未滿 80 分輸出 C；60 分（含）以上、未滿 70 分輸出 D；未滿 60 分輸出 F。",
  "inputSpec": "一行，包含一個整數分數。",
  "outputSpec": "輸出一行，為等第字母 A、B、C、D 或 F。",
  "constraints": "0 <= 分數 <= 100",
  "samples": [
   {
    "input": "95\n",
    "output": "A\n"
   },
   {
    "input": "59\n",
    "output": "F\n"
   }
  ],
  "tests": [
   {
    "input": "90\n",
    "output": "A\n"
   },
   {
    "input": "89\n",
    "output": "B\n"
   },
   {
    "input": "80\n",
    "output": "B\n"
   },
   {
    "input": "79\n",
    "output": "C\n"
   },
   {
    "input": "70\n",
    "output": "C\n"
   },
   {
    "input": "60\n",
    "output": "D\n"
   },
   {
    "input": "0\n",
    "output": "F\n"
   },
   {
    "input": "100\n",
    "output": "A\n"
   },
   {
    "input": "69\n",
    "output": "D\n"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int score = sc.nextInt();\n        char grade;\n        if (score >= 90) {\n            grade = 'A';\n        } else if (score >= 80) {\n            grade = 'B';\n        } else if (score >= 70) {\n            grade = 'C';\n        } else if (score >= 60) {\n            grade = 'D';\n        } else {\n            grade = 'F';\n        }\n        System.out.println(grade);\n    }\n}\n"
 },
 {
  "id": "oj-java-03",
  "title": "奇數總和",
  "category": "java",
  "difficulty": "簡單",
  "tags": [
   "迴圈",
   "累加",
   "long"
  ],
  "statement": "讀入整數 n，輸出 1 到 n 之間（含 1 與 n）所有奇數的總和。\n若 n 為 0 或負數，沒有任何正奇數可加，輸出 0。\n注意總和可能超出 int 範圍，請使用 long 累加。",
  "inputSpec": "一行，包含一個整數 n。",
  "outputSpec": "輸出一行，為 1..n 中所有奇數的總和；n <= 0 時輸出 0。",
  "constraints": "-10^6 <= n <= 10^6",
  "samples": [
   {
    "input": "10\n",
    "output": "25\n"
   },
   {
    "input": "1\n",
    "output": "1\n"
   }
  ],
  "tests": [
   {
    "input": "0\n",
    "output": "0\n"
   },
   {
    "input": "-5\n",
    "output": "0\n"
   },
   {
    "input": "2\n",
    "output": "1\n"
   },
   {
    "input": "3\n",
    "output": "4\n"
   },
   {
    "input": "100\n",
    "output": "2500\n"
   },
   {
    "input": "999999\n",
    "output": "250000000000\n"
   },
   {
    "input": "1000000\n",
    "output": "250000000000\n"
   },
   {
    "input": "-1000000\n",
    "output": "0\n"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        long n = sc.nextLong();\n        long sum = 0;\n        for (long i = 1; i <= n; i += 2) {\n            sum += i;\n        }\n        System.out.println(sum);\n    }\n}\n"
 },
 {
  "id": "oj-java-04",
  "title": "陣列最大值",
  "category": "java",
  "difficulty": "中等",
  "tags": [
   "陣列",
   "迴圈",
   "最大值"
  ],
  "statement": "第一行讀入整數 n，第二行讀入 n 個整數。請找出其中的最大值，以及它第一次出現的位置（位置從 1 開始計算），以空白分隔輸出。\n若最大值出現多次，只輸出第一次出現的位置。",
  "inputSpec": "第一行包含整數 n；第二行包含 n 個整數，以空白分隔。",
  "outputSpec": "輸出一行，依序為最大值與其第一次出現的位置（1-based），以一個空白分隔。",
  "constraints": "1 <= n <= 100000，每個整數介於 -10^9 與 10^9 之間",
  "samples": [
   {
    "input": "5\n3 9 9 2 9\n",
    "output": "9 2\n"
   },
   {
    "input": "1\n-7\n",
    "output": "-7 1\n"
   }
  ],
  "tests": [
   {
    "input": "4\n4 4 4 4\n",
    "output": "4 1\n"
   },
   {
    "input": "4\n-5 -2 -9 -2\n",
    "output": "-2 2\n"
   },
   {
    "input": "3\n-1000000000 0 1000000000\n",
    "output": "1000000000 3\n"
   },
   {
    "input": "8\n8 1 2 3 4 5 6 7\n",
    "output": "8 1\n"
   },
   {
    "input": "4\n0 0 -1 0\n",
    "output": "0 1\n"
   },
   {
    "input": "4\n123456789 -987654321 123456789 5\n",
    "output": "123456789 1\n"
   },
   {
    "input": "1\n-1\n",
    "output": "-1 1\n"
   },
   {
    "input": "101\n-50 -49 -48 -47 -46 -45 -44 -43 -42 -41 -40 -39 -38 -37 -36 -35 -34 -33 -32 -31 -30 -29 -28 -27 -26 -25 -24 -23 -22 -21 -20 -19 -18 -17 -16 -15 -14 -13 -12 -11 -10 -9 -8 -7 -6 -5 -4 -3 -2 -1 0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40 41 42 43 44 45 46 47 48 49 50\n",
    "output": "50 101\n"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        long max = Long.MIN_VALUE;\n        int pos = 1;\n        for (int i = 1; i <= n; i++) {\n            long x = sc.nextLong();\n            if (x > max) {\n                max = x;\n                pos = i;\n            }\n        }\n        System.out.println(max + \" \" + pos);\n    }\n}\n"
 },
 {
  "id": "oj-java-05",
  "title": "字串分析",
  "category": "java",
  "difficulty": "中等",
  "tags": [
   "字串",
   "迴圈",
   "字元判斷"
  ],
  "statement": "讀入一整行字串（可包含空白與標點符號），第一行輸出將該字串反轉後的結果，第二行輸出字串中母音字母的個數。\n母音字母為 a、e、i、o、u，不分大小寫（A、E、I、O、U 也算）。反轉時所有字元（包含空白）都要保留並依序倒過來。",
  "inputSpec": "一整行字串，可包含空白。字串長度至少為 1。",
  "outputSpec": "共兩行：第一行為反轉後的字串，第二行為母音字母個數。",
  "constraints": "1 <= 字串長度 <= 1000，字元為英文字母、數字、空白與一般標點符號",
  "samples": [
   {
    "input": "Hello World\n",
    "output": "dlroW olleH\n3\n"
   },
   {
    "input": "AEiou\n",
    "output": "uoiEA\n5\n"
   }
  ],
  "tests": [
   {
    "input": "FRC 7526\n",
    "output": "6257 CRF\n0\n"
   },
   {
    "input": "a\n",
    "output": "a\n1\n"
   },
   {
    "input": "xyz\n",
    "output": "zyx\n0\n"
   },
   {
    "input": "Programming\n",
    "output": "gnimmargorP\n3\n"
   },
   {
    "input": "Infinite Recharge\n",
    "output": "egrahceR etinifnI\n7\n"
   },
   {
    "input": "U\n",
    "output": "U\n1\n"
   },
   {
    "input": "bcdfg AEIOU\n",
    "output": "UOIEA gfdcb\n5\n"
   },
   {
    "input": "Hello, FRC!\n",
    "output": "!CRF ,olleH\n2\n"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        String s = sc.hasNextLine() ? sc.nextLine() : \"\";\n        StringBuilder reversed = new StringBuilder();\n        int vowels = 0;\n        for (int i = s.length() - 1; i >= 0; i--) {\n            char c = s.charAt(i);\n            reversed.append(c);\n            char lower = Character.toLowerCase(c);\n            if (lower == 'a' || lower == 'e' || lower == 'i' || lower == 'o' || lower == 'u') {\n                vowels++;\n            }\n        }\n        System.out.println(reversed.toString());\n        System.out.println(vowels);\n    }\n}\n"
 },
 {
  "id": "oj-java-06",
  "title": "馬達編號檢查",
  "category": "java",
  "difficulty": "簡單",
  "tags": [
   "迴圈",
   "條件判斷",
   "取餘數"
  ],
  "statement": "機器人上有編號 1 到 n 的馬達需要逐一檢查。讀入整數 n，依序對每個編號 i（1 到 n）輸出一行：\n若 i 同時是 3 與 5 的倍數，輸出 CANPWM；否則若 i 是 3 的倍數，輸出 CAN；否則若 i 是 5 的倍數，輸出 PWM；否則輸出數字 i 本身。\n若 n 為 0，不輸出任何內容。",
  "inputSpec": "一行，包含一個整數 n。",
  "outputSpec": "共 n 行，每行依規則輸出 CANPWM、CAN、PWM 或編號本身。n 為 0 時不輸出任何內容。",
  "constraints": "0 <= n <= 1000",
  "samples": [
   {
    "input": "5\n",
    "output": "1\n2\nCAN\n4\nPWM\n"
   },
   {
    "input": "15\n",
    "output": "1\n2\nCAN\n4\nPWM\nCAN\n7\n8\nCAN\nPWM\n11\nCAN\n13\n14\nCANPWM\n"
   }
  ],
  "tests": [
   {
    "input": "0\n",
    "output": ""
   },
   {
    "input": "1\n",
    "output": "1\n"
   },
   {
    "input": "3\n",
    "output": "1\n2\nCAN\n"
   },
   {
    "input": "10\n",
    "output": "1\n2\nCAN\n4\nPWM\nCAN\n7\n8\nCAN\nPWM\n"
   },
   {
    "input": "16\n",
    "output": "1\n2\nCAN\n4\nPWM\nCAN\n7\n8\nCAN\nPWM\n11\nCAN\n13\n14\nCANPWM\n16\n"
   },
   {
    "input": "30\n",
    "output": "1\n2\nCAN\n4\nPWM\nCAN\n7\n8\nCAN\nPWM\n11\nCAN\n13\n14\nCANPWM\n16\n17\nCAN\n19\nPWM\nCAN\n22\n23\nCAN\nPWM\n26\nCAN\n28\n29\nCANPWM\n"
   },
   {
    "input": "31\n",
    "output": "1\n2\nCAN\n4\nPWM\nCAN\n7\n8\nCAN\nPWM\n11\nCAN\n13\n14\nCANPWM\n16\n17\nCAN\n19\nPWM\nCAN\n22\n23\nCAN\nPWM\n26\nCAN\n28\n29\nCANPWM\n31\n"
   },
   {
    "input": "100\n",
    "output": "1\n2\nCAN\n4\nPWM\nCAN\n7\n8\nCAN\nPWM\n11\nCAN\n13\n14\nCANPWM\n16\n17\nCAN\n19\nPWM\nCAN\n22\n23\nCAN\nPWM\n26\nCAN\n28\n29\nCANPWM\n31\n32\nCAN\n34\nPWM\nCAN\n37\n38\nCAN\nPWM\n41\nCAN\n43\n44\nCANPWM\n46\n47\nCAN\n49\nPWM\nCAN\n52\n53\nCAN\nPWM\n56\nCAN\n58\n59\nCANPWM\n61\n62\nCAN\n64\nPWM\nCAN\n67\n68\nCAN\nPWM\n71\nCAN\n73\n74\nCANPWM\n76\n77\nCAN\n79\nPWM\nCAN\n82\n83\nCAN\nPWM\n86\nCAN\n88\n89\nCANPWM\n91\n92\nCAN\n94\nPWM\nCAN\n97\n98\nCAN\nPWM\n"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        StringBuilder sb = new StringBuilder();\n        for (int i = 1; i <= n; i++) {\n            if (i % 3 == 0 && i % 5 == 0) {\n                sb.append(\"CANPWM\\n\");\n            } else if (i % 3 == 0) {\n                sb.append(\"CAN\\n\");\n            } else if (i % 5 == 0) {\n                sb.append(\"PWM\\n\");\n            } else {\n                sb.append(i).append('\\n');\n            }\n        }\n        System.out.print(sb.toString());\n    }\n}\n"
 },
 {
  "id": "oj-java-07",
  "title": "質數判斷",
  "category": "java",
  "difficulty": "中等",
  "tags": [
   "迴圈",
   "質數",
   "試除法",
   "Math.sqrt"
  ],
  "statement": "2020 Infinite Recharge 賽季中，隊伍要檢查一串編號是否為質數。\n質數的定義是：大於 1 的整數，且除了 1 和自己以外沒有其他正因數。\n給你 t 個整數，請逐一判斷每個數是否為質數。\n提示：判斷 n 是否為質數時，不需要試除到 n，只需要試除到 sqrt(n) 即可，因為若 n 有一個大於 sqrt(n) 的因數，必然同時有一個小於 sqrt(n) 的因數。注意 0、1 和負數都不是質數，2 是最小的質數。",
  "inputSpec": "第一行有一個整數 t，表示接下來有 t 個待判斷的整數。\n接著 t 行，每行有一個整數 n。",
  "outputSpec": "輸出 t 行，每行輸出 YES（n 是質數）或 NO（n 不是質數），順序與輸入相同。",
  "constraints": "1 ≤ t ≤ 1000\n-2147483648 ≤ n ≤ 2147483647\n測資包含接近 int 上限的大質數，請用試除到 sqrt(n) 的方法，逐一試除到 n 會太慢。",
  "samples": [
   {
    "input": "5\n2\n3\n4\n1\n17\n",
    "output": "YES\nYES\nNO\nNO\nYES\n"
   },
   {
    "input": "4\n0\n-7\n25\n97\n",
    "output": "NO\nNO\nNO\nYES\n"
   }
  ],
  "tests": [
   {
    "input": "1\n0\n",
    "output": "NO\n"
   },
   {
    "input": "6\n0\n1\n2\n3\n4\n-7\n",
    "output": "NO\nNO\nYES\nYES\nNO\nNO\n"
   },
   {
    "input": "5\n999999937\n999999936\n999999929\n2147483647\n2147483646\n",
    "output": "YES\nNO\nYES\nYES\nNO\n"
   },
   {
    "input": "6\n49\n121\n561\n7919\n7920\n-2\n",
    "output": "NO\nNO\nNO\nYES\nNO\nNO\n"
   },
   {
    "input": "4\n104729\n104730\n999983\n1000003\n",
    "output": "YES\nNO\nYES\nYES\n"
   },
   {
    "input": "8\n2\n5\n9\n11\n15\n19\n21\n23\n",
    "output": "YES\nYES\nNO\nYES\nNO\nYES\nNO\nYES\n"
   },
   {
    "input": "3\n1\n-2147483648\n2147483647\n",
    "output": "NO\nNO\nYES\n"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    static boolean isPrime(long n) {\n        if (n < 2) return false;\n        for (long i = 2; i * i <= n; i += (i == 2 ? 1 : 2)) {\n            if (n % i == 0) return false;\n        }\n        return true;\n    }\n\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int t = sc.nextInt();\n        StringBuilder sb = new StringBuilder();\n        for (int k = 0; k < t; k++) {\n            long n = sc.nextLong();\n            sb.append(isPrime(n) ? \"YES\" : \"NO\").append('\\n');\n        }\n        System.out.print(sb);\n    }\n}\n"
 },
 {
  "id": "oj-java-08",
  "title": "感測器矩陣",
  "category": "java",
  "difficulty": "中等",
  "tags": [
   "二維陣列",
   "巢狀迴圈",
   "加總"
  ],
  "statement": "機器人身上裝了 r × c 個感測器，排成 r 行（橫列）、c 列（直行）的矩陣，每個感測器回報一個整數讀值。\n請先算出每一列（直行）所有讀值的總和，再算出每一行（橫列）所有讀值的總和。",
  "inputSpec": "第一行有兩個整數 r c，分別表示行數與列數。\n接著 r 行，每行有 c 個整數，以空白分隔，表示該行各感測器的讀值。",
  "outputSpec": "第一行輸出 c 個整數，以一個空白分隔，依序為第 1 列到第 c 列的總和。\n第二行輸出 r 個整數，以一個空白分隔，依序為第 1 行到第 r 行的總和。\n每行最後一個數字後不要有多餘的空白。",
  "constraints": "1 ≤ r, c ≤ 100\n每個讀值介於 -1000 與 1000 之間（可為負數或 0）。",
  "samples": [
   {
    "input": "2 3\n1 2 3\n4 5 6\n",
    "output": "5 7 9\n6 15\n"
   },
   {
    "input": "3 1\n5\n-2\n10\n",
    "output": "13\n5 -2 10\n"
   }
  ],
  "tests": [
   {
    "input": "1 1\n42\n",
    "output": "42\n42\n"
   },
   {
    "input": "1 5\n1 2 3 4 5\n",
    "output": "1 2 3 4 5\n15\n"
   },
   {
    "input": "5 1\n1\n2\n3\n4\n5\n",
    "output": "15\n1 2 3 4 5\n"
   },
   {
    "input": "3 3\n-1 -2 -3\n0 0 0\n5 -5 10\n",
    "output": "4 -7 7\n-6 0 10\n"
   },
   {
    "input": "2 4\n10 -20 30 -40\n-10 20 -30 40\n",
    "output": "0 0 0 0\n-20 20\n"
   },
   {
    "input": "4 2\n100 200\n300 400\n-500 600\n700 -800\n",
    "output": "600 400\n300 700 100 -100\n"
   },
   {
    "input": "3 4\n1 0 -1 2\n3 3 3 3\n-2 5 0 7\n",
    "output": "2 8 2 12\n2 12 10\n"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int r = sc.nextInt();\n        int c = sc.nextInt();\n        long[][] a = new long[r][c];\n        for (int i = 0; i < r; i++) {\n            for (int j = 0; j < c; j++) {\n                a[i][j] = sc.nextLong();\n            }\n        }\n        StringBuilder sb = new StringBuilder();\n        for (int j = 0; j < c; j++) {\n            long sum = 0;\n            for (int i = 0; i < r; i++) sum += a[i][j];\n            if (j > 0) sb.append(' ');\n            sb.append(sum);\n        }\n        sb.append('\\n');\n        for (int i = 0; i < r; i++) {\n            long sum = 0;\n            for (int j = 0; j < c; j++) sum += a[i][j];\n            if (i > 0) sb.append(' ');\n            sb.append(sum);\n        }\n        sb.append('\\n');\n        System.out.print(sb);\n    }\n}\n"
 },
 {
  "id": "oj-java-09",
  "title": "機器人類別",
  "category": "java",
  "difficulty": "中等",
  "tags": [
   "類別",
   "封裝",
   "物件",
   "clamp"
  ],
  "statement": "請用一個 Robot 類別模擬機器人的速度控制：速度（speed）與速度上限（limit）應該是 private 欄位，外界只能透過方法改變速度，這就是封裝。（判題只檢查輸出、無法驗證你是否真的用了 private 欄位，但請照此練習，養成封裝習慣。）\n機器人初始速度為 0，初始速度上限 limit = 100。速度在任何時刻都必須被夾在 [-limit, limit] 範圍內（clamp）。\n接著會依序執行 n 個指令：\nACCEL x：速度加上 x（x 可為負數，代表減速或倒退），加完後若超出 [-limit, limit]，要夾回範圍邊界。\nBRAKE：煞車，速度立刻變為 0。\nLIMIT x：把速度上限改為 x（x ≥ 0）。設定當下也要把現有速度夾回新的 [-x, x] 範圍；若現有速度本來就在新範圍內，則速度不變。\n處理完所有指令後，輸出最終速度。",
  "inputSpec": "第一行有一個整數 n，表示指令個數。\n接著 n 行，每行是一個指令，格式為 ACCEL x、BRAKE 或 LIMIT x 之一。",
  "outputSpec": "輸出一個整數，表示執行完所有指令後的最終速度。",
  "constraints": "0 ≤ n ≤ 1000\nACCEL 的 x 介於 -10000 與 10000 之間（可為負數）。\nLIMIT 的 x 介於 0 與 10000 之間。\n初始速度為 0，初始 limit = 100。",
  "samples": [
   {
    "input": "5\nACCEL 50\nACCEL 80\nLIMIT 60\nACCEL -100\nACCEL 30\n",
    "output": "-10\n"
   },
   {
    "input": "4\nACCEL -150\nBRAKE\nACCEL 30\nLIMIT 20\n",
    "output": "20\n"
   }
  ],
  "tests": [
   {
    "input": "0\n",
    "output": "0\n"
   },
   {
    "input": "1\nACCEL 250\n",
    "output": "100\n"
   },
   {
    "input": "3\nACCEL -80\nACCEL -80\nACCEL 10\n",
    "output": "-90\n"
   },
   {
    "input": "4\nACCEL -90\nLIMIT 30\nACCEL 100\nACCEL -100\n",
    "output": "-30\n"
   },
   {
    "input": "5\nACCEL 50\nLIMIT 0\nACCEL 50\nLIMIT 100\nACCEL 50\n",
    "output": "50\n"
   },
   {
    "input": "4\nACCEL 40\nLIMIT 200\nACCEL 40\nBRAKE\n",
    "output": "0\n"
   },
   {
    "input": "6\nACCEL 100\nLIMIT 50\nLIMIT 80\nACCEL 100\nLIMIT 10\nACCEL -5\n",
    "output": "5\n"
   },
   {
    "input": "3\nBRAKE\nACCEL -30\nLIMIT 30\n",
    "output": "-30\n"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Scanner;\n\nclass Robot {\n    private int speed = 0;\n    private int limit = 100;\n\n    private int clamp(int v) {\n        if (v > limit) return limit;\n        if (v < -limit) return -limit;\n        return v;\n    }\n\n    void accel(int x) {\n        speed = clamp(speed + x);\n    }\n\n    void brake() {\n        speed = 0;\n    }\n\n    void setLimit(int x) {\n        limit = x;\n        speed = clamp(speed);\n    }\n\n    int getSpeed() {\n        return speed;\n    }\n}\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        Robot robot = new Robot();\n        for (int i = 0; i < n; i++) {\n            String cmd = sc.next();\n            if (cmd.equals(\"ACCEL\")) {\n                robot.accel(sc.nextInt());\n            } else if (cmd.equals(\"BRAKE\")) {\n                robot.brake();\n            } else if (cmd.equals(\"LIMIT\")) {\n                robot.setLimit(sc.nextInt());\n            }\n        }\n        System.out.println(robot.getSpeed());\n    }\n}\n"
 },
 {
  "id": "oj-java-10",
  "title": "指令字串解析",
  "category": "java",
  "difficulty": "中等",
  "tags": [
   "字串",
   "split",
   "trim",
   "解析"
  ],
  "statement": "機器人收到一整行由分號 ; 分隔的指令字串，例如：\nSPEED=50; TURN=-30; LIFT=80\n每個指令的格式是 NAME=value，其中 NAME 只由大寫英文字母組成，value 是整數（可為負數）。\n指令前後可能有多餘的空白（例如分號後面有空格），解析前要先 trim 去掉空白；等號前後也可能有空白。\n請解析這行字串，依序輸出：指令個數、所有 value 的總和、value 最大的指令名稱。若有多個指令同為最大值，輸出最先出現的那一個。\n保證至少有一個指令，且不會出現空指令（不會有連續分號或結尾分號）。指令名稱可以重複出現。",
  "inputSpec": "一整行字串，由分號分隔的指令組成，每個指令格式為 NAME=value，指令前後可能含空白。",
  "outputSpec": "輸出三行：\n第一行：指令個數。\n第二行：所有 value 的總和。\n第三行：value 最大的指令名稱（同分取先出現者）。",
  "constraints": "指令個數介於 1 與 1000 之間。\nNAME 長度介於 1 與 20 之間，只含大寫英文字母 A-Z。\nvalue 介於 -1000000000 與 1000000000 之間，總和可能超出 int 範圍，請用 long 累加。\n整行長度不超過 40000 個字元。",
  "samples": [
   {
    "input": "SPEED=50; TURN=-30; LIFT=80\n",
    "output": "3\n100\nLIFT\n"
   },
   {
    "input": "A=10; B=10; C=5\n",
    "output": "3\n25\nA\n"
   }
  ],
  "tests": [
   {
    "input": "ONLY=-42\n",
    "output": "1\n-42\nONLY\n"
   },
   {
    "input": "  X = 5 ;  Y= -3 ; Z =5  \n",
    "output": "3\n7\nX\n"
   },
   {
    "input": "A=-10; B=-3; C=-20\n",
    "output": "3\n-33\nB\n"
   },
   {
    "input": "MAX=1000000000; BIG=1000000000; HUGE=1000000000\n",
    "output": "3\n3000000000\nMAX\n"
   },
   {
    "input": "SPEED=0; TURN=0\n",
    "output": "2\n0\nSPEED\n"
   },
   {
    "input": "FIRST=7; SECOND=7; THIRD=7; FOURTH=6\n",
    "output": "4\n27\nFIRST\n"
   },
   {
    "input": "ABCDEFGHIJKLMNOPQRST=123; B=124; C=-999999999\n",
    "output": "3\n-999999752\nB\n"
   },
   {
    "input": "P=1;Q=2;R=3;S=4;T=5\n",
    "output": "5\n15\nT\n"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.io.BufferedReader;\nimport java.io.InputStreamReader;\nimport java.io.IOException;\n\npublic class Main {\n    public static void main(String[] args) throws IOException {\n        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));\n        String line = br.readLine();\n        if (line == null) line = \"\";\n        String[] parts = line.split(\";\");\n        long sum = 0;\n        String bestName = \"\";\n        long bestValue = Long.MIN_VALUE;\n        int count = 0;\n        for (String part : parts) {\n            String seg = part.trim();\n            if (seg.isEmpty()) continue;\n            int eq = seg.indexOf('=');\n            String name = seg.substring(0, eq).trim();\n            long value = Long.parseLong(seg.substring(eq + 1).trim());\n            count++;\n            sum += value;\n            if (value > bestValue) {\n                bestValue = value;\n                bestName = name;\n            }\n        }\n        System.out.println(count);\n        System.out.println(sum);\n        System.out.println(bestName);\n    }\n}\n"
 },
 {
  "id": "oj-wpilib-01",
  "title": "齒輪比與輸出轉速",
  "category": "wpilib",
  "difficulty": "簡單",
  "tags": [
   "WPILib",
   "齒輪比",
   "轉速",
   "浮點數",
   "printf"
  ],
  "statement": "FRC 機器人的馬達通常透過齒輪箱減速後再驅動機構。齒輪比寫成「分子 : 分母」，意思是馬達轉分子圈時，輸出軸轉分母圈。\n例如齒輪比 12 : 1 表示馬達轉 12 圈、輸出軸只轉 1 圈（減速）；齒輪比 1 : 2 表示馬達轉 1 圈、輸出軸轉 2 圈（增速）。\n因此輸出軸轉速 = 馬達轉速 × 分母 ÷ 分子。\n給你馬達轉速（rpm）與齒輪比的分子、分母，請算出輸出軸轉速（rpm）。馬達轉速可為負數（代表反轉），輸出也保留正負號。",
  "inputSpec": "一行有三個整數：馬達轉速 rpm、齒輪比分子、齒輪比分母，以空白分隔。",
  "outputSpec": "輸出輸出軸轉速（rpm），用 printf 印到小數點後 2 位（例如 System.out.printf(\"%.2f%n\", value);）；判題允許 0.01 的絕對誤差。",
  "constraints": "-10000 ≤ rpm ≤ 10000（可為負數或 0）\n1 ≤ 分子, 分母 ≤ 100\n分子小於分母時為增速，輸出轉速會比馬達轉速大。",
  "samples": [
   {
    "input": "6000 12 1\n",
    "output": "500.00\n"
   },
   {
    "input": "1000 1 2\n",
    "output": "2000.00\n"
   }
  ],
  "tests": [
   {
    "input": "0 10 1\n",
    "output": "0.00\n"
   },
   {
    "input": "-3000 5 1\n",
    "output": "-600.00\n"
   },
   {
    "input": "5676 12 1\n",
    "output": "473.00\n"
   },
   {
    "input": "5676 1 3\n",
    "output": "17028.00\n"
   },
   {
    "input": "1234 7 3\n",
    "output": "528.86\n"
   },
   {
    "input": "100 3 1\n",
    "output": "33.33\n"
   },
   {
    "input": "9999 13 2\n",
    "output": "1538.31\n"
   },
   {
    "input": "1 3 1\n",
    "output": "0.33\n"
   }
  ],
  "floatTolerance": 0.01,
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int rpm = sc.nextInt();\n        int numerator = sc.nextInt();\n        int denominator = sc.nextInt();\n        double outputRpm = rpm * (double) denominator / numerator;\n        System.out.printf(\"%.2f%n\", outputRpm);\n    }\n}\n"
 },
 {
  "id": "oj-wpilib-02",
  "title": "編碼器換算距離",
  "category": "wpilib",
  "difficulty": "中等",
  "tags": [
   "WPILib",
   "編碼器",
   "encoder",
   "齒輪比",
   "浮點數",
   "printf"
  ],
  "statement": "機器人用編碼器（encoder）量測馬達轉了多少。編碼器每轉一圈會產生 PPR 個 tick（脈衝），讀到的 tick 數可為負數（代表反轉）。\n馬達經過齒輪箱帶動輪子，齒輪比是「馬達 : 輪子」= 分子 : 分母，意思是馬達轉分子圈時，輪子轉分母圈。\n換算步驟如下：\n1. 馬達圈數 = tick 數 ÷ PPR。\n2. 輪子圈數 = 馬達圈數 ÷ 齒輪比 = tick 數 ÷ PPR ÷ (分子 ÷ 分母)。\n3. 輪子轉一圈，機器人前進的距離等於輪子圓周長 = π × 輪子直徑。\n4. 移動距離 = 輪子圈數 × π × 輪子直徑。\n注意單位：輸入的輪子直徑是公分，輸出距離要換算成公尺（除以 100）。π 請用 Math.PI。\n給你 tick 數、PPR、齒輪比分子與分母、輪子直徑（公分），請算出機器人移動的距離（公尺），保留正負號。",
  "inputSpec": "一行依序有五個數，以空白分隔：編碼器 tick 數（整數，可為負數）、每圈 tick 數 PPR（整數）、齒輪比分子（整數）、齒輪比分母（整數）、輪子直徑（公分，小數）。",
  "outputSpec": "輸出機器人移動距離（公尺），用 printf 印到小數點後 3 位（例如 System.out.printf(\"%.3f%n\", value);）；判題允許 0.001 的絕對誤差。",
  "constraints": "-1000000000 ≤ tick 數 ≤ 1000000000（可為負數或 0）\n1 ≤ PPR ≤ 100000\n1 ≤ 齒輪比分子, 分母 ≤ 100\n0 < 輪子直徑 ≤ 100（公分）\n計算過程請用 double，避免整數除法把小數截掉。",
  "samples": [
   {
    "input": "2048 2048 1 1 15.24\n",
    "output": "0.479\n"
   },
   {
    "input": "10240 2048 10 1 15.24\n",
    "output": "0.239\n"
   }
  ],
  "tests": [
   {
    "input": "-4096 2048 5 1 10.16\n",
    "output": "-0.128\n"
   },
   {
    "input": "0 2048 12 1 15.24\n",
    "output": "0.000\n"
   },
   {
    "input": "100000 2048 12 1 15.24\n",
    "output": "1.948\n"
   },
   {
    "input": "360 360 1 1 10.0\n",
    "output": "0.314\n"
   },
   {
    "input": "-12345 1024 7 2 12.7\n",
    "output": "-1.374\n"
   },
   {
    "input": "204800 2048 10 1 15.24\n",
    "output": "4.788\n"
   },
   {
    "input": "50000 4096 8 1 20.32\n",
    "output": "0.974\n"
   },
   {
    "input": "1 2048 100 1 15.24\n",
    "output": "0.000\n"
   }
  ],
  "floatTolerance": 0.001,
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        long ticks = sc.nextLong();\n        long ppr = sc.nextLong();\n        int numerator = sc.nextInt();\n        int denominator = sc.nextInt();\n        double diameterCm = sc.nextDouble();\n        double wheelRevolutions = (double) ticks / ppr / ((double) numerator / denominator);\n        double distanceMeters = wheelRevolutions * Math.PI * diameterCm / 100.0;\n        System.out.printf(\"%.3f%n\", distanceMeters);\n    }\n}\n"
 },
 {
  "id": "oj-wpilib-03",
  "title": "搖桿死區與曲線",
  "category": "wpilib",
  "difficulty": "中等",
  "tags": [
   "WPILib",
   "搖桿",
   "死區",
   "MathUtil",
   "浮點數"
  ],
  "statement": "2020 Infinite Recharge 賽季中，駕駛用搖桿控制機器人。搖桿靜止時常有小幅雜訊，WPILib 常用死區（deadband）濾除雜訊，再用平方曲線讓低速控制更細膩。\n\n給定搖桿原始值 x 與死區 d，依下列規則處理：\n1. 若 |x| <= d，輸出 0.00（正好等於死區也視為在死區內）。\n2. 否則先把 x 重新縮放：scaled = sign * (|x| - d) / (1 - d)，其中 sign 為 x 的正負號（x > 0 時為 +1，x < 0 時為 -1）。這樣 |x| 剛超過 d 時 scaled 接近 0，|x| = 1 時 scaled = ±1。\n3. 再平方並保持正負號：輸出 sign * scaled^2。\n\n輸出四捨五入到小數點後 2 位；若結果四捨五入後為零，輸出 0.00（不要輸出 -0.00）。",
  "inputSpec": "一行，包含兩個小數 x 與 d，以空白分隔。x 為搖桿原始值，d 為死區大小。",
  "outputSpec": "一行，處理後的輸出值，以 printf 格式輸出小數點後 2 位（例如 0.20、-0.25、1.00）。",
  "constraints": "-1 <= x <= 1；0 <= d < 1。x、d 皆為小數（可能為整數寫法，如 1、0）。",
  "samples": [
   {
    "input": "0.5 0.1",
    "output": "0.20"
   },
   {
    "input": "-0.1 0.1",
    "output": "0.00"
   }
  ],
  "tests": [
   {
    "input": "0.1 0.1",
    "output": "0.00"
   },
   {
    "input": "-1 0.2",
    "output": "-1.00"
   },
   {
    "input": "1 0.1",
    "output": "1.00"
   },
   {
    "input": "-0.11 0.1",
    "output": "0.00"
   },
   {
    "input": "0.55 0.1",
    "output": "0.25"
   },
   {
    "input": "-0.55 0.1",
    "output": "-0.25"
   },
   {
    "input": "0.3 0",
    "output": "0.09"
   },
   {
    "input": "-0.8 0.2",
    "output": "-0.56"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double x = sc.nextDouble();\n        double d = sc.nextDouble();\n        double out;\n        if (Math.abs(x) <= d) {\n            out = 0.0;\n        } else {\n            double sign = x > 0 ? 1.0 : -1.0;\n            double scaled = sign * (Math.abs(x) - d) / (1.0 - d);\n            out = sign * scaled * scaled;\n        }\n        if (Math.abs(out) < 0.005) {\n            out = 0.0;\n        }\n        System.out.printf(\"%.2f%n\", out);\n    }\n}\n"
 },
 {
  "id": "oj-wpilib-04",
  "title": "斜率限制器",
  "category": "wpilib",
  "difficulty": "中等",
  "tags": [
   "WPILib",
   "SlewRateLimiter",
   "模擬",
   "浮點數"
  ],
  "statement": "WPILib 的 SlewRateLimiter 用來限制輸出值的變化速度，避免馬達輸出瞬間跳變造成機器人打滑或翻倒。\n\n本題模擬一個斜率限制器：目前輸出值初始為 0。每一步給定一個目標值，輸出朝目標移動，但每一步的變化量絕對值最多為 rate * dt（rate 為每秒最大變化量，dt 為每步的秒數）。若目標與目前輸出的差距小於等於 rate * dt，則這一步直接到達目標；否則只朝目標方向移動 rate * dt。\n\n依序處理所有目標值，逐行輸出每一步結束時的輸出值，四捨五入到小數點後 2 位；若某步輸出四捨五入後為零，輸出 0.00（不要輸出 -0.00）。注意：限制的是相對於上一步輸出值的變化，不是相對於目標值。",
  "inputSpec": "第一行包含兩個小數 rate 與 dt，以空白分隔。\n第二行包含一個整數 n，表示步數。\n第三行包含 n 個小數，依序為每一步的目標值，以空白分隔。",
  "outputSpec": "共 n 行，每行一個小數，為該步結束時的輸出值，以 printf 格式輸出小數點後 2 位。",
  "constraints": "0 <= rate <= 100；0 < dt <= 1；1 <= n <= 1000；每個目標值介於 -10 與 10 之間。rate、dt 與目標值皆為小數（可能為整數寫法）。",
  "samples": [
   {
    "input": "2.0 0.1\n5\n1 1 1 -1 -1",
    "output": "0.20\n0.40\n0.60\n0.40\n0.20"
   },
   {
    "input": "1.0 0.5\n3\n0.3 0.3 -0.2",
    "output": "0.30\n0.30\n-0.20"
   }
  ],
  "tests": [
   {
    "input": "1.0 0.1\n1\n1",
    "output": "0.10"
   },
   {
    "input": "0 0.1\n3\n1 -1 0.5",
    "output": "0.00\n0.00\n0.00"
   },
   {
    "input": "5.0 0.1\n4\n0.5 0.5 -0.5 -0.5",
    "output": "0.50\n0.50\n0.00\n-0.50"
   },
   {
    "input": "1.0 0.2\n6\n1 1 1 1 1 1",
    "output": "0.20\n0.40\n0.60\n0.80\n1.00\n1.00"
   },
   {
    "input": "3.0 0.1\n5\n-1 -1 1 1 0",
    "output": "-0.30\n-0.60\n-0.30\n0.00\n0.00"
   },
   {
    "input": "2.5 0.04\n4\n0.05 0.2 0.2 0",
    "output": "0.05\n0.15\n0.20\n0.10"
   },
   {
    "input": "1.0 1.0\n3\n0.7 -0.7 0",
    "output": "0.70\n-0.30\n0.00"
   },
   {
    "input": "10 1\n2\n-0.001 0.004",
    "output": "0.00\n0.00"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double rate = sc.nextDouble();\n        double dt = sc.nextDouble();\n        int n = sc.nextInt();\n        double maxDelta = rate * dt;\n        double current = 0.0;\n        for (int i = 0; i < n; i++) {\n            double target = sc.nextDouble();\n            double diff = target - current;\n            if (diff > maxDelta) {\n                diff = maxDelta;\n            } else if (diff < -maxDelta) {\n                diff = -maxDelta;\n            }\n            current += diff;\n            double out = Math.abs(current) < 0.005 ? 0.0 : current;\n            System.out.printf(\"%.2f%n\", out);\n        }\n    }\n}\n"
 },
 {
  "id": "oj-wpilib-05",
  "title": "Arcade Drive 混控",
  "category": "wpilib",
  "difficulty": "中等",
  "tags": [
   "WPILib",
   "ArcadeDrive",
   "差速驅動",
   "正規化",
   "浮點數"
  ],
  "statement": "差速驅動（differential drive）機器人常用 Arcade Drive：駕駛給一個前進速度與一個旋轉速度，程式把它們混控（mix）成左、右兩側馬達的輸出。本題模擬 WPILib arcadeDrive 在 squaredInputs = false 時的混控邏輯。\n\n本題的符號慣例明確定義如下（以本題定義為準，不要自行猜測）：\n  left = xSpeed - zRotation\n  right = xSpeed + zRotation\n其中 xSpeed 為前進速度（正值向前），zRotation 為旋轉速度。\n\n混控後若 max(|left|, |right|) > 1，則把 left 與 right 同時除以該最大值做正規化（normalization），使較大的一側絕對值恰好為 1，另一側依比例縮小，保持左右比例不變。若 max(|left|, |right|) <= 1，則不做任何縮放。\n\n輸出 left 與 right，四捨五入到小數點後 2 位；若某個值四捨五入後為零，輸出 0.00（不要輸出 -0.00）。",
  "inputSpec": "一行，包含兩個小數 xSpeed 與 zRotation，以空白分隔。",
  "outputSpec": "一行，依序輸出 left 與 right，以一個空白分隔，各以 printf 格式輸出小數點後 2 位（例如 0.30 0.70）。",
  "constraints": "-1 <= xSpeed <= 1；-1 <= zRotation <= 1。兩者皆為小數（可能為整數寫法，如 1、0、-1）。",
  "samples": [
   {
    "input": "0.5 0.2",
    "output": "0.30 0.70"
   },
   {
    "input": "1 1",
    "output": "0.00 1.00"
   }
  ],
  "tests": [
   {
    "input": "0 0",
    "output": "0.00 0.00"
   },
   {
    "input": "1 0",
    "output": "1.00 1.00"
   },
   {
    "input": "0 1",
    "output": "-1.00 1.00"
   },
   {
    "input": "0 -1",
    "output": "1.00 -1.00"
   },
   {
    "input": "-1 -1",
    "output": "0.00 -1.00"
   },
   {
    "input": "0.8 0.5",
    "output": "0.23 1.00"
   },
   {
    "input": "-0.6 0.3",
    "output": "-0.90 -0.30"
   },
   {
    "input": "0.25 -0.25",
    "output": "0.50 0.00"
   },
   {
    "input": "0 0.001",
    "output": "0.00 0.00"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double xSpeed = sc.nextDouble();\n        double zRotation = sc.nextDouble();\n        double left = xSpeed - zRotation;\n        double right = xSpeed + zRotation;\n        double max = Math.max(Math.abs(left), Math.abs(right));\n        if (max > 1.0) {\n            left /= max;\n            right /= max;\n        }\n        if (Math.abs(left) < 0.005) {\n            left = 0.0;\n        }\n        if (Math.abs(right) < 0.005) {\n            right = 0.0;\n        }\n        System.out.printf(\"%.2f %.2f%n\", left, right);\n    }\n}\n"
 },
 {
  "id": "oj-wpilib-06",
  "title": "電壓補償",
  "category": "wpilib",
  "difficulty": "中等",
  "tags": [
   "WPILib",
   "電壓補償",
   "clamp",
   "浮點數"
  ],
  "statement": "機器人電池電壓會隨使用逐漸下降，馬達控制器常用電壓補償（voltage compensation）：想讓馬達得到目標電壓 V 時，輸出比例要依目前電池電壓 Vbat 調整。\n\n給定目標電壓 V、電池電壓 Vbat 與最大輸出比例上限 maxOut，實際輸出比例 = clamp(V / Vbat, -maxOut, maxOut)，其中 clamp(a, lo, hi) 表示：a 小於 lo 時取 lo，a 大於 hi 時取 hi，否則取 a 本身。\n\nV 可以是負數（代表反向輸出），此時下限為 -maxOut。Vbat 保證大於 0，不需處理除以零。\n\n輸出實際輸出比例，四捨五入到小數點後 3 位；若結果四捨五入後為零，輸出 0.000（不要輸出 -0.000）。",
  "inputSpec": "一行，包含三個小數 V、Vbat 與 maxOut，以空白分隔，依序為目標電壓、電池電壓與最大輸出比例上限。",
  "outputSpec": "一行，實際輸出比例，以 printf 格式輸出小數點後 3 位（例如 0.500、-0.750、0.800）。",
  "constraints": "-12 <= V <= 12；0 < Vbat <= 15（保證大於 0）；0 <= maxOut <= 1。三者皆為小數（可能為整數寫法）。",
  "samples": [
   {
    "input": "6 12 1",
    "output": "0.500"
   },
   {
    "input": "12 10 0.8",
    "output": "0.800"
   }
  ],
  "tests": [
   {
    "input": "0 12 1",
    "output": "0.000"
   },
   {
    "input": "-6 12 1",
    "output": "-0.500"
   },
   {
    "input": "-12 10 0.75",
    "output": "-0.750"
   },
   {
    "input": "5 12 0",
    "output": "0.000"
   },
   {
    "input": "-1 8 1",
    "output": "-0.125"
   },
   {
    "input": "7 12 1",
    "output": "0.583"
   },
   {
    "input": "11 12 0.9",
    "output": "0.900"
   },
   {
    "input": "2 3 1",
    "output": "0.667"
   },
   {
    "input": "-0.001 12 1",
    "output": "0.000"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double v = sc.nextDouble();\n        double vBat = sc.nextDouble();\n        double maxOut = sc.nextDouble();\n        double out = v / vBat;\n        if (out > maxOut) {\n            out = maxOut;\n        } else if (out < -maxOut) {\n            out = -maxOut;\n        }\n        if (Math.abs(out) < 0.0005) {\n            out = 0.0;\n        }\n        System.out.printf(\"%.3f%n\", out);\n    }\n}\n"
 },
 {
  "id": "oj-command-01",
  "title": "按鈕邊緣偵測",
  "category": "command",
  "difficulty": "中等",
  "tags": [
   "Command-Based",
   "按鈕",
   "邊緣偵測",
   "Trigger"
  ],
  "statement": "在 Command-Based 架構中，Trigger 常用 onTrue / onFalse 在按鈕被按下或放開的那一刻觸發指令，這需要偵測按鈕狀態的邊緣（edge）：\n- 上升緣（rising edge）：前一週期為 0（未按）、本週期為 1（按下）。\n- 下降緣（falling edge）：前一週期為 1（按下）、本週期為 0（放開）。\n\n給定按鈕在 n 個週期的狀態（0 表示未按，1 表示按下），第一個週期之前的初始狀態視為 0。請計算上升緣次數與下降緣次數。\n\n例如狀態為 1 1 1 時，第一個週期由初始 0 變為 1，算一次上升緣，之後狀態不變，所以上升緣 1 次、下降緣 0 次。",
  "inputSpec": "第一行包含一個整數 n，表示週期數。\n第二行包含 n 個整數（每個為 0 或 1），依序為每個週期的按鈕狀態，以空白分隔。當 n = 0 時，第二行不存在。",
  "outputSpec": "一行，依序輸出上升緣次數與下降緣次數，以一個空白分隔（例如 2 2）。",
  "constraints": "0 <= n <= 10000；每個狀態為 0 或 1。初始狀態（第一個週期之前）視為 0。",
  "samples": [
   {
    "input": "6\n0 1 1 0 1 0",
    "output": "2 2"
   },
   {
    "input": "5\n1 1 1 1 1",
    "output": "1 0"
   }
  ],
  "tests": [
   {
    "input": "4\n0 0 0 0",
    "output": "0 0"
   },
   {
    "input": "4\n1 1 1 1",
    "output": "1 0"
   },
   {
    "input": "6\n0 1 0 1 0 1",
    "output": "3 2"
   },
   {
    "input": "6\n1 0 1 0 1 0",
    "output": "3 3"
   },
   {
    "input": "1\n0",
    "output": "0 0"
   },
   {
    "input": "1\n1",
    "output": "1 0"
   },
   {
    "input": "0",
    "output": "0 0"
   },
   {
    "input": "10\n0 0 1 1 1 0 0 1 0 0",
    "output": "2 2"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        int prev = 0;\n        int rising = 0;\n        int falling = 0;\n        for (int i = 0; i < n; i++) {\n            int cur = sc.nextInt();\n            if (prev == 0 && cur == 1) {\n                rising++;\n            } else if (prev == 1 && cur == 0) {\n                falling++;\n            }\n            prev = cur;\n        }\n        System.out.println(rising + \" \" + falling);\n    }\n}\n"
 },
 {
  "id": "oj-command-02",
  "title": "進球狀態機",
  "category": "command",
  "difficulty": "中等",
  "tags": [
   "Command-Based",
   "狀態機",
   "Infinite Recharge",
   "字串"
  ],
  "statement": "2020 Infinite Recharge 中，機器人要吸入 Power Cell、確認進球後再射出。這類流程常用狀態機（state machine）管理。本題的狀態機有四個狀態：IDLE（待機）、INTAKING（吸球中）、LOADED（已進球）、SHOOTING（射擊中），初始狀態為 IDLE。\n\n依序處理 n 個事件，每個事件的合法轉移如下：\n- START_INTAKE：IDLE -> INTAKING\n- BALL_DETECTED：INTAKING -> LOADED\n- SHOOT：LOADED -> SHOOTING\n- DONE：SHOOTING -> IDLE\n- RESET：任何狀態 -> IDLE（包含在 IDLE 時收到 RESET，這是合法事件，不計入忽略數）\n\n若事件在目前狀態不合法（例如在 IDLE 時收到 SHOOT，或在 INTAKING 時收到 DONE），則忽略該事件：狀態保持不變，並把被忽略事件數加 1。\n\n處理完所有事件後，輸出最終狀態與被忽略事件數。",
  "inputSpec": "第一行包含一個整數 n，表示事件數。\n接下來 n 行，每行一個事件字串，必為 START_INTAKE、BALL_DETECTED、SHOOT、DONE、RESET 其中之一。",
  "outputSpec": "共兩行：第一行輸出最終狀態（IDLE、INTAKING、LOADED 或 SHOOTING 之一），第二行輸出被忽略事件數（整數）。",
  "constraints": "0 <= n <= 1000；每個事件必為題目所列五種字串之一（全大寫，含底線）。初始狀態為 IDLE。",
  "samples": [
   {
    "input": "4\nSTART_INTAKE\nBALL_DETECTED\nSHOOT\nDONE",
    "output": "IDLE\n0"
   },
   {
    "input": "3\nSHOOT\nSTART_INTAKE\nSHOOT",
    "output": "INTAKING\n2"
   }
  ],
  "tests": [
   {
    "input": "0",
    "output": "IDLE\n0"
   },
   {
    "input": "3\nSTART_INTAKE\nBALL_DETECTED\nRESET",
    "output": "IDLE\n0"
   },
   {
    "input": "2\nRESET\nRESET",
    "output": "IDLE\n0"
   },
   {
    "input": "4\nBALL_DETECTED\nSHOOT\nDONE\nBALL_DETECTED",
    "output": "IDLE\n4"
   },
   {
    "input": "8\nSTART_INTAKE\nBALL_DETECTED\nSHOOT\nDONE\nSTART_INTAKE\nBALL_DETECTED\nSHOOT\nDONE",
    "output": "IDLE\n0"
   },
   {
    "input": "5\nSTART_INTAKE\nSTART_INTAKE\nBALL_DETECTED\nBALL_DETECTED\nSHOOT",
    "output": "SHOOTING\n2"
   },
   {
    "input": "4\nSTART_INTAKE\nDONE\nBALL_DETECTED\nSHOOT",
    "output": "SHOOTING\n1"
   },
   {
    "input": "6\nSTART_INTAKE\nBALL_DETECTED\nRESET\nSHOOT\nSTART_INTAKE\nBALL_DETECTED",
    "output": "LOADED\n1"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        String state = \"IDLE\";\n        int ignored = 0;\n        for (int i = 0; i < n; i++) {\n            String event = sc.next();\n            if (event.equals(\"RESET\")) {\n                state = \"IDLE\";\n            } else if (state.equals(\"IDLE\") && event.equals(\"START_INTAKE\")) {\n                state = \"INTAKING\";\n            } else if (state.equals(\"INTAKING\") && event.equals(\"BALL_DETECTED\")) {\n                state = \"LOADED\";\n            } else if (state.equals(\"LOADED\") && event.equals(\"SHOOT\")) {\n                state = \"SHOOTING\";\n            } else if (state.equals(\"SHOOTING\") && event.equals(\"DONE\")) {\n                state = \"IDLE\";\n            } else {\n                ignored++;\n            }\n        }\n        System.out.println(state);\n        System.out.println(ignored);\n    }\n}\n"
 },
 {
  "id": "oj-command-03",
  "title": "指令排程衝突",
  "category": "command",
  "difficulty": "困難",
  "tags": [
   "Command Scheduler",
   "子系統",
   "模擬",
   "集合"
  ],
  "statement": "在 WPILib 的 Command Scheduler 中，每個指令（Command）可以宣告它需要佔用的子系統（Subsystem）。當一個新指令被排程時，若它需要的子系統正被其他執行中的指令佔用，舊指令會被中斷（interrupt）並移除，新指令隨即開始執行；若沒有任何衝突，新指令直接開始執行，與其他指令同時運行。\n\n本題模擬這個過程。共有編號 1 到 k 的子系統。依序讀入 n 個指令並嘗試排程，每個指令給出名稱與它佔用的子系統編號清單（以逗號分隔），或以 NONE 表示不佔用任何子系統。排程規則如下：\n1. 若新指令佔用的任一子系統已被某個執行中的指令佔用，該舊指令被中斷並移除（一個新指令可能同時中斷多個舊指令）。\n2. 不佔用任何子系統（NONE）的指令永遠不會與其他指令衝突，也不會被中斷。\n3. 新指令一定會開始執行。\n\n所有指令都嘗試排程完畢後，輸出仍在執行中的指令名稱，以及被中斷的指令總數。",
  "inputSpec": "第一行有兩個整數 k 與 n，分別代表子系統數量與指令數量。接下來 n 行，每行有一個指令名稱（只含英文字母，互不重複，且不會是 NONE）與佔用清單：以逗號分隔的子系統編號（編號介於 1 到 k 之間，同一指令內不重複），或 NONE 表示不佔用任何子系統。",
  "outputSpec": "第一行輸出所有指令排程完畢後仍在執行中的指令名稱，依開始執行的先後順序排列，以一個空白分隔；若沒有任何指令在執行，輸出 NONE。第二行輸出被中斷的指令總數（整數）。",
  "constraints": "1 ≤ k ≤ 20，0 ≤ n ≤ 100。指令名稱長度不超過 20，只含英文字母且互不重複。",
  "samples": [
   {
    "input": "3 3\nDrive 1\nShoot 2\nAim 2,3",
    "output": "Drive Aim\n1"
   },
   {
    "input": "2 2\nIntake 1\nClimb NONE",
    "output": "Intake Climb\n0"
   }
  ],
  "tests": [
   {
    "input": "3 0",
    "output": "NONE\n0"
   },
   {
    "input": "1 1\nIdle NONE",
    "output": "Idle\n0"
   },
   {
    "input": "2 3\nAlpha 1\nBeta 1\nGamma 1",
    "output": "Gamma\n2"
   },
   {
    "input": "3 3\nAlpha 1\nBeta 2\nGamma 1,2",
    "output": "Gamma\n2"
   },
   {
    "input": "4 3\nAlpha 1,2\nBeta 2,3\nGamma 4",
    "output": "Beta Gamma\n1"
   },
   {
    "input": "2 3\nDrive 1\nIdle NONE\nShoot 1",
    "output": "Idle Shoot\n1"
   },
   {
    "input": "4 4\nDrive 1\nIntake 2\nShoot 3\nClimb 4",
    "output": "Drive Intake Shoot Climb\n0"
   },
   {
    "input": "5 6\nDrive 1\nIntake 2\nShoot 3,4\nAuto 1,3\nClimb 5\nPark NONE",
    "output": "Intake Auto Climb Park\n2"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        if (!sc.hasNextInt()) return;\n        int k = sc.nextInt();\n        int n = sc.nextInt();\n        List<String> names = new ArrayList<>();\n        List<Set<Integer>> subs = new ArrayList<>();\n        int interrupted = 0;\n        for (int i = 0; i < n; i++) {\n            String name = sc.next();\n            String list = sc.next();\n            Set<Integer> need = new HashSet<>();\n            if (!list.equals(\"NONE\")) {\n                for (String part : list.split(\",\")) {\n                    need.add(Integer.parseInt(part));\n                }\n            }\n            // 中斷所有與新指令衝突的舊指令\n            for (int j = names.size() - 1; j >= 0; j--) {\n                boolean conflict = false;\n                for (int s : need) {\n                    if (subs.get(j).contains(s)) { conflict = true; break; }\n                }\n                if (conflict) {\n                    names.remove(j);\n                    subs.remove(j);\n                    interrupted++;\n                }\n            }\n            names.add(name);\n            subs.add(need);\n        }\n        if (names.isEmpty()) {\n            System.out.println(\"NONE\");\n        } else {\n            System.out.println(String.join(\" \", names));\n        }\n        System.out.println(interrupted);\n    }\n}"
 },
 {
  "id": "oj-command-04",
  "title": "循序指令組計時",
  "category": "command",
  "difficulty": "簡單",
  "tags": [
   "SequentialCommandGroup",
   "累計時間",
   "浮點輸出"
  ],
  "statement": "WPILib 的 SequentialCommandGroup 會把多個指令一個接一個循序執行：前一個指令結束後，下一個才開始。例如 2020 Infinite Recharge 的自動階段，可能依序執行「駛離起始線、射出 Power Cell、再去撿球」等動作。\n\n給定 n 個指令與每個指令的持續秒數，假設它們從時間 0 開始循序執行、彼此之間沒有間隔，請輸出每個指令的結束時間（即從開始到該指令結束的累計秒數），最後輸出全部指令的總時間。持續秒數可以是 0。",
  "inputSpec": "第一行有一個整數 n，代表指令數量。接下來 n 行，每行有一個指令名稱（只含英文字母）與持續秒數（小數，可為 0）。",
  "outputSpec": "依序輸出 n 行，每行格式為「名稱 結束時間」，結束時間以 printf 小數點後 1 位輸出。最後一行輸出總時間，同樣以小數點後 1 位輸出（只輸出數字）。",
  "constraints": "0 ≤ n ≤ 100。每個持續秒數介於 0 到 60 之間，最多小數點後 1 位。指令名稱長度不超過 20，只含英文字母。",
  "samples": [
   {
    "input": "3\nDrive 2.5\nShoot 1.0\nWait 0.0",
    "output": "Drive 2.5\nShoot 3.5\nWait 3.5\n3.5"
   },
   {
    "input": "1\nClimb 0.0",
    "output": "Climb 0.0\n0.0"
   }
  ],
  "tests": [
   {
    "input": "0",
    "output": "0.0"
   },
   {
    "input": "2\nDrive 1.5\nTurn 2.5",
    "output": "Drive 1.5\nTurn 4.0\n4.0"
   },
   {
    "input": "4\nA 0.0\nB 0.0\nC 0.0\nD 0.0",
    "output": "A 0.0\nB 0.0\nC 0.0\nD 0.0\n0.0"
   },
   {
    "input": "5\nDrive 3.2\nAim 0.8\nShoot 2.0\nIntake 1.4\nDriveBack 2.6",
    "output": "Drive 3.2\nAim 4.0\nShoot 6.0\nIntake 7.4\nDriveBack 10.0\n10.0"
   },
   {
    "input": "3\nAuto 15.0\nWait 0.5\nShoot 0.5",
    "output": "Auto 15.0\nWait 15.5\nShoot 16.0\n16.0"
   },
   {
    "input": "6\nStepA 0.1\nStepB 0.2\nStepC 0.3\nStepD 0.4\nStepE 0.5\nStepF 0.6",
    "output": "StepA 0.1\nStepB 0.3\nStepC 0.6\nStepD 1.0\nStepE 1.5\nStepF 2.1\n2.1"
   },
   {
    "input": "2\nClimb 7.7\nHang 3.3",
    "output": "Climb 7.7\nHang 11.0\n11.0"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        if (!sc.hasNextInt()) return;\n        int n = sc.nextInt();\n        double total = 0.0;\n        for (int i = 0; i < n; i++) {\n            String name = sc.next();\n            double duration = sc.nextDouble();\n            total += duration;\n            System.out.printf(Locale.US, \"%s %.1f%n\", name, total);\n        }\n        System.out.printf(Locale.US, \"%.1f%n\", total);\n    }\n}"
 },
 {
  "id": "oj-sensors-01",
  "title": "PID 一步計算",
  "category": "sensors",
  "difficulty": "中等",
  "tags": [
   "PID",
   "控制",
   "浮點運算"
  ],
  "statement": "PID 控制器在每個迴圈週期根據目標值（setpoint）與感測器量測值（measurement）計算輸出。本題請你完成其中一步的計算。公式如下：\n\nerror = setpoint - measurement\nintegral = integral + error * dt\nderivative = (error - prevError) / dt\noutput = kP * error + kI * integral + kD * derivative\n\n其中 kP、kI、kD 是三個增益，prevError 是上一步的誤差，integral 是更新前的積分累計值，dt 是這一步的時間間隔（秒）。注意 integral 要先用本步的 error 更新後，再代入 output 的計算。請輸出 output。",
  "inputSpec": "第一行有三個小數 kP、kI、kD。第二行有五個小數，依序為 setpoint、measurement、prevError、integral、dt。",
  "outputSpec": "輸出 output，以 printf 小數點後 3 位輸出；若結果四捨五入後為零，輸出 0.000（不要輸出 -0.000）。",
  "constraints": "kP、kI、kD 的絕對值不超過 10；setpoint 與 measurement 的絕對值不超過 10000；\nprevError 與 integral 的絕對值不超過 1000；0 < dt ≤ 1。",
  "samples": [
   {
    "input": "0.5 0.1 0.05\n100 80 25 10 0.02",
    "output": "-1.460"
   },
   {
    "input": "1.0 0.0 0.0\n50 30 0 0 0.02",
    "output": "20.000"
   }
  ],
  "tests": [
   {
    "input": "0.0 0.0 0.0\n100 0 0 50 0.02",
    "output": "0.000"
   },
   {
    "input": "0.2 0.05 0.01\n0 10 -5 3 0.02",
    "output": "-4.360"
   },
   {
    "input": "2.0 0.5 0.1\n10 10 4 6 0.1",
    "output": "-1.000"
   },
   {
    "input": "0.8 0.02 0.3\n90 85 8 12.5 0.02",
    "output": "-40.748"
   },
   {
    "input": "1.5 0.3 0.0\n-20 -35 -10 -4 0.05",
    "output": "21.525"
   },
   {
    "input": "0.1 0.0 2.0\n100 90 0 0 0.01",
    "output": "2001.000"
   },
   {
    "input": "0.05 0.01 0.005\n3000 2800 210 500 0.02",
    "output": "12.540"
   },
   {
    "input": "3.0 1.0 0.5\n5 7.5 -1.2 0.8 0.04",
    "output": "-23.050"
   },
   {
    "input": "0.0004 0 0\n0 1 0 0 0.02",
    "output": "0.000"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double kP = sc.nextDouble();\n        double kI = sc.nextDouble();\n        double kD = sc.nextDouble();\n        double setpoint = sc.nextDouble();\n        double measurement = sc.nextDouble();\n        double prevError = sc.nextDouble();\n        double integral = sc.nextDouble();\n        double dt = sc.nextDouble();\n\n        double error = setpoint - measurement;\n        integral += error * dt;\n        double derivative = (error - prevError) / dt;\n        double output = kP * error + kI * integral + kD * derivative;\n        if (Math.abs(output) < 0.0005) output = 0.0; // 避免 -0.000\n        System.out.printf(Locale.US, \"%.3f%n\", output);\n    }\n}"
 },
 {
  "id": "oj-sensors-02",
  "title": "P 控制收斂步數",
  "category": "sensors",
  "difficulty": "困難",
  "tags": [
   "P 控制",
   "模擬",
   "收斂",
   "迴圈"
  ],
  "statement": "只用比例增益 kP 的 P 控制器，是最簡單的回授控制。假設被控系統的位置 x 初始為 0，目標為 setpoint，每一步（每個迴圈週期）依下列公式更新：\n\noutput = kP * (setpoint - x)\nx = x + output * dt\n\n其中 dt 是每一步的時間間隔。給定 kP、setpoint、dt 與容許誤差 tol，請模擬這個過程，輸出需要幾步才能使 |setpoint - x| ≤ tol。若一開始（0 步）就已滿足條件，輸出 0。若執行滿 10000 步後仍未達到（第 10000 步達到也算成功），輸出 -1。\n\n提示：當 kP * dt 太大時，系統可能來回震盪甚至發散，永遠無法收斂。",
  "inputSpec": "一行有四個小數，依序為 kP、setpoint、dt、tol。",
  "outputSpec": "輸出所需的步數（整數）；若執行滿 10000 步後仍未達到容許誤差，輸出 -1。",
  "constraints": "0 ≤ kP ≤ 100，|setpoint| ≤ 10000，0 < dt ≤ 1，0 ≤ tol ≤ 10000。kP * dt 可能大於 1 而造成震盪甚至發散。",
  "samples": [
   {
    "input": "0.5 10 0.1 0.1",
    "output": "90"
   },
   {
    "input": "1.0 5 0.5 0.01",
    "output": "9"
   }
  ],
  "tests": [
   {
    "input": "1.0 0.05 0.02 0.1",
    "output": "0"
   },
   {
    "input": "2.0 10 0.02 0.001",
    "output": "226"
   },
   {
    "input": "0.1 100 0.02 1.0",
    "output": "2301"
   },
   {
    "input": "3.0 10 1.0 0.1",
    "output": "-1"
   },
   {
    "input": "2.0 10 1.0 0.1",
    "output": "-1"
   },
   {
    "input": "0.0 10 0.02 0.1",
    "output": "-1"
   },
   {
    "input": "0.5 -20 0.1 0.05",
    "output": "117"
   },
   {
    "input": "1.0 10 1.0 0.001",
    "output": "1"
   },
   {
    "input": "1.0 10 1.0 0",
    "output": "1"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double kP = sc.nextDouble();\n        double setpoint = sc.nextDouble();\n        double dt = sc.nextDouble();\n        double tol = sc.nextDouble();\n\n        double x = 0.0;\n        if (Math.abs(setpoint - x) <= tol) {\n            System.out.println(0);\n            return;\n        }\n        for (int step = 1; step <= 10000; step++) {\n            double output = kP * (setpoint - x);\n            x += output * dt;\n            if (Math.abs(setpoint - x) <= tol) {\n                System.out.println(step);\n                return;\n            }\n        }\n        System.out.println(-1);\n    }\n}"
 },
 {
  "id": "oj-sensors-03",
  "title": "陀螺儀角度正規化",
  "category": "sensors",
  "difficulty": "簡單",
  "tags": [
   "陀螺儀",
   "角度",
   "取餘數"
  ],
  "statement": "陀螺儀（gyro）回報的機器人朝向角度會隨著轉圈不斷累加，可能變成 540 度、-720.5 度等超出一般範圍的值。為了方便使用，通常要把角度正規化到 (-180, 180] 的範圍內，也就是大於 -180、且小於或等於 180。\n\n給定一個角度（單位：度，可超出範圍很多圈），請輸出正規化後的角度。注意邊界：180 保持 180.0，-180 應正規化為 180.0（因為範圍不含 -180、但包含 180）。",
  "inputSpec": "一行有一個小數，代表陀螺儀角度（度），可為負數，也可超出 ±180 很多圈。",
  "outputSpec": "輸出正規化到 (-180, 180] 的角度，以 printf 小數點後 1 位輸出；結果為零時輸出 0.0（不要輸出 -0.0）。",
  "constraints": "輸入角度的絕對值不超過 100000，最多小數點後 1 位。",
  "samples": [
   {
    "input": "540",
    "output": "180.0"
   },
   {
    "input": "-90.5",
    "output": "-90.5"
   }
  ],
  "tests": [
   {
    "input": "180",
    "output": "180.0"
   },
   {
    "input": "-180",
    "output": "180.0"
   },
   {
    "input": "-540",
    "output": "180.0"
   },
   {
    "input": "720.5",
    "output": "0.5"
   },
   {
    "input": "-720.5",
    "output": "-0.5"
   },
   {
    "input": "0",
    "output": "0.0"
   },
   {
    "input": "359.9",
    "output": "-0.1"
   },
   {
    "input": "-359.9",
    "output": "0.1"
   },
   {
    "input": "-360",
    "output": "0.0"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double angle = sc.nextDouble();\n        angle = angle % 360.0;\n        if (angle <= -180.0) {\n            angle += 360.0;\n        } else if (angle > 180.0) {\n            angle -= 360.0;\n        }\n        if (angle == 0.0) angle = 0.0; // 避免輸出 -0.0\n        System.out.printf(Locale.US, \"%.1f%n\", angle);\n    }\n}"
 },
 {
  "id": "oj-sensors-04",
  "title": "Limelight 距離換算",
  "category": "sensors",
  "difficulty": "中等",
  "tags": [
   "Limelight",
   "三角函數",
   "視覺",
   "距離估算"
  ],
  "statement": "Limelight 視覺相機常用來估算機器人到目標的距離，例如 2020 Infinite Recharge 中射向 Power Port 的距離。方法是利用相機與目標的高度差，以及相機看向目標的仰角，做三角換算：\n\n距離 = (h2 - h1) / tan(a1 + ty)\n\n其中 h1 是相機離地高度（公分），h2 是目標離地高度（公分），a1 是相機安裝的仰角（度），ty 是 Limelight 回報的目標垂直偏移角（度，可為負）。a1 + ty 即為相機看向目標的總仰角。\n\n給定 h1、h2、a1、ty，請計算距離並以公尺為單位輸出。提示：Java 的 Math.tan 使用弧度，需先用 Math.toRadians 把角度換算成弧度；算出的距離單位是公分，記得換算成公尺。",
  "inputSpec": "一行有四個小數，依序為相機高度 h1（公分）、目標高度 h2（公分）、相機仰角 a1（度）、Limelight 的 ty（度）。",
  "outputSpec": "輸出距離（公尺），以 printf 小數點後 2 位輸出。",
  "constraints": "h2 > h1 > 0，h1、h2 不超過 10000（公分）；0 ≤ a1 ≤ 90，-90 < ty < 90，且保證 a1 + ty 介於 0 到 90 度之間（不含端點）。",
  "samples": [
   {
    "input": "50 250 30 10",
    "output": "2.38"
   },
   {
    "input": "60 260 25 5",
    "output": "3.46"
   }
  ],
  "tests": [
   {
    "input": "40 240 20 0",
    "output": "5.49"
   },
   {
    "input": "70 270 35 -5",
    "output": "3.46"
   },
   {
    "input": "30 130 45 10",
    "output": "0.70"
   },
   {
    "input": "80 280 15 3.5",
    "output": "5.98"
   },
   {
    "input": "55 255 28 12.25",
    "output": "2.36"
   },
   {
    "input": "45 245 60 20",
    "output": "0.35"
   },
   {
    "input": "65 165 10 -2",
    "output": "7.12"
   },
   {
    "input": "50 350 22.5 7.5",
    "output": "5.20"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double h1 = sc.nextDouble();\n        double h2 = sc.nextDouble();\n        double a1 = sc.nextDouble();\n        double ty = sc.nextDouble();\n\n        double distanceCm = (h2 - h1) / Math.tan(Math.toRadians(a1 + ty));\n        double distanceM = distanceCm / 100.0;\n        System.out.printf(Locale.US, \"%.2f%n\", distanceM);\n    }\n}"
 },
 {
  "id": "oj-sensors-05",
  "title": "移動平均濾波",
  "category": "sensors",
  "difficulty": "中等",
  "tags": [
   "感測器",
   "移動平均",
   "滑動視窗",
   "陣列"
  ],
  "statement": "感測器讀值常帶有雜訊，FRC 機器人程式常用移動平均（moving average）來平滑訊號。\n給定視窗大小 w 與 n 個依序到達的感測器讀值，請對每個位置 i（由第 1 個讀值算起）輸出一個平滑後的值：取「包含目前讀值在內、最近至多 w 個讀值」的平均。也就是說，若目前累積的讀值還不足 w 個，就取目前所有讀值的平均；若已累積至少 w 個，就只取最近的 w 個讀值平均，較舊的讀值不再計入。\n每個位置的平均各輸出一行，四捨五入到小數點後 2 位（例如 15 要印成 15.00）；平均四捨五入後為零時輸出 0.00（不要輸出 -0.00）。",
  "inputSpec": "第一行有兩個整數 w 與 n，以空白分隔。第二行有 n 個小數，代表依序到達的感測器讀值，以空白分隔。",
  "outputSpec": "輸出 n 行，第 i 行為第 i 個位置的移動平均，以 printf 的 %.2f 格式印出（小數點後 2 位）。",
  "constraints": "1 ≤ w ≤ 100000，1 ≤ n ≤ 100000，w 可以大於 n。每個讀值介於 -10000 與 10000 之間。",
  "samples": [
   {
    "input": "3 5\n10 20 30 40 50\n",
    "output": "10.00\n15.00\n20.00\n30.00\n40.00\n"
   },
   {
    "input": "2 4\n1.5 2.5 4 7\n",
    "output": "1.50\n2.00\n3.25\n5.50\n"
   }
  ],
  "tests": [
   {
    "input": "1 1\n42.5\n",
    "output": "42.50\n"
   },
   {
    "input": "1 4\n1.11 2.22 3.33 4.44\n",
    "output": "1.11\n2.22\n3.33\n4.44\n"
   },
   {
    "input": "5 3\n10 20 60\n",
    "output": "10.00\n15.00\n30.00\n"
   },
   {
    "input": "3 6\n-10 0 10 -20 20 0\n",
    "output": "-10.00\n-5.00\n0.00\n-3.33\n3.33\n0.00\n"
   },
   {
    "input": "4 6\n1.2 2.4 3.6 4.8 6 7.2\n",
    "output": "1.20\n1.80\n2.40\n3.00\n4.20\n5.40\n"
   },
   {
    "input": "3 7\n100 90 80 70 60 50 40\n",
    "output": "100.00\n95.00\n90.00\n80.00\n70.00\n60.00\n50.00\n"
   },
   {
    "input": "3 5\n2.5 3.5 4.5 10.5 20.5\n",
    "output": "2.50\n3.00\n3.50\n6.17\n11.83\n"
   },
   {
    "input": "2 5\n0.1 0.2 0.3 0.4 0.5\n",
    "output": "0.10\n0.15\n0.25\n0.35\n0.45\n"
   },
   {
    "input": "1 2\n-0.001 0.001\n",
    "output": "0.00\n0.00\n"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int w = sc.nextInt();\n        int n = sc.nextInt();\n        double[] values = new double[n];\n        double windowSum = 0.0;\n        for (int i = 0; i < n; i++) {\n            values[i] = sc.nextDouble();\n            windowSum += values[i];\n            if (i - w >= 0) {\n                windowSum -= values[i - w];\n            }\n            int count = Math.min(i + 1, w);\n            double average = windowSum / count;\n            if (Math.abs(average) < 0.005) average = 0.0; // 避免 -0.00\n            System.out.printf(Locale.US, \"%.2f%n\", average);\n        }\n        sc.close();\n    }\n}\n"
 },
 {
  "id": "oj-ir-01",
  "title": "飛輪轉速查表內插",
  "category": "ir",
  "difficulty": "中等",
  "tags": [
   "Infinite Recharge",
   "飛輪",
   "查表",
   "線性內插"
  ],
  "statement": "2020 Infinite Recharge 的射手（shooter）飛輪轉速通常依目標距離查表決定：距離越遠，需要的轉速越高。\n給定一張距離與轉速的對照表，表中距離（公尺）嚴格遞增，每筆資料包含距離與對應的飛輪轉速（RPM，整數）。再給定一個查詢距離 d，請用線性內插（linear interpolation）求出 d 對應的轉速：\n若 d 正好等於表中某個距離，直接使用該筆的 RPM；若 d 落在相鄰兩筆 (x1, y1) 與 (x2, y2) 之間（x1 < d < x2），轉速為 y1 + (y2 - y1) * (d - x1) / (x2 - x1)；若 d 小於表中最小距離，使用第一筆的 RPM；若 d 大於表中最大距離，使用最後一筆的 RPM（不外推）。\n輸出求得的 RPM，四捨五入到整數。",
  "inputSpec": "第一行有一個整數 m，代表對照表筆數。接下來 m 行，每行有一個小數（距離，公尺）與一個整數（RPM），以空白分隔，距離嚴格遞增。最後一行有一個小數 d，代表查詢距離（公尺）。",
  "outputSpec": "輸出一行，為內插求得的 RPM，以 printf 的 %.0f 格式印出（四捨五入到整數，不印小數點）。",
  "constraints": "1 ≤ m ≤ 1000。表中距離介於 0 與 20 之間且嚴格遞增，RPM 介於 0 與 10000 之間。查詢距離 d 介於 0 與 20 之間。",
  "samples": [
   {
    "input": "3\n2 2000\n4 3000\n6 3800\n3\n",
    "output": "2500\n"
   },
   {
    "input": "3\n2 2000\n4 3000\n6 3800\n5\n",
    "output": "3400\n"
   }
  ],
  "tests": [
   {
    "input": "3\n2 2000\n4 3000\n6 3800\n4\n",
    "output": "3000\n"
   },
   {
    "input": "3\n2 2000\n4 3000\n6 3800\n1\n",
    "output": "2000\n"
   },
   {
    "input": "3\n2 2000\n4 3000\n6 3800\n10\n",
    "output": "3800\n"
   },
   {
    "input": "4\n1 1500\n2 1900\n4 2700\n7 3600\n3\n",
    "output": "2300\n"
   },
   {
    "input": "4\n1 1500\n2 1900\n4 2700\n7 3600\n5.5\n",
    "output": "3150\n"
   },
   {
    "input": "2\n2 2000\n3 2333\n2.4\n",
    "output": "2133\n"
   },
   {
    "input": "2\n2 2000\n3 2333\n2.6\n",
    "output": "2200\n"
   },
   {
    "input": "1\n3 2500\n9\n",
    "output": "2500\n"
   },
   {
    "input": "2\n2 2000\n3 2001\n2.5\n",
    "output": "2001\n"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int m = sc.nextInt();\n        double[] dist = new double[m];\n        double[] rpm = new double[m];\n        for (int i = 0; i < m; i++) {\n            dist[i] = sc.nextDouble();\n            rpm[i] = sc.nextDouble();\n        }\n        double d = sc.nextDouble();\n        double answer;\n        if (d <= dist[0]) {\n            answer = rpm[0];\n        } else if (d >= dist[m - 1]) {\n            answer = rpm[m - 1];\n        } else {\n            answer = rpm[m - 1];\n            for (int i = 0; i + 1 < m; i++) {\n                if (dist[i] <= d && d <= dist[i + 1]) {\n                    double ratio = (d - dist[i]) / (dist[i + 1] - dist[i]);\n                    answer = rpm[i] + (rpm[i + 1] - rpm[i]) * ratio;\n                    break;\n                }\n            }\n        }\n        System.out.printf(Locale.US, \"%.0f%n\", answer);\n        sc.close();\n    }\n}\n"
 },
 {
  "id": "oj-ir-02",
  "title": "射手初速計算",
  "category": "ir",
  "difficulty": "中等",
  "tags": [
   "Infinite Recharge",
   "射手",
   "拋體運動",
   "物理公式"
  ],
  "statement": "2020 Infinite Recharge 的射手以固定 45 度仰角發射能量球（Power Cell）。忽略空氣阻力，重力加速度 g = 9.8 m/s^2。\n以發射點為原點，水平方向為 x、鉛直方向為 y，初速為 v、仰角 45 度時，軌跡方程式為 y = x - g * x^2 / v^2（因為 tan(45°) = 1、cos^2(45°) = 0.5，代入一般拋體軌跡 y = x * tan(θ) - g * x^2 / (2 * v^2 * cos^2(θ)) 即可得到）。\n目標位於水平距離 d 公尺處，且比發射點高 h 公尺。把 x = d、y = h 代入軌跡方程式並解出 v，可得 v = sqrt(g * d^2 / (d - h))。\n給定 d 與 h，請計算所需的初速 v（單位 m/s）。輸入保證 d > h ≥ 0，所以分母 d - h 為正數。",
  "inputSpec": "一行有兩個小數 d 與 h，以空白分隔，分別代表水平距離（公尺）與目標高度差（公尺）。",
  "outputSpec": "輸出一行，為所需初速 v（m/s），印到小數點後 2 位即可；判題允許 0.01 的絕對誤差。",
  "constraints": "0 < d ≤ 30，0 ≤ h < d。g 固定為 9.8。",
  "samples": [
   {
    "input": "10 0\n",
    "output": "9.90\n"
   },
   {
    "input": "6 2\n",
    "output": "9.39\n"
   }
  ],
  "tests": [
   {
    "input": "5 0\n",
    "output": "7.00\n"
   },
   {
    "input": "20 0\n",
    "output": "14.00\n"
   },
   {
    "input": "8 3\n",
    "output": "11.20\n"
   },
   {
    "input": "4 1\n",
    "output": "7.23\n"
   },
   {
    "input": "12 4\n",
    "output": "13.28\n"
   },
   {
    "input": "2 0\n",
    "output": "4.43\n"
   },
   {
    "input": "15 5\n",
    "output": "14.85\n"
   },
   {
    "input": "10 9\n",
    "output": "31.30\n"
   }
  ],
  "floatTolerance": 0.01,
  "solution": "import java.util.Locale;\nimport java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        double d = sc.nextDouble();\n        double h = sc.nextDouble();\n        double g = 9.8;\n        double v = Math.sqrt(g * d * d / (d - h));\n        System.out.printf(Locale.US, \"%.2f%n\", v);\n        sc.close();\n    }\n}\n"
 },
 {
  "id": "oj-ir-03",
  "title": "進球容量管理",
  "category": "ir",
  "difficulty": "中等",
  "tags": [
   "Infinite Recharge",
   "狀態管理",
   "模擬",
   "字串"
  ],
  "statement": "2020 Infinite Recharge 規定機器人最多同時持有 5 顆能量球（Power Cell）。機器人一開始持有 0 顆球，接下來依序發生 n 個事件，每個事件是以下三種之一：\nINTAKE：吸入一顆球。若目前球數未滿 5 顆，球數加 1；若已滿 5 顆，此事件被忽略，球數不變。\nSHOOT：射出一顆球。若目前至少有 1 顆球，球數減 1；若目前沒有球，此事件被忽略，球數不變。\nDUMP：把所有球全部倒出，球數歸零。DUMP 永遠有效，即使目前球數本來就是 0，也不算被忽略。\n請依序模擬所有事件，輸出最終球數，以及被忽略的事件總數。",
  "inputSpec": "第一行有一個整數 n，代表事件數。接下來 n 行，每行有一個字串，為 INTAKE、SHOOT、DUMP 三者之一。",
  "outputSpec": "輸出兩行：第一行為最終球數，第二行為被忽略的事件數。",
  "constraints": "0 ≤ n ≤ 10000。球數上限固定為 5，初始球數為 0。",
  "samples": [
   {
    "input": "6\nINTAKE\nINTAKE\nSHOOT\nINTAKE\nDUMP\nINTAKE\n",
    "output": "1\n0\n"
   },
   {
    "input": "8\nSHOOT\nINTAKE\nINTAKE\nINTAKE\nINTAKE\nINTAKE\nINTAKE\nSHOOT\n",
    "output": "4\n2\n"
   }
  ],
  "tests": [
   {
    "input": "0\n",
    "output": "0\n0\n"
   },
   {
    "input": "1\nDUMP\n",
    "output": "0\n0\n"
   },
   {
    "input": "5\nINTAKE\nINTAKE\nINTAKE\nINTAKE\nINTAKE\n",
    "output": "5\n0\n"
   },
   {
    "input": "7\nINTAKE\nINTAKE\nINTAKE\nINTAKE\nINTAKE\nINTAKE\nINTAKE\n",
    "output": "5\n2\n"
   },
   {
    "input": "3\nSHOOT\nSHOOT\nSHOOT\n",
    "output": "0\n3\n"
   },
   {
    "input": "7\nINTAKE\nINTAKE\nDUMP\nSHOOT\nINTAKE\nSHOOT\nSHOOT\n",
    "output": "0\n2\n"
   },
   {
    "input": "15\nINTAKE\nINTAKE\nINTAKE\nINTAKE\nINTAKE\nSHOOT\nSHOOT\nSHOOT\nSHOOT\nSHOOT\nSHOOT\nINTAKE\nDUMP\nDUMP\nINTAKE\n",
    "output": "1\n1\n"
   },
   {
    "input": "6\nINTAKE\nSHOOT\nINTAKE\nSHOOT\nINTAKE\nSHOOT\n",
    "output": "0\n0\n"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        int balls = 0;\n        int ignored = 0;\n        for (int i = 0; i < n; i++) {\n            String event = sc.next();\n            if (event.equals(\"INTAKE\")) {\n                if (balls < 5) {\n                    balls++;\n                } else {\n                    ignored++;\n                }\n            } else if (event.equals(\"SHOOT\")) {\n                if (balls > 0) {\n                    balls--;\n                } else {\n                    ignored++;\n                }\n            } else if (event.equals(\"DUMP\")) {\n                balls = 0;\n            }\n        }\n        System.out.println(balls);\n        System.out.println(ignored);\n        sc.close();\n    }\n}\n"
 },
 {
  "id": "oj-ir-04",
  "title": "2020 計分計算",
  "category": "ir",
  "difficulty": "簡單",
  "tags": [
   "Infinite Recharge",
   "計分",
   "條件判斷"
  ],
  "statement": "本題採用簡化計分（不含控制盤、平衡等其他項目）：依 2020 Infinite Recharge 的進球分數，一支聯盟（或一台機器人）的得分由進球與兩個額外項目組成。進球依發生時期與進球位置計分：\n自動期（Autonomous）：下層（Lower）每顆 2 分、外層（Outer）每顆 4 分、內層（Inner）每顆 6 分。\n手動期（Teleop）：下層每顆 1 分、外層每顆 2 分、內層每顆 3 分。\n額外項目：自動期成功跨越起始線（Initiation Line）得 5 分；比賽結束時成功吊掛（Hang）在平衡桿上得 25 分。\n給定六個進球數（依序為自動期下層、自動期外層、自動期內層、手動期下層、手動期外層、手動期內層），以及是否跨越起始線、是否成功吊掛，請計算總分。",
  "inputSpec": "第一行有六個整數 autoLower、autoOuter、autoInner、teleLower、teleOuter、teleInner，以空白分隔，分別代表自動期下層／外層／內層與手動期下層／外層／內層的進球數。第二行有兩個整數（0 或 1），以空白分隔，分別代表是否跨越起始線（1 為是、0 為否）與是否成功吊掛（1 為是、0 為否）。",
  "outputSpec": "輸出一行，為總分（整數）。",
  "constraints": "六個進球數皆介於 0 與 50 之間。第二行的兩個整數只會是 0 或 1。",
  "samples": [
   {
    "input": "1 2 1 3 4 2\n1 1\n",
    "output": "63\n"
   },
   {
    "input": "0 0 0 0 0 0\n0 0\n",
    "output": "0\n"
   }
  ],
  "tests": [
   {
    "input": "0 0 0 0 0 0\n1 0\n",
    "output": "5\n"
   },
   {
    "input": "0 0 0 0 0 0\n0 1\n",
    "output": "25\n"
   },
   {
    "input": "5 0 0 0 0 0\n0 0\n",
    "output": "10\n"
   },
   {
    "input": "0 0 3 0 0 3\n0 0\n",
    "output": "27\n"
   },
   {
    "input": "2 3 4 5 6 7\n1 0\n",
    "output": "83\n"
   },
   {
    "input": "10 10 10 10 10 10\n1 1\n",
    "output": "210\n"
   },
   {
    "input": "0 1 0 0 1 0\n0 0\n",
    "output": "6\n"
   },
   {
    "input": "1 0 0 1 0 0\n1 1\n",
    "output": "33\n"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int autoLower = sc.nextInt();\n        int autoOuter = sc.nextInt();\n        int autoInner = sc.nextInt();\n        int teleLower = sc.nextInt();\n        int teleOuter = sc.nextInt();\n        int teleInner = sc.nextInt();\n        int crossedLine = sc.nextInt();\n        int hang = sc.nextInt();\n        int total = autoLower * 2 + autoOuter * 4 + autoInner * 6\n                + teleLower * 1 + teleOuter * 2 + teleInner * 3\n                + crossedLine * 5 + hang * 25;\n        System.out.println(total);\n        sc.close();\n    }\n}\n"
 },
 {
  "id": "oj-ir-05",
  "title": "顏色控制盤旋轉計數",
  "category": "ir",
  "difficulty": "困難",
  "tags": [
   "Infinite Recharge",
   "控制盤",
   "顏色感測器",
   "狀態機"
  ],
  "statement": "2020 Infinite Recharge 的顏色控制盤（Control Panel）上，顏色依固定循環順序排列：R -> G -> B -> Y -> R -> G -> ...，也就是 R 的下一個顏色是 G、G 的下一個是 B、B 的下一個是 Y、Y 的下一個回到 R。機器人轉動控制盤時，顏色感測器會依序讀到一串顏色。\n給定感測器讀到的顏色字串（只含 R、G、B、Y），本題以以下簡化規則計算完整旋轉的圈數（與正式比賽的控制盤計分方式不同）：\n第一步，先去除連續重複的顏色：同一種顏色連續出現多次只算一次（例如 RRGGBB 先縮成 RGB）。以下只看去除重複後的序列。\n第二步，由左到右逐一檢查相鄰的顏色變化，並累計「前進步數」，一開始前進步數為 0、完整圈數為 0：\n（1）若下一個顏色正好是目前顏色的下一個（依 R -> G -> B -> Y -> R 的順序），前進步數加 1。當前進步數累計到 4 時，完整圈數加 1，並把前進步數歸零，之後的變化從目前顏色繼續累計下一圈。\n（2）若下一個顏色不是目前顏色的下一個（包含逆序，例如 G 之後出現 R；或跳色，例如 R 之後直接出現 B），這次變化不計步，並且把已累計的前進步數歸零（先前累計的進度作廢），以這個新顏色作為新的基準，之後的變化從它開始重新累計。\n序列結束時，未滿 4 步的前進步數不算一圈。請輸出完整圈數。\n例如 RGBYR：R->G、G->B、B->Y、Y->R 共前進 4 步，完整圈數為 1。例如 RGBRGBY：先 R->G、G->B 累計 2 步，接著 B->R 不是 B 的下一個（應為 Y），進度歸零並以 R 為基準，之後 R->G、G->B、B->Y 只累計 3 步，未滿一圈，完整圈數為 0。",
  "inputSpec": "一行有一個字串，只含大寫字母 R、G、B、Y 且沒有空白，代表感測器依序讀到的顏色，可能有連續重複。",
  "outputSpec": "輸出一行，為完整旋轉圈數（整數）。",
  "constraints": "字串長度介於 1 與 10000 之間，只含 R、G、B、Y。",
  "samples": [
   {
    "input": "RRGGBBYYR\n",
    "output": "1\n"
   },
   {
    "input": "RGBRGBY\n",
    "output": "0\n"
   }
  ],
  "tests": [
   {
    "input": "R\n",
    "output": "0\n"
   },
   {
    "input": "RGBY\n",
    "output": "0\n"
   },
   {
    "input": "RGBYR\n",
    "output": "1\n"
   },
   {
    "input": "RGBYRGBYR\n",
    "output": "2\n"
   },
   {
    "input": "RYRGBYR\n",
    "output": "1\n"
   },
   {
    "input": "RBYRGB\n",
    "output": "1\n"
   },
   {
    "input": "RGBGBYR\n",
    "output": "0\n"
   },
   {
    "input": "RRGGYYR\n",
    "output": "0\n"
   }
  ],
  "floatTolerance": null,
  "solution": "import java.util.Scanner;\n\npublic class Main {\n    private static char nextColor(char c) {\n        if (c == 'R') {\n            return 'G';\n        } else if (c == 'G') {\n            return 'B';\n        } else if (c == 'B') {\n            return 'Y';\n        } else {\n            return 'R';\n        }\n    }\n\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        String s = sc.next().trim();\n        int rotations = 0;\n        int progress = 0;\n        char prev = 0;\n        boolean hasPrev = false;\n        for (int i = 0; i < s.length(); i++) {\n            char cur = s.charAt(i);\n            if (hasPrev && cur == prev) {\n                continue;\n            }\n            if (hasPrev) {\n                if (nextColor(prev) == cur) {\n                    progress++;\n                    if (progress == 4) {\n                        rotations++;\n                        progress = 0;\n                    }\n                } else {\n                    progress = 0;\n                }\n            }\n            prev = cur;\n            hasPrev = true;\n        }\n        System.out.println(rotations);\n        sc.close();\n    }\n}\n"
 }
];

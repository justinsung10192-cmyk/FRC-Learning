// OJ 30 題前端對照表：每題提示、對應課次與建議練習時機。
// 題目本體在後端題庫；這裡只放教學輔助資訊，不動後端。

export interface OjLessonLink {
  /** 對應實戰主線課號 */
  lessonNumber: number;
  lessonId: string;
  /** 建議時機，例如「第 7 課後」 */
  timing: string;
}

export const OJ_ORDER: string[] = [
  "oj-java-01", "oj-java-02", "oj-java-03", "oj-java-04", "oj-java-05",
  "oj-java-06", "oj-java-07", "oj-java-08", "oj-java-09", "oj-java-10",
  "oj-wpilib-01", "oj-wpilib-02", "oj-wpilib-03", "oj-wpilib-04",
  "oj-wpilib-05", "oj-wpilib-06",
  "oj-command-01", "oj-command-02", "oj-command-03", "oj-command-04",
  "oj-sensors-01", "oj-sensors-02", "oj-sensors-03", "oj-sensors-04",
  "oj-sensors-05",
  "oj-ir-01", "oj-ir-02", "oj-ir-03", "oj-ir-04", "oj-ir-05",
];

export const OJ_HINTS: Record<string, string> = {
  "oj-java-01": "a、b 用 long 讀入再運算，避免 a*b 超出 int 範圍；整數除法向零截斷、餘數正負號跟被除數相同，直接用 / 與 % 即可。",
  "oj-java-02": "用 if / else if 由高分往低分依序判斷，邊界值（剛好等於門檻）歸哪一級先想清楚。",
  "oj-java-03": "for 迴圈逐一檢查奇偶（% 2 != 0），總和可能超過 int 範圍，累加變數用 long。",
  "oj-java-04": "以第一個元素為目前最大值與位置，逐一比較：只有嚴格大於（>）才更新，這樣最大值重複出現時保留第一次的位置；初始值不要設 0，陣列可能全是負數。",
  "oj-java-05": "用 nextLine() 讀整行（保留空白），由後往前逐字元輸出即為反轉；母音判斷不分大小寫，逐字元檢查是否為 aeiou。",
  "oj-java-06": "逐一檢查每個編號：同時是 3 與 5 的倍數要最先判斷，再判斷 3 的倍數、5 的倍數，順序錯了 CANPWM 永遠不會出現。",
  "oj-java-07": "0、1 與負數不是質數，2 是質數；試除只需試到 sqrt(n)，但 i*i 可能超出 int 範圍，迴圈條件用 (long) i * i <= n 或 i <= n / i。",
  "oj-java-08": "先算每一列（直行）的總和、再算每一行（橫列）的總和，順序不要搞反；巢狀迴圈讀入時外層是行、內層是列。",
  "oj-java-09": "speed 與 limit 放 private 欄位；ACCEL 與 LIMIT 改變狀態後都要把 speed 夾回 [-limit, limit]，BRAKE 直接歸零。",
  "oj-java-10": "整行先用 split(';') 切段，每段 trim 後再用 indexOf('=') 切名稱與值（等號前後也可能有空白）；總和用 long，最大值同分保留先出現者（只在嚴格大於時更新）。",
  "oj-wpilib-01": "輸出轉速 = 馬達轉速 × 分母 ÷ 分子；先轉 double 再除，避免整數除法截掉小數，用 printf 印到小數點後 2 位。",
  "oj-wpilib-02": "距離 = ticks ÷ 每轉 ticks ÷ 齒輪比 × π × 輪徑；一步一步換算，檢查單位是公尺。",
  "oj-wpilib-03": "先套死區（|x| <= d 輸出 0，等於死區也算在內），再重新縮放 scaled = sign * (|x| - d) / (1 - d)，最後輸出 sign * scaled^2；注意 -0.00 要改印 0.00。",
  "oj-wpilib-04": "每一步輸出變化量不能超過速率上限 × 時間；用 clamp 把目標值夾在「上一步 ± 最大變化」之間。",
  "oj-wpilib-05": "依題目定義 left = xSpeed - zRotation、right = xSpeed + zRotation（符號不要猜）；任一邊絕對值超過 1 時，兩邊同除以較大者做正規化。",
  "oj-wpilib-06": "輸出比例 = V / Vbat，再 clamp 到 [-maxOut, maxOut]；V 為負數時下限是 -maxOut，結果接近零時不要印 -0.000。",
  "oj-command-01": "邊緣偵測要記住上一圈按鈕狀態：只有 0→1（按下瞬間）或 1→0（放開瞬間）才算觸發一次。",
  "oj-command-02": "把目前狀態存成字串，每讀一個事件先檢查它在目前狀態是否合法：合法才轉移，不合法就忽略並計數；RESET 在任何狀態都合法、不計入忽略數。",
  "oj-command-03": "記錄每個子系統目前被哪個指令占用；新指令與舊指令衝突時中斷舊的（新指令一定會開始執行），NONE 的指令永不衝突也不會被中斷；輸出依開始執行順序。",
  "oj-command-04": "維護累計時間：每讀一個指令就把持續秒數加進累計值，印出「名稱 累計時間」；最後再印一次總時間（只有數字）。",
  "oj-sensors-01": "依序算 error、更新 integral（先加 error * dt）、derivative = (error - prevError) / dt，最後 output = kP*error + kI*integral + kD*derivative；本題不做 clamp。",
  "oj-sensors-02": "迴圈模擬每一步：output = kP * (setpoint - x)，x += output * dt（不要漏乘 dt）；先檢查 0 步是否已達標，最多模擬 10000 步，仍未達標輸出 -1。",
  "oj-sensors-03": "角度正規化到 (-180, 180]：先 % 360 收進一圈，再把 <= -180 的加 360、> 180 的減 360；-180 要變成 180，結果為零印 0.0 不要印 -0.0。",
  "oj-sensors-04": "距離 =（目標高 − 鏡頭高）÷ tan（鏡頭仰角 + ty）；Math.tan 吃弧度，角度先 Math.toRadians。",
  "oj-sensors-05": "維護一個滑動視窗的總和：新值進來加上、離開視窗的舊值減掉，平均 = 總和 ÷ 視窗大小；開頭不足視窗時照題目規定。",
  "oj-ir-01": "先找到距離落在哪兩個查表點之間，再線性內插：rpm = r1 + (r2-r1) × (d-d1)/(d2-d1)；超出表範圍照題目規定處理。",
  "oj-ir-02": "依題目給的拋體公式代入，注意角度轉弧度、單位（公尺/秒）與輸出小數位數。",
  "oj-ir-03": "維護目前球數：進球 +1 但不能超過 5、射球 -1 但不能小於 0，每個事件先檢查邊界再改變狀態。",
  "oj-ir-04": "進球分數：自動下層 2、外層 4、內層 6；手動下層 1、外層 2、內層 3；另外跨越起始線 +5、成功吊掛 +25，全部加總。",
  "oj-ir-05": "先去除連續重複顏色，再逐一檢查變化：下一個顏色符合 R->G->B->Y->R 順序才累計前進步數，累計滿 4 步算一圈；不符合（逆序或跳色）就把累計進度歸零、以新顏色重新開始。",
};

export const OJ_LESSON_LINKS: Record<string, OjLessonLink> = {
  "oj-java-01": { lessonNumber: 1, lessonId: "java-1", timing: "第 1 課後" },
  "oj-java-02": { lessonNumber: 2, lessonId: "java-2", timing: "第 2 課後" },
  "oj-java-03": { lessonNumber: 2, lessonId: "java-2", timing: "第 2 課後" },
  "oj-java-04": { lessonNumber: 4, lessonId: "java-4", timing: "第 4 課後挑戰" },
  "oj-java-05": { lessonNumber: 4, lessonId: "java-4", timing: "第 4 課後挑戰" },
  "oj-java-06": { lessonNumber: 2, lessonId: "java-2", timing: "第 2 課後" },
  "oj-java-07": { lessonNumber: 2, lessonId: "java-2", timing: "第 2 課後挑戰" },
  "oj-java-08": { lessonNumber: 4, lessonId: "java-4", timing: "第 4 課後挑戰" },
  "oj-java-09": { lessonNumber: 3, lessonId: "java-3", timing: "第 3 課後" },
  "oj-java-10": { lessonNumber: 4, lessonId: "java-4", timing: "第 4 課後挑戰" },
  "oj-wpilib-01": { lessonNumber: 6, lessonId: "wpilib-2", timing: "第 6 課後" },
  "oj-wpilib-02": { lessonNumber: 8, lessonId: "sensors-1", timing: "第 8 課後" },
  "oj-wpilib-03": { lessonNumber: 7, lessonId: "wpilib-3", timing: "第 7 課後" },
  "oj-wpilib-04": { lessonNumber: 10, lessonId: "sensors-2", timing: "第 10 課後挑戰" },
  "oj-wpilib-05": { lessonNumber: 7, lessonId: "wpilib-3", timing: "第 7 課後" },
  "oj-wpilib-06": { lessonNumber: 14, lessonId: "ir-1", timing: "第 14 課後" },
  "oj-command-01": { lessonNumber: 19, lessonId: "git-2", timing: "第 19 課後" },
  "oj-command-02": { lessonNumber: 13, lessonId: "command-2", timing: "第 13 課後" },
  "oj-command-03": { lessonNumber: 12, lessonId: "command-1", timing: "第 12 課後挑戰" },
  "oj-command-04": { lessonNumber: 18, lessonId: "wpilib-1", timing: "第 18 課後" },
  "oj-sensors-01": { lessonNumber: 10, lessonId: "sensors-2", timing: "第 10 課後" },
  "oj-sensors-02": { lessonNumber: 10, lessonId: "sensors-2", timing: "第 10 課後" },
  "oj-sensors-03": { lessonNumber: 9, lessonId: "sensors-3", timing: "第 9 課後" },
  "oj-sensors-04": { lessonNumber: 17, lessonId: "ir-2", timing: "第 17 課後" },
  "oj-sensors-05": { lessonNumber: 8, lessonId: "sensors-1", timing: "第 8 課後挑戰" },
  "oj-ir-01": { lessonNumber: 17, lessonId: "ir-2", timing: "第 17 課後" },
  "oj-ir-02": { lessonNumber: 17, lessonId: "ir-2", timing: "第 17 課後挑戰" },
  "oj-ir-03": { lessonNumber: 12, lessonId: "command-1", timing: "第 12 課後" },
  "oj-ir-04": { lessonNumber: 1, lessonId: "java-1", timing: "第 1 課後" },
  "oj-ir-05": { lessonNumber: 20, lessonId: "ir-4", timing: "第 20 課後挑戰" },
};

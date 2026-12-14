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
  "oj-java-01": "先分清整數除法與小數除法：要小數結果至少一邊寫成 double；輸出格式照題目要求的小數位數用 printf。",
  "oj-java-02": "用 if / else if 由高分往低分依序判斷，邊界值（剛好等於門檻）歸哪一級先想清楚。",
  "oj-java-03": "for 迴圈逐一檢查奇偶（% 2 != 0），總和可能超過 int 範圍，累加變數用 long。",
  "oj-java-04": "先把第一個元素當目前最大值，再逐一比較更新；不要把初始值設成 0，陣列可能全是負數。",
  "oj-java-05": "逐字元掃描字串，用 Character 的判斷方法或字元範圍分辨大小寫、數字與其他字元，分別計數。",
  "oj-java-06": "逐一檢查每個編號，用取餘數判斷是否符合規則；注意編號範圍的上下界含不含。",
  "oj-java-07": "質數試除只需試到 Math.sqrt(n)；1 不是質數，2 是質數，這兩個邊界先處理。",
  "oj-java-08": "二維陣列用巢狀迴圈：外層列、內層行；加總變數型別與輸出格式照題目。",
  "oj-java-09": "把狀態放 private 屬性、行為放 public 方法，setter 裡先 clamp 再存，getter 只回傳目前值。",
  "oj-java-10": "先 trim 再 split 切開字串，逐段解析；空白與大小寫要先正規化再比較。",
  "oj-wpilib-01": "輸出轉速 = 輸入轉速 ÷ 齒輪比；結果是小數，用 printf 控制小數位數，不要用整數除法。",
  "oj-wpilib-02": "距離 = ticks ÷ 每轉 ticks ÷ 齒輪比 × π × 輪徑；一步一步換算，檢查單位是公尺。",
  "oj-wpilib-03": "先套死區（絕對值小於門檻歸零），再依題目做曲線（平方保留正負號：x * |x|）。",
  "oj-wpilib-04": "每一步輸出變化量不能超過速率上限 × 時間；用 clamp 把目標值夾在「上一步 ± 最大變化」之間。",
  "oj-wpilib-05": "left = forward + turn、right = forward - turn；任一邊超過 1 時兩邊同除以較大者做正規化。",
  "oj-wpilib-06": "先算補償後電壓，再 clamp 到允許範圍；注意電池電壓不足時補償也救不回來。",
  "oj-command-01": "邊緣偵測要記住上一圈按鈕狀態：只有 0→1（按下瞬間）或 1→0（放開瞬間）才算觸發一次。",
  "oj-command-02": "把狀態寫成明確的幾個值，每讀一個事件就依目前狀態決定下一個狀態；滿球等上限條件先檢查。",
  "oj-command-03": "用集合記錄每個子系統目前被哪個指令占用；新指令需求與現有衝突時，依題目規則取消舊的或拒絕新的。",
  "oj-command-04": "循序群組總時間 = 各指令時間相加；有小數輸出時注意 printf 位數與浮點誤差。",
  "oj-sensors-01": "PID 一步：error = 目標 − 量測，輸出 = kP*error + kI*累積誤差 + kD*誤差變化，算完記得 clamp。",
  "oj-sensors-02": "用迴圈模擬每一步：輸出 = kP * 誤差，位置 += 輸出（或依題目模型），數到誤差進容忍範圍為止；小心無限迴圈加步數上限。",
  "oj-sensors-03": "角度正規化到 -180～180：先用 % 360 收進一圈，再把超過 180 的減 360、小於 -180 的加 360。",
  "oj-sensors-04": "距離 =（目標高 − 鏡頭高）÷ tan（鏡頭仰角 + ty）；Math.tan 吃弧度，角度先 Math.toRadians。",
  "oj-sensors-05": "維護一個滑動視窗的總和：新值進來加上、離開視窗的舊值減掉，平均 = 總和 ÷ 視窗大小；開頭不足視窗時照題目規定。",
  "oj-ir-01": "先找到距離落在哪兩個查表點之間，再線性內插：rpm = r1 + (r2-r1) × (d-d1)/(d2-d1)；超出表範圍照題目規定處理。",
  "oj-ir-02": "依題目給的拋體公式代入，注意角度轉弧度、單位（公尺/秒）與輸出小數位數。",
  "oj-ir-03": "維護目前球數：進球 +1 但不能超過 5、射球 -1 但不能小於 0，每個事件先檢查邊界再改變狀態。",
  "oj-ir-04": "2020 計分：自動外圈 4 分、內圈 6 分；手動外圈 2 分、內圈 3 分；底層自動 2 分、手動 1 分。依階段與位置查表加總。",
  "oj-ir-05": "數顏色變化次數時記住上一個顏色，只在顏色改變時計數；轉滿圈數的判定照題目定義的次數門檻。",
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

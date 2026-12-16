// 2027 版程式課程（2026-12-16 階段二）：依 WPILib 2027 alpha 公開資料
// 把 2026 版 24 課改寫為 Systemcore / Java 25 / org.wpilib 套件 /
// Telemetry・Tunables / OpMode / Commands v3 / ALL_CAPS 常數 /
// 多 CAN 匯流排（CANPort）/ LimelightLib 2 的寫法。
//
// 誠實標示：WPILib 2027 目前是 alpha（2027.0.0-alpha-8，2026-10-30），
// API 名稱與套件位置在正式版（Kickoff）前仍可能變動；課文、starter、
// 匯出都標「alpha、以正式版為準」，並附官方來源連結。物理情境與
// 驗收門檻與 2026 版相同（同一台 2020 Infinite Recharge 教學機器人），
// 差別只在 API 表面；引擎以 classAliases/methodAliases 把 2027 名稱
// 映射回同一模擬引擎，參考解行為不變。
//
// 官方來源（2026-12-16 查證）：
// - WPILib「New for 2027」年度變更日誌（docs.wpilib.org）
// - Telemetry / Tunables 遷移指南（wpilibsuite/allwpilib）
// - Commands v3 設計文件與 Hatchbot 範例（wpilibsuite/allwpilib）
// - Limelight 官方文件（docs.limelightvision.io）

export const WPILIB_2027_ALPHA_NOTICE =
"本課依 WPILib 2027 alpha（2027.0.0-alpha-8）公開資料改寫，" +
"控制器由 roboRIO 換成 Systemcore、Java 升級 25、套件由 edu.wpi.first 改為 org.wpilib。" +
"alpha 期間 API 名稱與套件位置仍可能變動，一切以 2027 正式版（Kickoff 版）文件為準；" +
"標「示意」的寫法是依 alpha 方向整理的教學寫法，上實機前請對照正式版文件核對。";

export const WPILIB_2027_SOURCES: { label: string; url: string}[] = [
{
label: "WPILib 官方文件：New for 2027 年度變更日誌",
url: "https://docs.wpilib.org/en/latest/docs/yearly-overview/yearly-changelog.html",
},
{
label: "WPILib Telemetry 遷移指南（SmartDashboard → Telemetry）",
url: "https://github.com/wpilibsuite/allwpilib/blob/main/telemetry/doc/telemetry.md#migration-from-wpilib-2026",
},
{
label: "WPILib Tunables 遷移指南（SendableChooser → Selectable）",
url: "https://github.com/wpilibsuite/allwpilib/blob/main/tunables/doc/tunables.md#migration-from-wpilib-2026",
},
{
label: "Commands v3 設計文件（wpilibsuite/allwpilib）",
url: "https://github.com/wpilibsuite/allwpilib/blob/main/design-docs/commands-v3.md",
},
{
label: "Limelight 官方文件（NetworkTables API / LimelightLib）",
url: "https://docs.limelightvision.io/docs/docs-limelight/apis/complete-networktables-api",
},
];

/** 2026 → 2027 alpha import 對照（套件重組不是單純換前綴，逐類別對照）。 */
export const IMPORT_MAP_2027: Record<string, string> = {
"edu.wpi.first.math.MathUtil": "org.wpilib.math.MathUtil",
"edu.wpi.first.math.controller.PIDController": "org.wpilib.math.controller.PIDController",
"edu.wpi.first.wpilibj.drive.DifferentialDrive": "org.wpilib.drive.DifferentialDrive",
"edu.wpi.first.wpilibj.smartdashboard.SmartDashboard": "org.wpilib.telemetry.Telemetry",
"edu.wpi.first.wpilibj.smartdashboard.SendableChooser": "org.wpilib.tunables.Selectable",
"edu.wpi.first.wpilibj2.command.SubsystemBase": "org.wpilib.command2.SubsystemBase",
"edu.wpi.first.wpilibj2.command.Command": "org.wpilib.command2.Command",
"edu.wpi.first.wpilibj2.command.Commands": "org.wpilib.command2.Commands",
"edu.wpi.first.wpilibj2.command.CommandScheduler": "org.wpilib.command2.CommandScheduler",
"edu.wpi.first.wpilibj2.command.button.Trigger": "org.wpilib.command2.button.Trigger",
"edu.wpi.first.wpilibj2.command.button.CommandXboxController":
"org.wpilib.command2.button.CommandXboxController",
"edu.wpi.first.wpilibj.XboxController": "org.wpilib.driverstation.XboxController",
"edu.wpi.first.wpilibj.DigitalInput": "org.wpilib.hardware.DigitalInput",
"edu.wpi.first.wpilibj.Encoder": "org.wpilib.hardware.Encoder",
"edu.wpi.first.wpilibj.ADIS16470_IMU": "org.wpilib.hardware.OnboardIMU",
"edu.wpi.first.wpilibj.I2C": "org.wpilib.hardware.I2C",
"edu.wpi.first.wpilibj.util.Color": "org.wpilib.util.Color",
"edu.wpi.first.wpilibj.Timer": "org.wpilib.util.Timer",
"edu.wpi.first.wpilibj.TimedRobot": "org.wpilib.framework.TimedRobot",
"edu.wpi.first.wpilibj.RobotBase": "org.wpilib.framework.RobotBase",
"edu.wpi.first.networktables.NetworkTable": "org.wpilib.networktables.NetworkTable",
"edu.wpi.first.networktables.NetworkTableEntry": "org.wpilib.networktables.NetworkTableEntry",
"edu.wpi.first.networktables.NetworkTableInstance":
"org.wpilib.networktables.NetworkTableInstance",
};

/**
* 把 2026 寫法的 Java 程式轉成 2027 alpha 寫法（starter、匯出共用）。
* 只做 API 表面轉換，不改控制邏輯：
* - import 逐類別對照 org.wpilib（未列出的 edu.wpi.first.* 做前綴對照）
* - SmartDashboard → Telemetry（alpha 示意 API，方法名暫沿用 getNumber/putNumber）
* - 馬達 set() → setThrottle()（含 method reference::set）
* - ADIS16470_IMU（SPI IMU，2027 移除）→ OnboardIMU（Systemcore 板載 IMU，示意名）
* - new SparkMax(id, type) → new SparkMax(CANPort.CAN_S0, id, type)
* （Systemcore 多 CAN 匯流排，建構子要指明接在哪條匯流排；CAN_S0 為示意埠名）
* - WPILib 常數 ALL_CAPS：I2C.Port.kOnboard → Port.ONBOARD（示意）
* REVLib 的 MotorType.kBrushless 暫保留（vendor 常數以 REVLib 2027 正式版為準）。
*/
export function transformJavaTo2027(code: string): string {
if (!code) return code;
let out = code;
out = out.replace(
/^([ \t]*import\s+(?:static\s+)?)([\w.]+)(\s*;)/gm,
(m, pre: string, path: string, post: string) => {
if (IMPORT_MAP_2027[path]) return pre + IMPORT_MAP_2027[path] + post;
if (path.startsWith("edu.wpi.first.wpilibj2."))
return pre + "org.wpilib.command2." + path.slice("edu.wpi.first.wpilibj2.".length) + post;
if (path.startsWith("edu.wpi.first.wpilibj."))
return pre + "org.wpilib." + path.slice("edu.wpi.first.wpilibj.".length) + post;
if (path.startsWith("edu.wpi.first."))
return pre + "org.wpilib." + path.slice("edu.wpi.first.".length) + post;
return m;
},
);
// 註解中的完整類別名也對照（例 starter 註解寫 edu.wpi.first...PIDController）。
for (const [from, to] of Object.entries(IMPORT_MAP_2027))
out = out.split(from).join(to);
out = out.replace(/\bSmartDashboard\b/g, "Telemetry");
out = out.replace(/\bSendableChooser\b/g, "Selectable");
out = out.replace(/\bADIS16470_IMU\b/g, "OnboardIMU");
out = out.replace(/\.set\(/g, ".setThrottle(");
out = out.replace(/::set\b/g, "::setThrottle");
out = out.replace(/\bPort\.kOnboard\b/g, "Port.ONBOARD");
out = out.replace(/\bPort\.kMXP\b/g, "Port.MXP");
const hadSparkMaxCtor = /\bnew\s+SparkMax\s*\(\s*\d+\s*,/.test(out);
out = out.replace(
/\bnew\s+SparkMax\s*\(\s*(\d+)\s*,/g,
"new SparkMax(CANPort.CAN_S0, $1,",
);
if (hadSparkMaxCtor &&!/\bCANPort\b.*import|import[^;]*CANPort/.test(out)) {
// 在最後一個 import 後補 CANPort import（示意套件位置）。
const imports = [...out.matchAll(/^[ \t]*import\s+[\w.]+\s*;[ \t]*$/gm)];
if (imports.length > 0) {
const last = imports[imports.length - 1];
const at = (last.index || 0) + last[0].length;
out = out.slice(0, at) + "\nimport org.wpilib.hardware.CANPort;" + out.slice(at);
}
}
return out;
}

/** 課文文字 2027 化：API 名稱與控制器名稱對照（不改物理與規則敘述）。 */
export function transformTextTo2027(text: string): string {
if (!text) return text;
return text
.replace(/SmartDashboard/g, "Telemetry")
.replace(/SendableChooser/g, "Selectable")
.replace(/ADIS16470_IMU/g, "OnboardIMU（Systemcore 板載 IMU）")
.replace(/edu\.wpi\.first/g, "org.wpilib")
.replace(/\.set\(/g, ".setThrottle(")
.replace(/WPILib 2026/g, "WPILib 2027 alpha")
.replace(/REVLib 2026/g, "REVLib 2027 alpha");
}

interface QuizAddition {
question: string;
options: string[];
answerIndex: number;
explanation: string;
hint: string;
}

/** 每課新增的 2027 alpha 題（2 題/課，答案位置分散，避免全 B）。 */
export const QUIZ_ADDITIONS_2027: Record<string, QuizAddition[]> = {
"java-1": [
{ question: "WPILib 2027 alpha 要求的 Java 版本是？", options: ["Java 8", "Java 17", "Java 25", "Java 11"], answerIndex: 2, explanation: "2027 升級 Java 25（2026 是 Java 17），專案要 import 後才能建置。", hint: "比 2026 的 17 新很多。"},
{ question: "2027 alpha 的程式套件前綴由 edu.wpi.first 改成？", options: ["org.wpilib", "com.wpilib", "edu.wpilib", "frc.wpilib"], answerIndex: 0, explanation: "Java 套件重組為 org.wpilib 且子套件也重新分組，不是單純換前綴。", hint: "官方網域 wpilib.org 反過來寫。"},
],
"java-2": [
{ question: "2027 把所有常數（含列舉值）改成什麼命名風格？", options: ["camelCase", "ALL_CAPS", "k 前綴", "全小寫"], answerIndex: 1, explanation: "Alpha 7 起常數改 ALL_CAPS，舊的 kSomething 寫法編譯不過。", hint: "像 DEFAULT_PERIOD 這樣寫。"},
{ question: "面對 2027 alpha 文件，正確態度是？", options: ["alpha 就是正式版，放心寫死", "標示 alpha、以正式版為準並附來源", "不用看文件", "只看社群傳言"], answerIndex: 1, explanation: "alpha 期間 API 仍會變，課程文案標 alpha 並附官方來源連結。", hint: "課程每課開頭都有標示。"},
],
"java-3": [
{ question: "2027 移除 robotInit()，初始化程式應放在？", options: ["Robot 建構子", "main 方法裡", "periodic 第一行", "不用初始化"], answerIndex: 0, explanation: "Alpha 5 移除 robotInit()，改用 Robot() 建構子做初始化。", hint: "物件建立時就做。"},
{ question: "2027 機器人控制器由 roboRIO 換成？", options: ["Raspberry Pi 4", "Systemcore", "cRIO", "Jetson"], answerIndex: 1, explanation: "Systemcore 取代 roboRIO，是 2027 最大的控制系統更新。", hint: "Limelight 團隊設計的控制器。"},
],
"java-4": [
{ question: "2027 新增、源自 FTC 的程式模式框架叫？", options: ["OpMode", "AutoMode", "TeleMode", "MatchMode"], answerIndex: 0, explanation: "OpMode 框架讓隊伍以 OpMode 單位組織自動/手動程式，Driver Station 可選。", hint: "FTC 隊伍很熟悉的名字。"},
{ question: "Commands v3 的核心執行模型是？", options: ["多執行緒", "Coroutine（協程）", "事件迴圈", "遞迴"], answerIndex: 1, explanation: "Commands v3 以 coroutine 寫序列邏輯，編譯期檢查不安全用法；v2 仍保留。", hint: "可以「等到條件成立再繼續」的寫法。"},
],
"git-1": [
{ question: "2026 專案升級 2027 的正確第一步是？", options: ["直接改 import", "用 VS Code importer 匯入專案", "刪掉重建", "換電腦"], answerIndex: 1, explanation: "GradleRIO 內部變更，官方要求用 importer 匯入，工具會協助更新套件名。", hint: "官方變更日誌第一節就寫了。"},
{ question: "升級前用 Git 最重要的動作是？", options: ["force push", "先 commit 並開分支保留 2026 可用版", "刪掉.git", "改隊號"], answerIndex: 1, explanation: "alpha 期間隨時可能要退回，2026 版要能隨時切回。", hint: "保留退路。"},
],
"wpilib-2": [
{ question: "2027 馬達控制器的 set() 改名為？", options: ["setPower()", "setThrottle()", "drive()", "output()"], answerIndex: 1, explanation: "MotorController.set() 改名 setThrottle()，method reference 也要改::setThrottle。", hint: "油門的英文。"},
{ question: "Systemcore 多 CAN 匯流排下，建立 CAN 裝置要多指定什麼？", options: ["電壓", "CANPort（接在哪條匯流排）", "隊號", "IP 位址"], answerIndex: 1, explanation: "Alpha 7 起 CAN 裝置建構子收 CANPort 列舉，區分 Systemcore 與擴充埠。", hint: "new SparkMax(CANPort.CAN_S0, 1, …) 的第一個參數。"},
],
"wpilib-3": [
{ question: "2027 alpha 搖桿預設行為有什麼改變？", options: ["自動反轉", "內建預設死區", "不能用 Xbox 手把", "軸值變 0–100"], answerIndex: 1, explanation: "Alpha 7 起 gamepad 有預設死區，仍建議自己 applyDeadband 明確控制。", hint: "小抖動自動被忽略。"},
{ question: "Alpha 5 把各廠手把類別合併成 Gamepad，Alpha 7 之後？", options: ["永遠取消個別類別", "個別手把類別（如 XboxController）加回來", "只能用鍵盤", "手把改走 CAN"], answerIndex: 1, explanation: "Alpha 7 加回 XboxController 等個別類別，套件移到 org.wpilib.driverstation。", hint: "課程 starter 仍用 XboxController。"},
],
"sensors-1": [
{ question: "2027 Systemcore 的 Smart IO 是什麼概念？", options: ["可重新配置的 IO 埠", "無線感測器", "雲端 IO", "USB 集線器"], answerIndex: 0, explanation: "Systemcore 支援 Smart IO、Expansion Hub，埠位功能可配置，接線前先查埠位表。", hint: "同一個埠可以改用途。"},
{ question: "編碼器換算公式在 2027 有變嗎？", options: ["公式不變，變的是 API 套件位置", "tick 變成角度", "不用齒輪比", "距離單位改英吋"], answerIndex: 0, explanation: "物理與換算不變；Encoder 類別移到 org.wpilib.hardware（示意）。", hint: "變的是 import，不是數學。"},
],
"sensors-3": [
{ question: "2027 移除了哪類 IMU 支援？", options: ["板載 IMU", "SPI IMU（如 ADIS16470）", "CAN IMU", "所有 IMU"], answerIndex: 1, explanation: "Systemcore 無 SPI，ADIS16470 等 SPI IMU 移除，改用板載 IMU。", hint: "課程改用 OnboardIMU 示意名。"},
{ question: "板載 IMU 使用前最重要的校正觀念是？", options: ["安裝方向（mount orientation）要設定正確", "要先充電", "要接 CAN", "不用校正"], answerIndex: 0, explanation: "板載 IMU 支援安裝方向設定，方向錯了角度就全錯。", hint: "控制器怎麼裝，軸就怎麼定義。"},
],
"sensors-2": [
{ question: "2027 可調參數（PID 增益等）建議用哪套 API 發布到儀表板？", options: ["SmartDashboard", "Tunables", "System.out", "Preferences 直接寫"], answerIndex: 1, explanation: "SmartDashboard/Sendable 被 Telemetry 與 Tunables 取代，可調值走 Tunables。", hint: "名字就是「可調的」。"},
{ question: "PID 控制邏輯本身在 2027 需要重寫嗎？", options: ["要，公式全改", "不用，控制邏輯不變、只換 API 表面", "PID 被移除", "只能用前饋"], answerIndex: 1, explanation: "課程驗收門檻與 2026 相同，差別只在套件與名稱。", hint: "引擎映射回同一模擬。"},
],
"ir-3": [
{ question: "intake 馬達在 2027 starter 的輸出寫法是？", options: ["intakeMotor.set(0.8)", "intakeMotor.setThrottle(0.8)", "intakeMotor.power(0.8)", "intakeMotor.run(0.8)"], answerIndex: 1, explanation: "set() 改名 setThrottle()，吸球邏輯與門檻不變。", hint: "油門英文。"},
{ question: "多 CAN 匯流排對 intake 這類機構的好處是？", options: ["馬達變快", "機構可分流到不同匯流排、降低單條負載與故障影響", "不用接電源", "自動吸球"], answerIndex: 1, explanation: "Systemcore 多條 CAN，底盤與機構可分開規劃接線。", hint: "分流與隔離故障。"},
],
"command-1": [
{ question: "2027 讀 BallsStored 這類儀表板數值，課程示意寫法是？", options: ["SmartDashboard.getNumber", "Telemetry.getNumber（示意）", "DriverStation.getNumber", "CAN 讀取"], answerIndex: 1, explanation: "SmartDashboard 被 Telemetry 取代；方法名為 alpha 示意，以遷移指南為準。", hint: "starter 開頭有 alpha 標示。"},
{ question: "Commands v2 在 2027 alpha 的狀態是？", options: ["已移除", "仍保留，與 v3 並存", "只能模擬用", "改名 OpMode"], answerIndex: 1, explanation: "v3 新增、v2 保留一段時間，課程子系統 periodic 寫法仍可用。", hint: "不用急著全改 v3。"},
],
"command-2": [
{ question: "Commands v3 寫「等球到位再輸送」序列的風格是？", options: ["狀態機欄位手動切換", "coroutine 等待條件成立後往下寫", "多執行緒 sleep", "遞迴呼叫"], answerIndex: 1, explanation: "v3 以 coroutine 表達等待與序列，編譯期檢查不安全用法。", hint: "像直線程式一樣寫等待。"},
{ question: "防卡球狀態機邏輯在 2027 需要改嗎？", options: ["邏輯不變，只換 API 名稱", "要改用 AI", "感測器全移除", "indexer 改氣壓"], answerIndex: 0, explanation: "機構協調邏輯與驗收不變，變的是 setThrottle/Telemetry 等表面。", hint: "同一情境同一門檻。"},
],
"ir-1": [
{ question: "飛輪前饋公式 targetRpm/473 在 2027？", options: ["公式不變（物理假設相同）", "改除以 1000", "前饋被移除", "改用角度"], answerIndex: 0, explanation: "NEO 物理假設不變；參數可由引擎設定調整，課程門檻相同。", hint: "變的是 API 不是物理。"},
{ question: "把 TargetRpm 做成儀表板可調值，2027 應用？", options: ["Tunables", "SmartDashboard", "檔案讀寫", "CAN 廣播"], answerIndex: 0, explanation: "可調參數走 Tunables，唯讀遙測走 Telemetry。", hint: "可調 vs 唯讀分工。"},
],
"command-3": [
{ question: "射球序列在 Commands v3 的典型寫法是？", options: ["coroutine：等到速 → feed → 等回復", "while(true) 卡住主迴圈", "Thread.sleep", "遞迴"], answerIndex: 0, explanation: "v3 等待條件寫在序列裡，不阻塞排程器；課程備援仍以 periodic 狀態機驗收。", hint: "等待不卡迴圈。"},
{ question: "2027 alpha 對 disabled 狀態的指令有什麼新保護？", options: ["全部指令可跑", "阻止不安全指令在 disabled 時執行", "自動射球", "取消排程器"], answerIndex: 1, explanation: "Alpha 8 起 v3 防止不安全指令在 disabled 執行，安全邊界更明確。", hint: "停用時不該動機構。"},
],
"sensors-4": [
{ question: "2027 Limelight 程式庫對應版本是？", options: ["LimelightLib 2", "LimelightLib 0.5", "PhotonLib", "NT3"], answerIndex: 0, explanation: "2027 對應 LimelightLib 2；tx/ty/tv 概念不變，API 以官方文件為準。", hint: "課程引擎設定 vendorVersions 有標。"},
{ question: "NetworkTables v3 在 2027 的狀態是？", options: ["繼續支援", "已移除，改 NT4", "改名 NT5", "只能 USB"], answerIndex: 1, explanation: "Alpha 2 移除 NT3 支援，Limelight 走 NT4 client。", hint: "SmartDashboard 移除也與 NT3 有關。"},
],
"ir-2": [
{ question: "距離換算目標轉速的公式在 2027？", options: ["不變，變的是讀值 API", "改用英制", "公式由 FMS 給", "不用距離"], answerIndex: 0, explanation: "幾何與物理不變；DistanceM 改由 Telemetry 示意讀取。", hint: "數學不跟著改版。"},
{ question: "AprilTag 函式庫在 2027 的打包方式改變是？", options: ["內建不變", "移到 vendordep，AprilTagFields 併入 Fields", "被移除", "改走 CAN"], answerIndex: 1, explanation: "AprilTag/CameraServer 移到 vendordeps，場地資料併入 Fields 類別。", hint: "要自己加 vendordep。"},
],
"wpilib-1": [
{ question: "2027 自動模式選單（原 SendableChooser）改叫？", options: ["Selectable", "Chooser2", "AutoPicker", "Menu"], answerIndex: 0, explanation: "SendableChooser 的新版叫 Selectable，發布走 Tunables。", hint: "可選的英文。"},
{ question: "OpMode 框架對自動模式的影響是？", options: ["自動取消", "可用 OpMode 組織多套自動程式並在 DS 選擇", "只能一套", "自動改手動"], answerIndex: 1, explanation: "OpMode 讓多套自動/手動程式並存，Driver Station 選擇要跑哪個。", hint: "源自 FTC 的模式。"},
],
"git-2": [
{ question: "Commands v3 的按鈕綁定類別（alpha）是？", options: ["CommandGamepad", "XboxTrigger", "ButtonMap", "Joystick2"], answerIndex: 0, explanation: "Alpha 5 新增 CommandGamepad 給 v3；v2 的 CommandXboxController 仍可用。", hint: "v3 專用手把綁定。"},
{ question: "2027 手把面鍵 trigger API 改名方向是？", options: ["改數字編號", "改方向名（faceUp/Down/Left/Right）", "改顏色", "取消面鍵"], answerIndex: 1, explanation: "Alpha 7 把面鍵 trigger 改方向命名，避免不同手把標籤差異。", hint: "用位置不用字母。"},
],
"ir-4": [
{ question: "完整比賽程式搬到 2027，改動主要在哪一層？", options: ["比賽邏輯重寫", "API 表面（套件/名稱/控制器），邏輯不變", "計分規則", "機構設計"], answerIndex: 1, explanation: "課程同一情境驗收，證明邏輯可攜；實機要核對接線與 vendordep。", hint: "import 與 setThrottle 那一層。"},
{ question: "2027 Driver Station 的新支援是？", options: ["只能 Windows", "跨平台支援", "改用手機", "取消 DS"], answerIndex: 1, explanation: "2027 FIRST Driver Station 帶來多平台支援（Alpha 6）。", hint: "不再綁單一作業系統。"},
],
"router-1": [
{ question: "顏色感測器在 Systemcore 上的接法觀念是？", options: ["SPI", "I2C（埠位常數改 ALL_CAPS 示意）", "CAN", "類比"], answerIndex: 1, explanation: "Color Sensor V3 走 I2C；WPILib 常數改 ALL_CAPS，Port.ONBOARD 為示意寫法。", hint: "starter 有示意標示。"},
{ question: "FMS 顏色資料在 2027 的傳遞觀念是？", options: ["Driver Station / MatchState 等新分工類別", "紙條", "CAN 廣播", "取消 FMS 資料"], answerIndex: 0, explanation: "DriverStation 拆成 MatchState/RobotState 等小類別，game data 也有新版。", hint: "Alpha 5 拆分 DriverStation。"},
],
"climber-1": [
{ question: "吊掛雙絞盤分到不同 CAN 匯流排的好處是？", options: ["拉力變大", "單條匯流排故障不至於雙側全失、負載分流", "不用電流限制", "自動平衡"], answerIndex: 1, explanation: "多匯流排可做故障隔離；電流限制與同步邏輯仍要自己寫。", hint: "安全設計不只靠硬體。"},
{ question: "2027 移除的硬體支援中與吊掛安全最相關的觀念是？", options: ["繼電器（relay）移除，機構控制改走馬達控制器/氣壓模組新介面", "馬達移除", "電池移除", "CAN 移除"], answerIndex: 0, explanation: "Systemcore 移除 relay 等舊介面，硬體清單要逐項對照 alpha 變更日誌。", hint: "舊接法不能假設還在。"},
],
"vision-2": [
{ question: "LimelightLib 2 與 NT4 的關係是？", options: ["走 NT4 與機器人交換 tx/ty/tv 等資料", "走 NT3", "走序列埠", "走藍牙"], answerIndex: 0, explanation: "Limelight 是 NT4 client，2027 已移除 NT3。", hint: "tx 還是那個 tx，通道換代。"},
{ question: "ty 估距公式在 2027 需要改嗎？", options: ["幾何不變，讀值改 LimelightLib 2/NT4", "改用弧度就好", "公式取消", "改看 tx"], answerIndex: 0, explanation: "三角幾何不變；API 與校正流程以 Limelight 官方文件為準。", hint: "數學不改版。"},
],
"turret-1": [
{ question: "砲塔馬達在 2027 starter 的建立寫法多了什麼？", options: ["CANPort 匯流排指定", "IP 位址", "隊號", "電壓"], answerIndex: 0, explanation: "多 CAN 匯流排下建構子要指明 CANPort，砲塔可與底盤分流。", hint: "new SparkMax(CANPort.CAN_S0, 9, …)。"},
{ question: "砲塔角度遙測在 2027 應走哪套 API？", options: ["Telemetry（唯讀遙測）", "SmartDashboard", "System.out", "檔案"], answerIndex: 0, explanation: "唯讀狀態走 Telemetry，可調參數走 Tunables。", hint: "唯讀 vs 可調分工。"},
],
};

/** 每課 2027 對照表列（2026 寫法 → 2027 alpha 寫法），依課別挑相關列。 */
const API_ROWS_COMMON: string[][] = [
  ["控制器", "roboRIO", "Systemcore（多 CAN 匯流排、Smart IO、板載 IMU）"],
  ["Java 版本", "Java 17", "Java 25"],
  ["套件", "edu.wpi.first.*", "org.wpilib.*（子套件重組，逐類別對照）"],
  ["儀表板", "SmartDashboard / SendableChooser", "Telemetry / Tunables / Selectable"],
  ["常數命名", "kSomething", "ALL_CAPS"],
];
const API_ROWS_BY_LESSON: Record<string, string[][]> = {
  "wpilib-2": [["馬達輸出", "motor.set(power)", "motor.setThrottle(power)"], ["CAN 裝置建立", "new SparkMax(1, type)", "new SparkMax(CANPort.CAN_S0, 1, type)（埠名示意）"]],
  "wpilib-3": [["手把類別", "edu.wpi.first.wpilibj.XboxController", "org.wpilib.driverstation.XboxController（預設死區）"]],
  "sensors-3": [["陀螺儀", "ADIS16470_IMU（SPI）", "OnboardIMU 板載 IMU（示意名，SPI IMU 已移除）"]],
  "sensors-4": [["視覺函式庫", "NetworkTables tx/ty/tv", "LimelightLib 2（NT4，NT3 已移除）"]],
  "ir-2": [["視覺函式庫", "NetworkTables tx/ty/tv", "LimelightLib 2（NT4）"], ["AprilTag", "WPILib 內建", "vendordep，場地資料併入 Fields"]],
  "vision-2": [["視覺函式庫", "NetworkTables tx/ty/tv", "LimelightLib 2（NT4，NT3 已移除）"]],
  "wpilib-1": [["自動選單", "SendableChooser", "Selectable（Tunables 發布）"], ["程式模式", "TimedRobot 模式方法", "可選 OpMode 框架（DS 選擇）"]],
  "git-2": [["指令框架", "Commands v2", "v2 保留 + 新增 Commands v3（coroutine）"], ["按鈕綁定", "CommandXboxController", "v3 用 CommandGamepad（面鍵改方向名）"]],
  "router-1": [["I2C 埠常數", "I2C.Port.kOnboard", "I2C.Port.ONBOARD（ALL_CAPS 示意）"]],
  "turret-1": [["CAN 裝置建立", "new SparkMax(9, type)", "new SparkMax(CANPort.CAN_S0, 9, type)（埠名示意）"]],
};

function alphaDetail(lessonId: string) {
  return {
    kind: "table",
    title: "2027 alpha API 對照（以正式版為準）",
    body:
      "本課邏輯與驗收門檻與 2026 版相同，差別在 API 表面。官方來源：" +
      WPILIB_2027_SOURCES.map((s) => `${s.label} ${s.url}`).join("；"),
    headers: ["項目", "2026 寫法", "2027 alpha 寫法"],
    rows: [...(API_ROWS_BY_LESSON[lessonId] || []), ...API_ROWS_COMMON],
  };
}

/**
 * 由 2026 課程文件產生 2027 版文件（同 lesson id，進度對應保留）。
 * 程式主線 24 課全面 2027 化（課文/starter/task/題庫）；其他五主線
 * 內容不變（配電/比賽主線加 Systemcore 提示段），部件註冊表補來源。
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function build2027CourseContent(seed2026: any): any {
  const doc = JSON.parse(JSON.stringify(seed2026));
  doc.edition = "2027";
  doc.label = "2027 版（WPILib 2027 alpha・Systemcore・2020 Infinite Recharge 教學情境）";
  doc.wpilibVersion = "2027.0.0-alpha（以正式版為準）";
  doc.alphaNotice = WPILIB_2027_ALPHA_NOTICE;
  doc.sources = WPILIB_2027_SOURCES;

  doc.programming.stages = doc.programming.stages.map((s: any) => ({
    ...s,
    description: transformTextTo2027(s.description) +
      (s.id === "foundation"
        ? " 2027 版工具鏈：Java 25、Systemcore、org.wpilib 套件，專案用 VS Code importer 匯入。"
        : s.id === "integration"
          ? " 2027 版可選 OpMode 框架組織自動/手動程式，Commands v3 以 coroutine 寫序列（v2 仍保留）。"
          : ""),
  }));

  doc.programming.lessons = doc.programming.lessons.map((lesson: any) => {
    const next = { ...lesson };
    next.title = lesson.title;
    next.summary = transformTextTo2027(lesson.summary);
    next.content = [
      WPILIB_2027_ALPHA_NOTICE,
      ...lesson.content.map((p: string) => transformTextTo2027(p)),
    ];
    next.details = [
      alphaDetail(lesson.id),
      ...(lesson.details || []).map((d: any) => ({
        ...d,
        body: d.body ? transformTextTo2027(d.body) : d.body,
        items: d.items ? d.items.map((x: string) => transformTextTo2027(x)) : d.items,
        rows: d.rows
          ? d.rows.map((r: string[]) => r.map((x) => transformTextTo2027(x)))
          : d.rows,
      })),
    ];
    next.quiz = [
      ...lesson.quiz.map((q: any) => ({
        ...q,
        question: transformTextTo2027(q.question),
        options: q.options.map((o: string) => transformTextTo2027(o)),
        explanation: transformTextTo2027(q.explanation || ""),
        hint: q.hint ? transformTextTo2027(q.hint) : q.hint,
      })),
      ...(QUIZ_ADDITIONS_2027[lesson.id] || []),
    ];
    next.taskIntro = transformTextTo2027(lesson.taskIntro || "");
    if (lesson.starter) {
      next.starter =
        "// 【2027 alpha】Systemcore / Java 25 / org.wpilib 套件；API 名稱以正式版為準，\n" +
        "// 標示意者為依 alpha 方向整理的教學寫法（Telemetry 方法名、CANPort 埠名、OnboardIMU）。\n" +
        "// 官方來源：https://docs.wpilib.org/en/latest/docs/yearly-overview/yearly-changelog.html\n" +
        transformJavaTo2027(lesson.starter);
    }
    if (lesson.task) {
      next.task = {
        ...lesson.task,
        goal: transformTextTo2027(lesson.task.goal),
        apiDoc: (lesson.task.apiDoc || []).map((x: string) =>
          transformJavaTo2027(transformTextTo2027(x))),
        hint: transformTextTo2027(lesson.task.hint || ""),
      };
    }
    return next;
  });

  // 其他五主線：內容沿用，配電/比賽補 Systemcore 提示（不假裝已改寫）。
  const trackNotes: Record<string, string> = {
    electrical:
      "【2027 alpha 提示】Systemcore 取代 roboRIO：多 CAN 匯流排、Smart IO、Expansion Hub，" +
      "relay/SPI/類比輸出等舊介面移除，配電與接線規劃要逐項對照 WPILib 2027 alpha 變更日誌，" +
      "以正式版手冊為準。官方來源：https://docs.wpilib.org/en/latest/docs/yearly-overview/yearly-changelog.html",
    competition:
      "【2027 alpha 提示】2027 Driver Station 跨平台、OpMode 可在 DS 選擇，SmartDashboard/" +
      "Shuffleboard 移除，儀表板改 Telemetry/Tunables 生態；比賽流程以 2027 正式手冊為準。",
  };
  for (const [track, note] of Object.entries(trackNotes)) {
    const arr = doc.tracks?.[track];
    if (Array.isArray(arr) && arr[0]) {
      arr[0] = { ...arr[0], content: [note, ...(arr[0].content || [])] };
    }
  }

  doc.subsystems = (doc.subsystems || []).map((s: any) => ({
    ...s,
    designNotes: [
      ...(s.designNotes || []),
      "2027 alpha：Systemcore 多 CAN 匯流排可分流本部件馬達；API 對照見引擎設定 2027 版（classAliases/methodAliases/packages），以正式版為準。",
    ],
    sources: [
      ...(s.sources || []),
      { label: "WPILib 官方文件：New for 2027", url: WPILIB_2027_SOURCES[0].url },
    ],
  }));
  if (doc.exportAssembly) {
    doc.exportAssembly = {
      ...doc.exportAssembly,
      note: doc.exportAssembly.note +
        " 2027 版匯出產生 alpha 結構（Java 25、org.wpilib、Systemcore 標示），以正式版為準。",
    };
  }
  return doc;
}

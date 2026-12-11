// FRC 程式教學課程資料：5 個階段、11 堂課
// 檢查規則以正規表達式字串表示，前端以 new RegExp() 編譯後比對學員程式碼。
// 測驗每題皆含 answerIndex（0 起算）與 explanation。

export const STAGES = [
  { id: "java", title: "階段一：Java 基礎", description: "從零開始：變數、條件、迴圈、類別與物件，寫出第一支 Java 程式。" },
  { id: "wpilib", title: "階段二：WPILib 基礎", description: "認識 WPILib 2026 專案結構、TimedRobot 生命週期、馬達與控制器。" },
  { id: "command", title: "階段三：Command-Based", description: "Subsystem 與 Command 的分工、排程器、按鈕綁定與指令組合。" },
  { id: "sensors", title: "階段四：感測器與 PID", description: "編碼器、陀螺儀、Limelight 視覺感測，搭配 PID 讓機器人穩定又精準。" },
  { id: "infinite-recharge", title: "階段五：2020 Infinite Recharge 實作", description: "以 2020 Infinite Recharge 為主題，整合射手、飛輪、自動模式與瞄準。" }
];

export const LESSONS = [
  {
    id: "java-1", stageId: "java", number: 1,
    title: "Java 入門：變數與型別",
    summary: "認識 int、double、boolean、String，學會宣告變數並印出結果。",
    content: [
      "Java 是強型別語言：每個變數宣告時就要指定型別，之後不能隨意更換。",
      "常用型別：int（整數）、double（小數）、boolean（真假值）、String（文字）。",
      "使用 System.out.println() 把結果印到主控台，方便除錯。",
      "變數命名用小寫駝峰式，例如 robotSpeed、ballCount，見名知意。"
    ],
    starterCode: `public class Lesson1 {
    public static void main(String[] args) {
        // 練習：宣告一個 int 型別的變數 ballCount，初始值設為 3
        // 練習：宣告一個 double 型別的變數 shooterSpeed，初始值設為 0.8
        // 練習：用 System.out.println 印出這兩個變數
    }
}`,
    checks: [
      { id: "c1", label: "宣告 int 型別變數 ballCount", pattern: "int\\s+ballCount\\s*=", hint: "寫一行 int ballCount = 3; 宣告整數變數。" },
      { id: "c2", label: "宣告 double 型別變數 shooterSpeed", pattern: "double\\s+shooterSpeed\\s*=", hint: "寫一行 double shooterSpeed = 0.8; 宣告小數變數。" },
      { id: "c3", label: "使用 System.out.println 印出結果", pattern: "System\\.out\\.println\\s*\\(", hint: "在結尾加上 System.out.println(ballCount); 之類的輸出。" }
    ],
    quiz: [
      { question: "下列哪一個是 Java 的整數型別？", options: ["int", "float", "String", "char[]"], answerIndex: 0, explanation: "int 是整數型別；double、float 是小數，String 是文字。" },
      { question: "System.out.println 的作用是什麼？", options: ["把程式編譯成機器碼", "把文字印到主控台", "建立一個新檔案", "連接馬達"], answerIndex: 1, explanation: "println 會把內容輸出到主控台，是最常用的除錯手段。" }
    ],
    simulation: null
  },
  {
    id: "java-2", stageId: "java", number: 2,
    title: "條件與迴圈",
    summary: "用 if / else 做判斷，用 for / while 重複執行，寫出會思考的程式。",
    content: [
      "if 判斷式的條件一定是 boolean，例如 ballCount > 0。",
      "else if 可以接多個條件，else 處理其餘情況。",
      "for 迴圈適合已知次數的重複，例如重複取球 5 次。",
      "while 迴圈適合條件成立就持續，例如感測器未觸發前一直前進。"
    ],
    starterCode: `public class Lesson2 {
    public static void main(String[] args) {
        int ballCount = 5;
        // 練習：用 if 判斷 ballCount 是否大於 0，大於 0 就印出 "有球可以射"
        // 練習：用 for 迴圈印出 1 到 5 的數字
    }
}`,
    checks: [
      { id: "c1", label: "使用 if 判斷 ballCount", pattern: "if\\s*\\(\\s*ballCount\\s*>", hint: "寫 if (ballCount > 0) { ... } 做判斷。" },
      { id: "c2", label: "使用 for 迴圈", pattern: "for\\s*\\(", hint: "寫一個 for (int i = 1; i <= 5; i++) 迴圈。" },
      { id: "c3", label: "迴圈內使用 println", pattern: "System\\.out\\.println\\s*\\(", hint: "在迴圈裡用 println 印出目前的數字。" }
    ],
    quiz: [
      { question: "if 後面括號裡的條件必須是什麼型別？", options: ["int", "boolean", "String", "double"], answerIndex: 1, explanation: "條件運算的結果必須是 boolean，才能決定走哪一條分支。" },
      { question: "已知要重複 5 次，最適合用哪一種迴圈？", options: ["while", "for", "do-while 搭配亂數", "遞迴"], answerIndex: 1, explanation: "次數已知時 for 迴圈最清楚；while 適合條件型重複。" }
    ],
    simulation: null
  },
  {
    id: "java-3", stageId: "java", number: 3,
    title: "類別與物件",
    summary: "把機器人的功能包成類別：屬性是狀態，方法是行為。",
    content: [
      "類別（class）是藍圖，物件（object）是照藍圖做出來的實體。",
      "屬性（field）記錄狀態，例如飛輪目前轉速；方法（method）定義行為，例如射球。",
      "建構子（constructor）在 new 物件時初始化屬性。",
      "private 屬性搭配 public 方法，是封裝的基本做法。"
    ],
    starterCode: `public class Shooter {
    private double rpm = 0;

    // 練習：寫一個 public 方法 setRpm，接收一個 double 參數並存到 rpm
    // 練習：寫一個 public 方法 getRpm，回傳目前的 rpm
    // 練習：寫一個 public 方法 shoot，條件是 rpm 大於 3000 時印出 "發射！"
}`,
    checks: [
      { id: "c1", label: "定義 setRpm 方法", pattern: "(public|void)\\s+\\w*\\s*setRpm\\s*\\(\\s*double", hint: "寫 public void setRpm(double targetRpm) { this.rpm = targetRpm; }。" },
      { id: "c2", label: "定義 getRpm 方法", pattern: "double\\s+getRpm\\s*\\(\\s*\\)", hint: "寫 public double getRpm() { return rpm; }。" },
      { id: "c3", label: "shoot 方法內有條件判斷", pattern: "if\\s*\\(\\s*rpm\\s*>", hint: "在 shoot 裡寫 if (rpm > 3000) 判斷轉速是否足夠。" }
    ],
    quiz: [
      { question: "類別與物件的關係，最貼切的比喻是？", options: ["藍圖與實體房屋", "食譜與調味料", "地圖與指南針", "電池與電線"], answerIndex: 0, explanation: "類別是藍圖，物件是依藍圖建立出來的實體，可以有很多個。" },
      { question: "把屬性設為 private、再用 public 方法存取，稱為什麼？", options: ["繼承", "多型", "封裝", "抽象"], answerIndex: 2, explanation: "封裝是把內部狀態藏起來，只透過公開方法操作，避免被任意改動。" }
    ],
    simulation: null
  },
  {
    id: "wpilib-1", stageId: "wpilib", number: 4,
    title: "WPILib 專案結構與 TimedRobot",
    summary: "認識 Robot.java 的生命週期：robotInit、teleopPeriodic、autonomousPeriodic。",
    content: [
      "WPILib 2026 的機器人程式以 TimedRobot 為基底，每 20 毫秒跑一次週期方法。",
      "robotInit() 在程式啟動時執行一次，適合建立子系統與硬體物件。",
      "teleopPeriodic() 在手動操作期間反覆執行，讀取搖桿並驅動馬達。",
      "autonomousPeriodic() 在自動模式期間反覆執行，照寫好的步驟自己跑。"
    ],
    starterCode: `import edu.wpi.first.wpilibj.TimedRobot;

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
    checks: [
      { id: "c1", label: "繼承 TimedRobot", pattern: "extends\\s+TimedRobot", hint: "Robot 類別要寫 extends TimedRobot。" },
      { id: "c2", label: "覆寫 robotInit", pattern: "void\\s+robotInit\\s*\\(\\s*\\)", hint: "加入 @Override public void robotInit() { ... }。" },
      { id: "c3", label: "覆寫 teleopPeriodic", pattern: "void\\s+teleopPeriodic\\s*\\(\\s*\\)", hint: "加入 @Override public void teleopPeriodic() { ... }。" },
      { id: "c4", label: "覆寫 autonomousPeriodic", pattern: "void\\s+autonomousPeriodic\\s*\\(\\s*\\)", hint: "加入 @Override public void autonomousPeriodic() { ... }。" }
    ],
    quiz: [
      { question: "TimedRobot 的週期方法大約多久執行一次？", options: ["每 1 毫秒", "每 20 毫秒", "每 1 秒", "每 5 秒"], answerIndex: 1, explanation: "TimedRobot 預設週期為 20 毫秒，也就是每秒 50 次。" },
      { question: "應該把子系統初始化寫在哪個方法？", options: ["teleopPeriodic", "autonomousPeriodic", "robotInit", "disabledInit"], answerIndex: 2, explanation: "robotInit 只在啟動時執行一次，最適合做初始化。" }
    ],
    simulation: null
  },
  {
    id: "wpilib-2", stageId: "wpilib", number: 5,
    title: "馬達與控制器",
    summary: "用 PWMVictorSPX / CANSparkMax 驅動馬達，用搖桿控制底盤速度。",
    content: [
      "馬達控制器是程式與馬達之間的橋樑，set() 接收 -1.0 到 1.0 的速度值。",
      "DifferentialDrive 把左右兩邊馬達包成差速驅動，arcadeDrive 是最常用的操作方式。",
      "搖桿的 Y 軸控制前進後退，X 軸控制左右轉向。",
      "永遠要把輸出限制在 -1.0 到 1.0 之間，超出範圍的值會被硬體忽略或造成異常。"
    ],
    starterCode: `import edu.wpi.first.wpilibj.Joystick;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;

public class Drivetrain {
    private Joystick joystick = new Joystick(0);
    private DifferentialDrive drive;

    public void driveWithJoystick() {
        double forward = -joystick.getY();
        double turn = joystick.getX();
        // 練習：用 drive.arcadeDrive(forward, turn) 驅動底盤
    }
}`,
    checks: [
      { id: "c1", label: "讀取搖桿 Y 軸", pattern: "getY\\s*\\(\\s*\\)", hint: "用 joystick.getY() 取得前進方向的輸入。" },
      { id: "c2", label: "讀取搖桿 X 軸", pattern: "getX\\s*\\(\\s*\\)", hint: "用 joystick.getX() 取得轉向的輸入。" },
      { id: "c3", label: "呼叫 arcadeDrive", pattern: "arcadeDrive\\s*\\(", hint: "呼叫 drive.arcadeDrive(forward, turn) 驅動底盤。" }
    ],
    quiz: [
      { question: "馬達控制器的 set() 接收的數值範圍是？", options: ["0 到 100", "-1.0 到 1.0", "0 到 12", "-100 到 100"], answerIndex: 1, explanation: "set() 接收 -1.0 到 1.0，代表全速倒退到全速前進。" },
      { question: "arcadeDrive 的兩個參數分別代表什麼？", options: ["左輪與右輪速度", "前進速度與轉向", "目標位置與速度", "電壓與電流"], answerIndex: 1, explanation: "arcadeDrive(forward, turn) 用一個搖桿同時控制前進與轉向。" }
    ],
    simulation: "chassis"
  },
  {
    id: "command-1", stageId: "command", number: 6,
    title: "Subsystem 與 Command",
    summary: "把硬體包成 Subsystem，把動作寫成 Command，讓程式結構清晰可測。",
    content: [
      "Subsystem 代表一組硬體，例如 Drivetrain、Shooter，只負責提供操作硬體的方法。",
      "Command 代表一個動作，例如 DriveCommand、ShootCommand，定義開始、執行、結束的行為。",
      "Command 需要宣告 addRequirements()，讓排程器知道它獨佔哪個 Subsystem。",
      "isFinished() 回傳 true 時，排程器會呼叫 end() 並釋放 Subsystem。"
    ],
    starterCode: `import edu.wpi.first.wpilibj2.command.Command;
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
    checks: [
      { id: "c1", label: "繼承 Command", pattern: "extends\\s+Command", hint: "ShootCommand 要寫 extends Command。" },
      { id: "c2", label: "宣告 addRequirements", pattern: "addRequirements\\s*\\(", hint: "在建構子裡呼叫 addRequirements(shooter)。" },
      { id: "c3", label: "覆寫 execute", pattern: "void\\s+execute\\s*\\(\\s*\\)", hint: "加入 @Override public void execute() { ... }。" },
      { id: "c4", label: "覆寫 isFinished", pattern: "boolean\\s+isFinished\\s*\\(\\s*\\)", hint: "加入 @Override public boolean isFinished() { ... }。" }
    ],
    quiz: [
      { question: "addRequirements() 的作用是什麼？", options: ["加快馬達速度", "宣告這個 Command 獨佔某個 Subsystem", "建立新的搖桿", "設定 PID 參數"], answerIndex: 1, explanation: "排程器靠 addRequirements 避免兩個 Command 同時操作同一個 Subsystem。" },
      { question: "isFinished() 回傳 true 時會發生什麼？", options: ["機器人關機", "排程器呼叫 end() 並結束這個 Command", "重新啟動程式", "馬達全速運轉"], answerIndex: 1, explanation: "完成條件成立後，排程器會執行 end() 收尾並釋放 Subsystem。" }
    ],
    simulation: null
  },
  {
    id: "command-2", stageId: "command", number: 7,
    title: "Command 組合與排程",
    summary: "用 SequentialCommandGroup 與 ParallelCommandGroup 把小動作組合成完整流程。",
    content: [
      "SequentialCommandGroup 讓指令一個接一個執行，適合自動模式的步驟流程。",
      "ParallelCommandGroup 讓指令同時執行，適合邊開邊射球的複合動作。",
      "Trigger 搭配按鈕，可以在按下時執行 Command，放開時停止。",
      "預設指令（default command）會在沒有其他指令使用 Subsystem 時自動執行。"
    ],
    starterCode: `import edu.wpi.first.wpilibj2.command.SequentialCommandGroup;
import edu.wpi.first.wpilibj2.command.ParallelCommandGroup;

public class AutoRoutine extends SequentialCommandGroup {
    public AutoRoutine(Drivetrain drive, Shooter shooter) {
        // 練習：用 addCommands 依序加入 DriveCommand 與 ShootCommand
        // 練習：用 new ParallelCommandGroup 包住同時執行的指令
    }
}`,
    checks: [
      { id: "c1", label: "繼承 SequentialCommandGroup", pattern: "extends\\s+SequentialCommandGroup", hint: "AutoRoutine 要寫 extends SequentialCommandGroup。" },
      { id: "c2", label: "使用 addCommands", pattern: "addCommands\\s*\\(", hint: "在建構子裡呼叫 addCommands(...) 加入指令。" },
      { id: "c3", label: "使用 ParallelCommandGroup", pattern: "ParallelCommandGroup", hint: "用 new ParallelCommandGroup(...) 包住要同時執行的指令。" }
    ],
    quiz: [
      { question: "想讓機器人「先前進、再射球」，該用哪一種群組？", options: ["ParallelCommandGroup", "SequentialCommandGroup", "InstantCommand", "WaitCommand"], answerIndex: 1, explanation: "SequentialCommandGroup 會依序執行指令，適合有先後順序的流程。" },
      { question: "想讓機器人「邊開邊射球」，該用哪一種群組？", options: ["SequentialCommandGroup", "ParallelCommandGroup", "RunCommand", "ConditionalCommand"], answerIndex: 1, explanation: "ParallelCommandGroup 會同時執行裡面的指令，適合複合動作。" }
    ],
    simulation: null
  },
  {
    id: "sensors-1", stageId: "sensors", number: 8,
    title: "編碼器與感測器",
    summary: "用編碼器量距離、用陀螺儀量角度，讓機器人知道自己在哪裡。",
    content: [
      "編碼器（Encoder）量測馬達轉了多少圈，換算後可得行走距離。",
      "陀螺儀（Gyro）量測機器人的朝向角度，是轉向控制的關鍵。",
      "Limelight 是視覺感測器，可以回報目標的水平偏移角 tx 與是否看到目標 tv。",
      "感測器數值都有雜訊，讀取前要先確認感測器已正確初始化與歸零。"
    ],
    starterCode: `import edu.wpi.first.wpilibj.Encoder;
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
    checks: [
      { id: "c1", label: "讀取編碼器距離", pattern: "getDistance\\s*\\(\\s*\\)", hint: "用 encoder.getDistance() 取得距離。" },
      { id: "c2", label: "讀取陀螺儀角度", pattern: "getAngle\\s*\\(\\s*\\)", hint: "用 gyro.getAngle() 取得朝向角度。" },
      { id: "c3", label: "方法有 return 數值", pattern: "return\\s+\\w", hint: "記得用 return 把量到的數值回傳給呼叫端。" }
    ],
    quiz: [
      { question: "編碼器主要用來量測什麼？", options: ["機器人重量", "馬達轉動量與行走距離", "電池電壓", "場地溫度"], answerIndex: 1, explanation: "編碼器計算馬達轉了多少圈，再換算成行走距離。" },
      { question: "Limelight 的 tx 代表什麼？", options: ["目標的水平偏移角", "機器人速度", "電池電量", "馬達溫度"], answerIndex: 0, explanation: "tx 是目標相對鏡頭中心的水平偏移角，是瞄準控制的輸入。" }
    ],
    simulation: "limelight"
  },
  {
    id: "sensors-2", stageId: "sensors", number: 9,
    title: "PID 控制",
    summary: "用 P、I、D 三個增益把誤差越調越小，讓飛輪轉速穩定在目標值。",
    content: [
      "誤差（error）是目標值減去目前值，PID 的任務就是把誤差趨近於零。",
      "P 項與誤差成正比，誤差越大出力越大；Kp 太大會震盪，太小會收斂太慢。",
      "I 項累積過去的誤差，可以消除穩態誤差；Ki 太大會造成積分飽和。",
      "D 項看誤差變化率，可以抑制超調；Kd 太大會放大感測器雜訊。",
      "輸出一定要限制範圍，例如飛輪電壓限制在 0 到 12 伏特，避免數值失控。"
    ],
    starterCode: `import edu.wpi.first.math.controller.PIDController;

public class FlywheelPID {
    private PIDController pid = new PIDController(0.0005, 0.0, 0.0);
    private double currentRpm = 0;

    public double update(double targetRpm, double measuredRpm) {
        // 練習：用 pid.calculate(measuredRpm, targetRpm) 算出輸出
        // 練習：把輸出限制在 0 到 12 之間再回傳
        return 0;
    }
}`,
    checks: [
      { id: "c1", label: "建立 PIDController", pattern: "new\\s+PIDController\\s*\\(", hint: "用 new PIDController(kP, kI, kD) 建立控制器。" },
      { id: "c2", label: "呼叫 pid.calculate", pattern: "pid\\.calculate\\s*\\(", hint: "呼叫 pid.calculate(measuredRpm, targetRpm) 計算輸出。" },
      { id: "c3", label: "輸出有做範圍限制", pattern: "(Math\\.max|Math\\.min|MathUtil\\.clamp)", hint: "用 MathUtil.clamp(output, 0, 12) 或 Math.max / Math.min 限制輸出範圍。" }
    ],
    quiz: [
      { question: "PID 的 P 項與什麼成正比？", options: ["誤差累積", "目前誤差", "誤差變化率", "時間"], answerIndex: 1, explanation: "P 項輸出 = Kp × 目前誤差，誤差越大出力越大。" },
      { question: "Kp 調得太大，最常見的現象是？", options: ["永遠到不了目標", "系統震盪、來回超過目標", "馬達完全不動", "感測器故障"], answerIndex: 1, explanation: "Kp 太大會讓輸出過衝，系統在目標附近來回震盪。" },
      { question: "I 項的主要作用是什麼？", options: ["消除穩態誤差", "加快開機速度", "降低電池消耗", "過濾雜訊"], answerIndex: 0, explanation: "I 項累積誤差，可以補足 P 項留下的穩態誤差。" }
    ],
    simulation: "flywheel"
  },
  {
    id: "ir-1", stageId: "infinite-recharge", number: 10,
    title: "2020 射手與飛輪系統",
    summary: "以 Infinite Recharge 為例，整合進球、飛輪加速與射球，挑戰內側目標。",
    content: [
      "Infinite Recharge 的目標是把動力電池（Power Cell）射進高處的目標，內側目標分數最高。",
      "飛輪需要先加速到目標轉速（例如 3500 RPM）再射球，轉速不足會掉球。",
      "射球前要等轉速穩定：連續幾次量測都落在目標正負 50 RPM 內才算就緒。",
      "射手子系統要與進球機構協調：飛輪就緒後才啟動輸送帶把球送進飛輪。"
    ],
    starterCode: `public class InfiniteRechargeShooter {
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
    checks: [
      { id: "c1", label: "目標轉速設為 3500", pattern: "3500", hint: "把 targetRpm 設為 3500。" },
      { id: "c2", label: "判斷轉速在容許範圍內", pattern: "(Math\\.abs\\s*\\(|currentRpm\\s*>=\\s*targetRpm\\s*-\\s*50|targetRpm\\s*-\\s*50\\s*<=?\\s*currentRpm)", hint: "用 Math.abs(currentRpm - targetRpm) <= 50，或用區間比較 currentRpm >= targetRpm - 50 && currentRpm <= targetRpm + 50 判斷是否就緒。" },
      { id: "c3", label: "射球前檢查是否就緒", pattern: "isReadyToShoot\\s*\\(\\s*\\)", hint: "在 shoot() 裡先呼叫 isReadyToShoot() 確認轉速足夠。" }
    ],
    quiz: [
      { question: "Infinite Recharge 的射擊目標中，哪一個分數最高？", options: ["外側目標", "內側目標", "低處目標", "任意目標分數相同"], answerIndex: 1, explanation: "內側目標最難命中，分數最高，一球可得 3 分。" },
      { question: "為什麼射球前要等飛輪轉速穩定？", options: ["為了省電", "轉速不足會讓球掉落、命中率下降", "為了讓裁判看清楚", "規則要求"], answerIndex: 1, explanation: "飛輪轉速不足時球速不夠，命中率會大幅下降，甚至掉球。" }
    ],
    simulation: "shooter"
  },
  {
    id: "ir-2", stageId: "infinite-recharge", number: 11,
    title: "自動模式與 Limelight 瞄準",
    summary: "寫出完整自動模式：前進取球、Limelight 瞄準、射球得分，一氣呵成。",
    content: [
      "自動模式的 15 秒是得分黃金時間，流程要事先排好：取球、移動、瞄準、射球。",
      "Limelight 瞄準用 tx（水平偏移角）當誤差，驅動底盤轉向直到 tx 接近 0。",
      "瞄準時轉速要小、要平滑，Kp 太大會左右搖擺，錯失射擊時機。",
      "完整流程用 SequentialCommandGroup 串起來，每一步都要有明確的完成條件。"
    ],
    starterCode: `import edu.wpi.first.wpilibj2.command.SequentialCommandGroup;

public class FullAutoRoutine extends SequentialCommandGroup {
    public FullAutoRoutine(Drivetrain drive, Shooter shooter) {
        // 練習：第一步加入 DriveCommand，前進取球
        // 練習：第二步加入 AimCommand，用 Limelight 瞄準目標
        // 練習：第三步加入 ShootCommand，射球得分
    }
}`,
    checks: [
      { id: "c1", label: "繼承 SequentialCommandGroup", pattern: "extends\\s+SequentialCommandGroup", hint: "FullAutoRoutine 要寫 extends SequentialCommandGroup。" },
      { id: "c2", label: "使用 addCommands", pattern: "addCommands\\s*\\(", hint: "在建構子裡呼叫 addCommands(...) 串起三個步驟。" },
      { id: "c3", label: "包含瞄準步驟", pattern: "Aim", hint: "加入一個名稱含有 Aim 的瞄準指令，例如 AimCommand。" },
      { id: "c4", label: "包含射球步驟", pattern: "Shoot", hint: "加入一個名稱含有 Shoot 的射球指令，例如 ShootCommand。" }
    ],
    quiz: [
      { question: "自動模式一開始最優先的任務通常是？", options: ["原地不動等時間到", "取球並移動到射擊位置", "一直轉圈", "關閉所有感測器"], answerIndex: 1, explanation: "自動模式時間有限，先取球、移動到好位置，才能爭取射擊機會。" },
      { question: "用 Limelight 瞄準時，tx 接近多少代表已經對準？", options: ["90 度", "0 度", "180 度", "-45 度"], answerIndex: 1, explanation: "tx 是目標的水平偏移角，接近 0 代表目標就在正前方。" }
    ],
    simulation: "autonomous"
  }
];

export function getLesson(id) {
  return LESSONS.find((lesson) => lesson.id === id) || null;
}

export function getLessonsByStage(stageId) {
  return LESSONS.filter((lesson) => lesson.stageId === stageId);
}

export function countSimulations() {
  return LESSONS.filter((lesson) => lesson.simulation).length;
}

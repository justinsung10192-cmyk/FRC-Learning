package harness;

import edu.wpi.first.wpilibj2.command.CommandScheduler;
import edu.wpi.first.wpilibj2.command.SubsystemBase;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.regex.*;
import javax.tools.*;

/**
 * Harness CLI：java -jar harness.jar run --lesson <lessonId> --code <file.java>
 * stdout 單行 JSON（見 server/SPEC.md）。學員程式以 javax.tools 真編譯，
 * 在獨立 thread 執行並有牆鐘逾時與輸出上限保護；例外捕捉回報不掛 harness。
 * 注意：本 CLI 本身不是沙箱，伺服器端須以容器隔離執行（見 SPEC 伺服器 API）。
 */
public final class Main {
  private static final int MAX_CODE_CHARS = 200_000;
  private static final long RUN_TIMEOUT_MS = 15_000;
  private static final int MAX_FRAMES = 2500;

  public static void main(String[] args) {
    System.setOut(new PrintStream(System.out, true, StandardCharsets.UTF_8));
    System.setErr(new PrintStream(System.err, true, StandardCharsets.UTF_8));
    String lessonId = null, codePath = null;
    for (int i = 0; i < args.length; i++) {
      if (args[i].equals("--lesson") && i + 1 < args.length) lessonId = args[++i];
      else if (args[i].equals("--code") && i + 1 < args.length) codePath = args[++i];
    }
    if (args.length == 0 || !args[0].equals("run") || lessonId == null || codePath == null) {
      System.out.println(jsonError("用法：java -jar harness.jar run --lesson <lessonId> --code <file.java>", null));
      return;
    }
    Scenarios.Lesson lesson = Scenarios.create(lessonId);
    if (lesson == null) {
      System.out.println(jsonError("未知 lessonId：" + lessonId + "（可用：" + String.join(", ", Scenarios.LESSON_IDS) + "）", null));
      return;
    }
    String code;
    try {
      code = Files.readString(Path.of(codePath), StandardCharsets.UTF_8);
    } catch (IOException e) {
      System.out.println(jsonError("讀不到學員程式檔：" + e.getMessage(), null));
      return;
    }
    if (code.length() > MAX_CODE_CHARS) {
      System.out.println(jsonError("程式碼超過長度上限 " + MAX_CODE_CHARS + " 字元", null));
      return;
    }
    if (Pattern.compile("(?m)^\\s*import\\s+harness\\.|\\bharness\\.SimWorld\\b|\\bharness\\.Scenarios\\b").matcher(code).find()) {
      System.out.println(jsonError("學員程式不可使用 harness 內部類別，請只用 WPILib/REV stub API", null));
      return;
    }

    // ---- 編譯學員程式 ----
    Matcher pkgM = Pattern.compile("(?m)^\\s*package\\s+([\\w.]+)\\s*;").matcher(code);
    String pkg = pkgM.find() ? pkgM.group(1) : "";
    Matcher clsM = Pattern.compile("public\\s+(?:final\\s+)?class\\s+(\\w+)").matcher(code);
    if (!clsM.find()) {
      System.out.println(jsonError("找不到 public class，請照 starter 的類別名稱撰寫", "找不到 public class 宣告"));
      return;
    }
    String className = clsM.group(1);
    Path tmp;
    Class<?> studentClass;
    try {
      tmp = Files.createTempDirectory("frc-harness-");
      Path srcDir = tmp.resolve("src").resolve(pkg.replace('.', '/'));
      Files.createDirectories(srcDir);
      Path srcFile = srcDir.resolve(className + ".java");
      Files.writeString(srcFile, code, StandardCharsets.UTF_8);
      Path outDir = tmp.resolve("classes");
      Files.createDirectories(outDir);
      JavaCompiler compiler = ToolProvider.getSystemJavaCompiler();
      if (compiler == null) {
        System.out.println(jsonError("找不到 Java 編譯器（需要 JDK 而非 JRE）", null));
        return;
      }
      DiagnosticCollector<JavaFileObject> diagnostics = new DiagnosticCollector<>();
      try (StandardJavaFileManager fm = compiler.getStandardFileManager(diagnostics, Locale.ROOT, StandardCharsets.UTF_8)) {
        Iterable<? extends JavaFileObject> units = fm.getJavaFileObjects(srcFile.toFile());
        List<String> options = List.of(
            "-proc:none",
            "-cp", System.getProperty("java.class.path"),
            "-d", outDir.toString(),
            "-encoding", "UTF-8");
        Boolean ok = compiler.getTask(null, fm, diagnostics, options, null, units).call();
        if (!Boolean.TRUE.equals(ok)) {
          StringBuilder sb = new StringBuilder();
          for (Diagnostic<? extends JavaFileObject> d : diagnostics.getDiagnostics()) {
            if (d.getKind() == Diagnostic.Kind.ERROR) {
              if (sb.length() > 0) sb.append('\n');
              sb.append("第 ").append(d.getLineNumber()).append(" 行：")
                .append(d.getMessage(Locale.ROOT));
              if (sb.length() > 4000) break;
            }
          }
          System.out.println(jsonError("編譯失敗", sb.toString()));
          return;
        }
      }
      URLClassLoader loader = new URLClassLoader(
          new URL[]{outDir.toUri().toURL()}, Main.class.getClassLoader());
      studentClass = Class.forName(pkg.isEmpty() ? className : pkg + "." + className, true, loader);
    } catch (Exception e) {
      System.out.println(jsonError("編譯學員程式時發生錯誤：" + e, null));
      return;
    }

    // ---- 執行情境（獨立 thread + 牆鐘逾時） ----
    SimWorld.reset();
    CommandScheduler.resetInstance();
    lesson.init();
    List<Scenarios.Frame> trajectory = new ArrayList<>();
    String[] errorHolder = new String[1];
    PrintStream originalOut = System.out;
    PrintStream originalErr = System.err;
    ByteArrayOutputStream capture = new ByteArrayOutputStream();
    Thread worker = new Thread(() -> {
      try {
        Object instance = studentClass.getDeclaredConstructor().newInstance();
        if (!(instance instanceof SubsystemBase)) {
          errorHolder[0] = "學員類別 " + className + " 必須 extends SubsystemBase（照 starter 骨架）";
          return;
        }
        trajectory.add(lesson.frame());
        while (!lesson.isDone() && trajectory.size() < MAX_FRAMES) {
          lesson.sense();
          CommandScheduler.getInstance().run();
          lesson.step();
          SimWorld.timeSec += Scenarios.TICK;
          trajectory.add(lesson.frame());
        }
      } catch (Throwable t) {
        Throwable cause = (t instanceof java.lang.reflect.InvocationTargetException && t.getCause() != null)
            ? t.getCause() : t;
        StringBuilder sb = new StringBuilder();
        sb.append(cause.getClass().getSimpleName());
        if (cause.getMessage() != null) sb.append("：").append(cause.getMessage());
        StackTraceElement[] st = cause.getStackTrace();
        for (int i = 0; i < Math.min(5, st.length); i++) sb.append("\n  at ").append(st[i]);
        errorHolder[0] = sb.toString();
      }
    }, "student-run");
    worker.setDaemon(true);
    System.setOut(new PrintStream(capture, true, StandardCharsets.UTF_8));
    System.setErr(new PrintStream(capture, true, StandardCharsets.UTF_8));
    long startMs = System.currentTimeMillis();
    worker.start();
    try {
      worker.join(RUN_TIMEOUT_MS);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
    System.setOut(originalOut);
    System.setErr(originalErr);
    boolean timedOut = worker.isAlive();
    // 學員 System.out 輸出進 log（上限保護）
    String printed = capture.toString(StandardCharsets.UTF_8);
    if (!printed.isEmpty()) {
      for (String line : printed.split("\n")) {
        if (!line.isBlank()) SimWorld.addLog(line.strip());
      }
    }
    if (timedOut) {
      System.out.println(jsonError("學員程式執行逾時（>" + RUN_TIMEOUT_MS / 1000
          + " 秒牆鐘時間），可能有無窮迴圈；periodic() 每次呼叫應快速返回", null));
      return;
    }
    if (errorHolder[0] != null) {
      StringBuilder sb = new StringBuilder();
      sb.append("{\"ok\":false,\"passed\":false,\"message\":").append(jsonStr("學員程式執行例外"))
        .append(",\"metrics\":{},\"assertions\":[],\"trajectory\":").append(jsonTrajectory(trajectory))
        .append(",\"dashboard\":").append(jsonDashboard())
        .append(",\"log\":").append(jsonLog(errorHolder[0]))
        .append("}");
      System.out.println(sb);
      return;
    }

    Scenarios.Result r = lesson.result();
    StringBuilder sb = new StringBuilder();
    sb.append("{\"ok\":true,\"passed\":").append(r.passed)
      .append(",\"message\":").append(jsonStr(r.message))
      .append(",\"metrics\":{");
    boolean first = true;
    for (Map.Entry<String, Double> e : r.metrics.entrySet()) {
      if (!first) sb.append(',');
      first = false;
      sb.append(jsonStr(e.getKey())).append(':').append(num(e.getValue()));
    }
    sb.append(",\"wallTimeMs\":").append(System.currentTimeMillis() - startMs);
    sb.append("},\"assertions\":[");
    for (int i = 0; i < r.assertions.size(); i++) {
      Scenarios.Assertion a = r.assertions.get(i);
      if (i > 0) sb.append(',');
      sb.append("{\"name\":").append(jsonStr(a.name))
        .append(",\"passed\":").append(a.passed)
        .append(",\"detail\":").append(jsonStr(a.detail)).append('}');
    }
    sb.append("],\"trajectory\":").append(jsonTrajectory(trajectory))
      .append(",\"dashboard\":").append(jsonDashboard())
      .append(",\"log\":").append(jsonLog(null))
      .append('}');
    System.out.println(sb);
  }

  private static String jsonError(String message, String compileError) {
    StringBuilder sb = new StringBuilder();
    sb.append("{\"ok\":false,\"passed\":false,\"message\":").append(jsonStr(message))
      .append(",\"metrics\":{},\"assertions\":[],\"trajectory\":[],\"dashboard\":{}")
      .append(",\"log\":").append(jsonLog(null));
    if (compileError != null) sb.append(",\"compileError\":").append(jsonStr(compileError));
    sb.append('}');
    return sb.toString();
  }

  private static String jsonTrajectory(List<Scenarios.Frame> frames) {
    StringBuilder sb = new StringBuilder("[");
    for (int i = 0; i < frames.size(); i++) {
      Scenarios.Frame fr = frames.get(i);
      if (i > 0) sb.append(',');
      sb.append("{\"t\":").append(num(fr.t))
        .append(",\"x\":").append(num(fr.x))
        .append(",\"y\":").append(num(fr.y))
        .append(",\"headingDeg\":").append(num(fr.headingDeg))
        .append(",\"ballsStored\":").append(num(fr.ballsStored))
        .append(",\"rpm\":").append(num(fr.rpm))
        .append(",\"tx\":").append(num(fr.tx))
        .append(",\"score\":").append(num(fr.score))
        .append(",\"phase\":").append(num(fr.phase));
      for (Map.Entry<String, Double> e : fr.extra.entrySet())
        sb.append(',').append(jsonStr(e.getKey())).append(':').append(num(e.getValue()));
      sb.append('}');
    }
    return sb.append(']').toString();
  }

  private static String jsonDashboard() {
    StringBuilder sb = new StringBuilder("{");
    boolean first = true;
    for (Map.Entry<String, Object> e : SimWorld.dashboard.entrySet()) {
      if (!first) sb.append(',');
      first = false;
      sb.append(jsonStr(e.getKey())).append(':').append(jsonValue(e.getValue()));
    }
    for (Map.Entry<String, Map<String, Object>> table : SimWorld.networkTables.entrySet()) {
      for (Map.Entry<String, Object> e : table.getValue().entrySet()) {
        if (!first) sb.append(',');
        first = false;
        sb.append(jsonStr(table.getKey() + "." + e.getKey())).append(':').append(jsonValue(e.getValue()));
      }
    }
    return sb.append('}').toString();
  }

  private static String jsonLog(String extraError) {
    StringBuilder sb = new StringBuilder("[");
    List<String> lines = new ArrayList<>();
    synchronized (SimWorld.log) { lines.addAll(SimWorld.log); }
    if (extraError != null) lines.add(extraError);
    for (int i = 0; i < lines.size(); i++) {
      if (i > 0) sb.append(',');
      sb.append(jsonStr(lines.get(i)));
    }
    return sb.append(']').toString();
  }

  private static String jsonValue(Object v) {
    if (v instanceof Number) return num(((Number) v).doubleValue());
    if (v instanceof Boolean) return v.toString();
    return jsonStr(String.valueOf(v));
  }

  private static String num(double v) {
    if (!Double.isFinite(v)) return "0";
    double rounded = Math.round(v * 10000.0) / 10000.0;
    if (rounded == Math.rint(rounded) && Math.abs(rounded) < 1e15)
      return Long.toString((long) rounded);
    return Double.toString(rounded);
  }

  private static String jsonStr(String s) {
    StringBuilder sb = new StringBuilder("\"");
    for (char c : s.toCharArray()) {
      switch (c) {
        case '"': sb.append("\\\""); break;
        case '\\': sb.append("\\\\"); break;
        case '\n': sb.append("\\n"); break;
        case '\r': sb.append("\\r"); break;
        case '\t': sb.append("\\t"); break;
        default:
          if (c < 0x20) sb.append(String.format("\\u%04x", (int) c));
          else sb.append(c);
      }
    }
    return sb.append('"').toString();
  }
}

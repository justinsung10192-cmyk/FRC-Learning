// @ts-nocheck — 本檔的裝置 shim runtime 是刻意寫成 plain JS（會被序列化進
// Web Worker 執行，見 createStudentRuntime），動態欄位不適合靜態型別；
// 對外 API 型別見下方 export，行為由 scripts/test-harness-fallback.mjs 覆蓋。
// 瀏覽器備援執行器：伺服器模式（POST /api/sim/run）不可用時，把學員的
// WPILib 風格子系統 Java 轉成 JS，在 Web Worker 隔離執行，裝置 shim
// （SparkMax、Encoder、XboxController、DigitalInput、ADIS16470_IMU、
// DifferentialDrive、SmartDashboard、NetworkTable、PIDController、
// MathUtil、Timer、Command/Trigger）映射到 robot-sim.ts 對應課的
// sensors/outputs，同一情境、同一驗收門檻，輸出與伺服器相同形狀的結果。
//
// 方向慣例照真 WPILib（與 server/harness Scenarios.java 一致，robot-sim
// 內部舊慣例在此層換算）：
// - XboxController.getLeftY() 上推為負、getRightX() 右推為正；
//   A 鈕 = 吸球鈕、B 鈕 = 射球鈕（git-2/ir-4）。
// - DifferentialDrive.arcadeDrive(x, z)：z 正值逆時針（向左）；
//   不自動反轉右側，右馬達須以 SparkMaxConfig.inverted(true)+configure() 反轉
//   （舊 setInverted(true) 仍相容），否則物理右輪反向。
// - ADIS16470_IMU.getAngle() 逆時針為正、正規化 -180..180
//   （sensors-3 起始 170 度、目標 -170 度）。
// - Limelight tx 正值目標在右邊；Dashboard HeadingError 正值目標在左邊
//   （逆時針，與 arcadeDrive z 同號）。
// - 馬達 CAN：1 左底盤、2 右底盤、3 intake、4 indexer（射球兼 feed）、
//   5 flywheel（setVoltage 電壓；set 則以 power*12 換算）。
//
// 誠實限制：備援只支援 starter 形狀的 Java 子集（單一 public 子系統類別
// + 非 public 輔助類別、欄位、建構子、periodic 與輔助方法、裝置方法
// 呼叫、lambda/Trigger 綁定）。陣列、泛型、匿名類別、overload、
// instanceof 等不支援寫法會給中文錯誤並提示伺服器模式可跑完整 Java。
// harness 是教學 stub，不是真 WPILib；學員程式可匯出真 WPILib 專案
// （src/lib/wpilib-export.ts），上實機仍需調整硬體參數。
import type { RobotTask } from "./robot-sim";
import {
  getActiveEngineConfig, type EngineConfig,
} from "./engine-config.ts";

export interface SimAssertion {
  name: string;
  passed: boolean;
  detail: string;
}

export interface SimTrajectoryFrame {
  t: number;
  x: number;
  y: number;
  headingDeg: number;
  ballsStored: number;
  rpm: number;
  tx: number;
  score: number;
  phase: number;
  [key: string]: number;
}

export interface SimRunResult {
  ok: boolean;
  passed: boolean;
  message: string;
  metrics: Record<string, number>;
  assertions: SimAssertion[];
  trajectory: SimTrajectoryFrame[];
  dashboard: Record<string, unknown>;
  log: string[];
  compileError?: string;
  mode?: "server" | "fallback";
  reason?: string;
}

const TICK_SEC = 0.02;
const METERS_PER_TICK = (Math.PI * 0.1524) / (2048 * 8.45);
const SERVER_HINT = "伺服器模式（真編譯）可執行完整 Java；備援模式只支援 starter 形狀的子集。";

function unsupported(message: string, line?: number): Error {
  return new Error((line ? "第 " + line + " 行：" : "") + message + "。" + SERVER_HINT);
}

function lineOf(source: string, index: number): number {
  return source.slice(0, Math.max(0, index)).split("\n").length;
}

// ---------- Java 子集 → JS 轉換器 ----------

const ALLOWED_IMPORT_PREFIXES = [
  "com.revrobotics.",
  "org.wpilib.",
  "edu.wpi.first.math.",
  "edu.wpi.first.networktables.",
  "edu.wpi.first.wpilibj.",
  "edu.wpi.first.wpilibj2.",
];

const BANNED_IDENTIFIERS = new Set([
  "window", "document", "fetch", "eval", "Function", "constructor",
  "prototype", "__proto__", "globalThis", "localStorage", "sessionStorage",
  "XMLHttpRequest", "WebSocket", "Worker", "postMessage", "importScripts",
  "navigator", "alert", "prompt", "require", "process", "setTimeout",
  "setInterval", "Reflect", "Proxy", "Object", "Array", "Promise",
  "Symbol", "BigInt", "JSON", "console", "delete", "yield",
  "async", "await", "debugger", "arguments", "caller", "callee",
  "harness", "SimWorld", "Scenarios",
]);

const PRIMITIVE_TYPES = ["double", "float", "int", "long", "short", "byte", "boolean", "char", "var"];
const DEVICE_TYPES = [
  "SparkMax", "SparkMaxConfig", "SparkBaseConfig", "ResetMode", "PersistMode",
  "DifferentialDrive", "XboxController", "CommandXboxController",
  "DigitalInput", "Encoder", "ADIS16470_IMU", "Timer", "PIDController",
  "NetworkTable", "NetworkTableEntry", "NetworkTableInstance", "Trigger",
  "Command", "SubsystemBase", "MotorType", "String",
  "ColorSensorV3", "I2C", "Color",
  // 2027 alpha：板載 IMU / Gamepad / CANPort / Selectable（其餘 2027 名稱
  // 由引擎設定 classAliases 映射回已知類別，如 Telemetry→SmartDashboard）
  "OnboardIMU", "Gamepad", "CANPort", "Selectable",
];
const ALLOWED_CAPITALIZED = new Set([
  ...DEVICE_TYPES,
  "SmartDashboard", "MathUtil", "Commands", "CommandScheduler", "SparkLowLevel",
  "Math", "System", "Double", "Integer", "Boolean", "Long", "Float",
  "Character", "Number", "RuntimeException", "IllegalArgumentException",
  "IllegalStateException", "Exception", "Throwable", "Override",
  "Deprecated", "SuppressWarnings", "ColorSensorV3", "I2C", "Color",
  "Telemetry", "Tunables", "Selectable", "CommandGamepad", "CANPort",
]);

const ALLOWED_PROPERTIES = new Set([
  // SparkMax / RelativeEncoder
  "set", "setVoltage", "get", "getEncoder", "getVelocity", "getPosition",
  "setPosition", "setPositionConversionFactor", "setVelocityConversionFactor",
  "getPositionConversionFactor", "getVelocityConversionFactor",
  "getDeviceId", "getMotorType", "getAppliedOutput", "getBusVoltage",
  "setInverted", "getInverted", "stopMotor", "disable", "kBrushless",
  // REVLib 2026 SparkMaxConfig 寫法
  "configure", "inverted", "smartCurrentLimit", "idleMode", "IdleMode",
  "kResetSafeParameters", "kNoResetSafeParameters", "kPersistParameters",
  "kNoPersistParameters", "kBrake", "kCoast",
  "kBrushed", "MotorType",
  // 2027 alpha：setThrottle / ALL_CAPS 常數 / CANPort / Selectable
  "setThrottle", "BRUSHLESS", "BRUSHED", "CAN_S0", "CAN_S1", "CAN_S2",
  "publish", "addDefault", "getSelected", "faceUp", "faceDown",
  "faceLeft", "faceRight",
  // DifferentialDrive
  "arcadeDrive", "tankDrive", "curvatureDrive", "setDeadband",
  "setMaxOutput", "feed",
  // XboxController / CommandXboxController
  "getPort", "getLeftX", "getLeftY", "getRightX", "getRightY",
  "getLeftTriggerAxis", "getRightTriggerAxis", "getRawAxis", "getRawButton",
  "getAButton", "getBButton", "getXButton", "getYButton", "getLeftBumper",
  "getRightBumper", "getBackButton", "getStartButton", "getLeftStickButton",
  "getRightStickButton", "getPOV", "setRumble", "getHID",
  "a", "b", "x", "y", "leftBumper", "rightBumper", "back", "start",
  "leftStick", "rightStick",
  // DigitalInput / Encoder / gyro
  "getChannel", "getDistance", "getRate", "getRaw", "setDistancePerPulse",
  "getDistancePerPulse", "setReverseDirection", "getDirection", "reset",
  "close", "getAngle", "getGyroAngleX", "getGyroAngleY", "getGyroAngleZ",
  "calibrate",
  // SmartDashboard / NetworkTables
  "putNumber", "getNumber", "putBoolean", "getBoolean", "putString",
  "getString", "getDefault", "getTable", "getEntry", "getDouble",
  "setDouble", "setNumber", "setBoolean", "setString", "exists", "getPath",
  // MathUtil / PIDController
  "clamp", "applyDeadband", "inputModulus", "angleModulus", "isNear",
  "interpolate", "calculate", "setPID", "setP", "setI", "setD", "getP",
  "getI", "getD", "setSetpoint", "getSetpoint", "setTolerance",
  "setIntegratorRange", "enableContinuousInput", "disableContinuousInput",
  "getPositionError", "getVelocityError", "getAccumulatedError",
  "atSetpoint",
  // Timer
  "getFPGATimestamp", "getMatchTime", "restart", "hasElapsed",
  "advanceIfElapsed", "delay",
  // Command / Trigger / scheduler / subsystem
  "periodic", "simulationPeriodic", "initialize", "execute", "end",
  "isFinished", "addRequirements", "getRequirements", "getName", "withName",
  "schedule", "cancel", "isScheduled", "until", "withTimeout", "andThen",
  "onTrue", "onFalse", "whileTrue", "toggleOnTrue", "and", "or", "negate",
  "getAsBoolean", "run", "runOnce", "startEnd", "waitSeconds", "waitUntil",
  "sequence", "parallel", "print", "none", "getInstance",
  "registerSubsystem", "registerTrigger", "setDefaultCommand",
  "getDefaultCommand", "cancelAll", "enable",
  // System / Math / String / wrapper
  "out", "err", "println", "printf", "format", "valueOf", "parseDouble",
  "parseInt", "parseBoolean", "POSITIVE_INFINITY", "NEGATIVE_INFINITY",
  "MAX_VALUE", "MIN_VALUE", "NaN", "PI", "E", "abs", "pow", "sqrt", "min",
  "max", "sin", "cos", "tan", "asin", "acos", "atan", "atan2", "floor",
  "ceil", "round", "signum", "sign", "exp", "log", "log10", "hypot",
  "random", "toRadians", "toDegrees", "length", "isEmpty", "isBlank",
  "equals", "equalsIgnoreCase", "contains", "startsWith", "endsWith",
  "indexOf", "lastIndexOf", "charAt", "substring", "trim", "strip",
  "toUpperCase", "toLowerCase", "toString", "replace", "split", "concat",
  "join",
  // ColorSensorV3 / Color / I2C
  "getColor", "getProximity", "getIR", "red", "green", "blue",
  "Port", "kOnboard", "kMXP", "hasReset", "ONBOARD", "MXP",
]);

function stripComments(source: string): string {
  let out = "";
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1] || "";
    if (ch === '"' || ch === "'") {
      // 字串/字元字面值原樣保留，註解偵測跳過其內容。
      let j = i + 1;
      while (j < source.length) {
        if (source[j] === "\\") j += 2;
        else if (source[j] === ch) { j += 1; break; }
        else j += 1;
      }
      out += source.slice(i, j);
      i = j;
    } else if (ch === "/" && next === "/") {
      while (i < source.length && source[i] !== "\n") { out += " "; i += 1; }
    } else if (ch === "/" && next === "*") {
      out += "  ";
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) {
        out += source[i] === "\n" ? "\n" : " ";
        i += 1;
      }
      if (i < source.length) { out += "  "; i += 2; }
    } else {
      out += ch;
      i += 1;
    }
  }
  return out;
}

/** 把字串/字元字面值換成 __STRn__ 佔位符，回傳 [處理後程式, 字面值清單]。 */
function extractLiterals(source: string): [string, string[]] {
  const literals: string[] = [];
  let out = "";
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < source.length) {
        if (source[j] === "\\") j += 2;
        else if (source[j] === ch) { j += 1; break; }
        else if (source[j] === "\n") break;
        else j += 1;
      }
      literals.push(source.slice(i, j));
      out += "__STR" + (literals.length - 1) + "__";
      i = j;
    } else {
      out += ch;
      i += 1;
    }
  }
  return [out, literals];
}

function braceMatch(source: string, openIndex: number): number {
  let depth = 0;
  for (let i = openIndex; i < source.length; i++) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depthParen = 0;
  let depthBrace = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "(") depthParen += 1;
    else if (ch === ")") depthParen -= 1;
    else if (ch === "{") depthBrace += 1;
    else if (ch === "}") depthBrace -= 1;
    else if (ch === separator && depthParen === 0 && depthBrace === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

interface MemberInfo {
  name: string;
  kind: "field" | "method" | "constructor";
  isStatic: boolean;
  type: string;
  init?: string;
  params: string[];
  body?: string;
}

interface ClassInfo {
  name: string;
  isPublic: boolean;
  extendsName: string | null;
  members: MemberInfo[];
  memberMap: Map<string, MemberInfo>;
}

const MODIFIERS = new Set([
  "public", "private", "protected", "static", "final", "abstract",
  "volatile", "transient", "synchronized", "native", "strictfp",
]);

function stripAnnotations(text: string): string {
  return text.replace(/@\w+(?:\s*\([^()]*\))?/g, " ");
}

function parseParams(paramsText: string, line: number): string[] {
  const trimmed = paramsText.trim();
  if (!trimmed) return [];
  return splitTopLevel(trimmed, ",").map((raw) => {
    const p = stripAnnotations(raw).trim();
    if (p.includes("<") || p.includes("[")) {
      throw unsupported("參數型別「" + p + "」含泛型或陣列，備援不支援", line);
    }
    const tokens = p.split(/\s+/).filter((t) => t && t !== "final");
    if (tokens.length < 2) throw unsupported("參數寫法看不懂：「" + p + "」", line);
    const name = tokens[tokens.length - 1];
    const type = tokens.slice(0, -1).join(" ");
    if (type.endsWith("...")) return "..." + name;
    return name;
  });
}

function parseMembers(className: string, body: string, bodyOffset: number, full: string): MemberInfo[] {
  const members: MemberInfo[] = [];
  let i = 0;
  while (i < body.length) {
    // 跳過空白、分號、annotation。
    while (i < body.length && /[\s;]/.test(body[i])) i += 1;
    if (body[i] === "@") {
      const m = body.slice(i).match(/^@\w+(?:\s*\([^()]*\))?/);
      if (m) { i += m[0].length; continue; }
    }
    if (i >= body.length) break;
    const memberStart = i;
    const line = lineOf(full, bodyOffset + memberStart);
    if (/^(class|interface|enum|record)\b/.test(body.slice(i))) {
      throw unsupported("備援不支援巢狀類別/介面/enum，請把輔助類別寫在最外層", line);
    }
    // 掃描成員：方法/建構子以 { 開頭進 body；欄位以 ; 結束
    // （欄位初始值可能含 lambda 大括號，靠 = 在 ( 之前判斷）。
    let j = i;
    let paren = 0;
    let brace = 0;
    let headerEnd = -1;
    let memberBody: string | undefined;
    let memberEnd = -1;
    while (j < body.length) {
      const ch = body[j];
      if (ch === "(") paren += 1;
      else if (ch === ")") paren -= 1;
      else if (ch === "{" && paren === 0) {
        const headerSoFar = body.slice(memberStart, j);
        const eq = headerSoFar.indexOf("=");
        const par = headerSoFar.indexOf("(");
        const isFieldInit = eq >= 0 && (par < 0 || eq < par);
        if (!isFieldInit && brace === 0) {
          headerEnd = j;
          const close = braceMatch(body, j);
          if (close < 0) throw unsupported("大括號沒有配對，少了結尾的 }", line);
          memberBody = body.slice(j + 1, close);
          memberEnd = close + 1;
          break;
        }
        brace += 1;
      } else if (ch === "}" && paren === 0) {
        brace -= 1;
        if (brace < 0) throw unsupported("多了一個 }，檢查括號配對", line);
      } else if (ch === ";" && paren === 0 && brace === 0) {
        headerEnd = j;
        memberEnd = j + 1;
        break;
      }
      j += 1;
    }
    if (headerEnd < 0) throw unsupported("類別成員寫法看不懂，檢查分號與大括號", line);
    const header = stripAnnotations(body.slice(memberStart, headerEnd)).trim();
    i = memberEnd;
    if (!header) continue;
    if (header === "static" && memberBody !== undefined) {
      throw unsupported("備援不支援 static 初始化區塊", line);
    }
    const parenIndex = header.indexOf("(");
    const eqIndex = header.indexOf("=");
    if (parenIndex >= 0 && (eqIndex < 0 || parenIndex < eqIndex) && memberBody !== undefined) {
      // 方法或建構子。
      const beforeParen = header.slice(0, parenIndex).trim();
      const tokens = beforeParen.split(/\s+/).filter(Boolean);
      const name = tokens[tokens.length - 1];
      const mods = tokens.filter((t) => MODIFIERS.has(t));
      const nonMods = tokens.filter((t) => !MODIFIERS.has(t));
      // nonMods: [returnType, name] 或 [name]（建構子）
      let kind: MemberInfo["kind"] = "method";
      let type = "void";
      if (nonMods.length === 1 && name === className) {
        kind = "constructor";
        type = className;
      } else if (nonMods.length === 2) {
        type = nonMods[0];
      } else {
        throw unsupported("方法宣告看不懂：「" + header.slice(0, 60) + "」", line);
      }
      if (type.includes("<") || type.includes("[")) {
        throw unsupported("回傳型別含泛型或陣列，備援不支援", line);
      }
      const closeParen = header.lastIndexOf(")");
      const params = parseParams(header.slice(parenIndex + 1, closeParen), line);
      members.push({
        name, kind, type, params, body: memberBody,
        isStatic: mods.includes("static"),
      });
    } else if (memberBody === undefined) {
      // 欄位（或 abstract 方法，備援不支援）。
      if (parenIndex >= 0 && (eqIndex < 0 || parenIndex < eqIndex)) {
        throw unsupported("備援不支援 abstract 方法宣告", line);
      }
      const declarators = splitTopLevel(header, ",");
      let fieldType = "";
      let isStatic = false;
      declarators.forEach((decl, idx) => {
        const d = decl.trim();
        const dEq = d.indexOf("=");
        const left = (dEq >= 0 ? d.slice(0, dEq) : d).trim();
        const init = dEq >= 0 ? d.slice(dEq + 1).trim() : undefined;
        const tokens = left.split(/\s+/).filter(Boolean);
        let name: string;
        if (idx === 0) {
          const mods = tokens.filter((t) => MODIFIERS.has(t));
          isStatic = mods.includes("static");
          const nonMods = tokens.filter((t) => !MODIFIERS.has(t));
          if (nonMods.length !== 2) {
            throw unsupported("欄位宣告看不懂：「" + header.slice(0, 60) + "」", line);
          }
          fieldType = nonMods[0].split(".").pop() || nonMods[0];
          name = nonMods[1];
        } else {
          if (tokens.length !== 1) {
            throw unsupported("欄位宣告看不懂：「" + header.slice(0, 60) + "」", line);
          }
          name = tokens[0];
        }
        if (fieldType.includes("<") || fieldType.includes("[")) {
          throw unsupported("欄位型別含泛型或陣列，備援不支援", line);
        }
        members.push({
          name, kind: "field", type: fieldType, init, params: [], isStatic,
        });
      });
    } else {
      throw unsupported("類別成員寫法看不懂：「" + header.slice(0, 60) + "」", line);
    }
  }
  return members;
}

interface TransformContext {
  cls: ClassInfo;
  allClasses: ClassInfo[];
  params: string[];
  isStatic: boolean;
  line: number;
}

function transformSnippet(code: string, ctx: TransformContext): string {
  let s = code;
  const definedNames = ctx.allClasses.map((c) => c.name);
  const typeAlt = [...PRIMITIVE_TYPES, ...DEVICE_TYPES, ...definedNames]
    .sort((a, b) => b.length - a.length)
    .join("|");
  const locals = new Set<string>(ctx.params.map((p) => p.replace(/^\.\.\./, "")));

  // lambda 參數名先收集（避免欄位改寫誤傷 shadowing）。
  for (const m of s.matchAll(/\(([^()]*)\)\s*->/g)) {
    for (const part of splitTopLevel(m[1], ",")) {
      const tokens = part.trim().split(/\s+/).filter(Boolean);
      if (tokens.length) locals.add(tokens[tokens.length - 1]);
    }
  }
  for (const m of s.matchAll(/(?:^|[=(:,;{]\s*)([A-Za-z_$][\w$]*)\s*->/g)) {
    locals.add(m[1]);
  }
  // 區域變數宣告收集（含多重宣告的後續名稱）。
  const declRe = new RegExp(
    "(^|[;{}(,\\n]\\s*)(?:final\\s+)?(?:" + typeAlt + ")\\s+([A-Za-z_$][\\w$]*)\\s*(?=[=;,:\\))])",
    "g",
  );
  for (const m of s.matchAll(declRe)) {
    locals.add(m[2]);
    const rest = s.slice((m.index || 0) + m[0].length);
    const stmtEnd = rest.indexOf(";");
    if (stmtEnd > 0) {
      for (const part of splitTopLevel(rest.slice(0, stmtEnd), ",").slice(1)) {
        const nm = part.trim().match(/^([A-Za-z_$][\w$]*)\s*(?==|$)/);
        if (nm) locals.add(nm[1]);
      }
    }
  }
  for (const m of s.matchAll(/\bcatch\s*\((?:[^()]*?\s)?([A-Za-z_$][\w$]*)\)/g)) {
    locals.add(m[1]);
  }

  // method reference：controller::getAButton -> ((...__args) => controller.getAButton(...__args))
  s = s.replace(
    /([A-Za-z_$][\w$]*)\s*::\s*([A-Za-z_$][\w$]*)/g,
    "((...__args) => $1.$2(...__args))",
  );
  // lambda 型別參數剝除，-> 換 =>。
  s = s.replace(/\(([^()]*)\)\s*->/g, (_all, inside: string) => {
    const names = splitTopLevel(inside, ",")
      .map((part) => {
        const tokens = part.trim().split(/\s+/).filter((t) => t && t !== "final");
        return tokens.length ? tokens[tokens.length - 1] : "";
      })
      .filter(Boolean);
    return "(" + names.join(", ") + ") =>";
  });
  s = s.replace(/->/g, "=>");
  // catch (Type e) / catch (A | B e) -> catch (e)
  s = s.replace(/\bcatch\s*\([^()]*?\s([A-Za-z_$][\w$]*)\)/g, "catch ($1)");
  // 區域宣告型別剝除 -> let。
  s = s.replace(declRe, "$1let $2");
  // enhanced for：for (let x : xs) -> for (let x of xs)
  s = s.replace(/\bfor\s*\(\s*let\s+([A-Za-z_$][\w$]*)\s*:/g, "for (let $1 of");
  // 修飾詞殘留（synchronized 區塊等不支援，static/final 區域已處理）。
  if (/\bsynchronized\b/.test(s)) {
    throw unsupported("備援不支援 synchronized", ctx.line);
  }
  // 型別轉換 (double)/(int) 等直接剝除（int 截斷語意不保留，見檔頭限制）。
  s = s.replace(
    new RegExp("\\(\\s*(?:" + typeAlt + ")\\s*\\)\\s*(?=[\\w$(\\-!])", "g"),
    "",
  );
  // 數字字面值：底線、f/d/l 後綴剝除。
  s = s.replace(/\b(\d[\d_]*(?:\.\d[\d_]*)?)[fFdDlL]\b/g, (_a, n: string) => n.replace(/_/g, ""));
  s = s.replace(/\b\d[\d_]*\b/g, (n) => n.replace(/_/g, ""));
  // System.out/err、String.format、Math.signum。
  s = s.replace(/\bSystem\s*\.\s*(?:out|err)\s*\.\s*println\b/g, "__logLine");
  s = s.replace(/\bSystem\s*\.\s*(?:out|err)\s*\.\s*printf\b/g, "__logPrintf");
  s = s.replace(/\bSystem\s*\.\s*(?:out|err)\s*\.\s*print\b/g, "__logPrint");
  s = s.replace(/\bString\s*\.\s*format\b/g, "__format");
  s = s.replace(/\bMath\s*\.\s*signum\b/g, "Math.sign");
  // String 常用方法對齊 JS。
  s = s.replace(/\.length\s*\(\s*\)/g, ".length");
  s = s.replace(/([\w$]+(?:\.[\w$]+)*)\.isEmpty\s*\(\s*\)/g, "($1.length === 0)");
  s = s.replace(
    /([\w$]+(?:\.[\w$]+)*)\.equals\s*\(([^()]*)\)/g,
    "($1 === $2)",
  );

  // 裸欄位/方法參照改寫成 this.xxx（static 改 ClassName.xxx）。
  const memberMap = ctx.cls.memberMap;
  s = s.replace(/\b[A-Za-z_$][\w$]*\b/g, (name, offset: number) => {
    let p = offset - 1;
    while (p >= 0 && /\s/.test(s[p])) p -= 1;
    if (p >= 0 && s[p] === ".") return name;
    if (locals.has(name)) return name;
    const member = memberMap.get(name);
    if (!member || member.kind === "constructor") return name;
    if (member.isStatic) return ctx.cls.name + "." + name;
    if (ctx.isStatic) {
      throw unsupported(
        "static 方法裡不能直接用實例欄位/方法「" + name + "」",
        ctx.line,
      );
    }
    return "this." + name;
  });

  // 點號屬性白名單：裝置/API 方法、Math/String 方法、自己定義的成員。
  const definedMembers = new Set<string>();
  for (const c of ctx.allClasses) {
    definedMembers.add(c.name);
    for (const m of c.members) definedMembers.add(m.name);
  }
  for (const m of s.matchAll(/\.([A-Za-z_$][\w$]*)/g)) {
    if (!ALLOWED_PROPERTIES.has(m[1]) && !definedMembers.has(m[1])) {
      throw unsupported(
        "不支援的 API 或屬性「." + m[1] + "」——備援只支援 starter 用到的 WPILib/REV 裝置 API 子集",
        ctx.line,
      );
    }
  }
  // 大寫開頭識別字白名單：裝置/API 類別與自己定義的類別。
  for (const m of s.matchAll(/\b[A-Z][\w$]*\b/g)) {
    const name = m[0];
    let p = (m.index || 0) - 1;
    while (p >= 0 && /\s/.test(s[p])) p -= 1;
    if (p >= 0 && s[p] === ".") continue;
    if (locals.has(name) || memberMap.has(name)) continue;
    if (!ALLOWED_CAPITALIZED.has(name) && !definedNames.includes(name)) {
      throw unsupported(
        "不支援的類別「" + name + "」——備援只支援 starter 用到的 WPILib/REV API 子集",
        ctx.line,
      );
    }
  }
  return s;
}

export interface TranspiledHarnessCode {
  js: string;
  className: string;
}

/**
 * Java 子系統程式 -> JS。支援 starter 形狀：package/import 剝除、
 * class 包裝、欄位、建構子、periodic 與輔助方法、型別剝除、裝置呼叫、
 * lambda/Trigger 綁定。不支援寫法丟中文錯誤（提示伺服器模式）。
 */
export function transpileHarnessJava(
  source: string,
  config: EngineConfig = getActiveEngineConfig(),
): TranspiledHarnessCode {
  if (!source || !source.trim()) {
    throw new Error("程式是空的，請照 starter 骨架寫子系統程式。");
  }
  if (source.length > 30000) {
    throw new Error("程式太長（上限 30000 字），請精簡。");
  }
  if (source.includes('"""')) {
    throw unsupported("備援不支援 Java text block（\"\"\"）");
  }
  const noComments = stripComments(source);
  const [masked, literals] = extractLiterals(noComments);

  // package / import 驗證與剝除（保留行數）。
  let clean = masked.replace(/^[ \t]*package\s+[\w.]+\s*;/m, (m) => " ".repeat(m.length));
  clean = clean.replace(/^[ \t]*import\s+(static\s+)?([\w.*]+)\s*;/gm, (m, isStatic, path, offset) => {
    if (isStatic) {
      throw unsupported("備援不支援 static import", lineOf(masked, offset));
    }
    const prefixes = config.allowedImportPrefixes?.length
      ? config.allowedImportPrefixes : ALLOWED_IMPORT_PREFIXES;
    if (!prefixes.some((prefix) => String(path).startsWith(prefix))) {
      throw unsupported(
        "不支援的 import「" + path + "」——備援只支援 WPILib/REV stub API",
        lineOf(masked, offset),
      );
    }
    return " ".repeat(m.length);
  });

  // Fully-qualified 類別名正規化成簡單名稱（edu.wpi...PIDController -> PIDController）。
  clean = clean.replace(
    /\b(?:edu\.wpi\.first(?:\.[\w]+)*|org\.wpilib(?:\.[\w]+)*|com\.revrobotics(?:\.[\w]+)*)\.([A-Z][\w$]*)\b/g,
    "$1",
  );

  // 引擎設定別名映射（2027 API 改名）：新類別/方法名換成引擎已知名稱。
  // 只在遮罩後程式碼上替換（字串字面值已抽出，不會誤改）。
  for (const [from, to] of Object.entries(config.classAliases || {})) {
    if (/^[A-Z][A-Za-z0-9_]*$/.test(from) && /^[A-Z][A-Za-z0-9_]*$/.test(to))
      clean = clean.replace(new RegExp("\\b" + from + "\\b", "g"), to);
  }
  for (const [from, to] of Object.entries(config.methodAliases || {})) {
    if (/^[a-z][A-Za-z0-9_]*$/.test(from) && /^[a-z][A-Za-z0-9_]*$/.test(to))
      clean = clean.replace(new RegExp("\\." + from + "\\s*\\(", "g"), "." + to + "(");
  }

  // 白名單安全檢查（沿用 sim-code.ts 精神）：逃逸沙箱手段全擋。
  for (const m of clean.matchAll(/\b[A-Za-z_$][\w$]*\b/g)) {
    if (BANNED_IDENTIFIERS.has(m[0])) {
      throw unsupported(
        "不允許使用「" + m[0] + "」——備援程式只能用 WPILib/REV 裝置 API 做控制計算",
        lineOf(clean, m.index || 0),
      );
    }
  }
  const bracket = clean.indexOf("[");
  if (bracket >= 0) {
    throw unsupported("備援不支援陣列與索引存取 [ ]，請改用欄位/變數", lineOf(clean, bracket));
  }
  if (clean.includes("`")) throw unsupported("備援不支援字串模板（反引號）");
  const instanceofAt = clean.search(/\binstanceof\b/);
  if (instanceofAt >= 0) throw unsupported("備援不支援 instanceof", lineOf(clean, instanceofAt));
  const anonAt = clean.search(/\bnew\s+[A-Za-z_$][\w$]*\s*\([^()]*\)\s*\{/);
  if (anonAt >= 0) {
    throw unsupported("備援不支援匿名類別（new X() { ... }），請改用 lambda 或具名輔助類別", lineOf(clean, anonAt));
  }
  const genericAt = clean.search(/\b(?:ArrayList|HashMap|HashSet|List|Map|Set|Optional|Supplier|BooleanSupplier|Runnable)\b/);
  if (genericAt >= 0) {
    throw unsupported("備援不支援集合/泛型型別，請改用欄位/變數", lineOf(clean, genericAt));
  }
  if (/\bcase\b[^:;{]*->/.test(clean)) {
    throw unsupported("備援不支援 switch 箭頭寫法，請改用一般 switch 或 if/else");
  }
  if (/=\s*\{/.test(clean.replace(/=>\s*\{/g, ""))) {
    throw unsupported("備援不支援陣列初始化 { ... }");
  }

  // 括號配對預檢（附行號）。
  {
    const stack: { ch: string; index: number }[] = [];
    const pairs: Record<string, string> = { "}": "{", ")": "(" };
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (ch === "{" || ch === "(") stack.push({ ch, index: i });
      else if (ch === "}" || ch === ")") {
        const top = stack.pop();
        if (!top || top.ch !== pairs[ch]) {
          throw new Error("第 " + lineOf(clean, i) + " 行：多了一個「" + ch + "」，沒有對應的「" + pairs[ch] + "」——檢查括號配對。");
        }
      }
    }
    if (stack.length) {
      const top = stack[stack.length - 1];
      throw new Error("第 " + lineOf(clean, top.index) + " 行的「" + top.ch + "」沒有對應的結尾——少了「" + (top.ch === "{" ? "}" : ")") + "」。");
    }
  }

  // 找出最外層類別。
  if (/\b(interface|enum|record)\s+[A-Za-z_$]/.test(clean)) {
    throw unsupported("備援不支援 interface/enum/record，請用一般 class");
  }
  const classRe =
    /(?:^|\n)[ \t]*(?:@\w+(?:\s*\([^()]*\))?\s*)*(public\s+)?(?:final\s+|abstract\s+)?class\s+([A-Za-z_$][\w$]*)(?:\s+extends\s+([\w.]+))?(?:\s+implements\s+[\w.,\s]+?)?\s*\{/g;
  const classes: ClassInfo[] = [];
  const spans: [number, number][] = [];
  for (const m of clean.matchAll(classRe)) {
    const openBrace = (m.index || 0) + m[0].length - 1;
    const closeBrace = braceMatch(clean, openBrace);
    if (closeBrace < 0) throw new Error("類別大括號沒有配對，少了結尾的 }。");
    spans.push([m.index || 0, closeBrace + 1]);
    const body = clean.slice(openBrace + 1, closeBrace);
    const members = parseMembers(m[2], body, openBrace + 1, clean);
    const memberMap = new Map<string, MemberInfo>();
    for (const member of members) {
      if (member.kind !== "constructor" && memberMap.has(member.name)) {
        throw unsupported(
          "備援不支援同名 overload/重複成員「" + member.name + "」，請改名區分",
          lineOf(clean, m.index || 0),
        );
      }
      if (member.kind === "constructor" && members.filter((x) => x.kind === "constructor").length > 1) {
        throw unsupported("備援不支援多個建構子（overload），請保留一個", lineOf(clean, m.index || 0));
      }
      memberMap.set(member.name, member);
    }
    classes.push({
      name: m[2],
      isPublic: Boolean(m[1]),
      extendsName: m[3] ? m[3].split(".").pop() || null : null,
      members,
      memberMap,
    });
  }
  if (classes.length === 0) {
    throw new Error(
      "找不到 class 宣告——請照 starter 骨架寫 public class XxxSubsystem extends SubsystemBase { ... }，控制邏輯寫在 periodic()。" +
        SERVER_HINT,
    );
  }
  // 類別外只能有空白（package/import 已剝除）。
  let outside = clean;
  for (const [a, b] of [...spans].reverse()) {
    outside = outside.slice(0, a) + " ".repeat(b - a) + outside.slice(b);
  }
  const outsideJunk = outside.search(/\S/);
  if (outsideJunk >= 0) {
    throw unsupported(
      "類別外有看不懂的程式——所有邏輯都要寫在子系統類別裡（欄位、建構子、periodic）",
      lineOf(clean, outsideJunk),
    );
  }
  const publicClasses = classes.filter((c) => c.isPublic);
  if (publicClasses.length !== 1) {
    throw new Error("需要恰好一個 public class（照 starter 的類別名稱），目前有 " + publicClasses.length + " 個。");
  }
  const mainClass = publicClasses[0];
  if (mainClass.extendsName !== "SubsystemBase") {
    throw new Error(
      "public class " + mainClass.name + " 必須 extends SubsystemBase（照 starter 骨架），控制邏輯寫在 periodic()。",
    );
  }
  const definedNames = classes.map((c) => c.name);
  for (const c of classes) {
    if (
      c.extendsName &&
      !["SubsystemBase", "Command", "Object"].includes(c.extendsName) &&
      !definedNames.includes(c.extendsName)
    ) {
      throw unsupported("不支援繼承「" + c.extendsName + "」——備援只支援 SubsystemBase/Command 與自己定義的輔助類別");
    }
  }

  const defaultInit = (type: string): string => {
    if (["double", "float", "int", "long", "short", "byte", "char"].includes(type)) return "0";
    if (type === "boolean") return "false";
    return "null";
  };

  // 輔助類別先定義、主類別最後（JS class 不 hoist）。
  const ordered = [...classes.filter((c) => c !== mainClass), mainClass];
  const jsClasses = ordered.map((cls) => {
    const lines: string[] = [];
    const base = cls.extendsName && cls.extendsName !== "Object" ? " extends " + cls.extendsName : "";
    lines.push("class " + cls.name + base + " {");
    for (const member of cls.members) {
      if (member.kind !== "field") continue;
      const init = member.init !== undefined
        ? transformSnippet(member.init, {
            cls, allClasses: classes, params: [], isStatic: member.isStatic, line: 1,
          })
        : defaultInit(member.type);
      lines.push("  " + (member.isStatic ? "static " : "") + member.name + " = " + init + ";");
    }
    const ctor = cls.members.find((m) => m.kind === "constructor");
    if (ctor) {
      let body = transformSnippet(ctor.body || "", {
        cls, allClasses: classes, params: ctor.params, isStatic: false, line: 1,
      });
      if (/\bthis\s*\(/.test(body)) {
        throw unsupported("備援不支援建構子 this(...) 委派");
      }
      if (base && !/^\s*super\s*\(/.test(body)) body = "\n    super();" + body;
      lines.push(
        "  constructor(" + ctor.params.join(", ") + ") {" + body + "\n  }",
      );
    }
    for (const member of cls.members) {
      if (member.kind !== "method") continue;
      const body = transformSnippet(member.body || "", {
        cls, allClasses: classes, params: member.params,
        isStatic: member.isStatic, line: 1,
      });
      lines.push(
        "  " + (member.isStatic ? "static " : "") + member.name +
          "(" + member.params.join(", ") + ") {" + body + "\n  }",
      );
    }
    lines.push("}");
    return lines.join("\n");
  });

  let js =
    '"use strict";\n' + jsClasses.join("\n") +
    "\nreturn { StudentClass: " + mainClass.name + " };";
  js = js.replace(/__STR(\d+)__/g, (_a, n: string) => literals[Number(n)] ?? '""');
  return { js, className: mainClass.name };
}

/** 把 JS 引擎英文錯誤翻成中文教學訊息。 */
export function translateHarnessError(message: string): string {
  const m = String(message || "");
  const notDefined = m.match(/([A-Za-z_$][\w$]*) is not defined/);
  if (notDefined) {
    return "變數「" + notDefined[1] + "」尚未宣告——檢查拼字，或先宣告欄位/區域變數（型別 名稱 = 值;）。";
  }
  const notFunction = m.match(/([\w$.]+) is not a function/);
  if (notFunction) {
    return "「" + notFunction[1] + "」不是可呼叫的方法——檢查裝置 API 名稱拼字（如 set、setVoltage、getNumber、arcadeDrive）。";
  }
  const cannotRead = m.match(/Cannot read properties of (?:null|undefined) \(reading '([\w$]+)'\)/);
  if (cannotRead) {
    return "讀取「" + cannotRead[1] + "」時物件是空的（null）——檢查該裝置/物件是否已在欄位宣告並建立（new ...）。";
  }
  if (/Unexpected end of input/.test(m)) {
    return "程式突然結束——多半少了結尾的 } 或 )，逐一檢查每個 { 是否都有對應的 }。";
  }
  const unexpected = m.match(/Unexpected token '?([^'\s]+)'?/);
  if (unexpected) {
    return "語法錯誤：這裡不該出現「" + unexpected[1] + "」——常見原因：上一行少了分號 ;、運算子後面少了數字/變數、括號沒有配對，或用了備援不支援的 Java 寫法。" + SERVER_HINT;
  }
  const unexpectedId = m.match(/Unexpected identifier '?([^'\s]+)'?/);
  if (unexpectedId) {
    return "語法錯誤：「" + unexpectedId[1] + "」出現在不該出現的位置——常見原因：上一行少了分號 ;，或宣告寫法不對（型別 名稱 = 值;）。";
  }
  if (/Maximum call stack/.test(m)) {
    return "呼叫層數過深——檢查迴圈或重複呼叫是否停不下來。";
  }
  if (/is not a constructor/.test(m)) {
    return "new 後面不是可建立的類別——檢查裝置類別名稱（如 new SparkMax(1, MotorType.kBrushless)）。";
  }
  return m;
}

// ---------- 裝置 shim runtime（自包含函式，可序列化進 Web Worker） ----------
// 注意：createStudentRuntime 內部不可引用外部變數、不可用 TS 型別語法，
// 因為瀏覽器端以 Function.toString() 把它送進 Blob Worker 執行；
// Node 測試則直接呼叫同一函式（in-process），兩邊行為一致。
function createStudentRuntime(studentFactory?: any): any {
  var world = {
    timeSec: 0,
    dashboard: {},
    networkTables: {},
    digital: {},
    encoders: {},
    gyro: { angle: 0, rate: 0 },
    axes: {},
    buttons: {},
    motorEncoders: {},
    color: { red: 0, green: 0, blue: 0, proximity: 0 },
  };
  var motors = {}; // canId -> {value, voltageMode, inverted, pos, vel}
  var logLines = [];
  function clampNum(v, lo, hi) {
    if (!isFinite(v)) return 0;
    return Math.max(lo, Math.min(hi, v));
  }
  function normDeg(d) {
    var r = d % 360;
    if (r > 180) r -= 360;
    if (r <= -180) r += 360;
    return r;
  }
  function motorState(canId) {
    if (!motors[canId]) {
      motors[canId] = { value: 0, voltageMode: false, inverted: false, pos: 0, vel: 0 };
    }
    return motors[canId];
  }
  function addLog(text) {
    var s = String(text);
    for (var part of s.split("\n")) {
      if (logLines.length < 200) logLines.push(part.slice(0, 500));
    }
  }
  function formatString(fmt) {
    var args = Array.prototype.slice.call(arguments, 1);
    var i = 0;
    return String(fmt).replace(/%(-?\d+)?(?:\.(\d+))?([dfs%n%])/g, function (all, width, prec, conv) {
      if (conv === "%") return "%";
      if (conv === "n") return "\n";
      var v = args[i++];
      var out;
      if (conv === "d") out = String(Math.trunc(Number(v) || 0));
      else if (conv === "f") out = (Number(v) || 0).toFixed(prec ? Number(prec) : 6);
      else out = String(v);
      if (width) {
        var w = Math.abs(Number(width));
        while (out.length < w) out = Number(width) < 0 ? out + " " : " " + out;
      }
      return out;
    });
  }
  var SystemShim = {
    out: {
      println: function (v) { addLog(v === undefined ? "" : v); },
      print: function (v) { addLog(v === undefined ? "" : v); },
      printf: function () { addLog(formatString.apply(null, arguments)); },
    },
  };
  SystemShim.err = SystemShim.out;

  // ----- Command / Trigger / Scheduler（移植 server stub 行為） -----
  var scheduler = {
    subsystems: [],
    scheduled: [],
    defaults: new Map(),
    triggers: [],
    disabled: false,
    registerSubsystem: function (s) {
      if (!this.subsystems.includes(s)) this.subsystems.push(s);
    },
    registerTrigger: function (t) {
      if (!this.triggers.includes(t)) this.triggers.push(t);
    },
    setDefaultCommand: function (sub, cmd) {
      if (cmd && !cmd.getRequirements().has(sub)) {
        throw new Error("預設指令必須把該子系統加入 requirements：請在指令建構子裡呼叫 addRequirements(子系統) 後再執行。");
      }
      if (!cmd) this.defaults.delete(sub);
      else this.defaults.set(sub, cmd);
    },
    getDefaultCommand: function (sub) { return this.defaults.get(sub) || null; },
    isScheduled: function (cmd) { return this.scheduled.includes(cmd); },
    schedule: function (cmd) {
      if (!cmd || this.scheduled.includes(cmd)) return;
      var conflicts = this.scheduled.filter(function (c) {
        for (var s of cmd.getRequirements()) {
          if (c.getRequirements().has(s)) return true;
        }
        return false;
      });
      for (var c of conflicts) this.cancel(c);
      this.scheduled.push(cmd);
      cmd.initialize();
    },
    cancel: function (cmd) {
      var idx = this.scheduled.indexOf(cmd);
      if (idx >= 0) {
        this.scheduled.splice(idx, 1);
        cmd.end(true);
      }
    },
    cancelAll: function () {
      var copy = this.scheduled.slice();
      this.scheduled = [];
      for (var c of copy) c.end(true);
    },
    disable: function () { this.disabled = true; },
    enable: function () { this.disabled = false; },
    run: function () {
      if (this.disabled) return;
      for (var t of this.triggers.slice()) t.poll();
      for (var s of this.subsystems.slice()) {
        s.periodic();
        if (s.simulationPeriodic) s.simulationPeriodic();
      }
      for (var c of this.scheduled.slice()) {
        if (!this.scheduled.includes(c)) continue;
        c.execute();
        if (c.isFinished()) {
          var idx = this.scheduled.indexOf(c);
          if (idx >= 0) this.scheduled.splice(idx, 1);
          c.end(false);
        }
      }
      var self = this;
      this.defaults.forEach(function (def, sub) {
        if (self.scheduled.includes(def)) return;
        var occupied = self.scheduled.some(function (c) {
          return c.getRequirements().has(sub);
        });
        if (!occupied) self.schedule(def);
      });
    },
  };
  class Command {
    constructor() {
      this.requirements = new Set();
      this.name = this.constructor.name;
    }
    initialize() {}
    execute() {}
    end(interrupted) {}
    isFinished() { return false; }
    addRequirements() {
      for (var s of arguments) {
        if (Array.isArray(s)) {
          for (var x of s) this.requirements.add(x);
        } else if (s) this.requirements.add(s);
      }
    }
    getRequirements() { return this.requirements; }
    getName() { return this.name; }
    withName(name) { this.name = name; return this; }
    schedule() { scheduler.schedule(this); }
    cancel() { scheduler.cancel(this); }
    isScheduled() { return scheduler.isScheduled(this); }
    until(condition) {
      var inner = this;
      var wrapper = new Command();
      wrapper.initialize = function () { inner.initialize(); };
      wrapper.execute = function () { inner.execute(); };
      wrapper.isFinished = function () {
        return condition() || inner.isFinished();
      };
      wrapper.end = function (interrupted) { inner.end(interrupted); };
      wrapper.addRequirements(Array.from(this.requirements));
      return wrapper;
    }
    withTimeout(seconds) {
      var inner = this;
      var start = 0;
      var wrapper = new Command();
      wrapper.initialize = function () {
        start = world.timeSec;
        inner.initialize();
      };
      wrapper.execute = function () { inner.execute(); };
      wrapper.isFinished = function () {
        return inner.isFinished() || world.timeSec - start >= seconds;
      };
      wrapper.end = function (interrupted) { inner.end(interrupted); };
      wrapper.addRequirements(Array.from(this.requirements));
      return wrapper;
    }
    andThen(next) { return Commands.sequence(this, next); }
  }
  var Commands = {
    none: function () {
      var c = new Command();
      c.isFinished = function () { return true; };
      return c;
    },
    run: function (toRun) {
      var c = new Command();
      c.execute = function () { toRun(); };
      c.addRequirements(Array.prototype.slice.call(arguments, 1));
      return c;
    },
    runOnce: function (toRun) {
      var c = new Command();
      c.initialize = function () { toRun(); };
      c.isFinished = function () { return true; };
      c.addRequirements(Array.prototype.slice.call(arguments, 1));
      return c;
    },
    startEnd: function (start, end) {
      var c = new Command();
      c.initialize = function () { start(); };
      c.end = function () { end(); };
      c.addRequirements(Array.prototype.slice.call(arguments, 2));
      return c;
    },
    waitSeconds: function (seconds) {
      var start = 0;
      var c = new Command();
      c.initialize = function () { start = world.timeSec; };
      c.isFinished = function () { return world.timeSec - start >= seconds; };
      return c;
    },
    waitUntil: function (condition) {
      var c = new Command();
      c.isFinished = function () { return condition(); };
      return c;
    },
    sequence: function () {
      var commands = Array.prototype.slice.call(arguments);
      var index = 0;
      var c = new Command();
      c.initialize = function () {
        index = 0;
        if (commands.length) commands[0].initialize();
      };
      c.execute = function () {
        if (index >= commands.length) return;
        commands[index].execute();
        if (commands[index].isFinished()) {
          commands[index].end(false);
          index += 1;
          if (index < commands.length) commands[index].initialize();
        }
      };
      c.isFinished = function () { return index >= commands.length; };
      c.end = function (interrupted) {
        if (interrupted && index < commands.length) commands[index].end(true);
      };
      for (var sub of commands) c.addRequirements(Array.from(sub.getRequirements()));
      return c;
    },
    parallel: function () {
      var commands = Array.prototype.slice.call(arguments);
      var done = [];
      var c = new Command();
      c.initialize = function () {
        done = commands.map(function () { return false; });
        for (var sub of commands) sub.initialize();
      };
      c.execute = function () {
        commands.forEach(function (sub, i) {
          if (done[i]) return;
          sub.execute();
          if (sub.isFinished()) {
            sub.end(false);
            done[i] = true;
          }
        });
      };
      c.isFinished = function () {
        return done.length > 0 && done.every(function (d) { return d; });
      };
      c.end = function (interrupted) {
        if (!interrupted) return;
        commands.forEach(function (sub, i) {
          if (!done[i]) sub.end(true);
        });
      };
      for (var sub2 of commands) c.addRequirements(Array.from(sub2.getRequirements()));
      return c;
    },
    print: function (message) {
      return Commands.runOnce(function () { addLog(message); });
    },
  };
  class Trigger {
    constructor(condition) {
      this.condition = condition;
      this.prev = false;
      this.onTrueCmds = [];
      this.onFalseCmds = [];
      this.whileTrueCmds = [];
      this.toggleCmds = [];
      scheduler.registerTrigger(this);
    }
    getAsBoolean() { return Boolean(this.condition()); }
    get() { return this.getAsBoolean(); }
    onTrue(cmd) { this.onTrueCmds.push(cmd); return this; }
    onFalse(cmd) { this.onFalseCmds.push(cmd); return this; }
    whileTrue(cmd) { this.whileTrueCmds.push(cmd); return this; }
    toggleOnTrue(cmd) { this.toggleCmds.push(cmd); return this; }
    and(other) {
      var self = this;
      return new Trigger(function () { return self.getAsBoolean() && other(); });
    }
    or(other) {
      var self = this;
      return new Trigger(function () { return self.getAsBoolean() || other(); });
    }
    negate() {
      var self = this;
      return new Trigger(function () { return !self.getAsBoolean(); });
    }
    poll() {
      var now = this.getAsBoolean();
      if (now && !this.prev) {
        for (var c of this.onTrueCmds) c.schedule();
        for (var c2 of this.whileTrueCmds) c2.schedule();
        for (var c3 of this.toggleCmds) {
          if (c3.isScheduled()) c3.cancel();
          else c3.schedule();
        }
      }
      if (!now && this.prev) {
        for (var c4 of this.onFalseCmds) c4.schedule();
        for (var c5 of this.whileTrueCmds) c5.cancel();
      }
      this.prev = now;
    }
  }
  class SubsystemBase {
    constructor() { scheduler.registerSubsystem(this); }
    periodic() {}
    simulationPeriodic() {}
    getName() { return this.constructor.name; }
    setDefaultCommand(cmd) { scheduler.setDefaultCommand(this, cmd); }
    getDefaultCommand() { return scheduler.getDefaultCommand(this); }
  }
  var CommandScheduler = {
    getInstance: function () { return scheduler; },
  };

  // ----- 裝置 -----
  var MotorType = { kBrushless: "kBrushless", kBrushed: "kBrushed",
    BRUSHLESS: "kBrushless", BRUSHED: "kBrushed" };
  // 2027 alpha：Systemcore 多 CAN 匯流排埠（示意名 CAN_S0/S1/S2）
  var CANPort = { CAN_S0: "CAN_S0", CAN_S1: "CAN_S1", CAN_S2: "CAN_S2" };
  var SparkLowLevel = { MotorType: MotorType };
  class RelativeEncoder {
    constructor(canId) {
      this.canId = canId;
      this.posFactor = 1;
      this.velFactor = 1;
      this.posOffset = 0;
    }
    getPosition() {
      return (motorState(this.canId).pos - this.posOffset) * this.posFactor;
    }
    getVelocity() { return motorState(this.canId).vel * this.velFactor; }
    setPosition(position) {
      this.posOffset = motorState(this.canId).pos - position / this.posFactor;
      return true;
    }
    setPositionConversionFactor(f) { this.posFactor = f; return true; }
    setVelocityConversionFactor(f) { this.velFactor = f; return true; }
    getPositionConversionFactor() { return this.posFactor; }
    getVelocityConversionFactor() { return this.velFactor; }
  }
  var ResetMode = { kResetSafeParameters: "kResetSafeParameters",
    kNoResetSafeParameters: "kNoResetSafeParameters" };
  var PersistMode = { kPersistParameters: "kPersistParameters",
    kNoPersistParameters: "kNoPersistParameters" };
  class SparkMaxConfig {
    constructor() { this.invertedValue = undefined; }
    inverted(v) { this.invertedValue = Boolean(v); return this; }
    smartCurrentLimit() { return this; }
    idleMode() { return this; }
  }
  SparkMaxConfig.IdleMode = { kBrake: "kBrake", kCoast: "kCoast" };
  var SparkBaseConfig = SparkMaxConfig;
  class SparkMax {
    constructor(a, b, c) {
      // 2026: (canId, type)；2027 alpha: (CANPort, canId, type)
      var canId = c === undefined ? a : b;
      var type = c === undefined ? b : c;
      this.canPort = c === undefined ? null : a;
      this.canId = canId;
      this.type = type;
      motorState(canId);
      this.encoder = new RelativeEncoder(canId);
    }
    getDeviceId() { return this.canId; }
    getMotorType() { return this.type; }
    set(speed) {
      var m = motorState(this.canId);
      m.value = clampNum(speed, -1, 1);
      m.voltageMode = false;
    }
    setThrottle(speed) { this.set(speed); }
    get() {
      var m = motorState(this.canId);
      return m.voltageMode ? m.value / 12 : m.value;
    }
    setVoltage(volts) {
      var m = motorState(this.canId);
      m.value = clampNum(volts, -12, 12);
      m.voltageMode = true;
    }
    getAppliedOutput() { return this.get(); }
    getBusVoltage() { return 12; }
    configure(config) {
      if (config && config.invertedValue !== undefined) {
        motorState(this.canId).inverted = Boolean(config.invertedValue);
      }
      return "kOk";
    }
    setInverted(inverted) { motorState(this.canId).inverted = Boolean(inverted); }
    getInverted() { return motorState(this.canId).inverted; }
    stopMotor() { this.set(0); }
    disable() { this.set(0); }
    getEncoder() { return this.encoder; }
  }
  var I2C = { Port: { kOnboard: "kOnboard", kMXP: "kMXP",
    ONBOARD: "kOnboard", MXP: "kMXP" } };
  class Color {
    constructor(red, green, blue) {
      this.red = red || 0; this.green = green || 0; this.blue = blue || 0;
    }
  }
  class ColorSensorV3 {
    constructor(port) { this.port = port; }
    getColor() {
      return new Color(world.color.red, world.color.green, world.color.blue);
    }
    getProximity() { return world.color.proximity || 0; }
    getIR() { return 0; }
    hasReset() { return false; }
  }
  var MathUtil = {
    clamp: function (v, lo, hi) { return Math.max(lo, Math.min(v, hi)); },
    applyDeadband: function (v, deadband, maxMagnitude) {
      if (maxMagnitude !== undefined) {
        return MathUtil.applyDeadband(v / maxMagnitude, deadband) * maxMagnitude;
      }
      if (Math.abs(v) < deadband) return 0;
      return v > 0
        ? (v - deadband) / (1 - deadband)
        : (v + deadband) / (1 - deadband);
    },
    inputModulus: function (input, min, max) {
      var modulus = max - min;
      var numMax = Math.trunc((input - min) / modulus);
      input -= numMax * modulus;
      var numMin = Math.trunc((input - max) / modulus);
      input -= numMin * modulus;
      return input;
    },
    angleModulus: function (rad) {
      return MathUtil.inputModulus(rad, -Math.PI, Math.PI);
    },
    isNear: function (expected, actual, tolerance) {
      return Math.abs(expected - actual) <= tolerance;
    },
    interpolate: function (start, end, t) { return start + (end - start) * t; },
  };
  class DifferentialDrive {
    constructor(left, right) {
      this.left = left;
      this.right = right;
      this.deadband = 0.02;
      this.maxOutput = 1;
    }
    arcadeDrive(xSpeed, zRotation, squareInputs) {
      if (squareInputs === undefined) squareInputs = true;
      xSpeed = MathUtil.applyDeadband(clampNum(xSpeed, -1, 1), this.deadband);
      zRotation = MathUtil.applyDeadband(clampNum(zRotation, -1, 1), this.deadband);
      if (squareInputs) {
        xSpeed = Math.sign(xSpeed) * xSpeed * xSpeed;
        zRotation = Math.sign(zRotation) * zRotation * zRotation;
      }
      var leftSpeed = xSpeed - zRotation;
      var rightSpeed = xSpeed + zRotation;
      var max = Math.max(Math.abs(leftSpeed), Math.abs(rightSpeed));
      if (max > 1) {
        leftSpeed /= max;
        rightSpeed /= max;
      }
      this.left.set(leftSpeed * this.maxOutput);
      this.right.set(rightSpeed * this.maxOutput);
    }
    tankDrive(leftSpeed, rightSpeed, squareInputs) {
      if (squareInputs === undefined) squareInputs = true;
      leftSpeed = MathUtil.applyDeadband(clampNum(leftSpeed, -1, 1), this.deadband);
      rightSpeed = MathUtil.applyDeadband(clampNum(rightSpeed, -1, 1), this.deadband);
      if (squareInputs) {
        leftSpeed = Math.sign(leftSpeed) * leftSpeed * leftSpeed;
        rightSpeed = Math.sign(rightSpeed) * rightSpeed * rightSpeed;
      }
      this.left.set(leftSpeed * this.maxOutput);
      this.right.set(rightSpeed * this.maxOutput);
    }
    curvatureDrive(xSpeed, zRotation, allowTurnInPlace) {
      this.arcadeDrive(
        xSpeed,
        allowTurnInPlace ? zRotation : zRotation * Math.abs(xSpeed),
        false,
      );
    }
    setDeadband(d) { this.deadband = d; }
    setMaxOutput(m) { this.maxOutput = m; }
    stopMotor() {
      this.left.stopMotor();
      this.right.stopMotor();
    }
    feed() {}
  }
  function axesOf(port) {
    return world.axes[port] || [0, 0, 0, 0, 0, 0];
  }
  function buttonsOf(port) {
    return world.buttons[port] || [];
  }
  class XboxController {
    constructor(port) { this.port = port; }
    getPort() { return this.port; }
    getLeftX() { return axesOf(this.port)[0] || 0; }
    getLeftY() { return axesOf(this.port)[1] || 0; }
    getRightX() { return axesOf(this.port)[4] || 0; }
    getRightY() { return axesOf(this.port)[5] || 0; }
    getLeftTriggerAxis() { return axesOf(this.port)[2] || 0; }
    getRightTriggerAxis() { return axesOf(this.port)[3] || 0; }
    getRawAxis(axis) { return axesOf(this.port)[axis] || 0; }
    getRawButton(button) { return Boolean(buttonsOf(this.port)[button]); }
    getAButton() { return this.getRawButton(1); }
    getBButton() { return this.getRawButton(2); }
    getXButton() { return this.getRawButton(3); }
    getYButton() { return this.getRawButton(4); }
    getLeftBumper() { return this.getRawButton(5); }
    getRightBumper() { return this.getRawButton(6); }
    getBackButton() { return this.getRawButton(7); }
    getStartButton() { return this.getRawButton(8); }
    getLeftStickButton() { return this.getRawButton(9); }
    getRightStickButton() { return this.getRawButton(10); }
    getPOV() { return -1; }
    setRumble() {}
  }
  class CommandXboxController {
    constructor(port) { this.controller = new XboxController(port); }
    getHID() { return this.controller; }
    getLeftX() { return this.controller.getLeftX(); }
    getLeftY() { return this.controller.getLeftY(); }
    getRightX() { return this.controller.getRightX(); }
    getRightY() { return this.controller.getRightY(); }
    getLeftTriggerAxis() { return this.controller.getLeftTriggerAxis(); }
    getRightTriggerAxis() { return this.controller.getRightTriggerAxis(); }
    a() { var c = this.controller; return new Trigger(function () { return c.getAButton(); }); }
    b() { var c = this.controller; return new Trigger(function () { return c.getBButton(); }); }
    x() { var c = this.controller; return new Trigger(function () { return c.getXButton(); }); }
    y() { var c = this.controller; return new Trigger(function () { return c.getYButton(); }); }
    leftBumper() { var c = this.controller; return new Trigger(function () { return c.getLeftBumper(); }); }
    rightBumper() { var c = this.controller; return new Trigger(function () { return c.getRightBumper(); }); }
    back() { var c = this.controller; return new Trigger(function () { return c.getBackButton(); }); }
    start() { var c = this.controller; return new Trigger(function () { return c.getStartButton(); }); }
    leftStick() { var c = this.controller; return new Trigger(function () { return c.getLeftStickButton(); }); }
    rightStick() { var c = this.controller; return new Trigger(function () { return c.getRightStickButton(); }); }
  }
  class DigitalInput {
    constructor(channel) { this.channel = channel; }
    get() { return Boolean(world.digital[this.channel]); }
    getChannel() { return this.channel; }
    close() {}
  }
  class Encoder {
    constructor(channelA, channelB, reverseDirection) {
      this.channelA = channelA;
      this.channelB = channelB;
      this.reverse = Boolean(reverseDirection);
      this.distancePerPulse = 1;
      this.offsetTicks = 0;
    }
    rawTicks() {
      var e = world.encoders[this.channelA] || { ticks: 0, rateTicks: 0 };
      return (this.reverse ? -e.ticks : e.ticks) - this.offsetTicks;
    }
    get() { return Math.round(this.rawTicks()); }
    getRaw() { return this.get(); }
    getDistance() { return this.rawTicks() * this.distancePerPulse; }
    getRate() {
      var e = world.encoders[this.channelA] || { ticks: 0, rateTicks: 0 };
      return (this.reverse ? -e.rateTicks : e.rateTicks) * this.distancePerPulse;
    }
    setDistancePerPulse(d) { this.distancePerPulse = d; }
    getDistancePerPulse() { return this.distancePerPulse; }
    setReverseDirection(r) { this.reverse = Boolean(r); }
    getDirection() { return this.getRate() >= 0; }
    reset() {
      var e = world.encoders[this.channelA] || { ticks: 0, rateTicks: 0 };
      this.offsetTicks = (this.reverse ? -1 : 1) * e.ticks;
    }
    close() {}
  }
  class ADIS16470_IMU {
    getAngle() { return normDeg(world.gyro.angle); }
    getRate() { return world.gyro.rate; }
    reset() { world.gyro.angle = 0; }
    calibrate() {}
    getGyroAngleZ() { return this.getAngle(); }
    getGyroAngleX() { return 0; }
    getGyroAngleY() { return 0; }
  }
  var SmartDashboard = {
    putNumber: function (k, v) { world.dashboard[k] = v; },
    getNumber: function (k, d) {
      return typeof world.dashboard[k] === "number" ? world.dashboard[k] : d;
    },
    putBoolean: function (k, v) { world.dashboard[k] = Boolean(v); },
    getBoolean: function (k, d) {
      return typeof world.dashboard[k] === "boolean" ? world.dashboard[k] : d;
    },
    putString: function (k, v) { world.dashboard[k] = String(v); },
    getString: function (k, d) {
      return typeof world.dashboard[k] === "string" ? world.dashboard[k] : d;
    },
    // 2027 Tunables.publish 示意：發布可調值/選單到儀表板
    publish: function (k, v) { world.dashboard[k] = v; },
  };
  // 2027 Selectable（原 SendableChooser）示意 shim
  class Selectable {
    constructor() { this.options = {}; this.defaultKey = null; }
    addDefault(name, value) { this.options[name] = value; this.defaultKey = name; }
    add(name, value) { this.options[name] = value; }
    setDefaultOption(name, value) { this.addDefault(name, value); }
    addOption(name, value) { this.add(name, value); }
    getSelected() {
      return this.defaultKey !== null ? this.options[this.defaultKey] : null;
    }
  }
  function ntTable(name) {
    if (!world.networkTables[name]) world.networkTables[name] = {};
    return world.networkTables[name];
  }
  class NetworkTableEntry {
    constructor(table, key) {
      this.table = table;
      this.key = key;
    }
    getDouble(d) {
      var v = ntTable(this.table)[this.key];
      return typeof v === "number" ? v : d;
    }
    setDouble(v) { ntTable(this.table)[this.key] = v; return true; }
    setNumber(v) { ntTable(this.table)[this.key] = Number(v); return true; }
    getBoolean(d) {
      var v = ntTable(this.table)[this.key];
      return typeof v === "boolean" ? v : d;
    }
    setBoolean(v) { ntTable(this.table)[this.key] = Boolean(v); return true; }
    getString(d) {
      var v = ntTable(this.table)[this.key];
      return typeof v === "string" ? v : d;
    }
    setString(v) { ntTable(this.table)[this.key] = String(v); return true; }
    exists() { return this.key in ntTable(this.table); }
  }
  class NetworkTable {
    constructor(name) { this.name = name; }
    getEntry(key) { return new NetworkTableEntry(this.name, key); }
    getPath() { return "/" + this.name; }
  }
  var ntInstance = {
    getTable: function (name) { return new NetworkTable(name); },
  };
  var NetworkTableInstance = {
    getDefault: function () { return ntInstance; },
  };
  class PIDController {
    constructor(kp, ki, kd, period) {
      this.kp = kp;
      this.ki = ki;
      this.kd = kd;
      this.period = period || 0.02;
      this.setpoint = 0;
      this.prevError = 0;
      this.totalError = 0;
      this.positionError = 0;
      this.velocityError = 0;
      this.first = true;
      this.continuous = false;
      this.minInput = 0;
      this.maxInput = 0;
      this.integratorMin = -1;
      this.integratorMax = 1;
      this.posTol = 0.05;
      this.velTol = Infinity;
    }
    setPID(kp, ki, kd) { this.kp = kp; this.ki = ki; this.kd = kd; }
    setP(p) { this.kp = p; }
    setI(i) { this.ki = i; }
    setD(d) { this.kd = d; }
    getP() { return this.kp; }
    getI() { return this.ki; }
    getD() { return this.kd; }
    setSetpoint(s) { this.setpoint = s; }
    getSetpoint() { return this.setpoint; }
    setTolerance(posTol, velTol) {
      this.posTol = posTol;
      if (velTol !== undefined) this.velTol = velTol;
    }
    setIntegratorRange(min, max) {
      this.integratorMin = min;
      this.integratorMax = max;
    }
    enableContinuousInput(min, max) {
      this.continuous = true;
      this.minInput = min;
      this.maxInput = max;
    }
    disableContinuousInput() { this.continuous = false; }
    reset() {
      this.totalError = 0;
      this.prevError = 0;
      this.first = true;
    }
    getPositionError() { return this.positionError; }
    getVelocityError() { return this.velocityError; }
    getAccumulatedError() { return this.totalError; }
    atSetpoint() {
      return (
        Math.abs(this.positionError) <= this.posTol &&
        Math.abs(this.velocityError) <= this.velTol
      );
    }
    calculate(measurement, setpoint) {
      if (setpoint === undefined) setpoint = this.setpoint;
      this.setpoint = setpoint;
      var error = setpoint - measurement;
      if (this.continuous) {
        error = MathUtil.inputModulus(
          error,
          (this.minInput - this.maxInput) / 2,
          (this.maxInput - this.minInput) / 2,
        );
      }
      this.positionError = error;
      if (this.ki !== 0) {
        this.totalError = MathUtil.clamp(
          this.totalError + error * this.period,
          this.integratorMin,
          this.integratorMax,
        );
      }
      this.velocityError = this.first ? 0 : (error - this.prevError) / this.period;
      var out =
        this.kp * error + this.ki * this.totalError + this.kd * this.velocityError;
      this.prevError = error;
      this.first = false;
      return out;
    }
  }
  class Timer {
    constructor() {
      this.startTime = 0;
      this.accumulated = 0;
      this.running = false;
    }
    static getFPGATimestamp() { return world.timeSec; }
    static getMatchTime() { return -1; }
    static delay() {}
    start() {
      if (!this.running) {
        this.running = true;
        this.startTime = world.timeSec;
      }
    }
    stop() {
      if (this.running) {
        this.accumulated += world.timeSec - this.startTime;
        this.running = false;
      }
    }
    reset() {
      this.accumulated = 0;
      this.startTime = world.timeSec;
    }
    restart() {
      this.reset();
      this.start();
    }
    get() {
      return this.accumulated + (this.running ? world.timeSec - this.startTime : 0);
    }
    hasElapsed(seconds) { return this.get() >= seconds; }
    advanceIfElapsed(seconds) {
      if (this.get() >= seconds) {
        this.startTime += seconds;
        return true;
      }
      return false;
    }
  }
  var MathShim = {
    PI: Math.PI, E: Math.E,
    abs: Math.abs, pow: Math.pow, sqrt: Math.sqrt, min: Math.min,
    max: Math.max, sin: Math.sin, cos: Math.cos, tan: Math.tan,
    asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2,
    floor: Math.floor, ceil: Math.ceil, round: Math.round,
    sign: Math.sign, exp: Math.exp, log: Math.log, log10: Math.log10,
    hypot: Math.hypot, random: Math.random,
  };
  MathShim.toRadians = function (deg) { return deg * Math.PI / 180; };
  MathShim.toDegrees = function (rad) { return rad * 180 / Math.PI; };
  MathShim.signum = function (v) { return Math.sign(v); };
  function StringShim(v) { return String(v); }
  StringShim.format = formatString;
  StringShim.valueOf = function (v) { return String(v); };
  StringShim.join = function (delim) {
    return Array.prototype.slice.call(arguments, 1).join(delim);
  };
  var DoubleShim = {
    parseDouble: function (v) { return Number(v); },
    valueOf: function (v) { return Number(v); },
    POSITIVE_INFINITY: Infinity,
    NEGATIVE_INFINITY: -Infinity,
    MAX_VALUE: Number.MAX_VALUE,
    MIN_VALUE: Number.MIN_VALUE,
    NaN: NaN,
  };
  var IntegerShim = {
    parseInt: function (v) { return parseInt(v, 10); },
    valueOf: function (v) { return Math.trunc(Number(v)); },
    MAX_VALUE: 2147483647,
    MIN_VALUE: -2147483648,
  };
  var BooleanShim = {
    parseBoolean: function (v) { return String(v).toLowerCase() === "true"; },
    valueOf: function (v) { return Boolean(v); },
  };

  function applyWorld(next) {
    if (!next) return;
    world.timeSec = next.timeSec || 0;
    if (next.dashboard) {
      for (var k in next.dashboard) world.dashboard[k] = next.dashboard[k];
    }
    if (next.networkTables) {
      for (var table in next.networkTables) {
        var target = ntTable(table);
        for (var key in next.networkTables[table]) {
          target[key] = next.networkTables[table][key];
        }
      }
    }
    if (next.digital) world.digital = next.digital;
    if (next.encoders) world.encoders = next.encoders;
    if (next.gyro) world.gyro = next.gyro;
    if (next.axes) world.axes = next.axes;
    if (next.buttons) world.buttons = next.buttons;
    if (next.color) world.color = next.color;
    if (next.motorEncoders) {
      for (var canId in next.motorEncoders) {
        var m = motorState(Number(canId));
        m.pos = next.motorEncoders[canId].position || 0;
        m.vel = next.motorEncoders[canId].velocity || 0;
      }
    }
  }
  function snapshot() {
    var motorSnap = {};
    for (var canId in motors) {
      var m = motors[canId];
      motorSnap[canId] = {
        value: m.value,
        voltageMode: m.voltageMode,
        inverted: m.inverted,
      };
    }
    var dashboard = {};
    for (var k in world.dashboard) dashboard[k] = world.dashboard[k];
    for (var table in world.networkTables) {
      for (var key in world.networkTables[table]) {
        dashboard[table + "." + key] = world.networkTables[table][key];
      }
    }
    return { motors: motorSnap, dashboard: dashboard, log: logLines.slice() };
  }

  var instance = null;
  return {
    init: function (js, worldState) {
      applyWorld(worldState);
      var paramNames = [
        "SparkMax", "SparkMaxConfig", "SparkBaseConfig", "ResetMode", "PersistMode",
        "MotorType", "SparkLowLevel", "DifferentialDrive",
        "XboxController", "CommandXboxController", "DigitalInput", "Encoder",
        "ADIS16470_IMU", "Timer", "SmartDashboard", "MathUtil",
        "PIDController", "NetworkTableInstance", "NetworkTable",
        "NetworkTableEntry", "SubsystemBase", "Command", "Commands",
        "CommandScheduler", "Trigger", "ColorSensorV3", "I2C", "Color",
        "CANPort", "Selectable",
        "Math", "System", "String", "Double",
        "Integer", "Long", "Float", "Boolean", "Character",
        "RuntimeException", "IllegalArgumentException",
        "IllegalStateException", "Exception", "Throwable",
        "__logLine", "__logPrint", "__logPrintf", "__format",
        // 沙箱遮蔽：學員程式看不到這些全域（轉換器白名單另有第一道檢查）。
        "window", "document", "fetch", "globalThis", "self", "postMessage",
        "importScripts", "XMLHttpRequest", "WebSocket", "Worker", "location",
        "navigator", "localStorage", "sessionStorage", "alert", "prompt",
        "require", "process", "setTimeout", "setInterval", "console",
        "Reflect", "Proxy", "JSON", "Promise", "Symbol",
      ];
      var paramValues = [
        SparkMax, SparkMaxConfig, SparkBaseConfig, ResetMode, PersistMode,
        MotorType, SparkLowLevel, DifferentialDrive,
        XboxController, CommandXboxController, DigitalInput, Encoder,
        ADIS16470_IMU, Timer, SmartDashboard, MathUtil,
        PIDController, NetworkTableInstance, NetworkTable,
        NetworkTableEntry, SubsystemBase, Command, Commands,
        CommandScheduler, Trigger, ColorSensorV3, I2C, Color,
        CANPort, Selectable,
        MathShim, SystemShim, StringShim, DoubleShim,
        IntegerShim, IntegerShim, DoubleShim, BooleanShim, StringShim,
        Error, Error, Error, Error, Error,
        function (v) { addLog(v === undefined ? "" : v); },
        function (v) { addLog(v === undefined ? "" : v); },
        function () { addLog(formatString.apply(null, arguments)); },
        formatString,
      ];
      while (paramValues.length < paramNames.length) paramValues.push(undefined);
      // 學員程式一律以 studentFactory 傳入：瀏覽器端嵌入 Worker 原始碼
      // （CSP script-src 'self' 無 unsafe-eval，禁用動態程式碼執行），
      // Node in-process 測試在主模組組 factory 後傳入。
      if (!studentFactory) throw new Error("程式執行環境未就緒，請重新執行驗收。");
      var factory = studentFactory;
      var exported = factory.apply(null, paramValues);
      instance = new exported.StudentClass();
      return snapshot();
    },
    tick: function (worldState) {
      if (!instance) throw new Error("程式尚未初始化，請重新執行驗收。");
      applyWorld(worldState);
      scheduler.run();
      return snapshot();
    },
    snapshot: snapshot,
  };
}

// 學員 factory 參數名（沙箱遮蔽清單）：必須與 createStudentRuntime 內
// paramNames 逐一同序，scripts/test-harness-fallback.mjs 會比對兩份清單。
export const HARNESS_STUDENT_PARAM_NAMES = [
  "SparkMax", "SparkMaxConfig", "SparkBaseConfig", "ResetMode", "PersistMode",
  "MotorType", "SparkLowLevel", "DifferentialDrive",
  "XboxController", "CommandXboxController", "DigitalInput", "Encoder",
  "ADIS16470_IMU", "Timer", "SmartDashboard", "MathUtil",
  "PIDController", "NetworkTableInstance", "NetworkTable",
  "NetworkTableEntry", "SubsystemBase", "Command", "Commands",
  "CommandScheduler", "Trigger", "ColorSensorV3", "I2C", "Color",
  "CANPort", "Selectable",
  "Math", "System", "String", "Double",
  "Integer", "Long", "Float", "Boolean", "Character",
  "RuntimeException", "IllegalArgumentException",
  "IllegalStateException", "Exception", "Throwable",
  "__logLine", "__logPrint", "__logPrintf", "__format",
  "window", "document", "fetch", "globalThis", "self", "postMessage",
  "importScripts", "XMLHttpRequest", "WebSocket", "Worker", "location",
  "navigator", "localStorage", "sessionStorage", "alert", "prompt",
  "require", "process", "setTimeout", "setInterval", "console",
  "Reflect", "Proxy", "JSON", "Promise", "Symbol",
];

/**
 * 組 Worker 原始碼：轉譯後的學員 JS 直接嵌入成 factory 函式本體，
 * 以 Blob URL 載入（CSP worker-src blob: 允許），全程不使用 eval /
 * new Function，因此全站 CSP 維持 script-src 'self'、不需 unsafe-eval。
 * 學員程式仍被參數遮蔽＋白名單＋Worker 全域中和三層限制。
 * 代價：學員 JS 語法錯誤會讓整個 Worker 解析失敗（onerror），
 * 無法取得引擎行號訊息，改以中文編譯錯誤提示（見 WorkerAdapter）。
 */
export function buildHarnessFallbackWorkerSource(studentJs: string): string {
  return (
    '"use strict";\n' +
    "var __post = self.postMessage.bind(self);\n" +
    // 中和 Worker 全域的網路/逃逸入口（學員程式另有白名單與參數遮蔽）。
    "['fetch','importScripts','XMLHttpRequest','WebSocket','Worker'].forEach(function(k){" +
    "try{Object.defineProperty(self,k,{value:undefined,writable:true,configurable:true});}catch(e){}" +
    "});\n" +
    "var __studentFactory = function(" +
    HARNESS_STUDENT_PARAM_NAMES.join(",") +
    ") {\n" +
    studentJs +
    "\n};\n" +
    "var __createRuntime = " + createStudentRuntime.toString() + ";\n" +
    "var __runtime = null;\n" +
    "self.onmessage = function(e) {\n" +
    "  var msg = e.data || {};\n" +
    "  try {\n" +
    "    if (msg.type === 'init') {\n" +
    "      __runtime = __createRuntime(__studentFactory);\n" +
    "      __post({ type: 'ready', snapshot: __runtime.init(null, msg.world) });\n" +
    "    } else if (msg.type === 'tick') {\n" +
    "      __post({ type: 'output', id: msg.id, snapshot: __runtime.tick(msg.world) });\n" +
    "    }\n" +
    "  } catch (err) {\n" +
    "    __post({ type: 'error', id: msg.id, message: err && err.message ? String(err.message) : String(err) });\n" +
    "  }\n" +
    "};\n"
  );
}

// ---------- 情境映射：裝置 shim <-> robot-sim sensors/outputs ----------

interface MotorSnapshot {
  value: number;
  voltageMode: boolean;
  inverted: boolean;
}
interface RuntimeSnapshot {
  motors: Record<string, MotorSnapshot>;
  dashboard: Record<string, unknown>;
  log: string[];
}
interface WorldState {
  timeSec: number;
  dashboard: Record<string, unknown>;
  networkTables: Record<string, Record<string, unknown>>;
  digital: Record<number, boolean>;
  encoders: Record<number, { ticks: number; rateTicks: number }>;
  gyro: { angle: number; rate: number };
  axes: Record<number, number[]>;
  buttons: Record<number, boolean[]>;
  motorEncoders: Record<number, { position: number; velocity: number }>;
  color?: { red: number; green: number; blue: number; proximity: number };
}

function clampValue(v: number, lo: number, hi: number): number {
  if (!isFinite(v)) return 0;
  return Math.min(hi, Math.max(lo, v));
}
function normalizeDeg(deg: number): number {
  let d = deg % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}
function fmt(v: number, digits: number): string {
  return (isFinite(v) ? v : 0).toFixed(digits);
}

/** 馬達物理輸出 -1..1（套用 inverted；setVoltage 以 /12 換算）。 */
function motorPower(snap: RuntimeSnapshot, canId: number): number {
  const m = snap.motors[String(canId)];
  if (!m) return 0;
  let p = m.voltageMode ? m.value / 12 : m.value;
  if (m.inverted) p = -p;
  return clampValue(p, -1, 1);
}
/** 馬達電壓輸出（set 模式以 power*12 換算，套用 inverted）。 */
function motorVoltage(snap: RuntimeSnapshot, canId: number): number {
  const m = snap.motors[String(canId)];
  if (!m) return 0;
  let v = m.voltageMode ? m.value : m.value * 12;
  if (m.inverted) v = -v;
  return clampValue(v, -12, 12);
}

export function isLegacyCalculateCode(code: string | null | undefined): boolean {
  if (!code) return false;
  return /\bcalculate\s*\(/.test(code) && !/\bclass\b/.test(code) &&
    !code.includes("SubsystemBase");
}

function createMapping(task: RobotTask, config: EngineConfig = getActiveEngineConfig()) {
  const tickSec = config.parameters?.tickSec || TICK_SEC;
  const metersPerTick = (Math.PI * (config.parameters?.wheelDiameterM || 0.1524)) /
    ((config.parameters?.encoderTicksPerRev || 2048) * (config.parameters?.gearRatio || 8.45));
  const can = (name, fallback) => {
    const id = config.motorCanIds?.[name];
    return Number.isInteger(id) ? id : fallback;
  };
  const dk = (name) => config.dashboardKeys?.[name] ?? name;
  const limelightTable = config.networkTables?.limelight || "limelight";
  const lessonId = task.lessonId;
  // 底盤姿態積分（robot-sim 座標：heading 順時針正、y 向南；
  // 對外 frame/dashboard 換算成 harness 座標：逆時針正、y 向北）。
  const pose = { x: 0, y: 0, headingCw: 0, vLeft: 0, vRight: 0, speed: 0, omegaCw: 0 };
  let robotX1d = 0;
  let robotV1d = 0;
  let flywheelPosRot = 0;
  let prevEncoderTicks: number | null = null;
  let prevGyroDeg: number | null = null;
  let lastAssembleTick = -1;
  let cachedWorld: WorldState | null = null;
  let prevMetrics: Record<string, number> = {};
  let fullHoldTicks = 0;
  let lastShotTick = -100;
  let maxShotTx = 0;
  let maxShotErr = 0;
  let shotRecorded = false;
  const extremes = { minX: 0, maxX: 0, maxBallX: 0 };

  function stepPose(left: number, right: number, leftBias: number, rightBias: number) {
    const k = 1 - Math.exp(-tickSec / 0.25);
    pose.vLeft += (left * 3.0 * leftBias - pose.vLeft) * k;
    pose.vRight += (right * 3.0 * rightBias - pose.vRight) * k;
    pose.speed = (pose.vLeft + pose.vRight) / 2;
    pose.omegaCw = clampValue((pose.vLeft - pose.vRight) / 0.6, -2.5, 2.5);
    pose.headingCw += pose.omegaCw * tickSec;
    pose.x += Math.cos(pose.headingCw) * pose.speed * tickSec;
    pose.y += Math.sin(pose.headingCw) * pose.speed * tickSec;
  }

  function driveEncoder(xMeters: number, vMps: number) {
    const rot = (xMeters / (Math.PI * (config.parameters?.wheelDiameterM || 0.1524))) * (config.parameters?.gearRatio || 8.45);
    const rpm = (vMps / (Math.PI * (config.parameters?.wheelDiameterM || 0.1524))) * (config.parameters?.gearRatio || 8.45) * 60;
    return {
      [can("leftDrive", 1)]: { position: rot, velocity: rpm },
      [can("rightDrive", 2)]: { position: rot, velocity: rpm },
    } as Record<number, { position: number; velocity: number }>;
  }

  function assemble(
    sensors: Record<string, number>,
    tick: number,
  ): WorldState {
    if (tick === lastAssembleTick && cachedWorld) return cachedWorld;
    lastAssembleTick = tick;
    const s = sensors;
    const dashboard: Record<string, unknown> = {};
    const networkTables: Record<string, Record<string, unknown>> = {};
    const digital: Record<number, boolean> = {};
    const axes: Record<number, number[]> = { 0: [0, 0, 0, 0, 0, 0] };
    const buttons: Record<number, boolean[]> = { 0: new Array(16).fill(false) };
    let encoderTicks = 0;
    let encoderRateTicks = 0;
    let gyroAngle = normalizeDeg((-pose.headingCw * 180) / Math.PI);
    let gyroRate = (-pose.omegaCw * 180) / Math.PI;
    let motorEncoders: Record<number, { position: number; velocity: number }> = {};
    const limelight = (tx: number, ty: number) => {
      networkTables[limelightTable] = { tx, ty, tv: 1 };
    };
    let color = { red: 0, green: 0, blue: 0, proximity: 0 };
    const flywheel = (rpm: number) => {
      motorEncoders[can("flywheel", 5)] = { position: flywheelPosRot, velocity: rpm };
    };

    switch (lessonId) {
      case "wpilib-2": {
        const x = 3 - (s.distanceToTarget || 0);
        dashboard[dk("TargetDistance")] = 3;
        encoderTicks = x / metersPerTick;
        encoderRateTicks = (s.speed || 0) / metersPerTick;
        motorEncoders = driveEncoder(x, s.speed || 0);
        break;
      }
      case "wpilib-3": {
        axes[0][1] = -(s.joyY || 0); // getLeftY 上推為負
        axes[0][4] = s.joyX || 0; // getRightX 右推為正
        dashboard[dk("WaypointIndex")] = prevMetrics.waypointsReached || 0;
        dashboard[dk("Distance")] = s.distance || 0;
        dashboard[dk("HeadingError")] = -(s.headingError || 0); // 逆時針正
        encoderTicks = pose.x / metersPerTick;
        encoderRateTicks = pose.speed / metersPerTick;
        motorEncoders = driveEncoder(pose.x, pose.speed);
        break;
      }
      case "sensors-1": {
        dashboard[dk("TargetDistance")] = s.targetMeters ?? 2.5;
        encoderTicks = s.encoderTicks || 0;
        encoderRateTicks =
          prevEncoderTicks == null || tick === 0
            ? 0
            : (encoderTicks - prevEncoderTicks) / tickSec;
        prevEncoderTicks = encoderTicks;
        motorEncoders = driveEncoder(
          encoderTicks * metersPerTick,
          encoderRateTicks * metersPerTick,
        );
        break;
      }
      case "sensors-3": {
        dashboard[dk("TargetAngle")] = -(s.targetDeg ?? 170); // -170（逆時針正）
        gyroAngle = -(s.gyroDeg || 0); // 起始 170
        gyroRate =
          prevGyroDeg == null || tick === 0
            ? 0
            : normalizeDeg(gyroAngle - prevGyroDeg) / tickSec;
        prevGyroDeg = gyroAngle;
        break;
      }
      case "sensors-2": {
        dashboard[dk("TargetDistance")] = s.target ?? 4;
        encoderTicks = (s.position || 0) / metersPerTick;
        encoderRateTicks = (s.velocity || 0) / metersPerTick;
        motorEncoders = driveEncoder(s.position || 0, s.velocity || 0);
        break;
      }
      case "ir-3": {
        dashboard[dk("BallDistance")] = s.ballDistance || 0;
        digital[1] = Boolean(s.hasBall);
        encoderTicks = robotX1d / metersPerTick;
        encoderRateTicks = robotV1d / metersPerTick;
        motorEncoders = driveEncoder(robotX1d, robotV1d);
        break;
      }
      case "command-1": {
        digital[0] = Boolean(s.sensorA);
        digital[2] = Boolean(s.incoming);
        dashboard[dk("BallsStored")] = s.ballsStored || 0;
        break;
      }
      case "command-2": {
        digital[1] = Boolean(s.hasBallAtIntake);
        digital[0] = Boolean(s.sensorA);
        dashboard[dk("BallsStored")] = s.ballsStored || 0;
        break;
      }
      case "ir-1": {
        dashboard[dk("TargetRpm")] = s.targetRpm ?? 3500;
        flywheel(s.currentRpm || 0);
        break;
      }
      case "command-3": {
        dashboard[dk("TargetRpm")] = s.targetRpm ?? 3500;
        dashboard[dk("BallsRemaining")] = s.ballsRemaining ?? 3;
        flywheel(s.currentRpm || 0);
        break;
      }
      case "sensors-4": {
        dashboard[dk("TargetRpm")] = 3500;
        dashboard[dk("BallsRemaining")] = prevMetrics.ballsRemaining ?? 2;
        limelight(s.tx || 0, s.ty ?? 6.2);
        flywheel(s.currentRpm || 0);
        break;
      }
      case "ir-2": {
        dashboard[dk("DistanceM")] = s.distanceM || 0;
        limelight(s.tx || 0, 6.2);
        flywheel(s.currentRpm || 0);
        break;
      }
      case "wpilib-1": {
        dashboard[dk("Distance")] = s.distance || 0;
        dashboard[dk("HeadingError")] = -(s.headingError || 0);
        dashboard[dk("WaypointIndex")] = s.waypointIndex || 0;
        dashboard[dk("BallsStored")] = s.ballsStored || 0;
        dashboard[dk("TargetRpm")] = 3500;
        encoderTicks = pose.x / metersPerTick;
        encoderRateTicks = pose.speed / metersPerTick;
        motorEncoders = driveEncoder(pose.x, pose.speed);
        flywheel(s.currentRpm || 0);
        break;
      }
      case "git-2": {
        buttons[0][1] = Boolean(s.buttonIntake); // A 鈕吸球
        buttons[0][2] = Boolean(s.buttonShoot); // B 鈕射球
        digital[1] = Boolean(s.hasBall);
        dashboard[dk("TargetRpm")] = 3500;
        limelight(s.tx || 0, 6.2);
        flywheel(s.currentRpm || 0);
        break;
      }
      case "ir-4": {
        dashboard[dk("Phase")] = s.phase || 0;
        dashboard[dk("Distance")] = s.distance || 0;
        dashboard[dk("HeadingError")] = -(s.headingError || 0);
        dashboard[dk("WaypointIndex")] = s.waypointIndex || 0;
        dashboard[dk("BallsStored")] = s.ballsStored || 0;
        dashboard[dk("TargetRpm")] = 3500;
        buttons[0][2] = Boolean(s.buttonShoot); // B 鈕射球
        limelight(s.tx || 0, 6.2);
        encoderTicks = pose.x / metersPerTick;
        encoderRateTicks = pose.speed / metersPerTick;
        motorEncoders = driveEncoder(pose.x, pose.speed);
        flywheel(s.currentRpm || 0);
        break;
      }
      case "router-1": {
        dashboard[dk("ControlPanelCurrentColor")] = s.currentColor || 0;
        dashboard[dk("ControlPanelTargetColor")] = s.targetColor ?? -1;
        dashboard[dk("ControlPanelRotations")] = s.rotations || 0;
        const rgb = [
          { red: 0.55, green: 0.12, blue: 0.1 },
          { red: 0.5, green: 0.42, blue: 0.08 },
          { red: 0.1, green: 0.2, blue: 0.55 },
          { red: 0.12, green: 0.5, blue: 0.18 },
        ][s.currentColor || 0] || { red: 0, green: 0, blue: 0 };
        color = { ...rgb, proximity: 1800 };
        break;
      }
      case "climber-1": {
        dashboard[dk("ClimberHeight")] = s.heightM || 0;
        dashboard[dk("ClimberCurrent")] = s.currentAmps || 0;
        gyroAngle = s.tiltDeg || 0;
        break;
      }
      case "vision-2": {
        networkTables[limelightTable] = {
          tx: s.tx || 0, ty: s.ty || 0, tv: s.tv || 0,
        };
        flywheel(s.currentRpm || 0);
        break;
      }
      case "turret-1": {
        dashboard[dk("TurretAngle")] = s.turretAngle || 0;
        dashboard[dk("TargetRpm")] = s.targetRpm ?? 3500;
        networkTables[limelightTable] = { tx: s.tx || 0, ty: 6.2, tv: 1 };
        flywheel(s.currentRpm || 0);
        break;
      }
      default:
        break;
    }

    cachedWorld = {
      timeSec: tick * tickSec,
      dashboard,
      networkTables,
      digital,
      encoders: { 0: { ticks: encoderTicks, rateTicks: encoderRateTicks } },
      gyro: { angle: gyroAngle, rate: gyroRate },
      axes,
      buttons,
      motorEncoders,
      color,
    };
    return cachedWorld;
  }

  function recordShot(sensors: Record<string, number>, tick: number, targetRpm: number) {
    if (tick - lastShotTick < 25) return;
    lastShotTick = tick;
    shotRecorded = true;
    maxShotTx = Math.max(maxShotTx, Math.abs(sensors.tx || 0));
    maxShotErr = Math.max(
      maxShotErr,
      Math.abs(targetRpm - (sensors.currentRpm || 0)),
    );
  }

  function mapOutput(
    snap: RuntimeSnapshot,
    sensors: Record<string, number>,
    tick: number,
  ): Record<string, number> {
    const s = sensors;
    // 物理左右輪：左 = CAN1 輸出；右側鏡像安裝，物理右輪 = -CAN2 輸出
    // （學員 setInverted(true) 後 arcadeDrive/同輸出才會直行）。
    const left = motorPower(snap, can("leftDrive", 1));
    const right = -motorPower(snap, can("rightDrive", 2));
    const driveAvg = (left + right) / 2;
    const turnZ = clampValue((right - left) / 2, -1, 1); // 逆時針正
    const intake = motorPower(snap, can("intake", 3));
    const indexer = motorPower(snap, can("indexer", 4));
    const indexerOn = indexer > 0.3;
    const voltage = motorVoltage(snap, can("flywheel", 5));
    const throttleTurn = {
      throttle: clampValue((left + right) / 2, -1, 1),
      turn: clampValue((left - right) / 2, -1, 1), // robot-sim turn 順時針正
    };

    switch (lessonId) {
      case "wpilib-2":
        stepPose(left, right, 0.995, 1.005);
        return { leftPower: left, rightPower: right };
      case "wpilib-3":
        stepPose(left, right, 0.99, 1.01);
        return { leftPower: left, rightPower: right };
      case "sensors-1":
      case "sensors-2":
        return { power: driveAvg };
      case "sensors-3":
        return { turn: -turnZ };
      case "ir-3": {
        const k = 1 - Math.exp(-tickSec / 0.25);
        robotV1d += (driveAvg * 3.0 - robotV1d) * k;
        robotX1d += robotV1d * tickSec;
        return { intakePower: intake, drivePower: driveAvg };
      }
      case "command-1":
        if ((s.ballsStored || 0) >= 5) {
          fullHoldTicks = intake > 0.3 ? 0 : fullHoldTicks + 1;
        }
        return { indexerPower: indexer, intakePower: intake };
      case "command-2":
        return { intakePower: intake, indexerPower: indexer };
      case "ir-1":
        return { voltage };
      case "command-3":
        if (indexerOn) recordShot(s, tick, s.targetRpm ?? 3500);
        return { voltage, feed: indexerOn ? 1 : 0 };
      case "sensors-4":
        if (indexerOn) recordShot(s, tick, 3500);
        return { turn: -turnZ, voltage, feed: indexerOn ? 1 : 0 };
      case "ir-2":
        if (indexerOn) {
          recordShot(s, tick, 2200 + 400 * (s.distanceM || 0));
        }
        return { turn: -turnZ, voltage, feed: indexerOn ? 1 : 0 };
      case "wpilib-1":
        stepPose(left, right, 0.99, 1.01);
        if (indexerOn) recordShot(s, tick, 3500);
        return {
          ...throttleTurn,
          intakePower: intake,
          voltage,
          feed: indexerOn ? 1 : 0,
        };
      case "git-2":
        // indexer 兼 feed：吸球完成當下不算射球，下一 tick 看到 hasBall
        // 後仍開著 indexer 才判定 feed（與伺服器 harness 相同）。
        if (indexerOn && s.hasBall) recordShot(s, tick, 3500);
        return {
          intakePower: intake,
          indexerPower: indexer,
          voltage,
          feed: indexerOn && s.hasBall ? 1 : 0,
          turn: -turnZ,
        };
      case "ir-4":
        stepPose(left, right, 0.99, 1.01);
        if (indexerOn) recordShot(s, tick, 3500);
        return {
          ...throttleTurn,
          intakePower: intake,
          indexerPower: indexer,
          voltage,
          feed: indexerOn ? 1 : 0,
        };
      case "router-1":
        return { routerPower: motorPower(snap, can("router", 6)) };
      case "climber-1":
        return {
          armPower: motorPower(snap, 10),
          leftWinchPower: motorPower(snap, can("climber", 7)),
          rightWinchPower: motorPower(snap, can("winch", 8)),
        };
      case "vision-2":
        return { turn: -turnZ, voltage, feed: indexerOn ? 1 : 0 };
      case "turret-1":
        return {
          turretPower: motorPower(snap, can("turret", 9)),
          voltage, feed: indexerOn ? 1 : 0,
        };
      default:
        return {};
    }
  }

  function frame(
    tick: number,
    sensors: Record<string, number>,
    metrics: Record<string, number>,
  ): SimTrajectoryFrame {
    const s = sensors;
    const m = metrics;
    prevMetrics = { ...prevMetrics, ...m };
    let x = 0;
    let y = 0;
    let headingDeg = normalizeDeg((-pose.headingCw * 180) / Math.PI);
    let ballsStored = 0;
    let rpm = s.currentRpm ?? m.rpm ?? 0;
    let tx = s.tx ?? m.tx ?? 0;
    let score = m.score || 0;
    let phase = s.phase ?? m.phase ?? 0;
    const extra: Record<string, number> = {};
    switch (lessonId) {
      case "wpilib-2":
        x = m.position ?? 3 - (s.distanceToTarget || 0);
        y = -pose.y;
        break;
      case "wpilib-3":
        x = pose.x;
        y = -pose.y;
        extra.waypointIndex = m.waypointsReached || 0;
        break;
      case "sensors-1":
        x = m.position ?? (s.encoderTicks || 0) * metersPerTick;
        headingDeg = 0;
        break;
      case "sensors-3":
        headingDeg = -(s.gyroDeg || 0);
        break;
      case "sensors-2":
        x = m.position ?? s.position ?? 0;
        headingDeg = 0;
        break;
      case "ir-3":
        x = robotX1d;
        headingDeg = 0;
        ballsStored = s.hasBall ? 1 : 0;
        extra.ballX = robotX1d + (s.ballDistance || 0);
        extremes.maxBallX = Math.max(extremes.maxBallX, extra.ballX);
        break;
      case "command-1":
      case "command-2":
        ballsStored = s.ballsStored ?? m.ballsStored ?? 0;
        x = ballsStored;
        headingDeg = 0;
        break;
      case "ir-1":
        headingDeg = 0;
        break;
      case "command-3":
        headingDeg = 0;
        ballsStored = s.ballsRemaining ?? m.ballsRemaining ?? 0;
        extra.hits = m.hits || 0;
        break;
      case "sensors-4":
        headingDeg = -tx;
        ballsStored = m.ballsRemaining ?? 2;
        extra.hits = m.hits || 0;
        break;
      case "ir-2":
        headingDeg = -tx;
        extra.distanceM = s.distanceM || 0;
        extra.targetRpm = 2200 + 400 * (s.distanceM || 0);
        extra.hits = m.hits || 0;
        break;
      case "wpilib-1":
        x = pose.x;
        y = -pose.y;
        ballsStored = s.ballsStored ?? m.ballsStored ?? 0;
        score = m.score || 0;
        extra.waypointIndex = s.waypointIndex ?? m.waypointIndex ?? 0;
        break;
      case "git-2":
        headingDeg = -tx;
        ballsStored = s.hasBall ? 1 : 0;
        extra.buttonIntake = s.buttonIntake || 0;
        extra.buttonShoot = s.buttonShoot || 0;
        break;
      case "ir-4":
        x = pose.x;
        y = -pose.y;
        ballsStored = s.ballsStored ?? m.ballsStored ?? 0;
        score = m.score || 0;
        phase = s.phase ?? m.phase ?? 0;
        extra.waypointIndex = s.waypointIndex ?? m.waypointIndex ?? 0;
        extra.buttonShoot = s.buttonShoot || 0;
        break;
      default:
        break;
    }
    extremes.minX = Math.min(extremes.minX, x);
    extremes.maxX = Math.max(extremes.maxX, x);
    if (rpm) flywheelPosRot += (rpm / 60) * tickSec;
    return {
      t: tick * tickSec,
      x, y, headingDeg, ballsStored, rpm, tx, score, phase,
      ...extra,
    };
  }

  function assertions(
    sensors: Record<string, number>,
    metrics: Record<string, number>,
    passed: boolean,
  ): SimAssertion[] {
    const s = sensors;
    const m = metrics;
    const list: SimAssertion[] = [];
    const add = (name: string, ok: boolean, detail: string) =>
      list.push({ name, passed: ok, detail });
    switch (lessonId) {
      case "wpilib-2": {
        const err = m.error ?? s.distanceToTarget ?? 0;
        add("停在目標 3m ±0.15m 內", Math.abs(err) <= 0.15,
          "最終位置 " + fmt(m.position ?? 3 - err, 2) + " m，誤差 " + fmt(err, 2) + " m（容差 ±0.15）");
        add("穩定停下（速度 < 0.08 m/s 持續 0.5 秒）", passed,
          "最終速度 " + fmt(s.speed || 0, 2) + " m/s");
        add("未衝出練習區", extremes.maxX <= 5 && extremes.minX >= -1,
          "位置範圍 " + fmt(extremes.minX, 2) + " .. " + fmt(extremes.maxX, 2) + " m（允許 -1..5）");
        break;
      }
      case "wpilib-3": {
        const reached = m.waypointsReached || 0;
        for (let i = 0; i < 3; i++) {
          add("到達路徑點 " + (i + 1) + "（0.35m 內）", reached > i,
            reached > i ? "已到達" : "未到達（共到達 " + reached + " / 3）");
        }
        break;
      }
      case "sensors-1": {
        const err = m.error ?? 0;
        add("停在 2.5m ±0.05m 內", Math.abs(err) <= 0.05,
          "最終位置 " + fmt(m.position || 0, 3) + " m，誤差 " + fmt(err, 3) +
            " m（容差 ±0.05），編碼器 " + Math.round(m.encoderTicks || s.encoderTicks || 0) + " tick");
        add("穩定停下（速度 < 0.05 m/s 持續 0.5 秒）", passed, "驗收判定以模擬結果為準");
        add("未衝出練習區", extremes.maxX <= 4 && extremes.minX >= -0.5,
          "位置範圍 " + fmt(extremes.minX, 2) + " .. " + fmt(extremes.maxX, 2) + " m（允許 -0.5..4）");
        break;
      }
      case "sensors-3": {
        const gyro = -(s.gyroDeg || 0);
        const err = normalizeDeg(-170 - gyro);
        add("轉到目標 -170° ±2°", Math.abs(err) <= 2,
          "最終角度 " + fmt(gyro, 1) + "°，正規化誤差 " + fmt(err, 1) + "°（容差 ±2）");
        add("走最短路徑（總轉角 ≤ 60°）", (m.totalRotationDeg || 0) <= 60,
          "總轉角 " + fmt(m.totalRotationDeg || 0, 0) + "°（上限 60°，最短約 20°）");
        add("穩定停下（持續 0.5 秒）", passed, "驗收判定以模擬結果為準");
        break;
      }
      case "sensors-2": {
        const err = m.error ?? 0;
        add("停在 4m ±0.03m 內", Math.abs(err) <= 0.03,
          "最終位置 " + fmt(m.position || 0, 3) + " m，誤差 " + fmt(err, 3) + " m（容差 ±0.03）");
        add("過衝 ≤ 0.3m", (m.overshoot || 0) <= 0.3,
          "過衝 " + fmt(m.overshoot || 0, 2) + " m（上限 0.3）");
        add("穩定停下（速度 < 0.08 m/s 持續 0.5 秒）", passed,
          "最終速度 " + fmt(s.velocity || 0, 3) + " m/s");
        add("未倒退出界", extremes.minX >= -1, "最小位置 " + fmt(extremes.minX, 2) + " m");
        break;
      }
      case "ir-3":
        add("成功吸入 1 顆球", Boolean(s.hasBall) || passed,
          s.hasBall ? "hasBallSensor = true" : "球距 " + fmt(s.ballDistance || 0, 2) + " m，尚未吸入");
        add("球未被推出練習區", extremes.maxBallX <= 5.5,
          "球最遠位置 " + fmt(extremes.maxBallX, 2) + " m（上限 5.5）");
        break;
      case "command-1":
        add("存滿 5 顆球", (m.ballsStored || 0) >= 5, "已存 " + (m.ballsStored || 0) + " / 5 顆");
        add("存滿後停下 intake 維持 4 秒", fullHoldTicks * tickSec >= 4 || passed,
          "停下確認約 " + fmt(fullHoldTicks * tickSec, 1) + " / 4.0 秒");
        add("未溢出", !m.overflow, m.overflow ? "存滿後又吸入一顆造成溢出" : "未溢出");
        break;
      case "command-2":
        add("連續存滿 5 顆球", (m.ballsStored || 0) >= 5, "已存 " + (m.ballsStored || 0) + " / 5 顆");
        add("未卡球（球在 intake 停滯 ≤ 2 秒）", (m.maxJamSec || 0) <= 2,
          "最長停滯 " + fmt(m.maxJamSec || 0, 1) + " 秒（上限 2.0）");
        break;
      case "ir-1": {
        const err = m.error ?? 3500 - (m.rpm || 0);
        add("飛輪到速 3500 ±50 RPM", Math.abs(err) <= 50,
          "最終轉速 " + Math.round(m.rpm || 0) + " RPM，誤差 " + Math.round(err) + "（容差 ±50）");
        add("穩定維持 1 秒", passed, "驗收判定以模擬結果為準");
        break;
      }
      case "command-3":
        add("3 球全部命中", (m.hits || 0) >= 3,
          "命中 " + (m.hits || 0) + " / 3 球（射出 " + (m.shots || 0) + " 球）");
        add("無打偏（射出時轉速誤差 ≤ 100 RPM）",
          (m.shots || 0) > 0 && m.shots === m.hits,
          (m.shots || 0) === 0
            ? "尚未射出任何球"
            : "射出 " + m.shots + " 球、命中 " + (m.hits || 0) + " 球");
        break;
      case "sensors-4":
        add("2 球全部命中", (m.hits || 0) >= 2,
          "命中 " + (m.hits || 0) + " / 2 球（射出 " + (m.shots || 0) + " 球）");
        add("射出時已對準（|tx| < 1°）", shotRecorded && maxShotTx < 1,
          shotRecorded
            ? "射出時最大 |tx| 約 " + fmt(maxShotTx, 2) + "°（上限 1）"
            : "尚未射出任何球，目前 tx = " + fmt(s.tx || 0, 1) + "°");
        add("射出時飛輪到速（誤差 ≤ 100 RPM）", shotRecorded && maxShotErr <= 100,
          shotRecorded
            ? "射出時最大轉速誤差約 " + Math.round(maxShotErr) + " RPM（上限 100）"
            : "尚未射出任何球");
        break;
      case "ir-2": {
        const labels = ["2.0m（目標 3000 RPM）", "3.5m（目標 3600 RPM）", "5.0m（目標 4200 RPM）"];
        for (let i = 0; i < 3; i++) {
          add("命中 " + labels[i], (m.hits || 0) > i,
            (m.hits || 0) > i ? "已命中" : "未命中（共命中 " + (m.hits || 0) + " / 3）");
        }
        add("未打偏（每距離只有 1 球）", (m.shots || 0) === (m.hits || 0),
          (m.shots || 0) === (m.hits || 0) ? "無打偏" : "有一球打偏");
        break;
      }
      case "wpilib-1":
        add("離開起始區（+5 分）", (m.waypointIndex || 0) >= 1,
          (m.waypointIndex || 0) >= 1 ? "已到達路徑點" : "距路徑點 " + fmt(s.distance || 0, 2) + " m");
        add("射進 3 球（每球 +4 分）", (m.hits || 0) >= 3, "射進 " + (m.hits || 0) + " / 3 球");
        add("撿到 2 球（每球 +2 分練習計分）", (m.collected || 0) >= 2,
          "撿到 " + (m.collected || 0) + " / 2 球");
        add("總分達標 19 / 21", (m.score || 0) >= 19,
          "得分 " + (m.score || 0) + " / 21（達標 19）");
        break;
      case "git-2":
        add("一鍵吸球成功（hasBall 曾為 true）",
          Boolean(s.hasBall) || (m.shots || 0) > 0,
          Boolean(s.hasBall) || (m.shots || 0) > 0 ? "已吸到球" : "尚未吸到球");
        add("一鍵瞄準射進 1 球", (m.hits || 0) >= 1,
          "命中 " + (m.hits || 0) + " / 1 球，tx = " + fmt(s.tx || 0, 1) + "°");
        add("未打偏", (m.shots || 0) === (m.hits || 0),
          (m.shots || 0) === (m.hits || 0) ? "無打偏" : "射偏（對準或到速條件未滿足就 feed）");
        break;
      case "ir-4":
        add("完成全部比賽階段（自動 + 手動兩輪）", (m.waypointIndex || 0) >= 6,
          "目前階段 " + (m.waypointIndex || 0) + " / 6");
        add("總分達標 21 / 25", (m.score || 0) >= 21,
          "得分 " + (m.score || 0) + " / 25（達標 21；自動進 " + (m.autoHits || 0) +
            " 球、手動進 " + (m.teleopHits || 0) + " 球）");
        break;
      case "router-1":
        add("旋轉控制 3–5 圈", (m.rotations || 0) >= 3 && (m.rotations || 0) <= 5.05,
          "已轉 " + fmt(m.rotations || 0, 2) + " 圈");
        add("位置控制對齊 FMS 顏色", passed,
          "目前顏色 " + (s.currentColor ?? 0) + "、指定 " + (s.targetColor ?? -1));
        break;
      case "climber-1":
        add("高度達 1.15m", (m.heightM || 0) >= 1.15,
          "高度 " + fmt(m.heightM || 0, 2) + " m");
        add("平衡 |傾斜| ≤3 度", Math.abs(m.tiltDeg || 0) <= 3,
          "傾斜 " + fmt(m.tiltDeg || 0, 1) + " 度");
        add("電流未超限", (m.currentAmps || 0) <= 55,
          "電流 " + Math.round(m.currentAmps || 0) + " A");
        break;
      case "vision-2":
        add("兩段距離命中", passed, "剩餘球數 " + (m.ballsRemaining ?? 2));
        add("tv 確認後射球", passed, "tv=" + (s.tv || 0) + "、tx=" + fmt(s.tx || 0, 1) + " 度");
        break;
      case "turret-1":
        add("砲塔兩方向命中", passed, "剩餘球數 " + (m.ballsRemaining ?? 2));
        add("未撞軟限位", Math.abs(m.turretAngle || 0) < 120,
          "砲塔角度 " + fmt(m.turretAngle || 0, 0) + " 度");
        break;
      default:
        add("驗收判定", passed, passed ? "通過" : "未通過");
        break;
    }
    return list;
  }

  return { assemble, mapOutput, frame, assertions };
}

// ---------- 執行器（Worker 隔離 / in-process 測試） ----------

interface RuntimeAdapter {
  init(js: string, world: WorldState): Promise<RuntimeSnapshot>;
  tick(world: WorldState): Promise<RuntimeSnapshot>;
  terminate(): void;
}

function abortError(): Error {
  const err = new Error("已停止執行。");
  err.name = "AbortError";
  return err;
}

async function runWithAdapter(
  task: RobotTask,
  code: string,
  adapter: RuntimeAdapter,
  reason?: string,
  config: EngineConfig = getActiveEngineConfig(),
): Promise<SimRunResult> {
  const startedAt = Date.now();
  const base: SimRunResult = {
    ok: false,
    passed: false,
    message: "",
    metrics: {},
    assertions: [],
    trajectory: [],
    dashboard: {},
    log: [],
    mode: "fallback",
    ...(reason ? { reason } : {}),
  };
  let transpiled: TranspiledHarnessCode;
  try {
    transpiled = transpileHarnessJava(code, config);
  } catch (err) {
    return {
      ...base,
      message: "程式編譯失敗（備援模式）",
      compileError: err instanceof Error ? err.message : String(err),
    };
  }
  const state = task.create();
  const mapping = createMapping(task, config);
  const trajectory: SimTrajectoryFrame[] = [];
  let snapshot: RuntimeSnapshot = { motors: {}, dashboard: {}, log: [] };
  try {
    const initialSensors = state.sensors();
    trajectory.push(mapping.frame(0, initialSensors, {}));
    snapshot = await adapter.init(
      transpiled.js,
      mapping.assemble(initialSensors, 0),
    );
    const maxTicks = Math.ceil(task.timeoutSec / (config.parameters?.tickSec || TICK_SEC)) + 50;
    for (let tick = 0; tick < maxTicks; tick++) {
      if (Date.now() - startedAt > 30000) {
        return {
          ...base,
          message: "備援執行逾時（>30 秒），可能有無窮迴圈；periodic() 每次呼叫應快速返回。",
          trajectory,
          dashboard: snapshot.dashboard,
          log: snapshot.log,
        };
      }
      const sensors = state.sensors();
      snapshot = await adapter.tick(mapping.assemble(sensors, tick));
      const output = mapping.mapOutput(snapshot, sensors, tick);
      const step = state.step(output);
      const afterSensors = state.sensors();
      trajectory.push(
        mapping.frame(tick + 1, afterSensors, step.metrics || {}),
      );
      if (step.done) {
        return {
          ...base,
          ok: true,
          passed: step.passed,
          message: step.message,
          metrics: {
            ...(step.metrics || {}),
            wallTimeMs: Date.now() - startedAt,
          },
          assertions: mapping.assertions(
            afterSensors,
            step.metrics || {},
            step.passed,
          ),
          trajectory,
          dashboard: snapshot.dashboard,
          log: snapshot.log,
        };
      }
    }
    return {
      ...base,
      message: "備援執行超過情境時間上限仍未結束。",
      trajectory,
      dashboard: snapshot.dashboard,
      log: snapshot.log,
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") throw err;
    const raw = err instanceof Error ? err.message : String(err);
    const isInit = trajectory.length <= 1;
    return {
      ...base,
      message: isInit ? "程式編譯/初始化失敗（備援模式）" : "學員程式執行例外",
      ...(isInit ? { compileError: translateHarnessError(raw) } : {}),
      trajectory,
      dashboard: snapshot.dashboard,
      log: [...snapshot.log, translateHarnessError(raw)],
    };
  } finally {
    adapter.terminate();
  }
}

class WorkerAdapter implements RuntimeAdapter {
  private worker: Worker | null = null;
  private seq = 0;
  private pending = new Map<
    number,
    { resolve: (v: RuntimeSnapshot) => void; reject: (e: Error) => void }
  >();
  private initWaiter: {
    resolve: (v: RuntimeSnapshot) => void;
    reject: (e: Error) => void;
  } | null = null;
  private blobUrl: string | null = null;
  private signal?: AbortSignal;
  private onAbort: () => void;

  constructor(signal?: AbortSignal) {
    this.signal = signal;
    this.onAbort = () => {
      const err = abortError();
      if (this.initWaiter) this.initWaiter.reject(err);
      this.pending.forEach((p) => p.reject(err));
      this.pending.clear();
      this.terminate();
    };
    if (signal) {
      if (signal.aborted) this.onAbort();
      else signal.addEventListener("abort", this.onAbort, { once: true });
    }
  }

  // 學員 JS 嵌入 Worker 原始碼（免 eval，見 buildHarnessFallbackWorkerSource），
  // 因此 Worker 在 init 拿到轉譯結果後才建立。
  private startWorker(js: string): Worker {
    const blob = new Blob([buildHarnessFallbackWorkerSource(js)], {
      type: "text/javascript",
    });
    this.blobUrl = URL.createObjectURL(blob);
    const worker = new Worker(this.blobUrl);
    this.worker = worker;
    worker.onmessage = (e: MessageEvent) => {
      const msg = e.data || {};
      if (msg.type === "ready" && this.initWaiter) {
        this.initWaiter.resolve(msg.snapshot);
        this.initWaiter = null;
      } else if (msg.type === "output") {
        const p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          p.resolve(msg.snapshot);
        }
      } else if (msg.type === "error") {
        const err = new Error(msg.message || "程式執行錯誤");
        if (this.initWaiter) {
          this.initWaiter.reject(err);
          this.initWaiter = null;
        } else if (msg.id != null) {
          const p = this.pending.get(msg.id);
          if (p) {
            this.pending.delete(msg.id);
            p.reject(err);
          }
        }
      }
    };
    worker.onerror = () => {
      // init 前 onerror 多半是學員 JS 語法錯誤導致 Worker 解析失敗
      // （嵌入式原始碼拿不到引擎行號），給中文編譯錯誤提示。
      const err = new Error(
        this.initWaiter
          ? "程式編譯錯誤：語法不正確，請檢查括號、分號與寫法是否符合 starter 形狀。"
          : "程式執行環境錯誤，已停止。",
      );
      if (this.initWaiter) this.initWaiter.reject(err);
      this.pending.forEach((p) => p.reject(err));
      this.pending.clear();
    };
    return worker;
  }

  init(js: string, world: WorldState): Promise<RuntimeSnapshot> {
    if (this.signal?.aborted) return Promise.reject(abortError());
    return new Promise<RuntimeSnapshot>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.terminate();
        reject(
          new Error(
            "程式初始化逾時（欄位初始值或建構子可能有無限迴圈），已停止。",
          ),
        );
      }, 2000);
      this.initWaiter = {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      };
      this.startWorker(js).postMessage({ type: "init", world });
    });
  }

  tick(world: WorldState): Promise<RuntimeSnapshot> {
    if (this.signal?.aborted) return Promise.reject(abortError());
    const id = ++this.seq;
    return new Promise<RuntimeSnapshot>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.terminate();
        reject(
          new Error(
            "程式執行逾時，已強制停止——檢查 periodic() 裡是不是有無限迴圈（while 條件永遠成立）。",
          ),
        );
      }, 500);
      this.pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      if (!this.worker) { reject(new Error("程式尚未初始化，請重新執行驗收。")); return; }
      this.worker.postMessage({ type: "tick", id, world });
    });
  }

  terminate(): void {
    try { this.worker?.terminate(); } catch { /* 已終止 */ }
    try { if (this.blobUrl) URL.revokeObjectURL(this.blobUrl); } catch { /* 已釋放 */ }
    if (this.signal) this.signal.removeEventListener("abort", this.onAbort);
  }
}

/**
 * 瀏覽器備援執行：學員程式在 Web Worker 隔離執行（無限迴圈逾時
 * terminate），主執行緒以 robot-sim 情境步進。signal 可中止執行。
 */
export async function runHarnessFallback(
  task: RobotTask,
  code: string,
  options?: { signal?: AbortSignal; reason?: string; config?: EngineConfig },
): Promise<SimRunResult> {
  if (typeof Worker === "undefined" || typeof Blob === "undefined") {
    throw new Error("這個瀏覽器不支援背景執行程式，請改用最新版 Chrome、Edge 或 Safari 再試。");
  }
  return runWithAdapter(
    task,
    code,
    new WorkerAdapter(options?.signal),
    options?.reason,
    options?.config,
  );
}

/**
 * In-process 版本：只供 Node 測試（scripts/test-harness-fallback.mjs）
 * 驗證映射與判定；學員程式直接在本程序執行、無隔離，瀏覽器頁面
 * 不可使用（請用 runHarnessFallback）。
 */
export async function runHarnessFallbackInProcess(
  task: RobotTask,
  code: string,
  options?: { reason?: string; config?: EngineConfig },
): Promise<SimRunResult> {
  let runtime: ReturnType<typeof createStudentRuntime> | null = null;
  const adapter: RuntimeAdapter = {
    init: async (js, world) => {
      // Node 無 CSP，測試在此組 factory；瀏覽器端走嵌入式 Worker 原始碼。
      const factory = new Function(HARNESS_STUDENT_PARAM_NAMES.join(","), js);
      runtime = createStudentRuntime(factory);
      return runtime.init(null, world);
    },
    tick: async (world) => {
      if (!runtime) throw new Error("程式尚未初始化，請重新執行驗收。");
      return runtime.tick(world);
    },
    terminate: () => {},
  };
  return runWithAdapter(task, code, adapter, options?.reason, options?.config);
}

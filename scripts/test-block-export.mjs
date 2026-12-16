// 積木式組裝匯出測試：勾選部件、固定/砲塔擇一、未選不產生、CAN 衝突擋下。
import { readFileSync } from "node:fs";
import {
  EXPORT_BLOCKS, buildBlockProjectFiles, verifyBlockAssembly,
} from "../src/lib/wpilib-export.ts";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  if (ok) { pass++; console.log("  ✓ " + name); }
  else { fail++; console.log("  ✗ " + name + " — " + detail); }
};
const ref = (id) => readFileSync("server/harness/tests/" + id + "/reference.java", "utf8");
const codes = {
  "ir-1": ref("ir-1"), "command-3": ref("command-3"),
  "router-1": ref("router-1"), "climber-1": ref("climber-1"),
  "vision-2": ref("vision-2"), "turret-1": ref("turret-1"),
  "ir-4": ref("ir-4"),
};
const sel = (on) => Object.fromEntries(EXPORT_BLOCKS.map((b) => [b.id, on.includes(b.id)]));

// 固定版 + router + climber（無整合）：檔案齊、無 Turret、驗證通過
let files = buildBlockProjectFiles(
  sel(["drivetrain", "intake-indexer", "shooter-fixed", "router", "climber"]), codes, "測試");
let paths = files.map((f) => f.path);
check("勾選部件檔案產生", paths.some((p) => p.endsWith("ControlPanelSubsystem.java")) &&
  paths.some((p) => p.endsWith("ClimberSubsystem.java")) &&
  paths.some((p) => p.endsWith("ShooterSubsystem.java")), paths.join(","));
check("未選砲塔不產生檔案", !paths.some((p) => p.endsWith("TurretSubsystem.java")));
check("組裝清單產生", paths.some((p) => p.includes("組裝清單")));
check("固定版組裝驗證通過", verifyBlockAssembly(files).length === 0,
  verifyBlockAssembly(files).join(";"));

// 砲塔版（無整合、無固定）：有 Turret、無 Shooter 檔
files = buildBlockProjectFiles(sel(["drivetrain", "shooter-turret"]), codes);
paths = files.map((f) => f.path);
check("砲塔版檔案產生且固定版不產生",
  paths.some((p) => p.endsWith("TurretSubsystem.java")) &&
  !paths.some((p) => p.endsWith("ShooterSubsystem.java")), paths.join(","));
check("砲塔版驗證通過", verifyBlockAssembly(files).length === 0,
  verifyBlockAssembly(files).join(";"));

// 砲塔 + 整合 RobotProgram 同時實例化：CAN 4/5 重複被擋
files = buildBlockProjectFiles(sel(["shooter-turret", "integration"]), codes);
const issues = verifyBlockAssembly(files);
check("砲塔+整合 CAN 衝突被擋", issues.length > 0 && issues.join("").includes("CAN"),
  issues.join(";"));

// 只勾 router：不產生底盤骨架實例
files = buildBlockProjectFiles(sel(["router"]), codes);
const container = files.find((f) => f.path.endsWith("RobotContainer.java"));
check("只勾轉盤時 RobotContainer 只實例化轉盤",
  container.content.includes("new ControlPanelSubsystem()") &&
  !container.content.includes("new DriveSubsystem()"), container.content.slice(0, 200));

console.log("\n共 " + (pass + fail) + " 項，通過 " + pass + "、失敗 " + fail + "。");
process.exit(fail ? 1 : 0);

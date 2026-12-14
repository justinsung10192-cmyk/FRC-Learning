// 模擬器註冊表（2026-12-14）：課程 simId → 元件。課程內容檔以 simId 指定，
// 未知 simId 由課程頁顯示「模擬器準備中」並提供簽核備援，不假裝有驗收。
import type { ComponentType } from "react";
import type { SimId, SimProps } from "./sim-logic";
import { CaliperSim, MicrometerSim } from "./measurement";
import { DrillTapSim, MaterialToolSim, SafetyHazardSim } from "./machining-sims";
import {
  AssemblyInterferenceSim,
  ExtrudePreviewSim,
  SketchConstraintSim,
} from "./fusion-sims";

export const SIM_COMPONENTS: Record<SimId, ComponentType<SimProps>> = {
  caliper: CaliperSim,
  micrometer: MicrometerSim,
  "drill-tap": DrillTapSim,
  "safety-hazard": SafetyHazardSim,
  "material-tool": MaterialToolSim,
  "sketch-constraint": SketchConstraintSim,
  "extrude-preview": ExtrudePreviewSim,
  "assembly-interference": AssemblyInterferenceSim,
};

export const SIM_LABELS: Record<SimId, string> = {
  caliper: "游標卡尺量測",
  micrometer: "千分尺讀數",
  "drill-tap": "鑽孔攻牙與轉速進給",
  "safety-hazard": "加工區找危險",
  "material-tool": "材料刀具配對",
  "sketch-constraint": "草圖約束與尺寸驅動",
  "extrude-preview": "拉伸/旋轉預覽",
  "assembly-interference": "組裝干涉檢查",
};

export type { SimId, SimProps } from "./sim-logic";
export { isSimId, SIM_IDS } from "./sim-logic";

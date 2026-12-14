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
import {
  BracketHoleSim,
  DrawingViewsSim,
  ExportFormatSim,
  FeatureFilletSim,
  FrcDesignSim,
  GearMeshSim,
  ShaftFitSim,
  SheetMetalBendSim,
  SketchBasicsSim,
} from "./fusion-sims2";
import {
  PPEEmergencySim,
  ToleranceJudgeSim,
  HandToolSim,
  CounterboreCountersinkSim,
  SheetCuttingSim,
  LatheTurningSim,
  MillingDirectionSim,
  ProcessPlanningSim,
  QualityInspectionSim,
} from "./machining-sims2";

export const SIM_COMPONENTS: Record<SimId, ComponentType<SimProps>> = {
  caliper: CaliperSim,
  micrometer: MicrometerSim,
  "drill-tap": DrillTapSim,
  "safety-hazard": SafetyHazardSim,
  "material-tool": MaterialToolSim,
  "sketch-constraint": SketchConstraintSim,
  "extrude-preview": ExtrudePreviewSim,
  "assembly-interference": AssemblyInterferenceSim,
  "sketch-basics": SketchBasicsSim,
  "feature-fillet": FeatureFilletSim,
  "shaft-fit": ShaftFitSim,
  "bracket-hole-layout": BracketHoleSim,
  "sheet-metal-bend": SheetMetalBendSim,
  "gear-mesh": GearMeshSim,
  "drawing-views": DrawingViewsSim,
  "export-format": ExportFormatSim,
  "frc-design-check": FrcDesignSim,
  "ppe-emergency": PPEEmergencySim,
  "tolerance-judge": ToleranceJudgeSim,
  "hand-tool": HandToolSim,
  "counterbore-countersink": CounterboreCountersinkSim,
  "sheet-cutting": SheetCuttingSim,
  "lathe-turning": LatheTurningSim,
  "milling-direction": MillingDirectionSim,
  "process-planning": ProcessPlanningSim,
  "quality-inspection": QualityInspectionSim,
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
  "sketch-basics": "草圖入門：平面/原點/單位",
  "feature-fillet": "特徵參數：圓角/抽殼/陣列",
  "shaft-fit": "軸與軸套配合",
  "bracket-hole-layout": "支架孔位佈局",
  "sheet-metal-bend": "鈑金折彎展開",
  "gear-mesh": "齒輪嚙合：模數/齒數/中心距",
  "drawing-views": "三視圖對應與標註判讀",
  "export-format": "輸出格式與單位檢查",
  "frc-design-check": "FRC 規範：皮帶中心距/格線/板厚",
  "ppe-emergency": "PPE 與緊急處置",
  "tolerance-judge": "公差帶判定與量具選用",
  "hand-tool": "手工具選用與銼削方向",
  "counterbore-countersink": "沉孔與沉頭選刀",
  "sheet-cutting": "板材排版與鋸切下料",
  "lathe-turning": "車床轉速進給與表面粗糙度",
  "milling-direction": "銑床順逆銑與夾持",
  "process-planning": "依圖排工序",
  "quality-inspection": "品檢判定與高度規",
};

export type { SimId, SimProps } from "./sim-logic";
export { isSimId, SIM_IDS } from "./sim-logic";

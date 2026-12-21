// 互動課 registry（階段 1-6 全 41 課，含網路資源 3 課）：lessonId -> lazy 元件。
// 後續階段新增課只需在此登記，LessonPage 自動套用互動版課文區。
import { lazy, type ComponentType } from "react";
import { withChunkRecovery } from "@/lib/chunk-recovery";
import type { InteractiveLessonProps } from "./scaffold";

type InteractiveComponent = ComponentType<InteractiveLessonProps>;

const lazyLesson = (
  factory: () => Promise<{ default: InteractiveComponent }>,
): InteractiveComponent => lazy(withChunkRecovery(factory));

export const INTERACTIVE_LESSONS: Record<string, InteractiveComponent> = {
  "java-1a": lazyLesson(() => import("./Java1aLesson")),
  "java-1": lazyLesson(() => import("./Java1Lesson")),
  "java-2a": lazyLesson(() => import("./Java2aLesson")),
  "java-2": lazyLesson(() => import("./Java2Lesson")),
  "java-3a": lazyLesson(() => import("./Java3aLesson")),
  "java-3": lazyLesson(() => import("./Java3Lesson")),
  "java-4a": lazyLesson(() => import("./Java4aLesson")),
  "java-4": lazyLesson(() => import("./Java4Lesson")),
  "git-1a": lazyLesson(() => import("./Git1aLesson")),
  "git-1b": lazyLesson(() => import("./Git1bLesson")),
  "git-1": lazyLesson(() => import("./Git1Lesson")),
  "resources-1": lazyLesson(() => import("./Resources1Lesson")),
  "wpilib-2a": lazyLesson(() => import("./Wpilib2aLesson")),
  "wpilib-2": lazyLesson(() => import("./Wpilib2Lesson")),
  "wpilib-3": lazyLesson(() => import("./Wpilib3Lesson")),
  "sensors-1": lazyLesson(() => import("./Sensors1Lesson")),
  "sensors-3": lazyLesson(() => import("./Sensors3Lesson")),
  "sensors-2a": lazyLesson(() => import("./Sensors2aLesson")),
  "sensors-2": lazyLesson(() => import("./Sensors2Lesson")),
  "resources-2": lazyLesson(() => import("./Resources2Lesson")),
  "ir-3": lazyLesson(() => import("./Ir3Lesson")),
  "command-1a": lazyLesson(() => import("./Command1aLesson")),
  "command-1": lazyLesson(() => import("./Command1Lesson")),
  "command-2a": lazyLesson(() => import("./Command2aLesson")),
  "command-2": lazyLesson(() => import("./Command2Lesson")),
  "ir-1a": lazyLesson(() => import("./Ir1aLesson")),
  "ir-1": lazyLesson(() => import("./Ir1Lesson")),
  "command-3": lazyLesson(() => import("./Command3Lesson")),
  "sensors-4a": lazyLesson(() => import("./Sensors4aLesson")),
  "sensors-4": lazyLesson(() => import("./Sensors4Lesson")),
  "ir-2": lazyLesson(() => import("./Ir2Lesson")),
  "wpilib-1a": lazyLesson(() => import("./Wpilib1aLesson")),
  "wpilib-1": lazyLesson(() => import("./Wpilib1Lesson")),
  "resources-3": lazyLesson(() => import("./Resources3Lesson")),
  "git-2": lazyLesson(() => import("./Git2Lesson")),
  "ir-4a": lazyLesson(() => import("./Ir4aLesson")),
  "ir-4": lazyLesson(() => import("./Ir4Lesson")),
  "router-1": lazyLesson(() => import("./Router1Lesson")),
  "climber-1": lazyLesson(() => import("./Climber1Lesson")),
  "vision-2": lazyLesson(() => import("./Vision2Lesson")),
  "turret-1": lazyLesson(() => import("./Turret1Lesson")),
};

export function getInteractiveLesson(lessonId: string): InteractiveComponent | null {
  return INTERACTIVE_LESSONS[lessonId] ?? null;
}

import type { ComponentType } from "react";
import type { WorldId } from "@/lib/archive/worlds";
import BrickStage from "./BrickStage";
import type { StageProps } from "./stage";

/** Fertige Welten. Akt 2 bis 4 hier eintragen, sobald ihre Bühne steht. */
const STAGES: Partial<Record<WorldId, ComponentType<StageProps>>> = {
  stein: BrickStage,
};

/** Welt, in der ein Projekt heute tatsächlich erscheint */
export const shownWorld = (w: WorldId): WorldId => (STAGES[w] ? w : "stein");
export const stageFor = (w: WorldId): ComponentType<StageProps> => STAGES[shownWorld(w)]!;

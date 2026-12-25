import type * as THREE from "three";
import type { Project } from "@/lib/archive/projects";

/** Was jede Herkunftswelt bekommt, um ein ausgewähltes Projekt in ihrem Stil auf die Bühne zu bringen. */
export type StageProps = {
  project: Project;
  /** Lage der Tafel in der Nische (Breite 1, x rechts, y oben, z zum Betrachter) */
  from: THREE.Matrix4;
  /** false: zurück in die Nische fliegen, danach onGone aufrufen */
  open: boolean;
  /** true: Bild scharf zeigen statt im Stil der Welt */
  sharp: boolean;
  /** Entfernung, bis zu der alles zur Bühne gehört (ohne Stich-Konturen), 0 = leer */
  depth: React.RefObject<number>;
  /** Übergänge ohne Flug zeigen */
  calm: boolean;
  onGone: () => void;
};

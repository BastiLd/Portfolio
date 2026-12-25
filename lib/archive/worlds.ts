/**
 * Die Herkunftswelten der Projekte (Akte 1 bis 4). Wählt man im Archiv ein Projekt aus,
 * erscheint es im Stil seiner Welt, während der Turm ein Kupferstich bleibt.
 *
 * Neue Welt anschließen (z. B. wenn Akt 2 fertig ist):
 *   1. Bühne bauen, die StageProps aus components/archive/stage.ts erfüllt
 *   2. sie in components/archive/stages.ts eintragen
 * Bis dahin zeigt die Steine-Welt aus Akt 1 das Projekt.
 */
export type WorldId = "stein" | "aquarell" | "zine" | "akt4";

export const WORLDS: Record<WorldId, { act: number; name: string }> = {
  stein: { act: 1, name: "Klemmbaustein" },
  aquarell: { act: 2, name: "Aquarell" },
  zine: { act: 3, name: "Zine" },
  akt4: { act: 4, name: "Akt 4" },
};

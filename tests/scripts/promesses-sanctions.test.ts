import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MIN_ORGANISATIONS, MIN_VESSELS } from "../../etl/sanctions/build";

// Promesses ajoutées le 07.12.2026 : la liste des sanctions servie reste à jour et garde un volume plausible.
// Les assouplir ou les retirer est F7 (BOUTON) : ce test le rend visible dans un diff.
describe("promesses publiques : liste des sanctions", () => {
  const spec = JSON.parse(readFileSync(new URL("../../scripts/promesses/promesses.json", import.meta.url), "utf8"));
  const promesse = (id: string) => spec.promesses.find((p: { id: string }) => p.id === id);

  it("lit la route publique des sanctions", () => {
    expect(spec.catalogues.sanctions).toBe("https://www.openswissdata.com/api/v1/sanctions");
  });

  it("exige une liste à jour et les planchers de la collecte", () => {
    expect(promesse("sanctions-a-jour")).toMatchObject({ catalogue: "sanctions", champ: "status", op: "==", valeur: "current" });
    expect(promesse("sanctions-organisations")).toMatchObject({ catalogue: "sanctions", champ: "entries.organisations", op: ">=", valeur: MIN_ORGANISATIONS });
    expect(promesse("sanctions-bateaux")).toMatchObject({ catalogue: "sanctions", champ: "entries.vessels", op: ">=", valeur: MIN_VESSELS });
  });
});

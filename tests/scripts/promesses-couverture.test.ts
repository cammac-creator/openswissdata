import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { couvertureTenue } from "../../scripts/promesses/couverture.mjs";

// Décision d6 de Claude-Alain (16.10.2026) : la promesse finma-historique suit la fenêtre glissante au lieu
// d'un seuil fixe de 61 versions, rouge à tort depuis le 13.10 (60 versions servies, aucune perte).
// Valeurs servies le 16.10.2026 : du 2026-07-17 au 2026-10-16, 60 versions, un trou de 32 jours.
const REGLE = { tolerance_jours: 3, fenetre_min_jours: 85, trous_connus: [{ from: "2026.08.24", to: "2026.09.25" }] };
const SERVI = {
  available_from: "2026-07-17",
  available_until: "2026-10-16",
  snapshots: 60,
  gaps: [{ from: "2026.08.24", to: "2026.09.25", days: 32 }],
};

describe("couvertureTenue : historique FINMA à fenêtre glissante", () => {
  it("tient avec les valeurs servies le 16.10.2026", () => {
    expect(couvertureTenue(SERVI, REGLE)).toEqual({ ok: true, detail: "60 versions pour 58 attendues" });
  });

  it("rougit quand des versions disparaissent sans trou déclaré", () => {
    const r = couvertureTenue({ ...SERVI, snapshots: 57 }, REGLE);
    expect(r.ok).toBe(false);
    expect(r.detail).toContain("57 versions pour 58 attendues");
  });

  it("rougit quand l'historique raccourcit (ce que le seuil fixe attrapait)", () => {
    const r = couvertureTenue({ ...SERVI, available_from: "2026-09-25", snapshots: 22, gaps: [] }, REGLE);
    expect(r.ok).toBe(false);
    expect(r.detail).toContain("fenêtre de 21 jours");
  });

  it("tient quand le début de la fenêtre tombe dans le trou (version d'avant le trou gardée par la collecte)", () => {
    // 30.11 : la collecte garde la dernière version avant la limite des 90 jours, le 24.08.
    const r = couvertureTenue({ available_from: "2026-08-24", available_until: "2026-11-30", snapshots: 68, gaps: SERVI.gaps }, REGLE);
    expect(r.ok).toBe(true);
  });

  it("rougit sur un nouveau trou, même quand le trou connu est sorti de la fenêtre (relecture du 16.10.2026)", () => {
    // 14.02.2027 : nouveau trou de 41 jours, 52 versions sur 91 jours ; l'ancien seuil fixe rougissait aussi.
    const r = couvertureTenue({ available_from: "2026-11-15", available_until: "2027-02-14", snapshots: 52, gaps: [{ from: "2026.12.10", to: "2027.01.20", days: 41 }] }, REGLE);
    expect(r.ok).toBe(false);
    expect(r.detail).toContain("52 versions pour 89 attendues");
    // Un nouveau trou dans la fenêtre du trou connu n'est pas excusé non plus.
    expect(couvertureTenue({ ...SERVI, snapshots: 55, gaps: [...SERVI.gaps, { from: "2026.10.05", to: "2026.10.11", days: 6 }] }, REGLE).ok).toBe(false);
  });

  it("refuse une donnée illisible ou une règle mal écrite", () => {
    expect(couvertureTenue(undefined, REGLE).ok).toBe(false);
    expect(couvertureTenue({ ...SERVI, gaps: [{ days: "32" }] }, REGLE).ok).toBe(false);
    expect(couvertureTenue({ ...SERVI, available_until: "pas une date" }, REGLE).ok).toBe(false);
    expect(couvertureTenue(SERVI, { tolerance_jours: -1, fenetre_min_jours: 85 }).ok).toBe(false);
    expect(couvertureTenue(SERVI, undefined).ok).toBe(false);
    expect(couvertureTenue(SERVI, { tolerance_jours: 3, fenetre_min_jours: 85 }).ok).toBe(false);   // trous connus absents
    expect(couvertureTenue(SERVI, { ...REGLE, trous_connus: [{ from: "pas une date", to: "2026.09.25" }] }).ok).toBe(false);
  });
});

// Décision de Claude-Alain du 04.12.2026 (F7 accordé, option « Excuser ces quatre jours, par leur date ») :
// quatre jours isolés sans version sont connus et nommés ; la marge de trois reste pour tout nouveau jour manqué.
// 12.10 et 23.10 : la source a mal répondu ; 18.11 : échec d'installation avant la collecte ; 02.12 : aucun
// passage lancé ce jour-là. Valeurs servies le 04.12.2026 : du 2026-08-24 au 2026-12-04, 68 versions.
describe("couvertureTenue : jours isolés manqués connus (décision du 04.12.2026)", () => {
  const JOURS = ["2026.10.12", "2026.10.23", "2026.11.18", "2026.12.02"];
  const REGLE_JOURS = { ...REGLE, jours_manques_connus: JOURS };
  const SERVI_0412 = { available_from: "2026-08-24", available_until: "2026-12-04", snapshots: 68, gaps: SERVI.gaps };

  it("sans les jours nommés, les valeurs du 04.12.2026 sont rouges (l'alerte de nuit des 3 et 4.12)", () => {
    const r = couvertureTenue(SERVI_0412, REGLE);
    expect(r.ok).toBe(false);
    expect(r.detail).toContain("68 versions pour 69 attendues");
  });

  it("avec les quatre jours nommés, les valeurs du 04.12.2026 tiennent", () => {
    expect(couvertureTenue(SERVI_0412, REGLE_JOURS)).toEqual({ ok: true, detail: "68 versions pour 65 attendues" });
  });

  it("garde la marge de trois pour les nouveaux jours manqués : rouge au quatrième", () => {
    expect(couvertureTenue({ ...SERVI_0412, snapshots: 65 }, REGLE_JOURS).ok).toBe(true);
    const r = couvertureTenue({ ...SERVI_0412, snapshots: 64 }, REGLE_JOURS);
    expect(r.ok).toBe(false);
    expect(r.detail).toContain("64 versions pour 65 attendues");
    expect(r.detail).toContain("4 jours isolés connus");
  });

  it("n'excuse un jour nommé que tant qu'il est dans la fenêtre servie", () => {
    // 11.01.2027 : la fenêtre part du 13.10 ; le 12.10 en est sorti, trois jours nommés restent (91 jours couverts).
    const fenetre = { available_from: "2026-10-13", available_until: "2027-01-11", gaps: [] };
    expect(couvertureTenue({ ...fenetre, snapshots: 85 }, REGLE_JOURS)).toEqual({ ok: true, detail: "85 versions pour 85 attendues" });
    expect(couvertureTenue({ ...fenetre, snapshots: 84 }, REGLE_JOURS).ok).toBe(false);
    // Un jour nommé qui serait le premier ou le dernier jour de la fenêtre porte une version : il n'est pas retiré.
    expect(couvertureTenue({ available_from: "2026-10-12", available_until: "2027-01-10", gaps: [], snapshots: 85 }, REGLE_JOURS).detail).toBe("85 versions pour 85 attendues");
  });

  it("ne retire pas deux fois un jour nommé qui tombe dans un trou connu", () => {
    const r = couvertureTenue(SERVI_0412, { ...REGLE, jours_manques_connus: [...JOURS, "2026.09.01"] });
    expect(r).toEqual({ ok: true, detail: "68 versions pour 65 attendues" });
  });

  it("refuse une liste de jours mal écrite", () => {
    const invalide = { ok: false, detail: "règle de couverture invalide" };
    expect(couvertureTenue(SERVI_0412, { ...REGLE, jours_manques_connus: "2026.12.02" })).toEqual(invalide);
    expect(couvertureTenue(SERVI_0412, { ...REGLE, jours_manques_connus: ["pas une date"] })).toEqual(invalide);
    expect(couvertureTenue(SERVI_0412, { ...REGLE, jours_manques_connus: [20261202] })).toEqual(invalide);
    expect(couvertureTenue(SERVI_0412, { ...REGLE, jours_manques_connus: ["2026.12.02", "2026-12-02"] })).toEqual(invalide);   // doublon
  });

  it("la règle en service nomme ces quatre jours et aucun autre, marge inchangée", () => {
    const spec = JSON.parse(readFileSync(new URL("../../scripts/promesses/promesses.json", import.meta.url), "utf8"));
    const regle = spec.promesses.find((p: { id: string }) => p.id === "finma-historique").valeur;
    expect(regle).toEqual({ tolerance_jours: 3, fenetre_min_jours: 85, trous_connus: REGLE.trous_connus, jours_manques_connus: JOURS });
  });
});

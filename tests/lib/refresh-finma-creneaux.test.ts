import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// 04.12.2026 : GitHub a lancé le créneau unique de la collecte FINMA avec 18 puis 23 heures de retard
// (passages du 01.12 à 22 h 40 UTC puis du 03.12 à 3 h 50 UTC). Aucun passage n'a démarré le 02.12 : ce jour
// n'a pas de version, et l'historique servi a un jour isolé de moins. La collecte a donc plusieurs créneaux
// par jour ; le premier passage du jour publie, les suivants s'arrêtent à l'étape « déjà publiée ».
describe('collecte FINMA : plusieurs créneaux par jour, une seule publication', () => {
  const source = readFileSync(new URL('../../.github/workflows/refresh-finma.yml', import.meta.url), 'utf8');
  const heures = [...source.matchAll(/^\s*- cron: "(\d+) ([\d,]+) \* \* \*"/gm)]
    .flatMap(m => m[2].split(',').map(Number))
    .sort((a, b) => a - b);

  it('au moins trois créneaux, jamais plus de douze heures entre deux créneaux', () => {
    expect(heures.length).toBeGreaterThanOrEqual(3);
    expect(new Set(heures).size).toBe(heures.length);
    const ecarts = heures.map((h, i) => (heures[(i + 1) % heures.length] - h + 24) % 24 || 24);
    // Avec un même retard sur tous les créneaux, un écart de douze heures au plus laisse au moins un passage par jour UTC.
    expect(Math.max(...ecarts)).toBeLessThanOrEqual(12);
  });

  it('la publication reste conditionnée à « la collecte du jour n’est pas déjà publiée »', () => {
    const garde = source.indexOf('id: current');
    const publication = source.indexOf('run: npm run etl:finma');
    expect(garde).toBeGreaterThan(-1);
    expect(publication).toBeGreaterThan(garde);
    expect(source.slice(garde, publication)).toContain("data.finma_version === today");
    expect(source.slice(garde, publication)).toContain("if: steps.current.outputs.ready != 'true'");
  });

  it('un seul passage à la fois (pas de publication concurrente entre deux créneaux)', () => {
    expect(source).toMatch(/concurrency:\s*\n\s*group: finma-production\s*\n\s*cancel-in-progress: false/);
  });
});

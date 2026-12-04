// Promesse « historique FINMA » qui suit la fenêtre glissante (décision d6 de Claude-Alain, 16.10.2026).
// L'historique servi couvre environ 90 jours : un seuil fixe de versions rougit à tort tant que le trou connu
// (24.08 au 25.09.2026) reste dans la fenêtre (13.10.2026 : 60 versions pour un seuil de 61, aucune perte).
// On attend donc une version par jour couvert, moins les jours des SEULS trous nommés dans `trous_connus`
// (la décision excuse « le trou connu », pas un trou futur : relecture du 16.10.2026), à `tolerance_jours`
// près : le détecteur de trous (etl/finma/history.ts) ne signale qu'un écart de plus de deux jours, un jour
// isolé manquant n'y figure pas. La fenêtre doit aussi rester longue d'au moins `fenetre_min_jours` : un
// historique raccourci, ce que le seuil fixe attrapait, reste rouge.
// Décision de Claude-Alain du 04.12.2026 (F7 accordé) : les jours isolés sans version DÉJÀ connus sont nommés
// dans `jours_manques_connus` et retirés du compte tant qu'ils sont dans la fenêtre servie (12.10 et 23.10.2026 :
// la source a mal répondu ; 18.11 : échec d'installation avant la collecte ; 02.12 : aucun passage lancé). La
// tolérance reste entière pour tout nouveau jour manqué. Ajouter une date à cette liste assouplit le contrôle : F7.
const JOUR = 86_400_000;
const date = texte => Date.parse(String(texte).slice(0, 10).replaceAll('.', '-'));

export function couvertureTenue(historique, regle) {
  const { tolerance_jours: tolerance, fenetre_min_jours: fenetreMin, trous_connus: connus, jours_manques_connus: joursConnus = [] } = regle ?? {};
  if (!Number.isInteger(tolerance) || tolerance < 0 || !Number.isInteger(fenetreMin) || fenetreMin < 1 || !Array.isArray(connus)
    || !connus.every(t => t && Number.isFinite(date(t.from)) && Number.isFinite(date(t.to)))
    || !Array.isArray(joursConnus) || !joursConnus.every(j => typeof j === 'string' && Number.isFinite(date(j)))
    || new Set(joursConnus.map(date)).size !== joursConnus.length) {
    return { ok: false, detail: 'règle de couverture invalide' };
  }
  if (!historique || typeof historique !== 'object') return { ok: false, detail: 'historique absent' };
  const { available_from: debut, available_until: fin, snapshots, gaps } = historique;
  const t0 = date(debut), t1 = date(fin);
  if (!Number.isFinite(t0) || !Number.isFinite(t1) || t1 < t0) return { ok: false, detail: 'dates de couverture illisibles' };
  if (!Number.isInteger(snapshots) || !Array.isArray(gaps)) return { ok: false, detail: 'versions ou trous illisibles' };
  const fenetre = Math.round((t1 - t0) / JOUR);
  if (fenetre < fenetreMin) return { ok: false, detail: `fenêtre de ${fenetre} jours (attendu au moins ${fenetreMin})` };
  let manquants = 0;
  for (const trou of gaps) {
    if (!trou || typeof trou.days !== 'number' || !Number.isFinite(trou.days) || trou.days < 1) {
      return { ok: false, detail: 'trou illisible' };
    }
    // Seul un trou nommé dans la règle est excusé ; tout autre trou compte comme des versions manquantes.
    if (connus.some(t => date(t.from) === date(trou.from) && date(t.to) === date(trou.to))) manquants += Math.round(trou.days) - 1;
  }
  // Un jour nommé n'est retiré que strictement à l'intérieur de la fenêtre (ses deux bouts portent une version),
  // et jamais s'il tombe dans un trou connu, déjà retiré ci-dessus.
  const isoles = joursConnus.map(date).filter(j => j > t0 && j < t1
    && !connus.some(t => j > date(t.from) && j < date(t.to))).length;
  const attendu = fenetre + 1 - manquants - isoles - tolerance;
  return snapshots >= attendu
    ? { ok: true, detail: `${snapshots} versions pour ${attendu} attendues` }
    : { ok: false, detail: `${snapshots} versions pour ${attendu} attendues (${fenetre + 1} jours couverts, ${manquants} jours du trou connu, ${isoles} jours isolés connus, tolérance ${tolerance})` };
}

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Depuis le 07.12.2026, `overrides` force tar 8 sous onnxruntime-node 1.21.0, qui déclare tar ^7.
// Son script d'installation appelle `res.pipe(tar.t(...))`, incompatible avec tar 8, mais seulement
// pour télécharger des binaires CUDA. Ce téléchargement est sauté par `.npmrc` : si ce réglage
// disparaît, l'installation sur Linux x64 (CI, Railway) atteindrait l'appel cassé.
describe("installation : téléchargement CUDA d'onnxruntime-node sauté", () => {
  it(".npmrc pose onnxruntime-node-install-cuda=skip tant que tar est forcé par overrides", () => {
    const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { overrides?: Record<string, string> };
    const npmrc = readFileSync(new URL("../../.npmrc", import.meta.url), "utf8");
    const lignes = npmrc.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
    // Garde statique : elle prouve la présence du réglage, pas que npm le transmet (voir la note npm 11
    // de docs/securite-dependances.md, qui dit de poser alors la variable ONNXRUNTIME_NODE_INSTALL_CUDA).
    if (pkg.overrides?.tar) expect(lignes).toContain("onnxruntime-node-install-cuda=skip");
  });
});

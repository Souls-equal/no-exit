// NO EXIT — World Code Bloxd.io.
// Les modèles sont indiqués en coordonnées de CHUNKS ; l'API copyChunk reçoit
// des positions de BLOCS situées dans ces chunks (documentation Bloxd).
const CHUNK_SIZE = 32;
function chunkToBlock(chunk) { return chunk.map(n => n * CHUNK_SIZE); }
const NO_EXIT = {
  lobby: [16, 3, 3],
  receptionist: [19.5, 3, 21.5],
  templates: {
    entrance: chunkToBlock([0, 1, 0]),
    room: chunkToBlock([1, 1, 0]),
    exit: chunkToBlock([-1, 1, 0]),
    anomalies: Array.from({ length: 28 }, (_, i) => chunkToBlock([i + 2, 1, 0])),
  },
  // Coordonnées de blocs dans les constructions originales.
  elevatorSpawn: [29, 35, 17],
  anomalyButton: [28, 36, 14],
  normalButton: [-29, 36, 18],
  normalChance: 0.34,
};

const CHUNK = CHUNK_SIZE;
const MIN = [-100000, 1000, -100000];
const MAX = [100000, 10000, 100000];
const LOAD_TIMEOUT = 700;
const SCAN_PER_TICK = 64;
const WARM_TICKS = 2;
const COPY_RETRIES = 3;
const COLORS = { white: "#f4f5f7", muted: "#b8c0cc", dark: "#303c4d" };
const runs = new Map();
let receptionistId = null;
let npcTicks = 0;
let tuneNpc = false;

function msg(id, text) {
  api.sendMessage(id, [{ str: "NO EXIT  ", style: { color: COLORS.muted, fontWeight: "bold" } },
    { str: text, style: { color: COLORS.white } }]);
}
function vector(v) { return Array.isArray(v) && v.length === 3 && v.every(Number.isFinite); }
function blockVector(v) { return vector(v) && v.every(Number.isInteger); }
function aligned(v) { return blockVector(v) && v.every(n => n % CHUNK === 0); }
function plus(a, b) { return a.map((n, i) => n + b[i]); }
function minus(a, b) { return a.map((n, i) => n - b[i]); }
function inside(p, lo, hi) { return p.every((n, i) => n >= lo[i] && n <= hi[i]); }
function chunkOrigin(pos) { return pos.map(n => Math.floor(n / CHUNK) * CHUNK); }
function same(a, b) { return a.every((n, i) => n === b[i]); }
function configError() {
  const t = NO_EXIT.templates;
  if (![t.entrance, t.room, t.exit].every(aligned) || !Array.isArray(t.anomalies) || !t.anomalies.every(aligned))
    return "Les coordonnées des modèles ne sont pas encore configurées.";
  const all = [t.entrance, t.room, t.exit, ...t.anomalies];
  if (new Set(all.map(p => p.join(","))).size !== all.length)
    return "Chaque modèle doit être dans un chunk différent.";
  if (!vector(NO_EXIT.elevatorSpawn) || !same(chunkOrigin(NO_EXIT.elevatorSpawn), t.entrance))
    return "Le point d'apparition doit être dans le chunk d'entrée.";
  if (!blockVector(NO_EXIT.anomalyButton) || !same(chunkOrigin(NO_EXIT.anomalyButton), t.entrance) ||
      !blockVector(NO_EXIT.normalButton) || !same(chunkOrigin(NO_EXIT.normalButton), t.exit))
    return "Les boutons doivent être dans leurs chunks respectifs.";
  if (!(NO_EXIT.normalChance >= 0 && NO_EXIT.normalChance <= 1)) return "Probabilité invalide.";
  return null;
}
function translate(run, p) { return plus(run.origin, minus(p, NO_EXIT.templates.entrance)); }
function chooseOrigin() {
  const t = NO_EXIT.templates;
  const offsets = [t.entrance, t.room, t.exit].map(p => minus(p, t.entrance));
  const minOffset = [0, 1, 2].map(i => Math.min(...offsets.map(p => p[i])));
  const maxOffset = [0, 1, 2].map(i => Math.max(...offsets.map(p => p[i])));
  const low = MIN.map((n, i) => Math.ceil((n - minOffset[i]) / CHUNK));
  const high = MAX.map((n, i) => Math.floor((n - maxOffset[i] - 31) / CHUNK));
  if (low.some((n, i) => n > high[i])) return null;
  const sources = [t.entrance, t.room, t.exit, ...t.anomalies];
  for (let tries = 0; tries < 100; tries++) {
    const origin = low.map((n, i) => (n + Math.floor(Math.random() * (high[i] - n + 1))) * CHUNK);
    const targets = offsets.map(p => plus(origin, p));
    if (targets.some(p => sources.some(s => same(p, s)))) continue;
    if ([...runs.values()].some(run => run.targets.some(p => targets.some(q => same(p, q))))) continue;
    return { origin, targets };
  }
  return null;
}
function read(p) { return api.getBlock(p[0], p[1], p[2]); }
function queueCopy(run, source, destination) {
  run.queue.push({ source, destination, age: 0, phase: "load", retries: 0, scanIndex: 0, probe: null });
}
function fail(id, reason) {
  runs.delete(id);
  api.setPosition(id, NO_EXIT.lobby);
  msg(id, reason + " Retour à l'accueil.");
}
function begin(id) {
  if (runs.has(id)) { msg(id, "Une partie est déjà en cours."); return; }
  const error = configError();
  if (error) { msg(id, error); return; }
  const site = chooseOrigin();
  if (!site) { msg(id, "Impossible de réserver une zone de jeu."); return; }
  const run = { ...site, queue: [], floor: 1, state: "loading", isAnomaly: false };
  const t = NO_EXIT.templates;
  queueCopy(run, t.entrance, translate(run, t.entrance));
  queueCopy(run, t.room, translate(run, t.room));
  queueCopy(run, t.exit, translate(run, t.exit));
  runs.set(id, run);
  msg(id, "Préparation de l'hôtel…");
}
function selectRoom() {
  const t = NO_EXIT.templates;
  if (!t.anomalies.length || Math.random() < NO_EXIT.normalChance) return t.room;
  return t.anomalies[Math.floor(Math.random() * t.anomalies.length)];
}
// Recherche d'un bloc témoin dans le modèle, sans imposer de Bedrock au build.
// Le centre est essayé en premier, puis le reste du chunk, 64 lectures par tick.
function probeLocal(index) {
  return [(16 + Math.floor(index / 32)) % 32, index % 32, (16 + Math.floor(index / 1024)) % 32];
}
function processCopy(run) {
  const job = run.queue[0];
  if (!job) return true;
  job.age++;
  if (job.age > LOAD_TIMEOUT) throw Error("Un chunk n'a pas pu être chargé.");
  if (job.phase === "load") {
    // Une lecture demande les chunks. Attendre avant la recherche / copie.
    const source = read(job.source);
    const dest = read(job.destination);
    if (job.age <= WARM_TICKS || source == null || dest == null) return false;
    job.phase = "scan";
  }
  if (job.phase === "scan") {
    for (let n = 0; n < SCAN_PER_TICK && job.scanIndex < CHUNK ** 3; n++) {
      const local = probeLocal(job.scanIndex);
      const block = read(plus(job.source, local));
      if (block == null) return false;
      job.scanIndex++;
      // Les liquides peuvent s'écouler et ne sont pas des témoins fiables.
      if (block !== "Air" && !/water|lava/i.test(block)) {
        job.probe = local;
        job.expected = block;
        const destProbe = plus(job.destination, local);
        if (read(destProbe) == null) return false;
        api.setBlock(destProbe[0], destProbe[1], destProbe[2], "Air");
        job.phase = "copy";
        return false;
      }
    }
    if (job.scanIndex >= CHUNK ** 3) throw Error("Le modèle est vide ou ne contient aucun bloc témoin.");
    return false;
  }
  const sourceProbe = plus(job.source, job.probe);
  const destProbe = plus(job.destination, job.probe);
  if (job.phase === "copy") {
    const source = read(sourceProbe);
    if (source == null || read(destProbe) !== "Air") return false;
    if (source !== job.expected) throw Error("Le bloc témoin du modèle a changé.");
    api.copyChunk(job.source, job.destination);
    job.phase = "verify";
    return false;
  }
  if (read(destProbe) === job.expected) { run.queue.shift(); return run.queue.length === 0; }
  if (++job.retries >= COPY_RETRIES) throw Error("La copie d'un chunk a échoué.");
  job.phase = "copy";
  return false;
}
function advance(id, run) {
  run.state = "loading";
  // Le joueur quitte la salle avant qu'elle soit remplacée.
  api.setPosition(id, translate(run, NO_EXIT.elevatorSpawn));
  const room = selectRoom();
  run.isAnomaly = !same(room, NO_EXIT.templates.room);
  queueCopy(run, room, translate(run, NO_EXIT.templates.room));
  msg(id, "L'ascenseur monte…");
}
function gameTick() {
  npcTicks++;
  if (tuneNpc && receptionistId != null) {
    tuneNpc = false;
    for (const [key, value] of [["baseWalkingSpeed", 0], ["baseRunningSpeed", 0], ["attackDamage", 0], ["hostilityRadius", 0], ["chaseRadius", 0]]) {
      try { api.setMobSetting(receptionistId, key, value); } catch (_) {}
    }
  }
  if (receptionistId == null && npcTicks % 40 === 1) spawnReceptionist();
  for (const [id, run] of runs) {
    try {
      if (run.state === "loading") {
        // Après le premier étage, garder le joueur hors du chunk remplacé.
        if (run.floor > 1) api.setPosition(id, translate(run, NO_EXIT.elevatorSpawn));
        if (processCopy(run)) {
          run.state = "playing";
          api.setPosition(id, translate(run, NO_EXIT.elevatorSpawn));
          msg(id, "Étage " + run.floor + " — explorez la salle.");
        }
      }
    } catch (e) { fail(id, e.message || "Erreur pendant la préparation."); }
  }
}
function spawnReceptionist() {
  if (receptionistId != null) return;
  try {
    const [x, y, z] = NO_EXIT.receptionist;
    receptionistId = api.attemptSpawnMob("NPC", x, y, z, { name: "NO EXIT | Réception", variation: "default" });
    if (receptionistId != null) tuneNpc = true;
  } catch (_) { receptionistId = null; }
}
onPlayerJoin = (id) => { api.setPosition(id, NO_EXIT.lobby); msg(id, "Bienvenue. Cliquez sur la réception pour commencer."); spawnReceptionist(); };
onPlayerLeave = (id) => { runs.delete(id); };
onPlayerClick = (id, alt, x, y, z, block, target) => {
  if (receptionistId != null && target === receptionistId) { begin(id); return; }
  const run = runs.get(id);
  if (!run || run.state !== "playing" || target != null || !blockVector([x, y, z])) return;
  const clicked = [x, y, z];
  const anomaly = same(clicked, translate(run, NO_EXIT.anomalyButton));
  const normal = same(clicked, translate(run, NO_EXIT.normalButton));
  if (!anomaly && !normal) return;
  if (anomaly !== run.isAnomaly) {
    fail(id, "Mauvaise réponse. Partie terminée.");
    return;
  }
  msg(id, "Bonne réponse.");
  run.floor++;
  try { advance(id, run); } catch (e) { fail(id, e.message || "Erreur pendant la préparation."); }
};
onPlayerDamagingMob = (id, mobId) => { if (mobId === receptionistId) return "preventDamage"; };
onWorldAttemptDespawnMob = (mobId) => { if (mobId === receptionistId) return "preventDespawn"; };
onMobDespawned = (mobId) => { if (mobId === receptionistId) receptionistId = null; };
onRespawnRequest = (id) => { runs.delete(id); return NO_EXIT.lobby; };
onClose = () => { if (receptionistId != null) { const id = receptionistId; receptionistId = null; try { api.despawnMob(id); } catch (_) {} } };
tick = gameTick;

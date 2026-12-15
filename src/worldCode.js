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
    // Un identifiant stable par modèle, indépendant de son ordre dans la liste.
    anomalies: Array.from({ length: 28 }, (_, i) => ({ id: i + 2, source: chunkToBlock([i + 2, 1, 0]) })),
  },
  // Coordonnées de blocs dans les constructions originales.
  elevatorSpawn: [29, 35, 17],
  anomalyButton: [28, 36, 14],
  normalButton: [-29, 36, 18],
  normalChance: 0.34,
};

// ==================== TES ÉVÉNEMENTS DE SALLE ====================
// Appelé une fois après la copie vérifiée de chaque salle, avant son ouverture.
// roomId : "default" ou identifiant numérique de l'anomalie (2 à 29).
// roomNum : 0 pour la première salle normale, puis 1, 2, 3...
// x, y, z : centre du chunk de salle copié, à 4 blocs au-dessus de sa base.
// playerId : joueur auquel appartient cette partie (facultatif dans ton code).
// Pour nettoyer l'anomalie, retourne une fonction appelée en quittant la salle.
function onRoomEvent(roomId, roomNum, x, y, z, playerId) {
  // Ajoute ici tes propres anomalies, par exemple :
  // if (roomId === 2) {
  //   const mobId = api.attemptSpawnMob("NPC", x, y, z, { name: "Anomaly" });
  //   return () => { if (mobId != null) api.despawnMob(mobId); };
  // }
}
// =================================================================

const CHUNK = CHUNK_SIZE;
// Assemblage dans la partie : entrée → salle → sortie, vers les X négatifs.
// Les coordonnées des modèles, elles, sont indépendantes de cet assemblage.
const LAYOUT_OFFSETS = [[0, 0, 0], [-CHUNK, 0, 0], [-2 * CHUNK, 0, 0]];
const MIN = [-100000, 1000, -100000];
const MAX = [100000, 10000, 100000];
// Point fixe dans le monde d'édition. Y=1000 appartient au chunk Y=992..1023.
// Les trois chunks qui entourent ce point seront écrasés à chaque partie de test.
const FIXED_LOBBY = "no_exit-v1";
const FIXED_TEST_ANCHOR = [4096, 1000, 4096];
const RECEPTIONIST_SCALE = 0.75;
const BUTTON_ARROWS = [
  { id: "no-exit-anomaly", color: "#F4513B" },
  { id: "no-exit-normal", color: "#93EA61" },
];
const LOAD_TIMEOUT = 700;
const SCAN_PER_TICK = 64;
const WARM_TICKS = 2;
const COPY_RETRIES = 3;
const TEXT_STYLES = {
  body: { color: "#e6e9ee" },
  muted: { color: "#aab3c1" },
  accent: { color: "#b8cbe2", fontWeight: "bold" },
  soft: { color: "#8295ad", fontWeight: "bold" },
  alert: { color: "#d4d8df", fontWeight: "bold" },
};
// La synthèse native de Bloxd produit des sons par syllabe, pas une voix humaine.
const GUIDE_VOICE = {
  waveform: "triangle", pitchHz: 85, glideSemitones: -1.2,
  durationMs: 110, attackMs: 8, releaseMs: 25, lowpassHz: 650, volume: 0.8,
  intonation: { variationSemitones: 0.8, declineSemitones: 3, questionRiseSemitones: 1.5, exclaimLiftSemitones: 1 },
  syllableMs: 110,
};
// Chaque partie commence par une salle de référence, puis une salle à comparer.
const FIRST_ROOM_GUIDE = [
  "Study this room carefully. It is normal. Remember every detail.",
  "When nothing is unusual, use the button in the exit elevator to continue.",
];
const SECOND_ROOM_GUIDE = [
  "Look closely. Has anything changed? Does something seem strange?",
  "See an anomaly? Return to the entrance elevator and click its button.",
  "Nothing unusual? Go to the exit elevator and click its button.",
  "A correct choice takes you up. A mistake sends you back to the lobby.",
];
const GUIDE_LINES = [...FIRST_ROOM_GUIDE, ...SECOND_ROOM_GUIDE];
const GUIDE_LINE_MS = 8500;
const guides = new Map();
const runs = new Map();
let receptionistId = null;
let npcTicks = 0;
let tuneNpc = false;

function part(str, style = "body") { return { str, style: TEXT_STYLES[style] }; }
function msg(id, content, tone = "soft") {
  const parts = Array.isArray(content) ? content : [part(content)];
  // Marque discrète, sans préfixe textuel du nom du jeu.
  api.sendMessage(id, [part("◆  ", tone), ...parts]);
}
function stopGuide(id, clearPanel = true) {
  const active = guides.delete(id);
  if (active && clearPanel) {
    try { api.setClientOption(id, "dialogue", null); } catch (_) {}
  }
}
function showGuideLine(id, line) {
  api.setClientOption(id, "dialogue", {
    line, speakerName: "The Voice", voice: GUIDE_VOICE,
  });
}
function startGuide(id, lines = GUIDE_LINES) {
  stopGuide(id);
  try {
    // Réinitialiser même après une séquence terminée permet de rejouer la même ligne.
    api.setClientOption(id, "dialogue", null);
    showGuideLine(id, lines[0]);
    guides.set(id, { lines, index: 0, elapsed: 0 });
  } catch (_) {
    guides.delete(id); // Le dialogue ne doit jamais bloquer la partie.
  }
}
function tickGuides(ms) {
  const elapsed = Number.isFinite(ms) && ms > 0 ? ms : 50;
  for (const [id, guide] of guides) {
    guide.elapsed += elapsed;
    if (guide.elapsed < GUIDE_LINE_MS) continue;
    guide.elapsed = 0;
    guide.index++;
    if (guide.index >= guide.lines.length) { stopGuide(id); continue; }
    try { showGuideLine(id, guide.lines[guide.index]); } catch (_) { stopGuide(id); }
  }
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
  if (![t.entrance, t.room, t.exit].every(aligned) || !Array.isArray(t.anomalies) || !t.anomalies.every(a => a && Number.isSafeInteger(a.id) && a.id >= 0 && aligned(a.source)))
    return "The template coordinates have not been configured.";
  if (new Set(t.anomalies.map(a => a.id)).size !== t.anomalies.length)
    return "Each anomaly must have a unique numeric ID.";
  const all = [t.entrance, t.room, t.exit, ...t.anomalies.map(a => a.source)];
  if (new Set(all.map(p => p.join(","))).size !== all.length)
    return "Each template must be in a different chunk.";
  if (!vector(NO_EXIT.elevatorSpawn) || !same(chunkOrigin(NO_EXIT.elevatorSpawn), t.entrance))
    return "The spawn point must be in the entrance chunk.";
  if (!blockVector(NO_EXIT.anomalyButton) || !same(chunkOrigin(NO_EXIT.anomalyButton), t.entrance) ||
      !blockVector(NO_EXIT.normalButton) || !same(chunkOrigin(NO_EXIT.normalButton), t.exit))
    return "The buttons must be in their respective chunks.";
  if (!(NO_EXIT.normalChance >= 0 && NO_EXIT.normalChance <= 1)) return "Invalid probability.";
  return null;
}
function translateBlock(p, sourceChunk, targetChunk) { return plus(targetChunk, minus(p, sourceChunk)); }
function translateEntrance(run, p) { return translateBlock(p, NO_EXIT.templates.entrance, run.targets[0]); }
function translateExit(run, p) { return translateBlock(p, NO_EXIT.templates.exit, run.targets[2]); }
function chooseOrigin(fixedLobby) {
  const t = NO_EXIT.templates;
  const offsets = LAYOUT_OFFSETS;
  const sources = [t.entrance, t.room, t.exit, ...t.anomalies.map(a => a.source)];
  const targetsFor = origin => offsets.map(p => plus(origin, p));
  const overlapsSource = targets => targets.some(p => sources.some(s => same(p, s)));
  const occupied = targets => [...runs.values()].some(run => run.targets.some(p => targets.some(q => same(p, q))));

  if (fixedLobby) {
    const origin = chunkOrigin(FIXED_TEST_ANCHOR);
    const targets = targetsFor(origin);
    if (overlapsSource(targets)) return { error: "The fixed test area overlaps a template. Check its coordinates." };
    // Une seule partie à la fois : sinon les copies de deux joueurs s'écrasent.
    if (occupied(targets)) return { error: "The test area is in use. Please wait until the current game ends." };
    return { origin, targets };
  }

  const minOffset = [0, 1, 2].map(i => Math.min(...offsets.map(p => p[i])));
  const maxOffset = [0, 1, 2].map(i => Math.max(...offsets.map(p => p[i])));
  const low = MIN.map((n, i) => Math.ceil((n - minOffset[i]) / CHUNK));
  const high = MAX.map((n, i) => Math.floor((n - maxOffset[i] - 31) / CHUNK));
  if (low.some((n, i) => n > high[i])) return null;
  for (let tries = 0; tries < 100; tries++) {
    const origin = low.map((n, i) => (n + Math.floor(Math.random() * (high[i] - n + 1))) * CHUNK);
    const targets = targetsFor(origin);
    if (overlapsSource(targets) || occupied(targets)) continue;
    return { origin, targets };
  }
  return null;
}
function read(p) { return api.getBlock(p[0], p[1], p[2]); }
function queueCopy(run, source, destination) {
  run.queue.push({ source, destination, age: 0, phase: "load", retries: 0, scanIndex: 0, probe: null });
}
function cleanupRoom(run) {
  if (!run || typeof run.roomCleanup !== "function") return;
  // Retirer avant l'appel évite un double nettoyage en cas de réentrance.
  const cleanup = run.roomCleanup;
  run.roomCleanup = null;
  try { cleanup(); }
  catch (e) { try { api.log("NO EXIT | room cleanup : " + String(e)); } catch (_) {} }
}
function showButtonArrows(id, run) {
  const buttons = [translateEntrance(run, NO_EXIT.anomalyButton), translateExit(run, NO_EXIT.normalButton)];
  BUTTON_ARROWS.forEach((arrow, i) => {
    // Chaque indicateur vise le centre du bloc du bouton translaté.
    try { api.setDirectionArrow(id, arrow.id, buttons[i].map(n => n + 0.5), null, false, { color: arrow.color }); } catch (_) {}
  });
}
function clearButtonArrows(id) {
  // Ne pas supprimer les autres flèches éventuellement affichées par le monde.
  for (const arrow of BUTTON_ARROWS) {
    try { api.clearDirectionArrow(id, arrow.id); } catch (_) {}
  }
}
function endRun(id) {
  const run = runs.get(id);
  runs.delete(id);
  if (run) clearButtonArrows(id);
  cleanupRoom(run);
}
function fail(id, reason) {
  stopGuide(id);
  endRun(id);
  api.setPosition(id, NO_EXIT.lobby);
  msg(id, [part(reason, "alert"), part(" Returning to the lobby.", "muted")], "alert");
}
function begin(id) {
  if (runs.has(id)) { msg(id, "A game is already in progress.", "muted"); return; }
  const error = configError();
  if (error) { msg(id, error, "alert"); return; }
  let fixedLobby;
  try { fixedLobby = api.getLobbyName() === FIXED_LOBBY; }
  catch (_) { msg(id, "Could not identify the lobby. Please try again.", "alert"); return; }
  const site = chooseOrigin(fixedLobby);
  if (!site || site.error) { msg(id, site?.error || "Could not reserve a game area.", "alert"); return; }
  const run = { ...site, queue: [], floor: 1, state: "loading", isAnomaly: false, roomId: "default", roomCleanup: null, tutorialSeen: [false, false] };
  const t = NO_EXIT.templates;
  queueCopy(run, t.entrance, run.targets[0]);
  queueCopy(run, t.room, run.targets[1]);
  queueCopy(run, t.exit, run.targets[2]);
  runs.set(id, run);
  msg(id, [part("Preparing", "accent"), part(" the hotel…", "muted")]);
}
function selectRoom() {
  const t = NO_EXIT.templates;
  if (!t.anomalies.length || Math.random() < NO_EXIT.normalChance) return { id: "default", source: t.room };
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
  if (job.age > LOAD_TIMEOUT) throw Error("A chunk could not be loaded.");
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
    if (job.scanIndex >= CHUNK ** 3) throw Error("The template is empty or contains no suitable verification block.");
    return false;
  }
  const sourceProbe = plus(job.source, job.probe);
  const destProbe = plus(job.destination, job.probe);
  if (job.phase === "copy") {
    const source = read(sourceProbe);
    if (source == null || read(destProbe) !== "Air") return false;
    if (source !== job.expected) throw Error("The template verification block has changed.");
    api.copyChunk(job.source, job.destination);
    job.phase = "verify";
    return false;
  }
  if (read(destProbe) === job.expected) { run.queue.shift(); return run.queue.length === 0; }
  if (++job.retries >= COPY_RETRIES) throw Error("A chunk copy failed.");
  job.phase = "copy";
  return false;
}
function advance(id, run) {
  stopGuide(id);
  run.state = "loading";
  cleanupRoom(run);
  if (runs.get(id) !== run) return;
  // Le joueur quitte la salle avant qu'elle soit remplacée.
  api.setPosition(id, translateEntrance(run, NO_EXIT.elevatorSpawn));
  const room = selectRoom();
  run.roomId = room.id;
  run.isAnomaly = room.id !== "default";
  queueCopy(run, room.source, run.targets[1]);
  msg(id, [part("Correct answer.\n", "accent"), part("The elevator", "accent"), part(" is going up…", "muted")]);
}
// Le dialogue suit l'entrée réelle dans le chunk de la salle, pas le spawn
// dans l'ascenseur. Deux déclenchements au maximum, réinitialisés à chaque run.
function maybeStartRoomGuide(id, run) {
  const step = run.floor - 1;
  if (step < 0 || step >= 2 || run.tutorialSeen[step]) return;
  let pos;
  try { pos = api.getPosition(id); } catch (_) { return; }
  if (!vector(pos) || !same(chunkOrigin(pos), run.targets[1])) return;
  run.tutorialSeen[step] = true;
  startGuide(id, step === 0 ? FIRST_ROOM_GUIDE : SECOND_ROOM_GUIDE);
}
function gameTick(ms) {
  tickGuides(ms);
  npcTicks++;
  if (tuneNpc && receptionistId != null) {
    tuneNpc = false;
    try { api.setLifeformScale(receptionistId, RECEPTIONIST_SCALE); } catch (_) {}
    for (const [key, value] of [["baseWalkingSpeed", 0], ["baseRunningSpeed", 0], ["attackDamage", 0], ["hostilityRadius", 0], ["chaseRadius", 0]]) {
      try { api.setMobSetting(receptionistId, key, value); } catch (_) {}
    }
  }
  if (receptionistId == null && npcTicks % 40 === 1) spawnReceptionist();
  for (const [id, run] of runs) {
    try {
      if (run.state === "loading") {
        // Après le premier étage, garder le joueur hors du chunk remplacé.
        if (run.floor > 1) api.setPosition(id, translateEntrance(run, NO_EXIT.elevatorSpawn));
        if (processCopy(run)) {
          const roomOrigin = run.targets[1];
          const [x, y, z] = plus(roomOrigin, [16, 4, 16]);
          // Une erreur dans un événement personnalisé ne doit pas interrompre le jeu.
          try {
            const cleanup = onRoomEvent(run.roomId, run.floor - 1, x, y, z, id);
            if (typeof cleanup === "function") run.roomCleanup = cleanup;
          }
          catch (e) { try { api.log("NO EXIT | onRoomEvent : " + String(e)); } catch (_) {} }
          // L'événement peut lui-même terminer la partie ou déconnecter le joueur.
          if (runs.get(id) !== run) { cleanupRoom(run); continue; }
          run.state = "playing";
          api.setPosition(id, translateEntrance(run, NO_EXIT.elevatorSpawn));
          showButtonArrows(id, run);
          msg(id, [part("Floor " + run.floor, "accent"), part(" — explore the room.")]);
        }
      }
      if (run.state === "playing") maybeStartRoomGuide(id, run);
    } catch (e) { fail(id, e.message || "An error occurred while preparing the room."); }
  }
}
function spawnReceptionist() {
  if (receptionistId != null) return;
  try {
    const [x, y, z] = NO_EXIT.receptionist;
    receptionistId = api.attemptSpawnMob("NPC", x, y, z, { name: "Reception", variation: "default" });
    if (receptionistId != null) tuneNpc = true;
  } catch (_) { receptionistId = null; }
}
onPlayerJoin = (id) => {
  api.setPosition(id, NO_EXIT.lobby);
  msg(id, [part("Welcome. ", "accent"), part("Click the receptionist to begin. "),
    part("/guide", "accent"), part(" to replay the guide · ", "muted"),
    part("/guide stop", "accent"), part(" to close it.", "muted")]);
  spawnReceptionist();
};
onPlayerLeave = (id) => { stopGuide(id, false); endRun(id); };
playerCommand = (id, command) => {
  const text = String(command ?? "").trim().replace(/^\//, "").toLowerCase();
  if (text === "guide") { startGuide(id); return true; }
  if (text === "guide stop") { stopGuide(id); return true; }
  // Ne rien retourner : les commandes natives Bloxd doivent rester disponibles.
};
onPlayerClick = (id, alt, x, y, z, block, target) => {
  if (receptionistId != null && target === receptionistId) { begin(id); return; }
  const run = runs.get(id);
  if (!run || run.state !== "playing" || target != null || !blockVector([x, y, z])) return;
  const clicked = [x, y, z];
  const anomaly = same(clicked, translateEntrance(run, NO_EXIT.anomalyButton));
  const normal = same(clicked, translateExit(run, NO_EXIT.normalButton));
  if (!anomaly && !normal) return;
  if (anomaly !== run.isAnomaly) {
    fail(id, "Wrong answer. Game over.");
    return;
  }
  run.floor++;
  try { advance(id, run); } catch (e) { fail(id, e.message || "An error occurred while preparing the room."); }
};
onPlayerDamagingMob = (id, mobId) => { if (mobId === receptionistId) return "preventDamage"; };
onWorldAttemptDespawnMob = (mobId) => { if (mobId === receptionistId) return "preventDespawn"; };
onMobDespawned = (mobId) => { if (mobId === receptionistId) receptionistId = null; };
onRespawnRequest = (id) => { stopGuide(id); endRun(id); return NO_EXIT.lobby; };
onClose = () => {
  for (const id of guides.keys()) stopGuide(id);
  for (const id of runs.keys()) endRun(id);
  if (receptionistId != null) { const id = receptionistId; receptionistId = null; try { api.despawnMob(id); } catch (_) {} }
};
tick = gameTick;

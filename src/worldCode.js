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
  anomalyButton: [-29, 36, 18],
  normalButton: [28, 36, 14],
  // Board dans le modèle du couloir d'entrée, translatée avec ce chunk.
  floorBoard: [1, 38, 16],
  normalChance: 0.42,
};

// ==================== TES ÉVÉNEMENTS DE SALLE ====================
// Appelé une fois après la copie vérifiée de chaque salle, avant son ouverture.
// roomId : "default" ou identifiant numérique de l'anomalie (2 à 29).
// roomNum : 0 pour la première salle normale, puis 1, 2, 3...
// x, y, z : centre du chunk de salle copié, à 4 blocs au-dessus de sa base.
// playerId : premier membre encore présent lors de cet appel (facultatif).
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
const VERIFY_WAIT_TICKS = 5;
const ARRIVAL_CHECK_MS = 400;
const ARRIVAL_ATTEMPTS = 2;
const FADE_MS = 1000;
const RECORD_KEY = "noExitBestFloor";
const CLIENT_OPTIONS = {
  autoRespawn: true, auraPerLevel: 0, ambientLightColourOverride: "#384A68",
  canSeeNametagsThroughWalls: false, fogChunkDistanceOverride: 0.35,
  hideCoordinates: true, maxHealth: 10, secsToRespawn: 0, useInventory: false, jumpAmount: 0,
};
const LEADERBOARD_INFO = {
  name: { displayName: "Name", sortPriority: 1 },
  bestFloor: { displayName: "Best floor", sortPriority: 0 },
};
const TEXT_STYLES = {
  body: { color: "#e6e9ee" },
  muted: { color: "#aab3c1" },
  accent: { color: "#b8cbe2", fontWeight: "bold" },
  soft: { color: "#8295ad", fontWeight: "bold" },
  alert: { color: "#d4d8df", fontWeight: "bold" },
};
// Voix native standard : sons synthétiques par syllabe, pas une voix parlée.
const GUIDE_VOICE = "regular";
// Chaque partie commence par une salle de référence, puis une salle à comparer.
const FIRST_ROOM_GUIDE = [
  "Study this room carefully. It is normal. Remember every detail.",
  "When nothing is unusual, use the button in the entrance elevator to continue.",
];
const SECOND_ROOM_GUIDE = [
  "Look closely. Has anything changed? Does something seem strange?",
  "See an anomaly? Go to the exit elevator and click its button.",
  "Nothing unusual? Return to the entrance elevator and click its button.",
  "A correct choice takes you up. A mistake sends you back to the lobby.",
];
const GUIDE_LINES = [...FIRST_ROOM_GUIDE, ...SECOND_ROOM_GUIDE];
const GUIDE_LINE_MS = 8500;
const TUTORIAL_DELAY_MS = 4000;
// Ambiance réglable ; les sons et commentaires sont volontairement espacés.
const LOBBY_MUSIC = "Slow-Motion-Bensound";
const AMBIENT_SOUNDS = ["carCrash", "doorKnock", "horrorFright", "metalDoorKnock", "pulseFromTheDark", "zapAccent2", "zapAccent1", "fireCrackle", "extinguisherSpray", "firecracker", "hoeTill"];
const AMBIENT_LINES = [
  n => "I quite like room " + n + ". Do you?",
  n => "Room " + n + " feels familiar, doesn't it?",
  n => "Room " + n + ". Have we met before?",
  n => "I wonder what room " + n + " remembers about you.",
  n => "Do you like what they've done with room " + n + "?",
  n => "Room " + n + " has a certain charm, don't you think?",
  n => "Room " + n + ". Another number, another chance to look closely.",
  () => "This feels repetitive. Has anything changed?",
  () => "The same room again? Take a closer look.",
  () => "Everything looks familiar. Is it exactly the same?",
  () => "Round and round we go. Did you notice anything different?",
  () => "Another familiar hallway. Are you sure nothing has moved?",
  () => "It all starts to blur together, doesn't it? Look carefully.",
  () => "It feels like we've been here before. What do you think?",
  () => "The room looks the same at first glance. And at second glance?",
  () => "Another floor, another room. Or perhaps the same one?",
  () => "Even familiar places can surprise you. Take your time.",
  () => "You are not the first to walk this corridor.",
  () => "It was quieter before you arrived.",
  () => "Take your time. The building is in no hurry.",
  () => "Are you sure you remember every detail?",
  () => "Some doors are better left unnoticed.",
  () => "The silence suits this place, don't you think?",
  () => "I wonder how long you've been walking.",
  () => "Do you remember how you got here?",
  () => "Funny. I thought I heard something behind you.",
  () => "Don't mind the noise. It might just be the building.",
  () => "You seem more comfortable here than the others did.",
  () => "The elevator always knows where to find you.",
  () => "Look around. There is no need to rush.",
  () => "It gets easier to doubt yourself after a while.",
  () => "I used to count the floors. I stopped eventually.",
  () => "Something about this place rewards patience.",
  () => "Have you noticed how quiet it gets between floors?",
  () => "I hope you paid attention the first time.",
  () => "How many times have you walked past that wall?",
  () => "There is comfort in routine. For some people.",
  () => "Sometimes the smallest detail is the easiest to miss.",
  () => "You're doing well. At least, I think you are.",
  () => "Perhaps the building is watching you too.",
  () => "I'm still here, if you were wondering.",
  () => "No need to be afraid. Not yet, anyway.",
  () => "These walls are rather good at keeping secrets.",
  () => "Do you trust what you remember?",
  () => "It would be a shame to miss something obvious.",
];
// Fréquence augmentée d'un tiers : les délais sont multipliés par 3/4.
const VOICE_DELAY_MIN_MS = 41250;
const VOICE_DELAY_MAX_MS = 82500;
const MUSIC_INTERVAL_MS = 4000;
const PARTICLE_INTERVAL_MS = 1500;
let musicElapsed = 0;
const guides = new Map();
const records = new Map();
// Une entrée par joueur ; les membres d'un groupe partagent le même objet run.
const runs = new Map();
const parties = new Map(); // Salons en attente uniquement, indexés par numéro.
const playerParty = new Map();
const shopOpen = new Set();
const nearReception = new Set();
const knownShopPlayers = new Set();
const SHOP_CATEGORY = "no-exit-play";
const SHOP_ITEMS = ["solo", "create", "join", "start", "leave", "waiting"];
const SHOP_IMAGES = {
  solo: "fa-solid fa-play", create: "fa-solid fa-plus",
  leave: "fa-solid fa-user-slash", start: "fa-solid fa-up-from-bracket",
};
const RECEPTION_RADIUS = 4;
const MAX_PARTY_SIZE = 16;
let nextPartyId = 1;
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
function setupPlayerOptions(id) {
  for (const [key, value] of Object.entries(CLIENT_OPTIONS)) {
    try { api.setClientOption(id, key, value); } catch (_) {}
  }
  try { api.setClientOption(id, "lobbyLeaderboardInfo", LEADERBOARD_INFO); } catch (_) {}
  try { api.setClientOption(id, "cameraTint", null); } catch (_) {}
}
function initRecord(id) {
  if (records.has(id)) return;
  setupPlayerOptions(id);
  records.set(id, { best: null, reached: 0, published: null });
  syncRecord(id);
}
function syncRecord(id) {
  const record = records.get(id);
  if (!record) return;
  if (record.best == null) {
    try {
      const raw = api.getPlayerDbValue(id, RECORD_KEY);
      const value = Number(raw);
      record.best = raw != null && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
    } catch (_) { return; } // Ne jamais écraser un record impossible à lire.
  }
  if (record.reached > record.best) {
    try {
      api.setPlayerDbValue(id, RECORD_KEY, record.reached);
      record.best = record.reached;
    } catch (_) {} // Nouvelle tentative au prochain cycle ou départ.
  }
  if (record.published !== record.best) {
    try {
      api.setTargetedPlayerSettingForEveryone(id, "lobbyLeaderboardValues", { bestFloor: record.best }, true);
      record.published = record.best;
    } catch (_) {} // Réessayer au prochain cycle si le joueur est encore là.
  }
}
function finishRecord(id) {
  syncRecord(id);
  const record = records.get(id);
  if (record && record.reached > (record.best ?? 0)) {
    try { api.log("NO EXIT | record not saved for " + id + " (floor " + record.reached + ")"); } catch (_) {}
  }
  records.delete(id);
}
function recordArrival(id, run) {
  const record = records.get(id);
  if (!record) return;
  record.reached = Math.max(record.reached, roomNumber(run));
  syncRecord(id);
}
function tint(id, alpha) {
  try { api.setClientOption(id, "cameraTint", alpha == null ? null : [0, 0, 0, alpha]); } catch (_) {}
}
function tickFade(run, elapsed) {
  const fade = run.fade;
  if (!fade || fade.phase === "hold") return;
  fade.elapsed = Math.min(FADE_MS, fade.elapsed + elapsed);
  const progress = fade.elapsed / FADE_MS;
  fade.alpha = fade.phase === "out" ? fade.from + (1 - fade.from) * progress : 1 - progress;
  for (const member of run.members) tint(member, fade.alpha);
  if (fade.elapsed < FADE_MS) return;
  if (fade.phase === "out") { fade.phase = "hold"; fade.alpha = 1; }
  else if (fade.phase === "in") { for (const member of run.members) tint(member, null); run.fade = null; }
}
function applyMusic(id, force = false) {
  const desired = runs.has(id) ? null : LOBBY_MUSIC;
  try {
    // Comme Dungeon Break : comparer l'option pour éviter de relancer le morceau.
    if (force || typeof api.getClientOption !== "function" || api.getClientOption(id, "music") !== desired)
      api.setClientOption(id, "music", desired);
  } catch (_) { try { api.setClientOption(id, "music", desired); } catch (_) {} }
}
function randomDelay(min, max) { return min + Math.random() * (max - min); }
function playFor(id, name, volume) { try { api.playSound(id, name, volume, 1); } catch (_) {} }
function tickAmbience(run, elapsed) {
  if (run.state !== "playing") return;
  run.soundTimer -= elapsed;
  run.voiceTimer -= elapsed;
  run.particleTimer -= elapsed;
  if (run.soundTimer <= 0) {
    run.soundTimer = randomDelay(30000, 65000);
    const sound = AMBIENT_SOUNDS[Math.floor(Math.random() * AMBIENT_SOUNDS.length)];
    for (const member of run.members) playFor(member, sound, 0.35);
  }
  if (run.voiceTimer <= 0 && roomNumber(run) >= 2) {
    // Pas de dialogue si un guide est ouvert, même pour /guide.
    const eligible = [...run.members].filter(id => !guides.has(id));
    if (eligible.length) {
      // Éviter de répéter immédiatement la même phrase dans une partie.
      const last = run.previousVoiceLine;
      let index = Math.floor(Math.random() * (AMBIENT_LINES.length - (last == null ? 0 : 1)));
      if (last != null && index >= last) index++;
      run.previousVoiceLine = index;
      const line = AMBIENT_LINES[index](roomNumber(run));
      for (const member of eligible) startGuide(member, [line]);
      run.voiceTimer = randomDelay(VOICE_DELAY_MIN_MS, VOICE_DELAY_MAX_MS);
    }
  }
  if (run.particleTimer > 0) return;
  run.particleTimer = PARTICLE_INTERVAL_MS;
  // Une émission par groupe spatial de joueurs dans le chunk central, au plus 4.
  const centers = [], room = run.targets[1];
  for (const member of run.members) {
    let pos;
    try { pos = api.getPosition(member); } catch (_) { continue; }
    if (!vector(pos) || !same(chunkOrigin(pos), room)) continue;
    if (centers.some(p => (p[0]-pos[0]) ** 2 + (p[2]-pos[2]) ** 2 < 100)) continue;
    centers.push(pos);
    const x1 = Math.max(room[0], pos[0]-4), z1 = Math.max(room[2], pos[2]-4);
    const x2 = Math.min(room[0]+31.99, pos[0]+4), z2 = Math.min(room[2]+31.99, pos[2]+4);
    const y = Math.min(room[1]+31, pos[1]+3);
    try { api.playParticleEffect({
      dir1: [-0.5,1,-0.5], dir2: [0.5,1,0.5], pos1: [x1,y,z1], pos2: [x2,y,z2],
      texture: "drift", minLifeTime: 0.4, maxLifeTime: 1.2, minEmitPower: 0, maxEmitPower: 0,
      minSize: 0.08, maxSize: 0.18, manualEmitCount: 18, gravity: [0,-4,0],
      colorGradients: [
        {timeFraction: 0, minColor: [31,31,31,0.5], maxColor: [56,56,56,0.5]},
        {timeFraction: 0.7, minColor: [111,86,77,0.35], maxColor: [84,84,84,0.35]},
        {timeFraction: 1, minColor: [0,0,0,0], maxColor: [0,0,0,0]},
      ],
      velocityGradients: [{timeFraction: 0, factor: 0.07, factor2: 0.5}, {timeFraction: 1, factor: 0.5, factor2: 0.15}],
      blendMode: 0, hideDist: 32,
    }); } catch (_) {}
    if (centers.length >= 4) break;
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
  if (!blockVector(NO_EXIT.anomalyButton) || !same(chunkOrigin(NO_EXIT.anomalyButton), t.exit) ||
      !blockVector(NO_EXIT.normalButton) || !same(chunkOrigin(NO_EXIT.normalButton), t.entrance))
    return "The buttons must be in their respective chunks.";
  if (!blockVector(NO_EXIT.floorBoard) || !same(chunkOrigin(NO_EXIT.floorBoard), t.entrance))
    return "The floor board must be in the entrance chunk.";
  if (!(NO_EXIT.normalChance >= 0 && NO_EXIT.normalChance <= 1)) return "Invalid probability.";
  return null;
}
function translateBlock(p, sourceChunk, targetChunk) { return plus(targetChunk, minus(p, sourceChunk)); }
function translateEntrance(run, p) { return translateBlock(p, NO_EXIT.templates.entrance, run.targets[0]); }
function translateExit(run, p) { return translateBlock(p, NO_EXIT.templates.exit, run.targets[2]); }
// Le premier étage interne est la salle de référence : affichée 000.
function roomNumber(run) { return run.floor - 1; }
function floorLabel(number) { return String(Math.min(999, Math.max(0, number))).padStart(3, "0"); }
function updateFloorBoard(run) {
  const [x, y, z] = translateEntrance(run, NO_EXIT.floorBoard);
  try {
    // Ne pas dépendre du nom du bloc : le panneau peut être un Noticeboard.
    // Conserver les autres données persistantes et les réglages existants.
    const data = api.getBlockData(x, y, z) || {};
    const persisted = data.persisted || {};
    api.setBlockData(x, y, z, { ...data, persisted: { ...persisted,
      shared: { ...(persisted.shared || {}), text: floorLabel(roomNumber(run)), textSize: 2 } } });
  } catch (e) { try { api.log("NO EXIT | floor board : " + String(e)); } catch (_) {} }
}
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
// Bloxd peut signaler un chunk indisponible par null ou par "Unloaded".
function loadedBlock(block) { return typeof block === "string" && block !== "Unloaded"; }
function queueCopy(run, source, destination) {
  run.queue.push({ source, destination, age: 0, phase: "load", retries: 0, verifyTicks: 0, scanIndex: 0, probe: null });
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
  const buttons = [translateExit(run, NO_EXIT.anomalyButton), translateEntrance(run, NO_EXIT.normalButton)];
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
  if (!run) return;
  runs.delete(id);
  run.members.delete(id);
  run.tutorials.delete(id);
  run.pendingTutorials.delete(id);
  run.arrivals.delete(id);
  if (run.fade) tint(id, null);
  clearButtonArrows(id);
  if (run.members.size === 0) cleanupRoom(run);
}
function fail(id, reason) {
  const run = runs.get(id);
  const members = run ? [...run.members] : [id];
  // Retirer tous les membres avant le nettoyage afin d'éviter la réentrance.
  for (const member of members) {
    stopGuide(member);
    endRun(member);
    try { api.setPosition(member, NO_EXIT.lobby); } catch (_) {}
    applyMusic(member, true);
    try { msg(member, [part(reason, "alert"), part(" Returning to the lobby.", "muted")], "alert"); } catch (_) {}
  }
}
function begin(id, members = [id]) {
  if (members.some(member => runs.has(member))) { msg(id, "A game is already in progress.", "muted"); return false; }
  const error = configError();
  if (error) { msg(id, error, "alert"); return false; }
  let fixedLobby;
  try { fixedLobby = api.getLobbyName() === FIXED_LOBBY; }
  catch (_) { msg(id, "Could not identify the lobby. Please try again.", "alert"); return false; }
  const site = chooseOrigin(fixedLobby);
  if (!site || site.error) { msg(id, site?.error || "Could not reserve a game area.", "alert"); return false; }
  const run = { ...site, members: new Set(members), tutorials: new Map(members.map(member => [member, [false, false]])), arrivals: new Map(), pendingTutorials: new Map(), queue: [], floor: 1, state: "loading", isAnomaly: false, roomId: "default", roomCleanup: null, needsCleanup: false, fade: null, soundTimer: randomDelay(30000, 65000), voiceTimer: randomDelay(VOICE_DELAY_MIN_MS, VOICE_DELAY_MAX_MS), previousVoiceLine: null, particleTimer: PARTICLE_INTERVAL_MS };
  const t = NO_EXIT.templates;
  queueCopy(run, t.entrance, run.targets[0]);
  queueCopy(run, t.room, run.targets[1]);
  queueCopy(run, t.exit, run.targets[2]);
  // Réserver pour tous avant de masquer leurs menus : aucun rappel ne doit
  // pouvoir déclencher une deuxième partie pendant l'opération.
  for (const member of members) runs.set(member, run);
  for (const member of members) {
    applyMusic(member, true);
    hideReceptionShop(member);
    try { msg(member, [part("Preparing", "accent"), part(" the hotel…", "muted")]); } catch (_) {}
  }
  return true;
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
  if (job.age > LOAD_TIMEOUT) {
    try {
      const sourceState = read(job.source), destState = read(job.destination);
      api.log("NO EXIT | chunk timeout: phase=" + job.phase + " source=" + job.source.join(",") + " (" + sourceState + ") destination=" + job.destination.join(",") + " (" + destState + ")");
    } catch (_) {}
    throw Error("A chunk could not be loaded.");
  }
  if (job.phase === "load") {
    // Une lecture demande les chunks. Attendre avant la recherche / copie.
    const source = read(job.source);
    const dest = read(job.destination);
    if (job.age <= WARM_TICKS || !loadedBlock(source) || !loadedBlock(dest)) return false;
    job.phase = "scan";
    job.age = 0;
  }
  if (job.phase === "scan") {
    for (let n = 0; n < SCAN_PER_TICK && job.scanIndex < CHUNK ** 3; n++) {
      const local = probeLocal(job.scanIndex);
      const block = read(plus(job.source, local));
      if (!loadedBlock(block)) return false;
      // Les liquides peuvent s'écouler et ne sont pas des témoins fiables.
      if (block !== "Air" && !/water|lava/i.test(block)) {
        job.probe = local;
        job.expected = block;
        const destProbe = plus(job.destination, local);
        if (!loadedBlock(read(destProbe))) return false;
        api.setBlock(destProbe[0], destProbe[1], destProbe[2], "Air");
        job.phase = "copy";
        job.age = 0;
        return false;
      }
      job.scanIndex++;
      job.age = 0; // La recherche avance : ne pas confondre progrès et blocage.
    }
    if (job.scanIndex >= CHUNK ** 3) throw Error("The template is empty or contains no suitable verification block.");
    return false;
  }
  const sourceProbe = plus(job.source, job.probe);
  const destProbe = plus(job.destination, job.probe);
  if (job.phase === "copy") {
    const source = read(sourceProbe);
    const dest = read(destProbe);
    if (!loadedBlock(source) || !loadedBlock(dest) || dest !== "Air") return false;
    if (source !== job.expected) throw Error("The template verification block has changed.");
    api.copyChunk(job.source, job.destination);
    job.phase = "verify";
    job.age = 0;
    job.verifyTicks = 0;
    return false;
  }
  const dest = read(destProbe);
  if (!loadedBlock(dest)) return false; // Redemande le chunk sans compter un échec de copie.
  if (dest === job.expected) { run.queue.shift(); return run.queue.length === 0; }
  if (++job.verifyTicks < VERIFY_WAIT_TICKS) return false;
  if (++job.retries >= COPY_RETRIES) {
    try { api.log("NO EXIT | chunk copy failed: source=" + job.source.join(",") + " destination=" + job.destination.join(",") + " probe=" + destProbe.join(",")); } catch (_) {}
    throw Error("A chunk copy failed.");
  }
  // Une tentative peut avoir laissé un autre bloc à l'emplacement du témoin.
  if (dest !== "Air") api.setBlock(destProbe[0], destProbe[1], destProbe[2], "Air");
  job.phase = "copy";
  job.age = 0;
  return false;
}
function advance(id, run) {
  run.state = "loading"; // Bloquer immédiatement tous les autres clics.
  run.arrivals.clear();
  run.pendingTutorials.clear();
  for (const member of run.members) stopGuide(member);
  run.needsCleanup = true;
  // Le déplacement et la copie n'ont lieu qu'une fois l'écran noir.
  run.fade = { phase: "out", elapsed: 0, from: run.fade?.alpha || 0, alpha: run.fade?.alpha || 0 };
  for (const member of run.members) tint(member, run.fade.alpha);
  const room = selectRoom();
  run.roomId = room.id;
  run.isAnomaly = room.id !== "default";
  queueCopy(run, room.source, run.targets[1]);
  for (const member of run.members) playFor(member, "suspenseRiser", 0.6);
  for (const member of run.members) msg(member, [part("Correct answer.\n", "accent"), part("The elevator", "accent"), part(" is going up…", "muted")]);
}
// Vérification éphémère : ne plus suivre ni repositionner après l'arrivée.
function tryFloorArrival(id, run) {
  try { api.setPosition(id, translateEntrance(run, NO_EXIT.elevatorSpawn)); } catch (_) {}
}
function tickFloorArrivals(run, elapsed) {
  for (const [id, arrival] of run.arrivals) {
    let pos;
    try { pos = api.getPosition(id); } catch (_) {}
    if (vector(pos) && run.targets.some(target => same(chunkOrigin(pos), target))) {
      run.arrivals.delete(id); // Liberté de mouvement dès l'arrivée confirmée.
      recordArrival(id, run);
      const step = roomNumber(run);
      const seen = run.tutorials.get(id);
      if (seen && step >= 0 && step < 2 && !seen[step])
        run.pendingTutorials.set(id, { step, elapsed: 0 });
      continue;
    }
    arrival.elapsed += elapsed;
    if (arrival.elapsed < ARRIVAL_CHECK_MS) continue;
    arrival.elapsed = 0;
    if (arrival.attempts < ARRIVAL_ATTEMPTS) {
      arrival.attempts++;
      tryFloorArrival(id, run);
      continue;
    }
    // L'échec est individuel ; les autres membres peuvent continuer.
    try { api.log("NO EXIT | arrival failed for " + id + " at " + run.targets[0].join(",")); } catch (_) {}
    stopGuide(id);
    endRun(id);
    try { api.setPosition(id, NO_EXIT.lobby); } catch (_) {}
    applyMusic(id, true);
    try { msg(id, "Could not reach the floor. Returning to the lobby.", "alert"); } catch (_) {}
  }
}
// Décompte individuel après l'arrivée confirmée, même sans entrer dans le chunk central.
function tickRoomTutorials(run, elapsed) {
  for (const [id, pending] of run.pendingTutorials) {
    pending.elapsed += elapsed;
    if (pending.elapsed < TUTORIAL_DELAY_MS || guides.has(id)) continue;
    run.pendingTutorials.delete(id);
    const seen = run.tutorials.get(id);
    if (!seen || seen[pending.step] || roomNumber(run) !== pending.step) continue;
    seen[pending.step] = true;
    startGuide(id, pending.step === 0 ? FIRST_ROOM_GUIDE : SECOND_ROOM_GUIDE);
  }
}
function gameTick(ms) {
  tickGuides(ms);
  const elapsed = Number.isFinite(ms) && ms > 0 ? ms : 50;
  musicElapsed += elapsed;
  if (musicElapsed >= MUSIC_INTERVAL_MS) {
    musicElapsed %= MUSIC_INTERVAL_MS;
    try { for (const id of api.getPlayerIds()) { applyMusic(id, runs.has(id)); syncRecord(id); } } catch (_) {}
  }
  npcTicks++;
  if (tuneNpc && receptionistId != null) {
    tuneNpc = false;
    try { api.setLifeformScale(receptionistId, RECEPTIONIST_SCALE); } catch (_) {}
    try { for (const id of api.getPlayerIds()) setReceptionPrompt(id); } catch (_) {}
    for (const [key, value] of [["baseWalkingSpeed", 0], ["baseRunningSpeed", 0], ["attackDamage", 0], ["hostilityRadius", 0], ["chaseRadius", 0]]) {
      try { api.setMobSetting(receptionistId, key, value); } catch (_) {}
    }
  }
  if (receptionistId == null && npcTicks % 40 === 1) spawnReceptionist();
  updateReceptionProximity();
  for (const run of new Set(runs.values())) {
    const id = run.members.values().next().value;
    if (id == null) continue;
    try {
      tickFade(run, elapsed);
      if (run.state === "loading") {
        if (run.fade?.phase === "out") continue;
        if (run.needsCleanup) {
          run.needsCleanup = false;
          cleanupRoom(run);
          if (!run.members.size) continue;
        }
        // Après le premier étage, garder le joueur hors du chunk remplacé.
        if (run.floor > 1) for (const member of run.members) { try { api.setPosition(member, translateEntrance(run, NO_EXIT.elevatorSpawn)); } catch (_) {} }
        if (processCopy(run)) {
          const roomOrigin = run.targets[1];
          const [x, y, z] = plus(roomOrigin, [16, 4, 16]);
          // Une erreur dans un événement personnalisé ne doit pas interrompre le jeu.
          try {
            const cleanup = onRoomEvent(run.roomId, roomNumber(run), x, y, z, id);
            if (typeof cleanup === "function") run.roomCleanup = cleanup;
          }
          catch (e) { try { api.log("NO EXIT | onRoomEvent : " + String(e)); } catch (_) {} }
          // L'événement peut lui-même terminer la partie ou déconnecter le joueur.
          if (!run.members.size) { cleanupRoom(run); continue; }
          updateFloorBoard(run);
          run.state = "playing";
          if (run.fade) run.fade = { phase: "in", elapsed: 0, alpha: 1 };
          for (const member of run.members) {
            run.arrivals.set(member, { attempts: 1, elapsed: 0 });
            tryFloorArrival(member, run);
            // Une seule fois à l'arrivée, sans verrouiller la caméra ensuite.
            try { api.setCameraDirection(member, [-1, 0, 0]); } catch (_) {}
            showButtonArrows(member, run);
            msg(member, [part("Floor " + roomNumber(run), "accent"), part(" — explore the room.")]);
          }
        }
      }
      if (run.state === "playing") {
        tickRoomTutorials(run, elapsed);
        tickFloorArrivals(run, elapsed);
        if (!run.members.size) continue;
        tickAmbience(run, elapsed);
      }
    } catch (e) { const member = run.members.values().next().value; if (member != null) fail(member, e.message || "An error occurred while preparing the room."); }
  }
}
// Shop sans coût : les cases servent uniquement de boutons de navigation.
function shopItem(title, description, button, hidden = false, input = undefined) {
  const item = { image: "Compass", customTitle: title, description, buyButtonText: button, canBuy: true, hidden };
  if (input) item.userInput = input;
  return item;
}
function playerName(id) {
  try { return api.getEntityName(id) || "A player"; } catch (_) { return "A player"; }
}
function partyName(party) { return playerName(party.host) + "'s Party"; }
function refreshShop(id) {
  if (!canUseReception(id)) return;
  const party = playerParty.get(id);
  const playing = runs.has(id);
  const options = [...new Set([...parties.values()].filter(p => p.members.size < MAX_PARTY_SIZE).map(partyName))];
  const host = party && party.host === id;
  const items = {
    solo: shopItem("Play solo", "Start a private game immediately.", "Play", !!party || playing),
    create: shopItem("Create a party", "Create a waiting room and invite players to join.", "Create", !!party || playing),
    join: shopItem("Join a party", options.length ? "Choose a waiting party." : "No party is currently waiting.", "Join", !!party || playing || !options.length, { type: "dropdown", dropdownOptions: options.length ? options : ["No parties"], shouldResetSelectionOnOptionsChange: true }),
    start: shopItem(party ? "Start " + partyName(party) : "Start party", party ? party.members.size + "/" + MAX_PARTY_SIZE + " players. Everyone starts together." : "", "Start", !host || playing),
    leave: shopItem("Leave party", "Leave the waiting room.", "Leave", !party || playing),
    waiting: shopItem(party ? partyName(party) : "Party", party ? party.members.size + "/" + MAX_PARTY_SIZE + " players. Waiting for the host." : "", "Waiting", !party || !!host || playing),
  };
  items.waiting.canBuy = false;
  for (const [key, item] of Object.entries(items)) {
    if (SHOP_IMAGES[key]) item.image = SHOP_IMAGES[key];
    api.createShopItemForPlayer(id, SHOP_CATEGORY, key, item);
  }
  api.configureShopCategoryForPlayer(id, SHOP_CATEGORY, { customTitle: "Play", autoSelectCategory: true });
}
function canUseReception(id) {
  if (receptionistId == null || runs.has(id)) return false;
  try {
    const player = api.getPosition(id), npc = api.getPosition(receptionistId);
    return vector(player) && vector(npc) && player.reduce((sum, n, i) => sum + (n - npc[i]) ** 2, 0) <= RECEPTION_RADIUS ** 2;
  } catch (_) { return false; }
}
function hideReceptionShop(id) {
  nearReception.delete(id);
  if (shopOpen.has(id)) {
    // Retirer d'abord l'état local pour éviter une boucle dans le callback.
    shopOpen.delete(id);
    try { api.openShop(id, true); } catch (_) {}
  }
  for (const key of SHOP_ITEMS) {
    try { api.resetShopItemForPlayer(id, SHOP_CATEGORY, key); } catch (_) {}
  }
}
function updateReceptionProximity() {
  let players;
  try { players = api.getPlayerIds(); } catch (_) { return; }
  for (const id of players) {
    if (!knownShopPlayers.has(id)) {
      initRecord(id); // Joueurs déjà connectés lors d'un rechargement du World Code.
      knownShopPlayers.add(id);
      // Nettoie aussi les éventuelles entrées laissées par un rechargement du code.
      hideReceptionShop(id);
    }
    if (!canUseReception(id)) {
      if (nearReception.has(id) || shopOpen.has(id)) hideReceptionShop(id);
      continue;
    }
    if (!nearReception.has(id)) {
      nearReception.add(id);
      openReceptionShop(id);
    }
  }
}
function refreshOpenShops() {
  for (const id of [...shopOpen]) {
    if (!canUseReception(id)) { hideReceptionShop(id); continue; }
    try { refreshShop(id); } catch (_) {}
  }
}
function openReceptionShop(id) {
  if (!canUseReception(id)) return;
  nearReception.add(id);
  try { refreshShop(id); api.openShop(id, false, SHOP_CATEGORY); }
  catch (_) { msg(id, "The reception menu could not be opened.", "alert"); }
}
function removeWaitingPlayer(id) {
  const party = playerParty.get(id);
  if (!party) return;
  playerParty.delete(id);
  party.members.delete(id);
  if (!party.members.size) parties.delete(party.id);
  else {
    if (party.host === id) party.host = party.members.values().next().value;
    for (const member of party.members) msg(member, partyName(party) + " now has " + party.members.size + " player(s)." + (party.host === member ? " You are the host." : ""));
  }
  refreshOpenShops();
}
function createParty(id) {
  if (runs.has(id) || playerParty.has(id)) { msg(id, "Leave your current game or party first."); return; }
  const party = { id: nextPartyId++, host: id, members: new Set([id]) };
  parties.set(party.id, party); playerParty.set(id, party);
  msg(id, partyName(party) + " created. Other players can join from the reception menu.");
  refreshOpenShops();
}
function joinParty(id, input) {
  if (runs.has(id) || playerParty.has(id)) { msg(id, "Leave your current game or party first."); return; }
  // Les noms du menu sont des chaînes ; ne jamais choisir arbitrairement entre deux homonymes.
  const matches = [...parties.values()].filter(p => partyName(p) === String(input || ""));
  if (matches.length > 1) { msg(id, "Multiple parties have this name. Please ask a host to change or leave their party."); refreshOpenShops(); return; }
  const party = matches[0];
  if (!party || party.members.size >= MAX_PARTY_SIZE) { msg(id, "This party is no longer available. Refresh the menu and try again."); refreshOpenShops(); return; }
  const name = playerName(id);
  for (const member of party.members) msg(member, [part(name, "accent"), part(" joined " + partyName(party) + ".")]);
  party.members.add(id); playerParty.set(id, party);
  for (const member of party.members) msg(member, partyName(party) + " now has " + party.members.size + " player(s).");
  refreshOpenShops();
}
function startParty(id) {
  const party = playerParty.get(id);
  if (!party || party.host !== id || parties.get(party.id) !== party) { msg(id, "Only the party host can start the game."); return; }
  const members = [...party.members];
  if (!begin(id, members)) return;
  parties.delete(party.id);
  for (const member of members) playerParty.delete(member);
  refreshOpenShops();
}
onPlayerToggledShopMenu = (id, isOpen) => {
  if (!isOpen) { shopOpen.delete(id); return; }
  shopOpen.add(id);
  if (!canUseReception(id)) { hideReceptionShop(id); return; }
  try { refreshShop(id); } catch (_) {}
};
onPlayerBoughtShopItem = (id, category, item, bought, input) => {
  if (category !== SHOP_CATEGORY || !canUseReception(id)) return;
  if (item === "solo") {
    if (playerParty.has(id)) { msg(id, "Leave your party first."); return; }
    begin(id);
  } else if (item === "create") createParty(id);
  else if (item === "join") joinParty(id, input);
  else if (item === "start") startParty(id);
  else if (item === "leave") { removeWaitingPlayer(id); msg(id, "You left the party."); }
};
function setReceptionPrompt(id) {
  if (receptionistId == null) return;
  try { api.setOtherEntitySetting(id, receptionistId, "interactable", true); } catch (_) {}
  try { api.setOtherEntitySetting(id, receptionistId, "interactionPrompt", "Open game menu"); } catch (_) {}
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
  initRecord(id);
  api.setPosition(id, NO_EXIT.lobby);
  knownShopPlayers.add(id);
  hideReceptionShop(id);
  msg(id, [part("Welcome. ", "accent"), part("Approach the receptionist to open the game menu. "),
    part("/guide", "accent"), part(" to replay the guide · ", "muted"),
    part("/guide stop", "accent"), part(" to close it.", "muted")]);
  spawnReceptionist();
  setReceptionPrompt(id);
  applyMusic(id, true);
};
onPlayerLeave = (id) => { finishRecord(id); shopOpen.delete(id); nearReception.delete(id); knownShopPlayers.delete(id); removeWaitingPlayer(id); stopGuide(id, false); endRun(id); };
playerCommand = (id, command) => {
  const text = String(command ?? "").trim().replace(/^\//, "").toLowerCase();
  if (text === "guide" || text === "guide stop") {
    const run = runs.get(id);
    const pending = run?.pendingTutorials.get(id);
    if (pending) { run.tutorials.get(id)[pending.step] = true; run.pendingTutorials.delete(id); }
    if (text === "guide") startGuide(id); else stopGuide(id);
    return true;
  }
  // Ne rien retourner : les commandes natives Bloxd doivent rester disponibles.
};
// Les deux parties sont des variantes de blocs distinctes, pas des blockData.
function doorPart(name) {
  if (typeof name !== "string") return null;
  const parts = name.split("|");
  const match = /^(_?)(.+ Door)( Top)?$/.exec(parts[0]);
  if (!match || (match[1] === "_") !== !!match[3]) return null;
  if (parts.length > 1 && (parts[1] !== "meta" || !/^rot[1-4]$/.test(parts[2]) ||
      !/^(open|closed)$/.test(parts[3]))) return null;
  return { root: match[2], top: !!match[3], rot: parts.length > 1 ? Number(parts[2][3]) : 1,
    open: parts.length > 1 && parts[3] === "open", extra: parts.slice(4) };
}
function toggleDoor(x, y, z) {
  const clicked = doorPart(api.getBlock(x, y, z));
  if (!clicked) return false;
  const bottomY = clicked.top ? y - 1 : y;
  const bottom = doorPart(api.getBlock(x, bottomY, z));
  const top = doorPart(api.getBlock(x, bottomY + 1, z));
  // Ne jamais remplacer un bloc voisin ou une moitié d'un autre type de porte.
  if (!bottom || bottom.top || !top || !top.top || bottom.root !== top.root ||
      bottom.rot !== top.rot || bottom.open !== top.open || bottom.extra.join("|") !== top.extra.join("|")) return false;
  // L’état open applique déjà le quart de tour : garder rot pour éviter 180° au total.
  const suffix = "|meta|rot" + bottom.rot + "|" + (bottom.open ? "closed" : "open") +
    (bottom.extra.length ? "|" + bottom.extra.join("|") : "");
  // setBlock efface les données associées : les rétablir après chaque remplacement.
  const bottomData = api.getBlockData(x, bottomY, z);
  const topData = api.getBlockData(x, bottomY + 1, z);
  api.setBlock(x, bottomY, z, bottom.root + suffix);
  api.setBlock(x, bottomY + 1, z, "_" + top.root + " Top" + suffix);
  if (bottomData && Object.keys(bottomData).length) api.setBlockData(x, bottomY, z, bottomData);
  if (topData && Object.keys(topData).length) api.setBlockData(x, bottomY + 1, z, topData);
  try { api.broadcastSound(bottom.open ? "doorClose" : "doorOpen-bloxd", 1, 1,
    { playerIdOrPos: [x + 0.5, bottomY + 1, z + 0.5] }); } catch (_) {}
  return true;
}
onPlayerClick = (id, alt, x, y, z, block, target) => {
  if (receptionistId != null && target === receptionistId) { openReceptionShop(id); return; }
  if (target == null && blockVector([x, y, z]) && doorPart(block)) { toggleDoor(x, y, z); return; }
  const run = runs.get(id);
  if (!run || run.state !== "playing" || target != null || !blockVector([x, y, z])) return;
  const clicked = [x, y, z];
  const anomaly = same(clicked, translateExit(run, NO_EXIT.anomalyButton));
  const normal = same(clicked, translateEntrance(run, NO_EXIT.normalButton));
  if (!anomaly && !normal) return;
  if (anomaly !== run.isAnomaly) {
    fail(id, "Wrong answer. Game over.");
    return;
  }
  run.floor++;
  try { advance(id, run); } catch (e) { fail(id, e.message || "An error occurred while preparing the room."); }
};
// Les entités interactables utilisent l'alt-action native (clavier et tactile).
onPlayerAltAction = (id, x, y, z, block, target) => {
  if (receptionistId != null && target === receptionistId) openReceptionShop(id);
};
// Bloquer les lits et éviter que l’alt-action native ne double l’interaction manuelle des portes.
onPlayerAttemptAltAction = (id, x, y, z, block, target) => {
  if (target == null && typeof block === "string" &&
      (/(?:^|[ _])Bed(?:$|[ _|])/.test(block) || doorPart(block))) return "preventAction";
};
// L'ouverture ou la fermeture d'une trappe modifie son état de bloc.
// Ne pas empêcher de placer ou de casser les trappes dans le monde d'édition.
onPlayerChangeBlock = (id, x, y, z, fromBlock, toBlock) => {
  if (typeof fromBlock === "string" && typeof toBlock === "string" &&
      fromBlock.includes("Trapdoor") && toBlock.includes("Trapdoor")) return "preventChange";
};
// Désactiver les dégâts entre joueurs, y compris hors d’une partie.
onPlayerDamagingOtherPlayer = () => "preventDamage";
onPlayerDamagingMob = (id, mobId) => { if (mobId === receptionistId) return "preventDamage"; };
onWorldAttemptDespawnMob = (mobId) => { if (mobId === receptionistId) return "preventDespawn"; };
onMobDespawned = (mobId) => { if (mobId === receptionistId) receptionistId = null; };
onRespawnRequest = (id) => { hideReceptionShop(id); removeWaitingPlayer(id); stopGuide(id); endRun(id); applyMusic(id, true); return NO_EXIT.lobby; };
onClose = () => {
  for (const id of guides.keys()) stopGuide(id);
  for (const id of runs.keys()) endRun(id);
  for (const id of knownShopPlayers) hideReceptionShop(id);
  for (const id of records.keys()) finishRecord(id);
  parties.clear(); playerParty.clear(); shopOpen.clear(); nearReception.clear(); knownShopPlayers.clear();
  if (receptionistId != null) { const id = receptionistId; receptionistId = null; try { api.despawnMob(id); } catch (_) {} }
};
tick = gameTick;

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const code = fs.readFileSync(process.env.NO_EXIT_TEST_CODE || 'src/worldCode.js', 'utf8');
const key = p => p.join(',');
const origin = p => p.map(n => Math.floor(n / 32) * 32);
function setup({copyWorks = true, loaded = true, sourceEmpty = false, dialogueWorks = true, lobbyName = "public", db = new Map()} = {}) {
  const cells = new Map(), copiedChunks = new Map(), positions = new Map(), copies = [], messages = [], styledMessages = [], scales = [], dialogues = [], logs = [], arrows = new Map(), arrowCalls = [], shopItems = new Map(), shopOpens = [], activePlayers = new Set(), blockData = new Map(), boardWrites = [], cameraCalls = [], optionCalls = [], clientOptions = new Map(), entitySettings = [], sounds = [], doorSounds = [], particles = [], dbWrites = [], leaderboardValues = [];
  const sources = new Set();
  for (let x = -1; x <= 29; x++) sources.add(key([x * 32,32,0]));
  function getBlock(x,y,z) {
    if (!loaded) return null;
    const p = [x,y,z], cell = key(p), chunk = origin(p), c = key(chunk);
    if (cells.has(cell)) return cells.get(cell);
    const source = copiedChunks.get(c) || (sources.has(c) ? c : null);
    if (source) {
      if (!sourceEmpty && source === '0,32,0' && x-chunk[0] === 1 && y-chunk[1] === 6 && z-chunk[2] === 16) return 'Noticeboard';
      return !sourceEmpty && x - chunk[0] === 16 && y - chunk[1] === 0 && z - chunk[2] === 16 ? 'Bedrock' : 'Air';
    }
    return 'Stone';
  }
  const api = {
    sendMessage: (id, m) => { styledMessages.push([id, m]); messages.push([id, m.map(p => p.str).join('')]); },
    getLobbyName: () => lobbyName,
    getEntityName: id => id === 'p' ? 'Alice' : id === 'q' ? 'Bob' : String(id),
    getPlayerDbValue: (id, key) => db.get(id)?.get(key) ?? null,
    setPlayerDbValue(id, key, value) { if (!db.has(id)) db.set(id, new Map()); db.get(id).set(key,value); dbWrites.push([id,key,value]); },
    setTargetedPlayerSettingForEveryone(id, setting, value, includeNewJoiners) { leaderboardValues.push([id,setting,value,includeNewJoiners]); },
    createShopItemForPlayer(id, category, item, value) {
      if (!shopItems.has(id)) shopItems.set(id, new Map());
      shopItems.get(id).set(category + ':' + item, value);
    },
    configureShopCategoryForPlayer() {},
    resetShopItemForPlayer(id, category, item) { shopItems.get(id)?.delete(category + ':' + item); },
    getPlayerIds: () => [...activePlayers],
    openShop(id, toggle, category) {
      const wasOpen = shopOpens.includes(id);
      if (toggle && wasOpen) { shopOpens.splice(shopOpens.indexOf(id), 1); ctx.onPlayerToggledShopMenu(id,false); }
      else if (!wasOpen) { shopOpens.push(id); ctx.onPlayerToggledShopMenu(id,true); }
    },
    setLifeformScale: (id, scale) => scales.push([id, scale]),
    setDirectionArrow(player, id, pos, text, distance, style) {
      if (!arrows.has(player)) arrows.set(player, new Map());
      const arrow = { pos: Array.from(pos), text, distance, color: style.color };
      arrows.get(player).set(id, arrow); arrowCalls.push([player, id, arrow]);
    },
    clearDirectionArrow(player, id) { arrows.get(player)?.delete(id); },
    log: value => logs.push(value),
    setPosition: (id, pos) => positions.set(id, Array.from(pos)),
    getPosition: id => positions.get(id),
    setCameraDirection: (id, direction) => cameraCalls.push([id, Array.from(direction), positions.get(id)]),
    attemptSpawnMob: (type,x,y,z) => { positions.set('npc',[x,y,z]); return 'npc'; }, setMobSetting() {}, despawnMob() {}, getBlock,
    setClientOption(id, option, value) {
      if (option === 'dialogue' && !dialogueWorks) throw Error("dialogue indisponible");
      if (!clientOptions.has(id)) clientOptions.set(id, new Map());
      clientOptions.get(id).set(option,value); optionCalls.push([id,option,value]);
      if (option === 'dialogue') dialogues.push([id, option, value]);
    },
    getClientOption(id, option) { return clientOptions.get(id)?.get(option); },
    setOtherEntitySetting(id, target, setting, value) { entitySettings.push([id,target,setting,value]); },
    playSound(id, name, volume, rate) { sounds.push([id,name,volume,rate]); },
    broadcastSound(name, volume, rate, position) { doorSounds.push([name,volume,rate,JSON.parse(JSON.stringify(position))]); },
    playParticleEffect(opts) { particles.push(JSON.parse(JSON.stringify(opts))); },
    setBlock: (x,y,z,block) => { cells.set(key([x,y,z]), block); blockData.delete(key([x,y,z])); },
    getBlockData: (x,y,z) => blockData.get(key([x,y,z])) || {},
    setBlockData: (x,y,z,data) => {
      const value=JSON.parse(JSON.stringify(data));
      blockData.set(key([x,y,z]),value); boardWrites.push([[x,y,z],value]);
    },
    copyChunk(from,to) {
      copies.push([Array.from(from), Array.from(to)]);
      if (copyWorks) {
        const dest = key(origin(to));
        for (const k of cells.keys()) if (key(origin(k.split(',').map(Number))) === dest) cells.delete(k);
        for (const k of blockData.keys()) if (key(origin(k.split(',').map(Number))) === dest) blockData.delete(k);
        copiedChunks.set(dest,key(origin(from)));
      }
    },
  };
  const ctx = vm.createContext({api, Math: Object.create(Math)}); vm.runInContext(code, ctx);
  const join=ctx.onPlayerJoin, leave=ctx.onPlayerLeave;
  ctx.onPlayerJoin=(id,...args)=>{ activePlayers.add(id); return join(id,...args); };
  ctx.onPlayerLeave=(id,...args)=>{ activePlayers.delete(id); return leave(id,...args); };
  return {ctx, positions, copies, messages, styledMessages, scales, dialogues, logs, arrows, arrowCalls, shopItems, shopOpens, blockData, boardWrites, cameraCalls, optionCalls, clientOptions, entitySettings, sounds, doorSounds, particles, db, dbWrites, leaderboardValues, evalCode: str => vm.runInContext(str, ctx)};
}
function ticks(ctx, n) { for (let i=0;i<n;i++) ctx.tick(50); }
function click(ctx,id,pos) { ctx.onPlayerClick(id,false,...pos,'Button',null); }
function solo(ctx,id) { ctx.api.setPosition(id,[19.5,3,21.5]); ctx.onPlayerClick(id,false,0,0,0,null,'npc'); ctx.onPlayerBoughtShopItem(id,'no-exit-play','solo',null); }
function start(s,id='p') { s.ctx.onPlayerJoin(id); solo(s.ctx,id); ticks(s.ctx, 25); }
function translated(origin, position) { return origin.map((n,i) => n + position[i] - [0,32,0][i]); }
function normalButton(at) { return translated(at,[28,36,14]); }
function anomalyButton(at) { return at.map((n,i) => n + [-61,4,18][i]); }
function waitTutorial(s) { s.ctx.tick(4000); }
function enterRoom(s,id='p') {
  const room=Array.from(s.evalCode(`runs.get(${JSON.stringify(id)}).targets[1]`));
  s.positions.set(id,room.map((n,i) => n + [16,4,16][i]));
  ticks(s.ctx,1);
}


test('coordonnées de chunk converties une seule fois, y compris négatives', () => {
  const s=setup();
  assert.deepEqual(Array.from(s.evalCode('NO_EXIT.templates.entrance')), [0,32,0]);
  assert.deepEqual(Array.from(s.evalCode('NO_EXIT.templates.room')), [32,32,0]);
  assert.deepEqual(Array.from(s.evalCode('NO_EXIT.templates.exit')), [-32,32,0]);
  assert.equal(s.evalCode('NO_EXIT.templates.anomalies.length'),28);
  assert.deepEqual(Array.from(s.evalCode('NO_EXIT.templates.anomalies[0].source')), [64,32,0]);
  assert.deepEqual(Array.from(s.evalCode('NO_EXIT.templates.anomalies[27].source')), [928,32,0]);
});
test('join, trois copies et apparition translatée : première salle normale', () => {
  const s=setup(); start(s);
  assert.equal(s.copies.length, 3);
  assert.deepEqual(s.copies.map(x => x[0]), [[0,32,0],[32,32,0],[-32,32,0]]);
  const at=s.copies[0][1];
  assert.deepEqual(s.copies[1][1], [at[0]-32,at[1],at[2]]);
  assert.deepEqual(s.copies[2][1], [at[0]-64,at[1],at[2]]);
  assert.deepEqual(s.positions.get('p'), translated(at,[29,35,17]));
  assert.ok(s.copies.every(([,p]) => p.every((n,i) => n >= [-100000,1000,-100000][i] && n+31 <= [100000,10000,100000][i])));
  assert.equal(s.evalCode('runs.get("p").isAnomaly'), false);
  assert.equal(s.evalCode('runs.get("p").state'), 'playing');
});
test('boutons translatés, réponse normale correcte, puis anomalie trouvée', () => {
  const s=setup(); start(s); const at=s.copies[0][1];
  // Entrer dans le couloir ne déclenche plus rien.
  s.positions.set('p', normalButton(at)); ticks(s.ctx,3); assert.equal(s.copies.length,3);
  s.evalCode('NO_EXIT.normalChance = 0; Math.random = () => 0.5');
  const before = s.messages.length;
  click(s.ctx,'p',normalButton(at));
  assert.equal(s.messages.length, before + 1);
  assert.match(s.messages.at(-1)[1], /Correct answer\.\nThe elevator is going up…/);
  assert.deepEqual(s.positions.get('p'), normalButton(at)); // Le fondu précède la téléportation.
  click(s.ctx,'p',normalButton(at)); // ignored during load
  ticks(s.ctx,30); assert.equal(s.copies.length,4);
  assert.deepEqual(s.copies[3][0],[512,32,0]);
  assert.deepEqual(s.copies[3][1],s.copies[1][1]);
  assert.equal(s.evalCode('runs.get("p").floor'),2);
  assert.equal(s.evalCode('runs.get("p").isAnomaly'),true);
  const beforeAnomaly = s.messages.length;
  click(s.ctx,'p',anomalyButton(at));
  assert.equal(s.messages.length, beforeAnomaly + 1);
  assert.match(s.messages.at(-1)[1], /Correct answer\.\nThe elevator is going up…/);
  assert.equal(s.evalCode('runs.get("p").floor'),3);
});
test('fausse anomalie : retour au spawn, partie annulée et redémarrage possible', () => {
  const s=setup(); start(s); const at=s.copies[0][1];
  click(s.ctx,'p',anomalyButton(at));
  assert.match(s.messages.at(-1)[1],/Wrong answer.*Game over/);
  assert.deepEqual(s.positions.get('p'),[16,3,3]);
  assert.equal(s.evalCode('runs.has("p")'),false);
  ticks(s.ctx,30); assert.equal(s.copies.length,3);
  solo(s.ctx,'p'); ticks(s.ctx,25);
  assert.equal(s.evalCode('runs.get("p").floor'),1);
  assert.equal(s.copies.length,6);
});
test('anomalie manquée : arrêt individuel sans copie supplémentaire', () => {
  const s=setup(); start(s,'p'); start(s,'q');
  const pAt=s.copies[0][1], qFloor=s.evalCode('runs.get("q").floor');
  s.evalCode('NO_EXIT.normalChance = 0; Math.random = () => 0.5');
  click(s.ctx,'p',normalButton(pAt)); ticks(s.ctx,30);
  assert.equal(s.evalCode('runs.get("p").isAnomaly'),true);
  const before=s.copies.length;
  click(s.ctx,'p',normalButton(pAt));
  assert.deepEqual(s.positions.get('p'),[16,3,3]);
  assert.match(s.messages.at(-1)[1],/Wrong answer.*Game over/);
  assert.equal(s.evalCode('runs.has("p")'),false);
  assert.equal(s.evalCode('runs.get("q").floor'),qFloor);
  ticks(s.ctx,30); assert.equal(s.copies.length,before);
});
test('le clic ailleurs ou dans le modèle original ne valide pas une réponse', () => {
  const s=setup(); start(s);
  const entrance=s.copies[0][1];
  // L'ancienne position du bouton de sortie se trouve maintenant dans la salle.
  click(s.ctx,'p',translated(entrance,[-29,36,18]));
  click(s.ctx,'p',[28,36,14]); click(s.ctx,'p',[0,0,0]); ticks(s.ctx, 5);
  assert.equal(s.evalCode('runs.get("p").floor'),1);
});
test('tirage : frontière 42 % et choix uniforme des anomalies', () => {
  const s=setup(); s.evalCode('Math.random = () => 0.419999'); assert.equal(s.evalCode('selectRoom().source[0]'),32);
  s.evalCode('Math.random = () => 0.42'); assert.equal(s.evalCode('selectRoom().source[0]'),416);
  s.evalCode('Math.random = () => 0.99'); assert.equal(s.evalCode('selectRoom().source[0]'),928);
  s.evalCode('NO_EXIT.templates.anomalies = []'); assert.equal(s.evalCode('selectRoom().source[0]'),32);
});
test('copie silencieusement ratée : retour au lobby et libération', () => {
  const s=setup({copyWorks:false}); start(s);
  assert.deepEqual(s.positions.get('p'),[16,3,3]); assert.match(s.messages.at(-1)[1],/chunk copy failed/);
  assert.equal(s.evalCode('runs.size'),0);
});
test('chunk indisponible : délai borné et aucune copie', () => {
  const s=setup({loaded:false}); start(s); ticks(s.ctx,680);
  assert.equal(s.copies.length,0); assert.equal(s.evalCode('runs.size'),0);
  assert.match(s.messages.at(-1)[1],/chunk could not be loaded/);
});
test('modèle vide : recherche bornée, aucune copie', () => {
  const s=setup({sourceEmpty:true}); start(s); ticks(s.ctx,520);
  assert.equal(s.copies.length,0); assert.equal(s.evalCode('runs.size'),0);
  assert.match(s.messages.at(-1)[1],/template is empty/);
});
test('déconnexion et coexistence de plusieurs parties', () => {
  const s=setup(); s.ctx.onPlayerJoin('p'); s.ctx.onPlayerJoin('q');
  solo(s.ctx,'p'); solo(s.ctx,'q');
  assert.equal(s.evalCode('runs.size'),2);
  assert.equal(s.evalCode('[...runs.values()][0].targets.some(p => [...runs.values()][1].targets.some(q => same(p,q)))'),false);
  s.ctx.onPlayerLeave('p'); ticks(s.ctx,25); assert.equal(s.evalCode('runs.size'),1); assert.equal(s.copies.length,3);
});


test('tutoriel en deux étapes : quatre secondes après arrivée dans le couloir', () => {
  const s=setup(); s.ctx.onPlayerJoin('p');
  assert.equal(s.dialogues.length,0); // aucun tutoriel au lobby
  solo(s.ctx,'p'); ticks(s.ctx,25);
  assert.equal(s.dialogues.length,0); // ni dans l'ascenseur de départ
  const entrance=s.copies[0][1];
  assert.deepEqual(s.positions.get('p'),translated(entrance,[29,35,17]));
  const elapsed=s.evalCode('runs.get("p").pendingTutorials.get("p").elapsed');
  s.ctx.tick(4000-elapsed-1); assert.equal(s.dialogues.length,0);
  s.ctx.tick(1);
  let line=s.dialogues.at(-1);
  assert.equal(line[0],'p'); assert.equal(line[1],'dialogue');
  assert.equal(line[2].speakerName,'The Voice');
  assert.equal(line[2].voice,'regular');
  assert.match(line[2].line,/room.*normal.*Remember/);
  s.ctx.tick(8500);
  assert.match(s.dialogues.at(-1)[2].line,/nothing.*entrance elevator/i);
  click(s.ctx,'p',normalButton(entrance));
  assert.equal(s.dialogues.at(-1)[2],null); // ne pas continuer la première étape pendant le chargement
  ticks(s.ctx,30); assert.equal(s.dialogues.at(-1)[2],null); // deuxième ascenseur
  waitTutorial(s);
  assert.match(s.dialogues.at(-1)[2].line,/changed.*strange/);
  for (let i=0; i<3; i++) s.ctx.tick(8500);
  const lines=s.dialogues.filter(d => d[2] !== null).map(d => d[2].line);
  assert.equal(lines.length,6);
  assert.match(lines.join(' '),/anomaly.*exit/);
  assert.match(lines.join(' '),/Nothing unusual.*entrance/);
  assert.match(lines.join(' '),/mistake.*lobby/);
  s.ctx.tick(8500);
  assert.equal(s.dialogues.at(-1)[2],null);
  assert.equal(s.evalCode('guides.size'),0);
});
test('un tutoriel en attente est annulé en cas de transition, défaite ou commande', () => {
  for (const action of ['advance','fail','respawn','leave','guide stop','guide']) {
    const s=setup(); start(s); const entrance=s.copies[0][1];
    assert.equal(s.evalCode('runs.get("p").pendingTutorials.has("p")'),true);
    if (action === 'advance') { s.evalCode('NO_EXIT.normalChance=1'); click(s.ctx,'p',normalButton(entrance)); }
    if (action === 'fail') click(s.ctx,'p',anomalyButton(entrance));
    if (action === 'respawn') s.ctx.onRespawnRequest('p');
    if (action === 'leave') s.ctx.onPlayerLeave('p');
    if (action.startsWith('guide')) s.ctx.playerCommand('p',action);
    ticks(s.ctx,35); s.ctx.tick(4000);
    const first=s.dialogues.filter(([, , v])=>v?.line?.includes('Study this room'));
    assert.equal(first.length,action==='guide' ? 1 : 0,action);
  }
});

test('le délai de tutoriel commence à la confirmation de chaque arrivée du groupe', () => {
  const s=setup(); createGroup(s);
  const setPosition=s.ctx.api.setPosition; let postpone=true;
  s.ctx.api.setPosition=(id,pos)=>{ if (id!=='q' || !postpone) setPosition(id,pos); };
  shopAction(s,'p','start'); ticks(s.ctx,21);
  assert.equal(s.evalCode('runs.get("p").pendingTutorials.has("p")'),true);
  assert.equal(s.evalCode('runs.get("p").pendingTutorials.has("q")'),false);
  postpone=false; s.ctx.api.setPosition('q',s.positions.get('p')); s.ctx.tick(50);
  const delta=s.evalCode('runs.get("p").pendingTutorials.get("p").elapsed-runs.get("p").pendingTutorials.get("q").elapsed');
  assert.ok(delta>0);
  s.ctx.tick(4000-delta);
  assert.ok(s.dialogues.some(([id,,v])=>id==='p' && v?.line?.includes('Study this room')));
  assert.ok(!s.dialogues.some(([id,,v])=>id==='q' && v?.line?.includes('Study this room')));
  s.ctx.tick(delta);
  assert.ok(s.dialogues.some(([id,,v])=>id==='q' && v?.line?.includes('Study this room')));
});

test('un guide déjà affiché ne se fait pas interrompre par le tutoriel différé', () => {
  const s=setup(); s.ctx.onPlayerJoin('p'); s.ctx.playerCommand('p','guide');
  solo(s.ctx,'p'); ticks(s.ctx,25); waitTutorial(s);
  assert.equal(s.evalCode('guides.get("p").lines.length'),6);
  assert.equal(s.evalCode('runs.get("p").pendingTutorials.has("p")'),true);
  for (let i=0; i<6; i++) s.ctx.tick(8500);
  assert.match(s.dialogues.at(-1)[2].line,/Remember/);
});
test('guide indépendant par joueur, relançable et arrêtable', () => {
  const s=setup(); start(s,'p'); waitTutorial(s); s.ctx.tick(2500);
  start(s,'q'); waitTutorial(s); s.ctx.tick(1000);
  assert.equal(s.evalCode('guides.get("p").index'),1);
  assert.equal(s.evalCode('guides.get("q").index'),0);
  assert.equal(s.ctx.playerCommand('p','/guide'),true);
  assert.equal(s.evalCode('guides.get("p").index'),0);
  assert.equal(s.ctx.playerCommand('p','guide stop'),true);
  assert.equal(s.dialogues.at(-1)[0],'p'); assert.equal(s.dialogues.at(-1)[2],null);
  assert.equal(s.evalCode('guides.has("q")'),true);
  assert.equal(s.ctx.playerCommand('q','autre'),undefined);
  s.ctx.onPlayerLeave('q'); assert.equal(s.evalCode('guides.size'),0);
  const count=s.dialogues.length; s.ctx.tick(8500); assert.equal(s.dialogues.length,count);
});
test('le guide de salle s’arrête en cas de défaite', () => {
  const s=setup(); start(s); const at=s.copies[0][1]; waitTutorial(s);
  assert.equal(s.evalCode('guides.has("p")'),true);
  click(s.ctx,'p',anomalyButton(at));
  assert.equal(s.evalCode('guides.has("p")'),false);
  assert.equal(s.dialogues.at(-1)[2],null);
  const count=s.dialogues.length; s.ctx.tick(8500); assert.equal(s.dialogues.length,count);
});
test('une API de dialogue indisponible ne bloque pas le jeu', () => {
  const s=setup({dialogueWorks:false}); start(s); waitTutorial(s);
  assert.equal(s.evalCode('guides.size'),0);
  assert.equal(s.evalCode('runs.get("p").state'),'playing');
  assert.equal(s.copies.length,3);
});
test('respawn et fermeture nettoient le guide', () => {
  const s=setup(); start(s,'p'); start(s,'q'); waitTutorial(s);
  s.ctx.onRespawnRequest('p'); assert.equal(s.evalCode('guides.has("p")'),false);
  s.ctx.onClose(); assert.equal(s.evalCode('guides.size'),0);
  assert.equal(s.dialogues.at(-1)[0],'q'); assert.equal(s.dialogues.at(-1)[2],null);
});
test('tutoriel non répété dans une salle, mais rejoué à chaque nouvelle partie', () => {
  const s=setup(); start(s); let entrance=s.copies[0][1]; waitTutorial(s);
  assert.match(s.dialogues.at(-1)[2].line,/Remember/);
  s.ctx.playerCommand('p','guide stop'); const count=s.dialogues.length;
  s.positions.set('p',translated(entrance,[29,35,17])); ticks(s.ctx,2); enterRoom(s);
  assert.equal(s.dialogues.length,count);
  click(s.ctx,'p',anomalyButton(entrance));
  solo(s.ctx,'p'); ticks(s.ctx,25);
  const countBefore=s.dialogues.length;
  assert.equal(s.evalCode('runs.get("p").floor'),1);
  assert.equal(s.evalCode('guides.has("p")'),false); // délai après arrivée
  waitTutorial(s);
  assert.ok(s.dialogues.length>countBefore);
  assert.match(s.dialogues.at(-1)[2].line,/Remember/);
});
test('le tutoriel automatique ne revient pas aux salles ultérieures normales', () => {
  const s=setup(); start(s); const entrance=s.copies[0][1];
  s.evalCode('NO_EXIT.normalChance = 1'); waitTutorial(s);
  click(s.ctx,'p',normalButton(entrance)); ticks(s.ctx,30); waitTutorial(s);
  assert.match(s.dialogues.at(-1)[2].line,/changed.*strange/);
  click(s.ctx,'p',normalButton(entrance)); ticks(s.ctx,30);
  const count=s.dialogues.length; enterRoom(s);
  assert.equal(s.evalCode('runs.get("p").floor'),3);
  assert.equal(s.dialogues.length,count);
});
test('la commande guide rejoue toutes les consignes même au lobby', () => {
  const s=setup(); s.ctx.onPlayerJoin('p'); assert.equal(s.dialogues.length,0);
  assert.equal(s.ctx.playerCommand('p','/guide'),true);
  for (let i=0; i<6; i++) s.ctx.tick(8500);
  assert.equal(s.dialogues.filter(d=>d[2] !== null).length,6);
  assert.equal(s.dialogues.at(-1)[2],null);
});


test('les commandes natives non gérées restent disponibles, notamment /tp', () => {
  const s=setup(); s.ctx.onPlayerJoin('p');
  for (const command of ['/tp 10 20 30', 'tp 10 20 30', '/spawn', '/guide autre', '']) {
    assert.equal(s.ctx.playerCommand('p',command),undefined);
  }
  assert.equal(s.ctx.playerCommand('p','guide'),true);
  assert.equal(s.ctx.playerCommand('p','guide stop'),true);
});


test('onRoomEvent : salle 0 puis anomalie et salle normale, centre traduit et un seul appel', () => {
  const s=setup(), events=[];
  s.ctx.onRoomEvent=(...args) => events.push({args, state:s.evalCode('runs.get("p").state'), copies:s.copies.length});
  start(s); const entrance=s.copies[0][1], room=s.copies[1][1];
  const center=room.map((n,i) => n + [16,4,16][i]);
  assert.deepEqual(events[0],{args:['default',0,...center,'p'], state:'loading', copies:3});
  s.evalCode('NO_EXIT.normalChance = 0; Math.random = () => 0.5');
  click(s.ctx,'p',normalButton(entrance));
  assert.equal(events.length,1); // pas d'appel tant que la copie n'est pas vérifiée
  ticks(s.ctx,30);
  assert.deepEqual(events[1],{args:[16,1,...center,'p'], state:'loading', copies:4});
  s.evalCode('NO_EXIT.normalChance = 1');
  click(s.ctx,'p',anomalyButton(entrance)); ticks(s.ctx,30);
  assert.deepEqual(events[2],{args:['default',2,...center,'p'], state:'loading', copies:5});
  ticks(s.ctx,30); assert.equal(events.length,3);
});
test('identifiants des anomalies restent stables si une entrée est retirée', () => {
  const s=setup(), events=[]; s.ctx.onRoomEvent=(...args) => events.push(args);
  start(s); const entrance=s.copies[0][1];
  s.evalCode('NO_EXIT.templates.anomalies.shift(); NO_EXIT.normalChance = 0; Math.random = () => 0');
  click(s.ctx,'p',normalButton(entrance)); ticks(s.ctx,30);
  assert.equal(events[1][0],3); assert.deepEqual(s.copies[3][0],[96,32,0]);
});
test('événement indépendant par joueur et absent en cas de copie ratée ou déconnexion', () => {
  const s=setup(), events=[]; s.ctx.onRoomEvent=(...args) => events.push(args);
  s.ctx.onPlayerJoin('p'); s.ctx.onPlayerJoin('q');
  solo(s.ctx,'p'); solo(s.ctx,'q');
  s.ctx.onPlayerLeave('p'); ticks(s.ctx,25);
  assert.equal(events.length,1); assert.equal(events[0][5],'q');
  const bad=setup({copyWorks:false}), failures=[]; bad.ctx.onRoomEvent=(...args) => failures.push(args);
  start(bad); assert.equal(failures.length,0);
});
test('une erreur de code personnalisé est journalisée sans annuler la partie', () => {
  const s=setup(); let calls=0;
  s.ctx.onRoomEvent=() => { calls++; throw Error('anomalie personnalisée'); };
  start(s); ticks(s.ctx,10);
  assert.equal(calls,1); assert.equal(s.evalCode('runs.get("p").state'),'playing');
  assert.match(s.logs[0],/onRoomEvent.*anomalie personnalisée/);
});
test('les identifiants d’anomalie dupliqués sont refusés', () => {
  const s=setup();
  s.evalCode('NO_EXIT.templates.anomalies[1].id = NO_EXIT.templates.anomalies[0].id');
  s.ctx.onPlayerJoin('p'); solo(s.ctx,'p'); ticks(s.ctx,10);
  assert.equal(s.copies.length,0); assert.match(s.messages.at(-1)[1],/unique numeric ID/);
});

test('nettoyage du mob à chaque changement de salle, avant la copie suivante', () => {
  const s=setup(), spawned=[], despawned=[];
  s.ctx.api.attemptSpawnMob = (type,x,y,z,opts) => {
    if (opts.name === 'Reception') { s.positions.set('npc',[x,y,z]); return 'npc'; }
    const id='mob'+spawned.length; spawned.push({id, pos:[x,y,z]}); return id;
  };
  s.ctx.api.despawnMob = id => despawned.push(id);
  s.ctx.onRoomEvent=(roomId, roomNum, x, y, z) => {
    const mob=s.ctx.api.attemptSpawnMob('NPC',x,y,z,{name:'Anomaly'});
    return () => { if (mob != null) s.ctx.api.despawnMob(mob); };
  };
  start(s); const entrance=s.copies[0][1];
  assert.equal(spawned.length,1);
  click(s.ctx,'p',normalButton(entrance));
  assert.deepEqual(despawned,[]); assert.equal(s.copies.length,3);
  ticks(s.ctx,30); assert.deepEqual(despawned,['mob0']); assert.equal(spawned.length,2);
  s.ctx.onPlayerLeave('p'); assert.deepEqual(despawned,['mob0','mob1']);
  s.ctx.onPlayerLeave('p'); assert.deepEqual(despawned,['mob0','mob1']);
});
test('nettoyage lors de la défaite, du respawn et de la fermeture, par partie', () => {
  const s=setup(), cleaned=[];
  s.ctx.onRoomEvent=(roomId,roomNum,x,y,z,id) => () => cleaned.push(id);
  start(s,'p'); start(s,'q'); start(s,'r');
  click(s.ctx,'p',anomalyButton(s.copies[0][1]));
  assert.deepEqual(cleaned,['p']);
  s.ctx.onRespawnRequest('q'); assert.deepEqual(cleaned,['p','q']);
  s.ctx.onClose(); assert.deepEqual(cleaned,['p','q','r']);
  s.ctx.onClose(); assert.deepEqual(cleaned,['p','q','r']);
  assert.equal(s.evalCode('runs.size'),0);
});
test('exception dans le nettoyage : journalisée, pas de double appel, partie continue', () => {
  const s=setup(); let cleanCount=0;
  s.ctx.onRoomEvent=() => () => { cleanCount++; throw Error('erreur nettoyage'); };
  start(s); const entrance=s.copies[0][1];
  click(s.ctx,'p',normalButton(entrance));
  assert.equal(cleanCount,0);
  ticks(s.ctx,30); assert.match(s.logs.at(-1),/room cleanup.*erreur nettoyage/);
  assert.equal(s.evalCode('runs.get("p").state'),'playing');
  assert.equal(cleanCount,1); s.ctx.onPlayerLeave('p'); assert.equal(cleanCount,2);
});
test('fin de partie pendant onRoomEvent nettoie aussi la ressource retournée', () => {
  const s=setup(); let count=0;
  s.ctx.onRoomEvent=(roomId,roomNum,x,y,z,id) => {
    s.ctx.onPlayerLeave(id);
    return () => count++;
  };
  s.ctx.onPlayerJoin('p'); solo(s.ctx,'p'); ticks(s.ctx,25);
  assert.equal(count,1); assert.equal(s.evalCode('runs.size'),0);
  assert.deepEqual(s.positions.get('p'),[19.5,3,21.5]);
});
test('le nettoyage est exécuté une seule fois même en cas de réentrance', () => {
  const s=setup(); let count=0;
  s.ctx.onRoomEvent=(roomId,roomNum,x,y,z,id) => () => { count++; s.ctx.onPlayerLeave(id); };
  start(s); const entrance=s.copies[0][1];
  click(s.ctx,'p',normalButton(entrance)); ticks(s.ctx,30);
  assert.equal(count,1); assert.equal(s.evalCode('runs.size'),0); assert.equal(s.copies.length,3);
});


test('la salle est toujours entre les couloirs et seule elle change à l’étage suivant', () => {
  const s=setup(); start(s);
  const entry=s.copies[0][1], room=s.copies[1][1], exit=s.copies[2][1];
  assert.deepEqual(room,[entry[0]-32,entry[1],entry[2]]);
  assert.deepEqual(exit,[room[0]-32,room[1],room[2]]);
  assert.deepEqual(s.copies[1][0],[32,32,0]);
  s.evalCode('NO_EXIT.normalChance = 0; Math.random = () => 0');
  click(s.ctx,'p',normalButton(entry)); ticks(s.ctx,30);
  assert.equal(s.copies.length,4);
  assert.deepEqual(s.copies[3][0],[64,32,0]);
  assert.deepEqual(s.copies[3][1],room);
  assert.equal(s.evalCode('runs.get("p").roomId'),2);
});

test('les messages de jeu et la réception sont en anglais', () => {
  const s=setup(), npc=[];
  s.ctx.api.attemptSpawnMob=(type,x,y,z,opts) => { npc.push(opts.name); s.positions.set('npc',[x,y,z]); return 'npc'; };
  start(s);
  assert.equal(npc[0], 'Reception');
  assert.match(s.messages[0][1], /Welcome.*receptionist.*\/guide/);
  assert.match(s.messages[1][1], /Preparing the hotel/);
  assert.match(s.messages.at(-1)[1], /Floor 0.*explore the room/);
  const entrance=s.copies[0][1];
  click(s.ctx,'p',normalButton(entrance));
  assert.match(s.messages.at(-1)[1], /Correct answer\.\nThe elevator is going up…/);
});
test('les erreurs de configuration visibles par le joueur sont en anglais', () => {
  const cases = [
    ['NO_EXIT.templates.entrance = null', /template coordinates/],
    ['NO_EXIT.templates.anomalies[1].id = 2', /unique numeric ID/],
    ['NO_EXIT.templates.room = NO_EXIT.templates.entrance', /different chunk/],
    ['NO_EXIT.elevatorSpawn = [0,0,0]', /spawn point.*entrance chunk/],
    ['NO_EXIT.normalButton = [0,0,0]', /buttons.*respective chunks/],
    ['NO_EXIT.normalChance = 2', /Invalid probability/],
  ];
  for (const [change, expected] of cases) {
    const s=setup(); s.evalCode(change); s.ctx.onPlayerJoin('p');
    solo(s.ctx,'p');
    assert.match(s.messages.at(-1)[1],expected);
    assert.equal(s.copies.length,0);
  }
});


test('no_exit-v1 : zone fixe contenant Y=1000 et réutilisée après chaque partie', () => {
  const s=setup({lobbyName:'no_exit-v1'});
  s.evalCode('Math.random = () => 0.2'); start(s);
  assert.deepEqual(s.copies.slice(0,3).map(c=>c[1]), [[4096,992,4096],[4064,992,4096],[4032,992,4096]]);
  assert.deepEqual(s.positions.get('p'),[4125,995,4113]);
  assert.ok(s.copies.every(([,p]) => p[1] <= 1000 && p[1]+31 >= 1000));
  const firstTargets=s.copies.slice(0,3).map(c=>c[1]);
  s.ctx.onPlayerLeave('p'); s.evalCode('Math.random = () => 0.9');
  start(s,'q');
  assert.deepEqual(s.copies.slice(3,6).map(c=>c[1]),firstTargets);
});
test('no_exit-v1 : une partie à la fois, sans écraser celle en cours', () => {
  const s=setup({lobbyName:'no_exit-v1'}); start(s,'p');
  s.ctx.onPlayerJoin('q'); solo(s.ctx,'q'); ticks(s.ctx,25);
  assert.equal(s.copies.length,3); assert.equal(s.evalCode('runs.has("p")'),true);
  assert.equal(s.evalCode('runs.has("q")'),false);
  assert.deepEqual(s.positions.get('q'),[19.5,3,21.5]);
  assert.match(s.messages.at(-1)[1],/test area is in use/i);
  s.ctx.onPlayerLeave('p'); solo(s.ctx,'q'); ticks(s.ctx,25);
  assert.equal(s.copies.length,6); assert.equal(s.evalCode('runs.has("q")'),true);
});
test('un lobby différent garde les positions aléatoires sans recouvrement', () => {
  const s=setup({lobbyName:'no_exit-v1-other'}); start(s,'p'); start(s,'q');
  assert.equal(s.evalCode('runs.size'),2);
  assert.equal(s.evalCode('[...runs.values()][0].targets.some(p => [...runs.values()][1].targets.some(q => same(p,q)))'),false);
  assert.notDeepEqual(s.copies[0][1],[4096,992,4096]);
});
test('la zone fixe ne doit jamais écraser un modèle', () => {
  const s=setup({lobbyName:'no_exit-v1'});
  s.evalCode('NO_EXIT.templates.room = [4096,992,4096]');
  s.ctx.onPlayerJoin('p'); solo(s.ctx,'p'); ticks(s.ctx,10);
  assert.equal(s.copies.length,0); assert.equal(s.evalCode('runs.size'),0);
  assert.match(s.messages.at(-1)[1],/test area overlaps a template/);
});
test('si le lobby ne peut pas être identifié aucune zone aléatoire n’est écrite', () => {
  const s=setup(); s.ctx.api.getLobbyName=() => { throw Error('unavailable'); };
  s.ctx.onPlayerJoin('p'); solo(s.ctx,'p'); ticks(s.ctx,10);
  assert.equal(s.copies.length,0); assert.equal(s.evalCode('runs.size'),0);
  assert.match(s.messages.at(-1)[1],/Could not identify the lobby/);
});
test('le NPC de réception est réduit après son apparition et après réapparition', () => {
  const s=setup(); s.ctx.onPlayerJoin('p'); ticks(s.ctx,1);
  assert.deepEqual(s.scales,[['npc',0.75]]);
  s.ctx.onMobDespawned('npc'); ticks(s.ctx,42);
  assert.deepEqual(s.scales,[['npc',0.75],['npc',0.75]]);
});
test('messages avec segments stylés et sans préfixe NO EXIT', () => {
  const s=setup(); start(s);
  click(s.ctx,'p',normalButton(s.copies[0][1])); ticks(s.ctx,30);
  assert.ok(s.styledMessages.length >= 5);
  for (const [,parts] of s.styledMessages) {
    assert.ok(Array.isArray(parts)); assert.ok(parts.length >= 2);
    assert.ok(parts.every(p => typeof p.str === 'string' && /^#[0-9a-f]{6}$/i.test(p.style.color)));
    assert.doesNotMatch(parts.map(p=>p.str).join(''),/^\s*NO EXIT/i);
  }
  const welcome=s.styledMessages[0][1];
  assert.ok(welcome.length >= 4);
  assert.ok(welcome.some(p => p.str.includes('/guide') && p.style.fontWeight === 'bold'));
  assert.ok(new Set(welcome.map(p => p.style.color)).size >= 2);
});

test('la défaite libère immédiatement la zone de test pour un autre joueur', () => {
  const s=setup({lobbyName:'no_exit-v1'}); start(s,'p');
  s.ctx.onPlayerJoin('q'); solo(s.ctx,'q');
  assert.equal(s.evalCode('runs.has("q")'),false);
  click(s.ctx,'p',anomalyButton(s.copies[0][1]));
  assert.equal(s.evalCode('runs.has("p")'),false);
  solo(s.ctx,'q'); ticks(s.ctx,25);
  assert.equal(s.evalCode('runs.has("q")'),true);
  assert.deepEqual(s.copies[3][1],[4096,992,4096]);
});


test('les deux flèches ciblent le centre des boutons translatés avec les couleurs demandées', () => {
  const s=setup(); start(s); const entrance=s.copies[0][1];
  const arrows=s.arrows.get('p');
  assert.equal(arrows.size,2);
  assert.deepEqual(arrows.get('no-exit-anomaly'), {pos:anomalyButton(entrance).map(n=>n+0.5), text:null, distance:false, color:'#F4513B'});
  assert.deepEqual(arrows.get('no-exit-normal'), {pos:normalButton(entrance).map(n=>n+0.5), text:null, distance:false, color:'#93EA61'});
  click(s.ctx,'p',normalButton(entrance)); ticks(s.ctx,30);
  assert.equal(arrows.size,2); assert.equal(s.arrowCalls.length,4);
  assert.deepEqual(arrows.get('no-exit-normal').pos,normalButton(entrance).map(n=>n+0.5));
});
test('les flèches sont individuelles et supprimées en fin de partie sans toucher aux autres', () => {
  const s=setup(); start(s,'p'); start(s,'q');
  s.ctx.api.setDirectionArrow('p','other',[1,2,3],null,false,{color:'#ffffff'});
  const qPositions=[...s.arrows.get('q').values()].map(a=>a.pos);
  click(s.ctx,'p',anomalyButton(s.copies[0][1]));
  assert.deepEqual([...s.arrows.get('p').keys()],['other']);
  assert.deepEqual([...s.arrows.get('q').values()].map(a=>a.pos),qPositions);
  s.ctx.onPlayerLeave('q'); assert.equal(s.arrows.get('q').size,0);
});
test('flèches supprimées au respawn, à la fermeture et si une copie ultérieure échoue', () => {
  const respawn=setup(); start(respawn); respawn.ctx.onRespawnRequest('p');
  assert.equal(respawn.arrows.get('p').size,0);
  const closing=setup(); start(closing); closing.ctx.onClose();
  assert.equal(closing.arrows.get('p').size,0);
  const failed=setup(); start(failed); const entrance=failed.copies[0][1];
  failed.ctx.api.copyChunk=() => {};
  click(failed.ctx,'p',normalButton(entrance)); ticks(failed.ctx,100);
  assert.equal(failed.arrows.get('p').size,0);
  assert.equal(failed.evalCode('runs.has("p")'),false);
});
test('une API de flèches indisponible ne bloque pas le jeu', () => {
  const s=setup(); s.ctx.api.setDirectionArrow=()=>{throw Error('indisponible');};
  s.ctx.api.clearDirectionArrow=()=>{throw Error('indisponible');};
  start(s); assert.equal(s.evalCode('runs.get("p").state'),'playing');
  click(s.ctx,'p',anomalyButton(s.copies[0][1]));
  assert.equal(s.evalCode('runs.has("p")'),false);
});

const shopAction = (s, player, action, input) => s.ctx.onPlayerBoughtShopItem(player, 'no-exit-play', action, null, input);
const openReception = (s, player) => { s.positions.set(player,[19.5,3,21.5]); s.ctx.onPlayerClick(player,false,0,0,0,null,'npc'); };
function createGroup(s) {
  s.ctx.onPlayerJoin('p'); s.ctx.onPlayerJoin('q');
  openReception(s,'p'); shopAction(s,'p','create');
  openReception(s,'q'); shopAction(s,'q','join',"Alice\'s Party");
}
test('le clic sur la réception ouvre un shop gratuit, sans démarrer de partie', () => {
  const s=setup(); s.ctx.onPlayerJoin('p'); openReception(s,'p');
  assert.deepEqual(s.shopOpens,['p']); assert.equal(s.evalCode('runs.size'),0); assert.equal(s.copies.length,0);
  const solo=s.shopItems.get('p').get('no-exit-play:solo');
  assert.equal(solo.canBuy,true); assert.equal(solo.hidden,false); assert.equal(solo.cost,undefined);
  assert.equal(s.shopItems.get('p').get('no-exit-play:create').hidden,false);
  shopAction(s,'p','solo'); ticks(s.ctx,25);
  assert.equal(s.evalCode('runs.get("p").state'),'playing'); assert.equal(s.shopOpens.length,0);
});
test('icônes du shop : chaque action conserve son image lors des actualisations', () => {
  const s=setup(); s.ctx.onPlayerJoin('p'); openReception(s,'p');
  const expected={solo:'fa-solid fa-play', create:'fa-solid fa-plus',
    leave:'fa-solid fa-user-slash', start:'fa-solid fa-up-from-bracket',
    join:'Compass', waiting:'Compass'};
  const check=()=>{
    for (const [key,image] of Object.entries(expected))
      assert.equal(s.shopItems.get('p').get('no-exit-play:'+key).image,image,key);
  };
  check(); shopAction(s,'p','create'); check();
  shopAction(s,'p','leave'); check();
});
test('salon créé, rejoint puis lancé par l’hôte : un seul monde et une progression commune', () => {
  const s=setup(); createGroup(s);
  assert.equal(s.evalCode('parties.get(1).members.size'),2);
  assert.equal(s.shopItems.get('p').get('no-exit-play:start').hidden,false);
  assert.equal(s.shopItems.get('q').get('no-exit-play:waiting').hidden,false);
  shopAction(s,'q','start'); assert.equal(s.evalCode('runs.size'),0);
  shopAction(s,'p','start'); ticks(s.ctx,25);
  assert.equal(s.evalCode('runs.get("p") === runs.get("q")'),true);
  assert.equal(s.copies.length,3); assert.deepEqual(s.positions.get('p'),s.positions.get('q'));
  assert.equal(s.shopOpens.length,0); assert.equal(s.evalCode('parties.size'),0);
  assert.equal(s.arrows.get('p').size,2); assert.equal(s.arrows.get('q').size,2);
  const entrance=s.copies[0][1];
  s.evalCode('NO_EXIT.normalChance = 0; Math.random = () => 0.2');
  const messages=s.messages.length;
  click(s.ctx,'q',normalButton(entrance));
  assert.equal(s.evalCode('runs.get("p").floor'),2);
  assert.equal(s.evalCode('runs.get("q").state'),'loading');
  assert.deepEqual(s.positions.get('p'),s.positions.get('q'));
  assert.equal(s.messages.slice(messages).filter(([,m])=>m.includes('Correct answer')).length,2);
  click(s.ctx,'p',normalButton(entrance)); ticks(s.ctx,30);
  assert.equal(s.copies.length,4); assert.equal(s.evalCode('runs.get("p").floor'),2);
  click(s.ctx,'p',normalButton(entrance)); // anomalie manquée, tous perdent
  assert.equal(s.evalCode('runs.size'),0);
  assert.deepEqual(s.positions.get('p'),[16,3,3]); assert.deepEqual(s.positions.get('q'),[16,3,3]);
  assert.equal(s.arrows.get('p').size,0); assert.equal(s.arrows.get('q').size,0);
  assert.equal(s.messages.filter(([,m])=>m.includes('Wrong answer')).length,2);
});
test('tutoriel individuel et événement de salle unique pour une partie en groupe', () => {
  const s=setup(); createGroup(s); let calls=[]; s.ctx.onRoomEvent=(...args) => { calls.push(args); };
  shopAction(s,'p','start'); ticks(s.ctx,25);
  assert.equal(calls.length,1); assert.equal(calls[0][5],'p');
  assert.equal(s.dialogues.length,0); waitTutorial(s);
  assert.ok(s.dialogues.some(([id,,v])=>id==='p' && v?.line?.includes('Study this room')));
  assert.ok(s.dialogues.some(([id,,v])=>id==='q' && v?.line?.includes('Study this room')));
  click(s.ctx,'q',normalButton(s.copies[0][1])); ticks(s.ctx,30);
  assert.equal(calls.length,2); assert.equal(calls[1][1],1);
});
test('le nom de l’hôte est utilisé partout et suit le transfert de propriété', () => {
  const s=setup(); s.ctx.onPlayerJoin('r'); openReception(s,'r'); createGroup(s);
  const item=(id,key)=>s.shopItems.get(id).get('no-exit-play:'+key);
  assert.equal(item('p','start').customTitle,"Start Alice's Party");
  assert.equal(item('q','waiting').customTitle,"Alice's Party");
  assert.deepEqual(Array.from(item('r','join').userInput.dropdownOptions),["Alice's Party"]);
  assert.ok(s.messages.some(([,message])=>message.includes("Alice's Party created")));
  s.ctx.onPlayerLeave('p');
  assert.equal(item('q','start').customTitle,"Start Bob's Party");
  assert.deepEqual(Array.from(item('r','join').userInput.dropdownOptions),["Bob's Party"]);
  shopAction(s,'r','join',"Alice's Party");
  assert.equal(s.evalCode('playerParty.has("r")'),false);
  shopAction(s,'r','join',"Bob's Party");
  assert.equal(s.evalCode('playerParty.get("r") === playerParty.get("q")'),true);
  assert.ok(s.messages.some(([,message])=>message.includes("r joined Bob's Party")));
});

test('deux hôtes homonymes ne permettent pas de rejoindre le mauvais groupe', () => {
  const s=setup(); const getName=s.ctx.api.getEntityName;
  s.ctx.api.getEntityName=id=>id==='p'||id==='q' ? "O'Brien" : getName(id);
  for (const id of ['p','q','r']) { s.ctx.onPlayerJoin(id); openReception(s,id); }
  shopAction(s,'p','create'); shopAction(s,'q','create');
  assert.deepEqual(Array.from(s.shopItems.get('r').get('no-exit-play:join').userInput.dropdownOptions),["O'Brien's Party"]);
  shopAction(s,'r','join',"O'Brien's Party");
  assert.equal(s.evalCode('playerParty.has("r")'),false);
  assert.match(s.messages.at(-1)[1],/Multiple parties have this name/);
  shopAction(s,'q','leave'); shopAction(s,'r','join',"O'Brien's Party");
  assert.equal(s.evalCode('playerParty.get("r") === playerParty.get("p")'),true);
});

test('départ de l’hôte en attente : transfert, refus des sélections périmées', () => {
  const s=setup(); createGroup(s); s.ctx.onPlayerLeave('p');
  assert.equal(s.evalCode('parties.get(1).host'),'q');
  assert.equal(s.shopItems.get('q').get('no-exit-play:start').hidden,false);
  s.ctx.onPlayerJoin('r'); openReception(s,'r');
  shopAction(s,'q','start'); ticks(s.ctx,25);
  shopAction(s,'r','join',"Alice\'s Party");
  assert.equal(s.evalCode('playerParty.has("r")'),false);
  assert.match(s.messages.at(-1)[1],/no longer available/);
  assert.equal(s.evalCode('runs.size'),1);
});
test('un joueur quitte une partie partagée sans supprimer la salle des autres', () => {
  const s=setup(); createGroup(s); let cleans=0; s.ctx.onRoomEvent=()=>()=>{cleans++;};
  shopAction(s,'p','start'); ticks(s.ctx,25); s.ctx.onPlayerLeave('p');
  assert.equal(s.evalCode('runs.has("q")'),true); assert.equal(cleans,0);
  click(s.ctx,'q',normalButton(s.copies[0][1])); ticks(s.ctx,30);
  assert.equal(s.evalCode('runs.get("q").floor'),2); assert.equal(cleans,1);
  s.ctx.onRespawnRequest('q'); assert.equal(cleans,2); assert.equal(s.evalCode('runs.size'),0);
});
test('la copie ratée renvoie tout le groupe et libère la zone fixe', () => {
  const s=setup({lobbyName:'no_exit-v1',copyWorks:false}); createGroup(s); shopAction(s,'p','start'); ticks(s.ctx,50);
  assert.equal(s.evalCode('runs.size'),0); assert.deepEqual(s.positions.get('p'),[16,3,3]); assert.deepEqual(s.positions.get('q'),[16,3,3]);
  assert.equal(s.messages.filter(([,m])=>m.includes('chunk copy failed')).length,2);
});
test('un groupe partage la zone fixe sans permettre à une autre partie de l’écraser', () => {
  const s=setup({lobbyName:'no_exit-v1'}); createGroup(s); shopAction(s,'p','start'); ticks(s.ctx,25);
  s.ctx.onPlayerJoin('r'); solo(s.ctx,'r'); ticks(s.ctx,10);
  assert.equal(s.copies.length,3); assert.equal(s.evalCode('runs.size'),2);
  assert.match(s.messages.at(-1)[1],/test area is in use/);
});

test('deux groupes progressent indépendamment et un achat périmé est refusé', () => {
  const s=setup(); createGroup(s);
  s.ctx.onPlayerJoin('r'); s.ctx.onPlayerJoin('t'); openReception(s,'r'); shopAction(s,'r','create');
  openReception(s,'t'); shopAction(s,'t','join',"r\'s Party");
  shopAction(s,'p','start'); shopAction(s,'r','start'); ticks(s.ctx,25);
  assert.equal(s.copies.length,6);
  assert.equal(s.evalCode('runs.get("p") === runs.get("q")'),true);
  assert.equal(s.evalCode('runs.get("r") === runs.get("t")'),true);
  assert.equal(s.evalCode('runs.get("p") === runs.get("r")'),false);
  click(s.ctx,'p',anomalyButton(s.copies[0][1]));
  assert.equal(s.evalCode('runs.has("p") || runs.has("q")'),false);
  assert.equal(s.evalCode('runs.get("r").floor'),1); assert.equal(s.evalCode('runs.get("t").floor'),1);
  shopAction(s,'q','join',"r\'s Party"); assert.equal(s.evalCode('runs.has("q")'),false);
});
test('l’échec du lancement conserve le groupe en attente', () => {
  const s=setup({lobbyName:'no_exit-v1'}); start(s,'other'); createGroup(s);
  shopAction(s,'p','start');
  assert.equal(s.evalCode('parties.get(1).members.size'),2);
  assert.equal(s.evalCode('runs.has("p") || runs.has("q")'),false);
  assert.match(s.messages.at(-1)[1],/test area is in use/);
  s.ctx.onPlayerLeave('other'); shopAction(s,'p','start'); ticks(s.ctx,25);
  assert.equal(s.evalCode('runs.get("p") === runs.get("q")'),true);
});
test('un salon plein refuse les nouveaux membres et reste cohérent après un départ', () => {
  const s=setup(); s.ctx.onPlayerJoin('p'); openReception(s,'p'); shopAction(s,'p','create');
  for(let i=1;i<=15;i++) { const id='m'+i; s.ctx.onPlayerJoin(id); openReception(s,id); shopAction(s,id,'join',"Alice\'s Party"); }
  s.ctx.onPlayerJoin('extra'); openReception(s,'extra'); shopAction(s,'extra','join',"Alice\'s Party");
  assert.equal(s.evalCode('parties.get(1).members.size'),16);
  assert.equal(s.evalCode('playerParty.has("extra")'),false);
  assert.match(s.messages.at(-1)[1],/no longer available/);
  shopAction(s,'m1','leave'); shopAction(s,'extra','join',"Alice\'s Party");
  assert.equal(s.evalCode('parties.get(1).members.size'),16);
  assert.equal(s.evalCode('playerParty.has("extra")'),true);
});

test('le shop apparaît automatiquement à 4 blocs inclus et disparaît au-delà', () => {
  const s=setup(); s.ctx.onPlayerJoin('p'); ticks(s.ctx,1);
  assert.deepEqual(s.shopOpens,[]); assert.equal(s.shopItems.get('p')?.size || 0,0);
  s.positions.set('p',[23.5,3,21.5]); ticks(s.ctx,1);
  assert.deepEqual(s.shopOpens,['p']); assert.equal(s.shopItems.get('p').size,6);
  s.positions.set('p',[23.501,3,21.5]); ticks(s.ctx,1);
  assert.deepEqual(s.shopOpens,[]); assert.equal(s.shopItems.get('p').size,0);
  shopAction(s,'p','solo'); assert.equal(s.evalCode('runs.size'),0);
  // Même une tentative d'ouverture manuelle à distance est aussitôt refermée.
  s.ctx.api.openShop('p',false); assert.deepEqual(s.shopOpens,[]);
  assert.equal(s.shopItems.get('p').size,0);
});
test('proximité en trois dimensions, position actuelle du NPC et ouverture unique', () => {
  const s=setup(); s.ctx.onPlayerJoin('p');
  s.positions.set('p',[19.5,7,21.5]); ticks(s.ctx,1); assert.deepEqual(s.shopOpens,['p']);
  s.ctx.api.openShop('p',true); assert.deepEqual(s.shopOpens,[]);
  ticks(s.ctx,10); assert.deepEqual(s.shopOpens,[]); // fermeture volontaire respectée
  s.positions.set('p',[19.5,7.01,21.5]); ticks(s.ctx,1);
  assert.equal(s.shopItems.get('p').size,0);
  s.positions.set('p',[19.5,7,21.5]); ticks(s.ctx,1); assert.deepEqual(s.shopOpens,['p']);
  s.positions.set('npc',[30,3,21.5]); ticks(s.ctx,1);
  assert.deepEqual(s.shopOpens,[]); assert.equal(s.shopItems.get('p').size,0);
});
test('la disparition du NPC ferme les shops et un retour permet de les rouvrir', () => {
  const s=setup(); s.ctx.onPlayerJoin('p'); openReception(s,'p'); ticks(s.ctx,1);
  s.ctx.onMobDespawned('npc'); ticks(s.ctx,1);
  assert.deepEqual(s.shopOpens,[]); assert.equal(s.shopItems.get('p').size,0);
  shopAction(s,'p','create'); assert.equal(s.evalCode('parties.size'),0);
  ticks(s.ctx,42); assert.deepEqual(s.shopOpens,['p']);
});
test('début partagé : tous les shops et leurs éléments sont retirés immédiatement', () => {
  const s=setup(); createGroup(s);
  shopAction(s,'p','start');
  assert.deepEqual(s.shopOpens,[]);
  for (const id of ['p','q']) assert.equal(s.shopItems.get(id).size,0);
  // Aucune action tardive ne doit créer une nouvelle partie ou un salon.
  shopAction(s,'q','create'); assert.equal(s.evalCode('parties.size'),0);
  ticks(s.ctx,25); assert.deepEqual(s.shopOpens,[]);
});
test('réinitialisation après rechargement : les éléments périmés sont retirés même sans onPlayerJoin', () => {
  const s=setup(); s.ctx.onPlayerJoin('p');
  s.shopItems.set('p',new Map([['no-exit-play:solo',{}],['no-exit-play:create',{}]]));
  s.evalCode('knownShopPlayers.clear()'); ticks(s.ctx,1);
  assert.equal(s.shopItems.get('p').size,0);
});

test('le PvP est bloqué partout sans modifier les dégâts infligés aux mobs', () => {
  const s=setup();
  assert.equal(s.ctx.onPlayerDamagingOtherPlayer('p','q',10,'Sword'), 'preventDamage');
  // La source peut être un ancien joueur : Bloxd utilise alors la victime comme attaquant.
  assert.equal(s.ctx.onPlayerDamagingOtherPlayer('q','q',10,'Spikes',null,'departed'), 'preventDamage');
  s.ctx.onPlayerJoin('p');
  assert.equal(s.ctx.onPlayerDamagingMob('p','npc'), 'preventDamage');
  assert.equal(s.ctx.onPlayerDamagingMob('p','other-mob'), undefined);
  start(s,'q');
  assert.equal(s.ctx.onPlayerDamagingOtherPlayer('p','q',10,'Arrow'), 'preventDamage');
});

test('alt action : lits et interaction native des portes bloqués, autres interactions préservées', () => {
  const s=setup(), attempt=(block,target=null) => s.ctx.onPlayerAttemptAltAction('p',1,2,3,block,target);
  for (const block of ['White Bed','Red Bed','_White Bed Head','_Light Blue Bed Head|meta|rot1','Maple Door','_Maple Door Top|meta|rot2|open'])
    assert.equal(attempt(block),'preventAction',block);
  for (const block of ['Bedrock','Button','Chest','Air','Bread Block','Maple Trapdoor','Cedar Trapdoor|meta|rot2|open',undefined,null])
    assert.equal(attempt(block),undefined,String(block));
  assert.equal(attempt('White Bed','npc'),undefined);
  assert.equal(attempt('Maple Trapdoor','npc'),undefined);
});


test('portes : clic sur les deux moitiés, rotation réversible et données conservées', () => {
  const s=setup(), api=s.ctx.api;
  for (let rot=1;rot<=4;rot++) {
    const x=rot*10, base=`Maple Door|meta|rot${rot}|closed|right`, top=`_Maple Door Top|meta|rot${rot}|closed|right`;
    api.setBlock(x,2,3,base); api.setBlock(x,3,3,top);
    api.setBlockData(x,2,3,{persisted:{label:'bottom'}}); api.setBlockData(x,3,3,{persisted:{label:'top'}});
    s.ctx.onPlayerClick('p',false,x,3,3,top,null);
    assert.equal(api.getBlock(x,2,3),`Maple Door|meta|rot${rot}|open|right`);
    assert.equal(api.getBlock(x,3,3),`_Maple Door Top|meta|rot${rot}|open|right`);
    assert.deepEqual(s.doorSounds.at(-1),["doorOpen-bloxd",1,1,{playerIdOrPos:[x+0.5,3,3.5]}]);
    assert.deepEqual(api.getBlockData(x,2,3),{persisted:{label:'bottom'}});
    assert.deepEqual(api.getBlockData(x,3,3),{persisted:{label:'top'}});
    s.ctx.onPlayerClick('q',true,x,2,3,api.getBlock(x,2,3),null);
    assert.equal(api.getBlock(x,2,3),base); assert.equal(api.getBlock(x,3,3),top);
    assert.deepEqual(s.doorSounds.at(-1),["doorClose",1,1,{playerIdOrPos:[x+0.5,3,3.5]}]);
  }
});

test('portes : racine rot1, cas non ciblés et moitié absente sans écraser les voisins', () => {
  const s=setup(), a=s.ctx.api;
  a.setBlock(1,2,3,'Maple Door'); a.setBlock(1,3,3,'_Maple Door Top');
  s.ctx.onPlayerClick('p',false,1,2,3,'Maple Door',null);
  assert.equal(a.getBlock(1,2,3),'Maple Door|meta|rot1|open');
  s.ctx.onPlayerClick('p',false,1,2,3,a.getBlock(1,2,3),null);
  assert.equal(a.getBlock(1,2,3),'Maple Door|meta|rot1|closed');
  a.setBlock(4,2,3,'Pine Door'); a.setBlock(4,3,3,'Stone');
  s.ctx.onPlayerClick('p',false,4,2,3,'Pine Door',null);
  assert.equal(a.getBlock(4,2,3),'Pine Door'); assert.equal(a.getBlock(4,3,3),'Stone');
  a.setBlock(4,3,3,'_Maple Door Top');
  s.ctx.onPlayerClick('p',false,4,2,3,'Pine Door',null);
  assert.equal(a.getBlock(4,2,3),'Pine Door'); assert.equal(a.getBlock(4,3,3),'_Maple Door Top');
  a.setBlock(7,2,3,'Maple Trapdoor');
  s.ctx.onPlayerClick('p',false,7,2,3,'Maple Trapdoor',null);
  assert.equal(a.getBlock(7,2,3),'Maple Trapdoor');
  s.ctx.onPlayerClick('p',false,1,2,3,a.getBlock(1,2,3),'other');
  s.ctx.onPlayerClick('p',false,undefined,2,3,'Maple Door',null);
  assert.equal(a.getBlock(1,2,3),'Maple Door|meta|rot1|closed');
  assert.equal(s.doorSounds.length,2); // Pas de son pour les portes incomplètes ou trappes.
});

test('un son indisponible ne bloque pas la porte', () => {
  const s=setup(), a=s.ctx.api;
  a.setBlock(1,2,3,'Maple Door'); a.setBlock(1,3,3,'_Maple Door Top');
  a.broadcastSound=()=>{ throw Error('sound unavailable'); };
  assert.doesNotThrow(()=>s.ctx.onPlayerClick('p',false,1,2,3,'Maple Door',null));
  assert.equal(a.getBlock(1,2,3),'Maple Door|meta|rot1|open');
});

test('changement de bloc : ouverture et fermeture des trappes refusées sans bloquer pose ni destruction', () => {
  const s=setup(), change=(from,to) => s.ctx.onPlayerChangeBlock('p',1,2,3,from,to);
  assert.equal(change('Maple Trapdoor','Maple Trapdoor'),'preventChange');
  assert.equal(change('Cedar Trapdoor|meta|rot2|closed','Cedar Trapdoor|meta|rot2|open'),'preventChange');
  assert.equal(change('Cedar Trapdoor|meta|rot2|open','Cedar Trapdoor|meta|rot2|closed'),'preventChange');
  assert.equal(change('Air','Maple Trapdoor'),undefined);
  assert.equal(change('Maple Trapdoor','Air'),undefined);
  assert.equal(change('Maple Door','Maple Door'),undefined);
  assert.equal(change('Bedrock','Stone'),undefined);
  assert.equal(change(null,'Maple Trapdoor'),undefined);
  assert.equal(change('Maple Trapdoor',undefined),undefined);
});

test('board fixe : 000 puis 001 après copie, réinitialisée au redémarrage', () => {
  const s=setup({lobbyName:'no_exit-v1'}); start(s);
  assert.deepEqual(s.boardWrites, [[[4097,998,4112],{persisted:{shared:{text:'000',textSize:2}}}]]);
  s.evalCode('NO_EXIT.normalChance = 1');
  click(s.ctx,'p',normalButton(s.copies[0][1]));
  assert.equal(s.boardWrites.length,1); // pas d'avance avant la copie vérifiée
  ticks(s.ctx,30);
  assert.deepEqual(s.boardWrites.at(-1),[[4097,998,4112],{persisted:{shared:{text:'001',textSize:2}}}]);
  assert.match(s.messages.at(-1)[1],/Floor 1.*explore the room/);
  s.ctx.onPlayerLeave('p'); start(s,'q');
  assert.deepEqual(s.boardWrites.at(-1),[[4097,998,4112],{persisted:{shared:{text:'000',textSize:2}}}]);
});
test('affichage à trois chiffres jusqu’à 999, sans condition de victoire implicite', () => {
  const s=setup();
  for (const [floor,text] of [[0,'000'],[1,'001'],[9,'009'],[10,'010'],[99,'099'],[100,'100'],[999,'999'],[1000,'999']])
    assert.equal(s.evalCode(`floorLabel(${floor})`),text);
  start(s); s.evalCode('NO_EXIT.normalChance = 1; runs.get("p").floor = 10');
  click(s.ctx,'p',normalButton(s.copies[0][1])); ticks(s.ctx,30);
  assert.equal(s.boardWrites.at(-1)[1].persisted.shared.text,'010');
});
test('board translatée par partie et partagée une seule fois par le groupe', () => {
  const s=setup(); createGroup(s); shopAction(s,'p','start'); ticks(s.ctx,25);
  const entrance=s.copies[0][1], board=translated(entrance,[1,38,16]);
  assert.deepEqual(s.boardWrites.map(w=>w[0]),[board]);
  start(s,'r'); const other=s.copies[3][1], otherBoard=translated(other,[1,38,16]);
  assert.deepEqual(s.boardWrites.at(-1)[0],otherBoard); assert.notDeepEqual(board,otherBoard);
  click(s.ctx,'q',normalButton(entrance)); ticks(s.ctx,30);
  assert.equal(s.blockData.get(key(board)).persisted.shared.text,'001');
  assert.equal(s.blockData.get(key(otherBoard)).persisted.shared.text,'000');
  assert.equal(s.boardWrites.length,3);
});
test('la mise à jour conserve les autres données de la board et remplace la taille du texte', () => {
  const s=setup(); start(s); const board=s.boardWrites[0][0];
  s.blockData.set(key(board),{custom:'keep',persisted:{other:7,shared:{text:'old',textSize:1,color:'white'}}});
  click(s.ctx,'p',normalButton(s.copies[0][1])); ticks(s.ctx,30);
  assert.deepEqual(s.blockData.get(key(board)),{custom:'keep',persisted:{other:7,shared:{text:'001',textSize:2,color:'white'}}});
});
test('mise à jour sans lecture du nom du bloc, y compris Noticeboard et nom inconnu', () => {
  const s=setup({lobbyName:'no_exit-v1'}); start(s);
  assert.equal(s.ctx.api.getBlock(4097,998,4112),'Noticeboard');
  assert.deepEqual(s.boardWrites[0],[[4097,998,4112],{persisted:{shared:{text:'000',textSize:2}}}]);
  // Même si la lecture du nom est indisponible, les données sont mises à jour.
  s.ctx.api.getBlock=()=>{throw Error('getBlock indisponible');};
  s.evalCode('runs.get("p").floor=12; updateFloorBoard(runs.get("p"))');
  assert.deepEqual(s.boardWrites.at(-1),[[4097,998,4112],{persisted:{shared:{text:'011',textSize:2}}}]);
});
test('API de données indisponible : erreur journalisée sans interrompre la partie', () => {
  const failed=setup(); failed.ctx.api.setBlockData=()=>{throw Error('unavailable');}; start(failed);
  assert.equal(failed.evalCode('runs.get("p").state'),'playing'); assert.match(failed.logs.join(' '),/floor board.*unavailable/);
  const copyFailed=setup({copyWorks:false}); start(copyFailed); assert.equal(copyFailed.boardWrites.length,0);
});

test('lobby de test : bouton normal à l’entrée, anomalie à la sortie et flèches associées', () => {
  const s=setup({lobbyName:'no_exit-v1'}); start(s);
  const entrance=s.copies[0][1];
  assert.deepEqual(normalButton(entrance),[4124,996,4110]);
  assert.deepEqual(anomalyButton(entrance),[4035,996,4114]);
  assert.deepEqual(s.arrows.get('p').get('no-exit-normal').pos,[4124.5,996.5,4110.5]);
  assert.equal(s.arrows.get('p').get('no-exit-normal').color,'#93EA61');
  assert.deepEqual(s.arrows.get('p').get('no-exit-anomaly').pos,[4035.5,996.5,4114.5]);
  assert.equal(s.arrows.get('p').get('no-exit-anomaly').color,'#F4513B');
  s.evalCode('NO_EXIT.normalChance = 0; Math.random = () => 0');
  click(s.ctx,'p',[4124,996,4110]); ticks(s.ctx,30);
  assert.equal(s.evalCode('runs.get("p").isAnomaly'),true);
  click(s.ctx,'p',[4035,996,4114]); ticks(s.ctx,30);
  assert.equal(s.evalCode('runs.get("p").floor'),3);
});


test('la caméra est orientée vers le couloir une fois à chaque arrivée, après la téléportation', () => {
  const s=setup(); start(s); const entrance=s.copies[0][1];
  assert.deepEqual(s.cameraCalls,[['p',[-1,0,0],translated(entrance,[29,35,17])]]);
  ticks(s.ctx,30); assert.equal(s.cameraCalls.length,1);
  s.evalCode('NO_EXIT.normalChance = 1');
  click(s.ctx,'p',normalButton(entrance));
  assert.equal(s.cameraCalls.length,1); // pas pendant le chargement
  ticks(s.ctx,30);
  assert.deepEqual(s.cameraCalls[1],['p',[-1,0,0],translated(entrance,[29,35,17])]);
  ticks(s.ctx,20); assert.equal(s.cameraCalls.length,2);
});
test('tous les membres du groupe sont orientés sans affecter les autres parties', () => {
  const s=setup(); createGroup(s); shopAction(s,'p','start'); ticks(s.ctx,25);
  assert.deepEqual(s.cameraCalls.map(([id,dir])=>[id,dir]),[['p',[-1,0,0]],['q',[-1,0,0]]]);
  start(s,'r'); assert.deepEqual(s.cameraCalls.at(-1).slice(0,2),['r',[-1,0,0]]);
  click(s.ctx,'q',normalButton(s.copies[0][1])); ticks(s.ctx,30);
  assert.deepEqual(s.cameraCalls.slice(3).map(([id])=>id),['p','q']);
});
test('une erreur de caméra ou une copie échouée ne bloque pas les autres joueurs', () => {
  const s=setup(); createGroup(s);
  const original=s.ctx.api.setCameraDirection;
  s.ctx.api.setCameraDirection=(id,dir) => { if (id==='p') throw Error('camera indisponible'); original(id,dir); };
  shopAction(s,'p','start'); ticks(s.ctx,25);
  assert.equal(s.evalCode('runs.get("p").state'),'playing');
  assert.equal(s.evalCode('runs.get("q").state'),'playing');
  assert.deepEqual(s.cameraCalls.map(c=>c[0]),['q']);
  const bad=setup({copyWorks:false}); start(bad);
  assert.equal(bad.cameraCalls.length,0);
});


test('musique de réception et silence en partie : transitions, contrôle périodique, respawn et défaite', () => {
  const s=setup(); s.ctx.onPlayerJoin('p');
  assert.equal(s.clientOptions.get('p').get('music'),'Slow-Motion-Bensound');
  const n=s.optionCalls.length; s.ctx.tick(4000);
  assert.equal(s.optionCalls.length,n); // ne pas redémarrer la musique
  s.clientOptions.get('p').set('music','other'); s.ctx.tick(4000);
  assert.equal(s.clientOptions.get('p').get('music'),'Slow-Motion-Bensound');
  solo(s.ctx,'p'); assert.equal(s.clientOptions.get('p').get('music'),null);
  ticks(s.ctx,25); s.clientOptions.get('p').set('music','other'); s.ctx.tick(4000);
  assert.equal(s.clientOptions.get('p').get('music'),null);
  const musicCalls=s.optionCalls.filter(x=>x[0]==='p' && x[1]==='music').length;
  s.ctx.tick(4000);
  assert.equal(s.optionCalls.filter(x=>x[0]==='p' && x[1]==='music').length,musicCalls+1);
  assert.equal(s.optionCalls.at(-1)[2],null);
  click(s.ctx,'p',anomalyButton(s.copies[0][1]));
  assert.equal(s.clientOptions.get('p').get('music'),'Slow-Motion-Bensound');
  solo(s.ctx,'p'); ticks(s.ctx,25); assert.equal(s.clientOptions.get('p').get('music'),null);
  s.ctx.onRespawnRequest('p'); assert.equal(s.clientOptions.get('p').get('music'),'Slow-Motion-Bensound');
});
test('réceptionniste interactable : libellé appliqué au nouveau NPC et aux joueurs, alt-action ouvre le shop', () => {
  const s=setup(); s.ctx.onPlayerJoin('p');
  assert.ok(s.entitySettings.some(x=>x.join('|')==='p|npc|interactable|true'));
  assert.ok(s.entitySettings.some(x=>x.join('|')==='p|npc|interactionPrompt|Open game menu'));
  s.ctx.onPlayerJoin('q'); assert.ok(s.entitySettings.some(x=>x.join('|')==='q|npc|interactionPrompt|Open game menu'));
  s.ctx.api.setPosition('p',[19.5,3,21.5]);
  s.ctx.onPlayerAltAction('p',0,0,0,null,'npc'); assert.ok(s.shopOpens.includes('p'));
  s.ctx.onMobDespawned('npc'); ticks(s.ctx,41);
  assert.ok(s.entitySettings.filter(x=>x[2]==='interactionPrompt' && x[0]==='p').length>=2);
});
test('son de transition pour chaque membre uniquement après bonne réponse', () => {
  const s=setup(); createGroup(s); shopAction(s,'p','start'); ticks(s.ctx,25);
  assert.equal(s.sounds.length,0); s.evalCode('NO_EXIT.normalChance = 1');
  click(s.ctx,'q',normalButton(s.copies[0][1]));
  assert.deepEqual(s.sounds,[['p','suspenseRiser',0.6,1],['q','suspenseRiser',0.6,1]]);
  click(s.ctx,'q',normalButton(s.copies[0][1])); ticks(s.ctx,10);
  assert.equal(s.sounds.length,2);
  click(s.ctx,'p',anomalyButton(s.copies[0][1])); assert.equal(s.sounds.length,2);
});
test('sons ambiants espacés et partagés uniquement dans la partie active', () => {
  const s=setup(); createGroup(s); shopAction(s,'p','start'); ticks(s.ctx,25); s.ctx.onPlayerJoin('r');
  s.evalCode('Math.random=()=>0; runs.get("p").soundTimer=1'); s.ctx.tick(50);
  assert.deepEqual(s.sounds,[['p','carCrash',0.35,1],['q','carCrash',0.35,1]]);
  s.ctx.tick(1000); assert.equal(s.sounds.length,2);
  s.evalCode('Math.random=()=>0.999; runs.get("p").soundTimer=1'); s.ctx.tick(50);
  assert.deepEqual(s.sounds.slice(-2).map(x=>x.slice(0,2)),[['p','hoeTill'],['q','hoeTill']]);
  s.ctx.onPlayerLeave('p'); s.ctx.onPlayerLeave('q'); s.ctx.tick(70000);
  assert.equal(s.sounds.length,4);
});
test('particules limitées à la salle, regroupées et plafonnées même en groupe', () => {
  const s=setup(); createGroup(s); shopAction(s,'p','start'); ticks(s.ctx,25);
  s.evalCode('runs.get("p").particleTimer=1'); s.ctx.tick(50); assert.equal(s.particles.length,0);
  enterRoom(s,'p'); enterRoom(s,'q'); s.evalCode('runs.get("p").particleTimer=1'); s.ctx.tick(50);
  assert.equal(s.particles.length,1); const effect=s.particles[0], room=s.copies[1][1];
  assert.equal(effect.texture,'drift'); assert.equal(effect.manualEmitCount,18);
  assert.ok(effect.pos1.every((v,i)=>v>=room[i]) && effect.pos2.every((v,i)=>v<room[i]+32));
  s.ctx.tick(1000); assert.equal(s.particles.length,1);
  s.positions.set('q',[room[0]+29,room[1]+4,room[2]+29]); s.ctx.tick(500);
  assert.equal(s.particles.length,3);
  s.ctx.onPlayerLeave('p'); s.ctx.onPlayerLeave('q'); s.ctx.tick(3000); assert.equal(s.particles.length,3);
});
test('narrateur attend la fin des guides, utilise le numéro et ne parle pas aux autres parties', () => {
  const s=setup(); createGroup(s); shopAction(s,'p','start'); ticks(s.ctx,25);
  s.evalCode('Math.random=()=>0; runs.get("p").voiceTimer=1'); s.ctx.tick(50);
  assert.equal(s.dialogues.length,0); // jamais avant les deux salles tutoriel
  s.evalCode('NO_EXIT.normalChance=1');
  click(s.ctx,'p',normalButton(s.copies[0][1])); ticks(s.ctx,30);
  enterRoom(s,'p'); enterRoom(s,'q');
  click(s.ctx,'p',normalButton(s.copies[0][1])); ticks(s.ctx,30);
  s.ctx.playerCommand('p','guide'); s.ctx.playerCommand('q','guide');
  const before=s.dialogues.length; s.evalCode('runs.get("p").voiceTimer=1'); s.ctx.tick(50);
  assert.equal(s.dialogues.length,before);
  s.ctx.playerCommand('q','guide stop'); s.ctx.tick(50);
  assert.equal(s.dialogues.at(-1)[0],'q'); assert.match(s.dialogues.at(-1)[2].line,/room 2/i);
  assert.ok(s.evalCode('guides.get("p").lines.length')>1);
  s.ctx.onPlayerLeave('p'); s.ctx.onPlayerLeave('q'); assert.equal(s.evalCode('guides.size'),0);
});

test('tous les sons ambiants demandés peuvent être tirés', () => {
  const s=setup(); start(s);
  const expected=['carCrash','doorKnock','horrorFright','metalDoorKnock','pulseFromTheDark','zapAccent2','zapAccent1','fireCrackle','extinguisherSpray','firecracker','hoeTill'];
  expected.forEach((name,i)=>{
    s.evalCode(`Math.random=()=>${(i+0.5)/expected.length}; runs.get("p").soundTimer=1`);
    s.ctx.tick(50); assert.equal(s.sounds.at(-1)[1],name);
  });
});

test('particules plafonnées à quatre émissions par partie même avec plusieurs groupes éloignés', () => {
  const s=setup(); start(s); const room=s.copies[1][1];
  for (const [i,pos] of [[2,2],[14,2],[26,2],[2,14],[14,14],[26,14]].entries()) {
    const id='v'+i;
    s.evalCode(`runs.get("p").members.add("${id}"); runs.set("${id}",runs.get("p"))`);
    s.positions.set(id,[room[0]+pos[0],room[1]+4,room[2]+pos[1]]);
  }
  s.evalCode('runs.get("p").particleTimer=1'); s.ctx.tick(50);
  assert.equal(s.particles.length,4);
});

test('source et destination Unloaded : getBlock redemande les deux chunks avant toute écriture et copie', () => {
  const s=setup({lobbyName:'no_exit-v1'}); let sourceReady=false, destReady=false;
  const get=s.ctx.api.getBlock, set=s.ctx.api.setBlock; const reads=[], writes=[];
  s.ctx.api.getBlock=(x,y,z)=>{
    const p=[x,y,z], c=origin(p); reads.push(p);
    if (key(c)==='0,32,0' && !sourceReady) return 'Unloaded';
    if (key(c)==='4096,992,4096' && !destReady) return 'Unloaded';
    return get(x,y,z);
  };
  s.ctx.api.setBlock=(...args)=>{writes.push(args); return set(...args);};
  s.ctx.onPlayerJoin('p'); solo(s.ctx,'p'); ticks(s.ctx,12);
  assert.ok(reads.filter(p=>key(p)==='0,32,0').length>=3);
  assert.ok(reads.filter(p=>key(p)==='4096,992,4096').length>=3);
  assert.equal(s.copies.length,0); assert.equal(writes.length,0);
  sourceReady=true; ticks(s.ctx,10); assert.equal(s.copies.length,0); assert.equal(writes.length,0);
  destReady=true; ticks(s.ctx,25);
  assert.equal(s.copies.length,3); assert.equal(s.evalCode('runs.get("p").state'),'playing');
});
test('Unloaded pendant la recherche : ne jamais le choisir comme témoin et ne pas oublier un témoin si la destination se décharge', () => {
  const s=setup({lobbyName:'no_exit-v1'}); const get=s.ctx.api.getBlock; let sourceBlocked=true, destBlocked=false;
  s.ctx.api.getBlock=(x,y,z)=>{
    if (key([x,y,z])==='16,32,16' && sourceBlocked) return 'Unloaded';
    if (key([x,y,z])==='4112,992,4112' && destBlocked) return 'Unloaded';
    return get(x,y,z);
  };
  s.ctx.onPlayerJoin('p'); solo(s.ctx,'p'); ticks(s.ctx,6);
  assert.equal(s.evalCode('runs.get("p").queue[0].scanIndex'),0);
  assert.equal(s.evalCode('runs.get("p").queue[0].phase'),'scan'); assert.equal(s.copies.length,0);
  sourceBlocked=false; destBlocked=true; ticks(s.ctx,6);
  assert.equal(s.evalCode('runs.get("p").queue[0].scanIndex'),0);
  assert.equal(s.copies.length,0);
  destBlocked=false; ticks(s.ctx,25);
  assert.equal(s.copies.length,3); assert.equal(s.evalCode('runs.get("p").state'),'playing');
});
test('vérification Unloaded : attendre le retour du chunk sans déclarer de succès ni épuiser les tentatives', () => {
  const s=setup({lobbyName:'no_exit-v1'}); const get=s.ctx.api.getBlock; let blocked=true;
  s.ctx.api.getBlock=(x,y,z)=>{
    if (blocked && key([x,y,z])==='4112,992,4112' && s.copies.length>0) return 'Unloaded';
    return get(x,y,z);
  };
  s.ctx.onPlayerJoin('p'); solo(s.ctx,'p'); ticks(s.ctx,30);
  assert.equal(s.copies.length,1);
  assert.equal(s.evalCode('runs.get("p").state'),'loading');
  assert.equal(s.evalCode('runs.get("p").queue[0].retries'),0);
  assert.equal(s.boardWrites.length,0);
  blocked=false; ticks(s.ctx,25);
  assert.equal(s.copies.length,3); assert.equal(s.evalCode('runs.get("p").state'),'playing');
});
test('diagnostic de délai : phase, origine, destination et état du chunk', () => {
  const s=setup({lobbyName:'no_exit-v1'}), get=s.ctx.api.getBlock;
  s.ctx.api.getBlock=(x,y,z)=>key(origin([x,y,z]))==='0,32,0' ? 'Unloaded' : get(x,y,z);
  s.ctx.onPlayerJoin('p'); solo(s.ctx,'p'); ticks(s.ctx,705);
  assert.equal(s.copies.length,0); assert.equal(s.evalCode('runs.size'),0);
  assert.match(s.logs.join(' '),/phase=load source=0,32,0 \(Unloaded\) destination=4096,992,4096/);
  assert.match(s.messages.at(-1)[1],/chunk could not be loaded/);
});

test('un chargement lent suivi d’une longue recherche active ne dépasse pas un délai cumulé', () => {
  const s=setup({lobbyName:'no_exit-v1'}), get=s.ctx.api.getBlock; let ready=false;
  s.ctx.api.getBlock=(x,y,z)=>{
    if (key(origin([x,y,z]))==='0,32,0') return ready ? 'Air' : 'Unloaded';
    return get(x,y,z);
  };
  s.ctx.onPlayerJoin('p'); solo(s.ctx,'p'); ticks(s.ctx,300);
  ready=true; ticks(s.ctx,450);
  assert.equal(s.evalCode('runs.get("p").state'),'loading');
  assert.ok(s.evalCode('runs.get("p").queue[0].scanIndex')>=28000);
  ticks(s.ctx,100); assert.equal(s.evalCode('runs.size'),0);
  assert.match(s.messages.at(-1)[1],/template is empty/);
});

test('téléportation ignorée une fois : nouvel essai rapide puis arrêt des vérifications', () => {
  const s=setup({lobbyName:'no_exit-v1'}); s.ctx.onPlayerJoin('p');
  const set=s.ctx.api.setPosition, attempts=[];
  s.ctx.api.setPosition=(id,pos)=>{
    if (id==='p' && pos[1]>900) { attempts.push(Array.from(pos)); if (attempts.length===1) return; }
    set(id,pos);
  };
  solo(s.ctx,'p'); ticks(s.ctx,30);
  assert.equal(attempts.length,2);
  assert.deepEqual(s.positions.get('p'),[4125,995,4113]);
  assert.equal(s.evalCode('runs.get("p").arrivals.size'),0);
  const room=s.copies[1][1]; s.positions.set('p',[room[0]+16,room[1]+4,room[2]+16]);
  ticks(s.ctx,30); assert.equal(attempts.length,2);
  assert.deepEqual(s.positions.get('p'),[room[0]+16,room[1]+4,room[2]+16]);
});
test('téléportation impossible : retour rapide au spawn, nettoyage individuel et musique de réception', () => {
  const s=setup({lobbyName:'no_exit-v1'}); createGroup(s);
  const set=s.ctx.api.setPosition, attempts=[];
  s.ctx.api.setPosition=(id,pos)=>{
    if (id==='q' && pos[1]>900) { attempts.push(Array.from(pos)); return; }
    set(id,pos);
  };
  shopAction(s,'p','start'); ticks(s.ctx,45);
  assert.equal(attempts.length,2); assert.deepEqual(s.positions.get('q'),[16,3,3]);
  assert.equal(s.evalCode('runs.has("q")'),false); assert.equal(s.evalCode('runs.get("p").state'),'playing');
  assert.equal(s.evalCode('runs.get("p").members.size'),1);
  assert.equal(s.clientOptions.get('q').get('music'),'Slow-Motion-Bensound');
  assert.equal(s.arrows.get('q').size,0);
  assert.match(s.messages.filter(([id])=>id==='q').at(-1)[1],/Could not reach the floor.*lobby/);
  assert.match(s.logs.join(' '),/arrival failed for q/);
  const count=attempts.length; ticks(s.ctx,30); assert.equal(attempts.length,count);
});
test('la présence dans les trois chunks valide l’arrivée sans bloquer les déplacements', () => {
  const s=setup(); start(s); const at=s.copies[0][1], exit=s.copies[2][1];
  s.evalCode('runs.get("p").arrivals.set("p", {attempts:1, elapsed:390})');
  s.positions.set('p',[exit[0]+16,exit[1]+4,exit[2]+16]);
  s.ctx.tick(50); assert.equal(s.evalCode('runs.get("p").arrivals.size'),0);
  assert.deepEqual(s.positions.get('p'),[exit[0]+16,exit[1]+4,exit[2]+16]);
  s.positions.set('p',[at[0]+3,at[1]+4,at[2]+3]); ticks(s.ctx,30);
  assert.deepEqual(s.positions.get('p'),[at[0]+3,at[1]+4,at[2]+3]);
});
test('les vérifications d’arrivée sont annulées au départ ou lors du passage à l’étage suivant', () => {
  const s=setup(); start(s); const run='runs.get("p")';
  s.evalCode(`${run}.arrivals.set("p", {attempts:1, elapsed:390})`);
  click(s.ctx,'p',normalButton(s.copies[0][1]));
  assert.equal(s.evalCode(`${run}.arrivals.size`),0);
  ticks(s.ctx,10); s.evalCode(`${run}.arrivals.set("p", {attempts:1, elapsed:390})`);
  s.ctx.onPlayerLeave('p'); ticks(s.ctx,30);
  assert.equal(s.evalCode('runs.has("p")'),false);
});

test('options client appliquées à la connexion et classement configuré comme Block Pirate', () => {
  const s=setup(); s.ctx.onPlayerJoin('p'); const o=s.clientOptions.get('p');
  for (const [key,value] of Object.entries({autoRespawn:true,auraPerLevel:0,ambientLightColourOverride:'#384A68',canSeeNametagsThroughWalls:false,fogChunkDistanceOverride:0.35,hideCoordinates:true,maxHealth:10,secsToRespawn:0,useInventory:false,jumpAmount:0}))
    assert.equal(o.get(key),value,key);
  assert.deepEqual(JSON.parse(JSON.stringify(o.get('lobbyLeaderboardInfo'))),{name:{displayName:'Name',sortPriority:1},bestFloor:{displayName:'Best floor',sortPriority:0}});
  assert.deepEqual(JSON.parse(JSON.stringify(s.leaderboardValues[0])),['p','lobbyLeaderboardValues',{bestFloor:0},true]);
});
test('records persistants individuels : arrivée confirmée, groupe, erreur et reconnexion', () => {
  const db=new Map([['p',new Map([['noExitBestFloor',5]])],['q',new Map([['noExitBestFloor',0]])]]);
  const s=setup({db}); createGroup(s); shopAction(s,'p','start'); ticks(s.ctx,25);
  assert.equal(s.dbWrites.length,0);
  assert.deepEqual(JSON.parse(JSON.stringify(s.leaderboardValues.map(x=>[x[0],x[2].bestFloor]))),[['p',5],['q',0]]);
  s.evalCode('NO_EXIT.normalChance=1');
  click(s.ctx,'q',normalButton(s.copies[0][1])); ticks(s.ctx,30);
  assert.equal(db.get('p').get('noExitBestFloor'),5);
  assert.equal(db.get('q').get('noExitBestFloor'),1);
  assert.deepEqual(s.dbWrites,[['q','noExitBestFloor',1]]);
  click(s.ctx,'p',anomalyButton(s.copies[0][1]));
  assert.equal(db.get('q').get('noExitBestFloor'),1); // mauvaise réponse ne fait pas progresser
  s.ctx.onPlayerLeave('q');
  const again=setup({db}); again.ctx.onPlayerJoin('q');
  assert.equal(again.leaderboardValues[0][2].bestFloor,1);
  assert.equal(again.dbWrites.length,0);
});
test('record jamais écrasé si lecture DB échoue ; réessai des écritures et de la publication', () => {
  const db=new Map([['p',new Map([['noExitBestFloor',5]])]]), s=setup({db});
  const get=s.ctx.api.getPlayerDbValue, set=s.ctx.api.setPlayerDbValue, publish=s.ctx.api.setTargetedPlayerSettingForEveryone;
  let readFails=true, writeFails=false, publishFails=false;
  s.ctx.api.getPlayerDbValue=(...args)=>{if(readFails)throw Error('DB down');return get(...args);};
  s.ctx.api.setPlayerDbValue=(...args)=>{if(writeFails)throw Error('DB down');return set(...args);};
  s.ctx.api.setTargetedPlayerSettingForEveryone=(...args)=>{if(publishFails)throw Error('unavailable');return publish(...args);};
  start(s); s.evalCode('NO_EXIT.normalChance=1'); click(s.ctx,'p',normalButton(s.copies[0][1])); ticks(s.ctx,15);
  assert.equal(s.dbWrites.length,0); assert.equal(db.get('p').get('noExitBestFloor'),5);
  readFails=false; publishFails=true; s.ctx.tick(4000);
  assert.equal(s.evalCode('records.get("p").best'),5);
  assert.equal(s.leaderboardValues.length,0);
  publishFails=false; s.ctx.tick(4000); assert.equal(s.leaderboardValues.at(-1)[2].bestFloor,5);
  writeFails=true; s.evalCode('records.get("p").reached=6'); s.ctx.tick(4000);
  assert.equal(db.get('p').get('noExitBestFloor'),5); assert.equal(s.leaderboardValues.at(-1)[2].bestFloor,5);
  writeFails=false; s.ctx.tick(4000);
  assert.equal(db.get('p').get('noExitBestFloor'),6); assert.equal(s.leaderboardValues.at(-1)[2].bestFloor,6);
});
test('fondu progressif : noir avant déplacement et copie, maintenu pendant chargement, retour transparent', () => {
  const s=setup(); start(s); const at=s.copies[0][1], get=s.ctx.api.getBlock; let blocked=true;
  s.evalCode('NO_EXIT.normalChance=1');
  s.ctx.api.getBlock=(x,y,z)=>blocked && key(origin([x,y,z]))==='32,32,0' ? 'Unloaded' : get(x,y,z);
  s.positions.set('p',normalButton(at)); click(s.ctx,'p',normalButton(at));
  assert.equal(s.clientOptions.get('p').get('cameraTint')[3],0);
  s.ctx.tick(250); assert.equal(s.clientOptions.get('p').get('cameraTint')[3],0.25);
  s.ctx.tick(250); assert.equal(s.clientOptions.get('p').get('cameraTint')[3],0.5);
  assert.deepEqual(s.positions.get('p'),normalButton(at)); assert.equal(s.copies.length,3);
  s.ctx.tick(500); assert.equal(s.clientOptions.get('p').get('cameraTint')[3],1);
  assert.deepEqual(s.positions.get('p'),translated(at,[29,35,17]));
  s.ctx.tick(3000); assert.equal(s.clientOptions.get('p').get('cameraTint')[3],1); assert.equal(s.copies.length,3);
  blocked=false;
  for (let i=0; i<25 && s.evalCode('runs.get("p").state')==='loading'; i++) ticks(s.ctx,1);
  assert.equal(s.copies.length,4);
  assert.equal(s.clientOptions.get('p').get('cameraTint')[3],1);
  s.ctx.tick(250); assert.equal(s.clientOptions.get('p').get('cameraTint')[3],0.75);
  s.ctx.tick(250); assert.equal(s.clientOptions.get('p').get('cameraTint')[3],0.5);
  s.ctx.tick(250); assert.equal(s.clientOptions.get('p').get('cameraTint')[3],0.25);
  s.ctx.tick(250); assert.equal(s.clientOptions.get('p').get('cameraTint'),null);
  const alphas=s.optionCalls.filter(x=>x[1]==='cameraTint' && Array.isArray(x[2])).map(x=>x[2][3]);
  assert.ok(alphas.some(a=>a>0 && a<1)); assert.ok(alphas.includes(1));
});
test('teinte annulée en cas de départ, respawn ou échec durant une transition', () => {
  for (const end of ['leave','respawn','failure','close']) {
    const s=setup(); start(s); click(s.ctx,'p',normalButton(s.copies[0][1])); s.ctx.tick(500);
    assert.equal(s.clientOptions.get('p').get('cameraTint')[3],0.5);
    if (end==='leave') s.ctx.onPlayerLeave('p');
    if (end==='respawn') s.ctx.onRespawnRequest('p');
    if (end==='failure') s.evalCode('fail("p","failure")');
    if (end==='close') s.ctx.onClose();
    assert.equal(s.clientOptions.get('p').get('cameraTint'),null,end);
  }
});
test('le pseudo est annoncé aux membres de la party uniquement après une adhésion valide', () => {
  const s=setup(); s.ctx.onPlayerJoin('p'); s.ctx.onPlayerJoin('q'); s.ctx.onPlayerJoin('r');
  openReception(s,'p'); shopAction(s,'p','create'); openReception(s,'q');
  const before=s.messages.length; shopAction(s,'q','join',"Alice\'s Party");
  const after=s.messages.slice(before);
  assert.ok(after.some(([id,m])=>id==='p' && /Bob joined Alice's Party/.test(m)));
  assert.ok(!after.some(([id,m])=>id==='r' && /Bob joined/.test(m)));
  openReception(s,'r'); const n=s.messages.length; shopAction(s,'r','join',"Unknown\'s Party");
  assert.ok(!s.messages.slice(n).some(([,m])=>/joined .*Party/.test(m)));
});

test('fondu synchronisé pour le groupe, et la sortie d’un membre ne laisse pas son écran noir', () => {
  const s=setup(); createGroup(s); shopAction(s,'p','start'); ticks(s.ctx,25);
  click(s.ctx,'q',normalButton(s.copies[0][1])); s.ctx.tick(500);
  assert.equal(s.clientOptions.get('p').get('cameraTint')[3],0.5);
  assert.equal(s.clientOptions.get('q').get('cameraTint')[3],0.5);
  s.ctx.onRespawnRequest('q'); assert.equal(s.clientOptions.get('q').get('cameraTint'),null);
  ticks(s.ctx,45);
  assert.equal(s.clientOptions.get('p').get('cameraTint'),null);
  assert.equal(s.evalCode('runs.get("p").state'),'playing');
  assert.equal(s.evalCode('runs.has("q")'),false);
});
test('pas de record pour une salle dont le joueur ne confirme pas l’arrivée', () => {
  const s=setup(); start(s); s.evalCode('NO_EXIT.normalChance=1');
  const set=s.ctx.api.setPosition;
  s.ctx.api.setPosition=(id,pos)=>{ if (pos[1]>900) return; set(id,pos); };
  s.positions.set('p',[19.5,3,21.5]);
  click(s.ctx,'p',normalButton(s.copies[0][1])); ticks(s.ctx,45);
  assert.equal(s.evalCode('runs.has("p")'),false);
  assert.equal(s.dbWrites.length,0);
  assert.equal(s.leaderboardValues.at(-1)[2].bestFloor,0);
});

test('initialisation des joueurs déjà présents après rechargement du World Code', () => {
  const db=new Map([['p',new Map([['noExitBestFloor',7]])]]), s=setup({db});
  s.ctx.api.getPlayerIds=()=>['p']; s.positions.set('p',[16,3,3]);
  s.ctx.tick(50);
  assert.equal(s.clientOptions.get('p').get('autoRespawn'),true);
  assert.equal(s.leaderboardValues.at(-1)[2].bestFloor,7);
  assert.equal(s.dbWrites.length,0);
});
test('une sauvegarde toujours indisponible au départ est signalée sans écraser la DB', () => {
  const db=new Map([['p',new Map([['noExitBestFloor',2]])]]), s=setup({db});
  start(s); s.evalCode('records.get("p").reached=3');
  s.ctx.api.setPlayerDbValue=()=>{throw Error('DB down');};
  s.ctx.onPlayerLeave('p');
  assert.equal(db.get('p').get('noExitBestFloor'),2);
  assert.match(s.logs.join(' '),/record not saved for p \(floor 3\)/);
});

test('phrases variées en anglais, variantes de répétition et numéro de salle', () => {
  const s=setup();
  const lines=Array.from(s.evalCode('AMBIENT_LINES.map(f => f(42))'));
  assert.ok(lines.length>=40); assert.equal(new Set(lines).size,lines.length);
  assert.ok(lines.filter(line=>line.includes('42')).length>=5);
  assert.ok(lines.filter(line=>/same|familiar|repetitive|again/i.test(line)).length>=6);
  assert.ok(lines.every(line=>typeof line==='string' && line.length>0));
});
test('narrateur un tiers plus fréquent, avec une pause initiale et sans répétition immédiate', () => {
  const s=setup(); s.evalCode('Math.random = () => 0');
  s.ctx.onPlayerJoin('p'); solo(s.ctx,'p');
  assert.equal(s.evalCode('runs.get("p").voiceTimer'),41250);
  assert.equal(s.evalCode('VOICE_DELAY_MAX_MS'),82500);
  ticks(s.ctx,25);
  s.evalCode('runs.get("p").floor=3; runs.get("p").voiceTimer=41250');
  const before=s.dialogues.length; s.ctx.tick(41200); assert.equal(s.dialogues.length,before);
  s.ctx.tick(50); assert.equal(s.dialogues.at(-1)[2].line,'I quite like room 2. Do you?');
  assert.equal(s.evalCode('runs.get("p").voiceTimer'),41250);
  s.ctx.playerCommand('p','guide stop');
  s.evalCode('runs.get("p").voiceTimer=1'); s.ctx.tick(50);
  assert.equal(s.dialogues.at(-1)[2].line,"Room 2 feels familiar, doesn't it?");
  s.ctx.playerCommand('p','guide stop');
  s.evalCode('runs.get("p").voiceTimer=1; runs.get("p").previousVoiceLine=AMBIENT_LINES.length-1; Math.random=()=>0.999999');
  s.ctx.tick(50);
  assert.equal(s.evalCode('runs.get("p").previousVoiceLine'),s.evalCode('AMBIENT_LINES.length-2'));
  assert.ok(s.evalCode('runs.get("p").voiceTimer')>82499);
});

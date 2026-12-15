const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const code = fs.readFileSync('world-code/worldCode.js', 'utf8');
const key = p => p.join(',');
const origin = p => p.map(n => Math.floor(n / 32) * 32);
function setup({copyWorks = true, loaded = true, sourceEmpty = false} = {}) {
  const cells = new Map(), copiedChunks = new Map(), positions = new Map(), copies = [], messages = [];
  const sources = new Set();
  for (let x = -1; x <= 29; x++) sources.add(key([x * 32,32,0]));
  function getBlock(x,y,z) {
    if (!loaded) return null;
    const p = [x,y,z], cell = key(p), chunk = origin(p), c = key(chunk);
    if (cells.has(cell)) return cells.get(cell);
    const source = copiedChunks.get(c) || (sources.has(c) ? c : null);
    if (source) return !sourceEmpty && x - chunk[0] === 16 && y - chunk[1] === 0 && z - chunk[2] === 16 ? 'Bedrock' : 'Air';
    return 'Stone';
  }
  const api = {
    sendMessage: (id, m) => messages.push([id, m.map(p => p.str).join('')]),
    setPosition: (id, pos) => positions.set(id, Array.from(pos)),
    getPosition: id => positions.get(id),
    attemptSpawnMob: () => 'npc', setMobSetting() {}, despawnMob() {}, getBlock,
    setBlock: (x,y,z,block) => cells.set(key([x,y,z]), block),
    copyChunk(from,to) {
      copies.push([Array.from(from), Array.from(to)]);
      if (copyWorks) {
        const dest = key(origin(to));
        for (const k of cells.keys()) if (key(origin(k.split(',').map(Number))) === dest) cells.delete(k);
        copiedChunks.set(dest,key(origin(from)));
      }
    },
  };
  const ctx = vm.createContext({api, Math: Object.create(Math)}); vm.runInContext(code, ctx);
  return {ctx, positions, copies, messages, evalCode: str => vm.runInContext(str, ctx)};
}
function ticks(ctx, n) { for (let i=0;i<n;i++) ctx.tick(50); }
function click(ctx,id,pos) { ctx.onPlayerClick(id,false,...pos,'Button',null); }
function start(s,id='p') { s.ctx.onPlayerJoin(id); s.ctx.onPlayerClick(id,false,0,0,0,null,'npc'); ticks(s.ctx, 25); }
function translated(origin, position) { return origin.map((n,i) => n + position[i] - [0,32,0][i]); }

test('coordonnées de chunk converties une seule fois, y compris négatives', () => {
  const s=setup();
  assert.deepEqual(Array.from(s.evalCode('NO_EXIT.templates.entrance')), [0,32,0]);
  assert.deepEqual(Array.from(s.evalCode('NO_EXIT.templates.room')), [32,32,0]);
  assert.deepEqual(Array.from(s.evalCode('NO_EXIT.templates.exit')), [-32,32,0]);
  assert.equal(s.evalCode('NO_EXIT.templates.anomalies.length'),28);
  assert.deepEqual(Array.from(s.evalCode('NO_EXIT.templates.anomalies[0]')), [64,32,0]);
  assert.deepEqual(Array.from(s.evalCode('NO_EXIT.templates.anomalies[27]')), [928,32,0]);
});
test('join, trois copies et apparition translatée : première salle normale', () => {
  const s=setup(); start(s);
  assert.equal(s.copies.length, 3);
  assert.deepEqual(s.copies.map(x => x[0]), [[0,32,0],[32,32,0],[-32,32,0]]);
  const at=s.copies[0][1];
  assert.deepEqual(s.positions.get('p'), translated(at,[29,35,17]));
  assert.ok(s.copies.every(([,p]) => p.every((n,i) => n >= [-100000,1000,-100000][i] && n+31 <= [100000,10000,100000][i])));
  assert.equal(s.evalCode('runs.get("p").isAnomaly'), false);
  assert.equal(s.evalCode('runs.get("p").state'), 'playing');
});
test('boutons translatés, réponse normale correcte, puis anomalie trouvée', () => {
  const s=setup(); start(s); const at=s.copies[0][1];
  // Entrer dans le couloir ne déclenche plus rien.
  s.positions.set('p', translated(at,[-29,36,18])); ticks(s.ctx,3); assert.equal(s.copies.length,3);
  s.evalCode('NO_EXIT.normalChance = 0; Math.random = () => 0.5');
  click(s.ctx,'p',translated(at,[-29,36,18]));
  assert.match(s.messages.at(-2)[1], /Bonne réponse/);
  assert.deepEqual(s.positions.get('p'), translated(at,[29,35,17]));
  click(s.ctx,'p',translated(at,[-29,36,18])); // ignored during load
  ticks(s.ctx,10); assert.equal(s.copies.length,4);
  assert.deepEqual(s.copies[3][0],[512,32,0]);
  assert.deepEqual(s.copies[3][1],s.copies[1][1]);
  assert.equal(s.evalCode('runs.get("p").floor'),2);
  assert.equal(s.evalCode('runs.get("p").isAnomaly'),true);
  click(s.ctx,'p',translated(at,[28,36,14])); assert.match(s.messages.at(-2)[1],/Bonne réponse/);
  assert.equal(s.evalCode('runs.get("p").floor'),3);
});
test('fausse anomalie : retour au spawn, partie annulée et redémarrage possible', () => {
  const s=setup(); start(s); const at=s.copies[0][1];
  click(s.ctx,'p',translated(at,[28,36,14]));
  assert.match(s.messages.at(-1)[1],/Mauvaise réponse.*Partie terminée/);
  assert.deepEqual(s.positions.get('p'),[16,3,3]);
  assert.equal(s.evalCode('runs.has("p")'),false);
  ticks(s.ctx,30); assert.equal(s.copies.length,3);
  s.ctx.onPlayerClick('p',false,0,0,0,null,'npc'); ticks(s.ctx,25);
  assert.equal(s.evalCode('runs.get("p").floor'),1);
  assert.equal(s.copies.length,6);
});
test('anomalie manquée : arrêt individuel sans copie supplémentaire', () => {
  const s=setup(); start(s,'p'); start(s,'q');
  const pAt=s.copies[0][1], qFloor=s.evalCode('runs.get("q").floor');
  s.evalCode('NO_EXIT.normalChance = 0; Math.random = () => 0.5');
  click(s.ctx,'p',translated(pAt,[-29,36,18])); ticks(s.ctx,10);
  assert.equal(s.evalCode('runs.get("p").isAnomaly'),true);
  const before=s.copies.length;
  click(s.ctx,'p',translated(pAt,[-29,36,18]));
  assert.deepEqual(s.positions.get('p'),[16,3,3]);
  assert.match(s.messages.at(-1)[1],/Mauvaise réponse.*Partie terminée/);
  assert.equal(s.evalCode('runs.has("p")'),false);
  assert.equal(s.evalCode('runs.get("q").floor'),qFloor);
  ticks(s.ctx,30); assert.equal(s.copies.length,before);
});
test('le clic ailleurs ou dans le modèle original ne valide pas une réponse', () => {
  const s=setup(); start(s);
  click(s.ctx,'p',[28,36,14]); click(s.ctx,'p',[0,0,0]); ticks(s.ctx, 5);
  assert.equal(s.evalCode('runs.get("p").floor'),1);
});
test('tirage : frontière 34 % et choix uniforme des anomalies', () => {
  const s=setup(); s.evalCode('Math.random = () => 0.339'); assert.equal(s.evalCode('selectRoom()[0]'),32);
  s.evalCode('Math.random = () => 0.34'); assert.equal(s.evalCode('selectRoom()[0]'),352);
  s.evalCode('Math.random = () => 0.99'); assert.equal(s.evalCode('selectRoom()[0]'),928);
  s.evalCode('NO_EXIT.templates.anomalies = []'); assert.equal(s.evalCode('selectRoom()[0]'),32);
});
test('copie silencieusement ratée : retour au lobby et libération', () => {
  const s=setup({copyWorks:false}); start(s);
  assert.deepEqual(s.positions.get('p'),[16,3,3]); assert.match(s.messages.at(-1)[1],/copie.*échoué/);
  assert.equal(s.evalCode('runs.size'),0);
});
test('chunk indisponible : délai borné et aucune copie', () => {
  const s=setup({loaded:false}); start(s); ticks(s.ctx,680);
  assert.equal(s.copies.length,0); assert.equal(s.evalCode('runs.size'),0);
  assert.match(s.messages.at(-1)[1],/chargé/);
});
test('modèle vide : recherche bornée, aucune copie', () => {
  const s=setup({sourceEmpty:true}); start(s); ticks(s.ctx,520);
  assert.equal(s.copies.length,0); assert.equal(s.evalCode('runs.size'),0);
  assert.match(s.messages.at(-1)[1],/modèle est vide/);
});
test('déconnexion et coexistence de plusieurs parties', () => {
  const s=setup(); s.ctx.onPlayerJoin('p'); s.ctx.onPlayerJoin('q');
  s.ctx.onPlayerClick('p',false,0,0,0,null,'npc'); s.ctx.onPlayerClick('q',false,0,0,0,null,'npc');
  assert.equal(s.evalCode('runs.size'),2);
  assert.equal(s.evalCode('[...runs.values()][0].targets.some(p => [...runs.values()][1].targets.some(q => same(p,q)))'),false);
  s.ctx.onPlayerLeave('p'); ticks(s.ctx,25); assert.equal(s.evalCode('runs.size'),1); assert.equal(s.copies.length,3);
});

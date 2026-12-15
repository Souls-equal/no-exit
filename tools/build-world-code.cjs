#!/usr/bin/env node
// Génère un World Code compact à partir du fichier éditable, sans imports Bloxd.
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const root = path.resolve(__dirname, '..');
const source = path.join(root, 'src', 'worldCode.js');
const output = path.join(root, 'world-code', 'worldCode.js');
const check = process.argv.includes('--check');
const callbacks = ['onPlayerJoin', 'onPlayerLeave', 'playerCommand', 'onPlayerClick',
  'onPlayerDamagingMob', 'onWorldAttemptDespawnMob', 'onMobDespawned',
  'onRespawnRequest', 'onClose', 'tick'];

async function main() {
  const input = fs.readFileSync(source, 'utf8');
  const result = await esbuild.transform(input, {
    loader: 'js', target: 'es2020', charset: 'ascii', legalComments: 'none',
    // Ne pas optimiser la syntaxe : esbuild éliminerait l’appel au hook vide
    // onRoomEvent, qui doit rester remplaçable par le créateur du monde.
    minifyWhitespace: true, minifySyntax: false, minifyIdentifiers: false,
    sourcefile: 'src/worldCode.js',
  });
  const code = result.code;
  if (/^\s*(?:import|export)\b/m.test(code)) throw Error('Le World Code ne doit pas contenir d’import ou export.');
  for (const name of callbacks) {
    if (!new RegExp(`\\b${name}\\s*=`).test(code)) throw Error(`Callback manquant : ${name}`);
  }
  if (!/\bfunction\s+onRoomEvent\s*\(/.test(code) || !/=\s*onRoomEvent\s*\(/.test(code)) {
    throw Error('La fonction personnalisable onRoomEvent est absente.');
  }
  if (check) {
    if (!fs.existsSync(output) || fs.readFileSync(output, 'utf8') !== code) {
      throw Error('World Code compressé périmé : exécute npm run build.');
    }
    console.log('World Code compressé à jour.');
  } else {
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, code);
    console.log(`World Code généré : ${Buffer.byteLength(input)} → ${Buffer.byteLength(code)} octets.`);
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });

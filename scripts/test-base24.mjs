#!/usr/bin/env node
// Regressionstest fuer den Pfad "33 Woerter -> Base24".
//
//     node scripts/test-base24.mjs
//
// Prueft app.js, app.en.js und beide Offline-Dateien gegen den
// veroeffentlichten OMDP39-Testvektor (omdp39.io/test-vectors/base24.json).
// Der Vektor ist hier fest hinterlegt, damit der Test ohne Netz laeuft.
// Exit 0 nur, wenn alle vier Dateien bestehen.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(ROOT, 'site');

const VECTOR = {
  words: 'celery wheat keep vague army muffin mean robot thumb fly zebra trophy royal enemy turn benefit decorate aerobic client abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon'.split(' '),
  base24: '0RE7ENH1PGH5NE72A7N0F1NPD6F9KN403DHGEJ9K62741ARJ8KE2FP2P8GJ71606M5MN59C8N6NABA1NGK09G6KB2B6HDR70',
};

const wordlist = fs.readFileSync(path.join(SITE, 'assets', 'bip39-en.js'), 'utf8');
const pick = (src, re, what) => { const m = src.match(re); if (!m) throw new Error(`${what} nicht gefunden`); return m[0]; };

function load(file) {
  const src = fs.readFileSync(file, 'utf8');
  const core = [
    wordlist,
    pick(src, /const WORDIDX = new Map\([^;]*\);/, 'WORDIDX'),
    pick(src, /const B24\s*=\s*['"][^'"]+['"];/, 'B24'),
    pick(src, /function encode33\(positions\)\{[\s\S]*?\n\}/, 'encode33'),
    pick(src, /function decode33\(code\)\{[\s\S]*?\n\}/, 'decode33'),
  ].join('\n');
  const ctx = {}; vm.createContext(ctx);
  vm.runInContext(core + '\nthis.E=encode33;this.D=decode33;this.I=WORDIDX;this.B=B24;', ctx);
  return ctx;
}

const toOmdp = (s) => s.replace(/Q/g, 'R');
let failed = 0;

for (const rel of ['assets/app.js', 'assets/app.en.js', 'download/omegaseedphrase-offline.html', 'download/omegaseedphrase-offline-en.html']) {
  const { E, D, I } = load(path.join(SITE, rel));
  const pos = VECTOR.words.map((w) => I.get(w));
  const { chain, code } = E(pos);
  const zoo = E(new Array(33).fill(I.get('zoo')));
  const checks = [
    ['Base24 (Q→R) entspricht dem OMDP39-Vektor', toOmdp(code) === VECTOR.base24],
    ['Kette beginnt mit 1296 (celery, Index 296)', chain.startsWith('1296')],
    ['Kette endet mit 1000 (abandon, Index 0)', chain.endsWith('1000')],
    ['Rueckprobe gegen Eingabe', D(code).join() === pos.join()],
    ['zoo → Block 3047, innerhalb [1000,3047]', zoo.chain.startsWith('3047')],
    ['zoo Rueckprobe', D(zoo.code).every((p) => p === I.get('zoo'))],
  ];
  const bad = checks.filter(([, ok]) => !ok);
  console.log((bad.length ? 'FEHLER ' : 'OK     ') + rel);
  for (const [name] of bad) console.log('         ' + name);
  failed += bad.length;
}
console.log(failed ? `\n${failed} Pruefung(en) fehlgeschlagen` : '\nAlle vier Dateien reproduzieren den OMDP39-Testvektor.');
process.exit(failed ? 1 : 0);

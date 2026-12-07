#!/usr/bin/env node
// Czyta dane prosto z Trening-INF02.html (pytania, „Co umieć”, lekcje Nauki, lab, arkusze),
// żeby skill zawsze korzystał z tej samej bazy co strona. Tylko odczyt, nic nie zapisuje.
//
//   node baza.mjs kategorie
//   node baza.mjs pytania [--kat sieci] [--n 10] [--szukaj "DHCP|DNS"] [--z-rysunkami]
//   node baza.mjs egzamin                      40 pytań w proporcjach jak na teście
//   node baza.mjs pytanie 123                  jedno pytanie po numerze
//   node baza.mjs umiec [--szukaj tekst]       lista „Co umieć” z lekcją do każdego punktu
//   node baza.mjs lekcja <id> | --szukaj tekst treść lekcji z zakładki Nauka
//   node baza.mjs lab [A1]                     zadania labu krok po kroku
//   node baza.mjs arkusze [id]                 lista arkuszy praktycznych CKE albo treść jednego (tekst)

import { readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const SITE = "https://ofc0urse.github.io/trening-inf02/Trening-INF02.html";

function findHtml() {
  const env = process.env.INF02_HTML;
  if (env && existsSync(env)) return env;
  let d = here;
  for (let i = 0; i < 8; i++) {
    const p = join(d, "Trening-INF02.html");
    if (existsSync(p)) return p;
    d = resolve(d, "..");
  }
  const c = join(process.cwd(), "Trening-INF02.html");
  if (existsSync(c)) return c;
  console.error("Nie znalazłem Trening-INF02.html. Uruchom w katalogu repozytorium albo ustaw INF02_HTML.");
  process.exit(1);
}
const HTML_PATH = findHtml();
const html = readFileSync(HTML_PATH, "utf8");

// wycina literał po „const NAZWA = ” z pominięciem nawiasów w napisach i komentarzach
function literal(name) {
  const m = new RegExp(`\\bconst ${name} = `).exec(html);
  if (!m) throw new Error(`Brak „const ${name}” w pliku strony.`);
  let i = m.index + m[0].length;
  const start = i, open = html[i], close = open === "[" ? "]" : open === "{" ? "}" : null;
  if (!close) throw new Error(`${name} nie jest tablicą ani obiektem.`);
  let depth = 0, q = null;
  for (; i < html.length; i++) {
    const c = html[i];
    if (q) {
      if (c === "\\") { i++; continue; }
      if (c === q) q = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") { q = c; continue; }
    if (c === "/" && html[i + 1] === "/") { i = html.indexOf("\n", i); continue; }
    if (c === "/" && html[i + 1] === "*") { i = html.indexOf("*/", i) + 1; continue; }
    if (c === "[" || c === "{") depth++;
    if (c === "]" || c === "}") { depth--; if (depth === 0) break; }
  }
  return vm.runInNewContext("(" + html.slice(start, i + 1) + ")", {});
}

const args = process.argv.slice(2), cmd = args[0];
const opt = (k, d) => { const i = args.indexOf("--" + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : true); };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const out = x => console.log(typeof x === "string" ? x : JSON.stringify(x, null, 2));
const text = h => String(h)
  .replace(/<li>/g, "\n- ").replace(/<\/(p|h3|h4|ul|ol|table|tr|pre|div|dl)>/g, "\n").replace(/<br\s*\/?>/g, "\n")
  .replace(/<dt>/g, "\n- ").replace(/<dd>/g, ": ").replace(/<t[dh][^>]*>/g, " | ")
  .replace(/<\/?(b|strong)>/g, "**").replace(/<\/?code>/g, "`").replace(/<[^>]+>/g, "")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&oacute;/g, "ó").replace(/&Oacute;/g, "Ó").replace(/&ndash;/g, "–").replace(/&bdquo;/g, "„").replace(/&rdquo;/g, "”").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&quot;/g, '"')
  .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

// pytanie: [id, kategoria, treść, [4 odpowiedzi, pierwsza dobra], wyjaśnienie, opcjonalnie rysunek SVG]
function asQuiz(q) {
  const order = shuffle([0, 1, 2, 3]), L = "ABCD";
  return { nr: q[0], kategoria: q[1], pytanie: q[2], odpowiedzi: Object.fromEntries(order.map((a, i) => [L[i], q[3][a]])), poprawna: L[order.indexOf(0)], wyjasnienie: q[4], ...(q[5] ? { rysunek: "pytanie ma rysunek, zobaczysz go tylko w quizie na stronie" } : {}) };
}

switch (cmd) {
  case "kategorie": {
    const Q = literal("Q"), C = literal("CATS");
    out(Object.entries(C).map(([k, n]) => ({ kategoria: k, nazwa: n, pytan: Q.filter(q => q[1] === k).length })));
    break;
  }
  case "pytania": {
    let Q = literal("Q");
    const kat = opt("kat"), sz = opt("szukaj"), n = +opt("n", 10);
    if (kat) Q = Q.filter(q => q[1] === kat);
    if (sz) { const r = new RegExp(sz, "i"); Q = Q.filter(q => r.test(q[2]) || r.test(q[4]) || q[3].some(a => r.test(a))); }
    if (!opt("z-rysunkami")) Q = Q.filter(q => !q[5]);
    out(shuffle(Q).slice(0, n).map(asQuiz));
    break;
  }
  case "egzamin": {
    const Q = literal("Q").filter(q => !q[5]), MIX = literal("EXAM_MIX");
    let pick = Object.entries(MIX).flatMap(([k, n]) => shuffle(Q.filter(q => q[1] === k)).slice(0, n));
    if (pick.length < 40) pick = pick.concat(shuffle(Q.filter(q => !pick.includes(q))).slice(0, 40 - pick.length));
    out({ czas_min: 60, prog: "20 z 40 (50%)", proporcje: MIX, pytania: shuffle(pick).map(asQuiz) });
    break;
  }
  case "pytanie": {
    const q = literal("Q").find(x => x[0] === +args[1]);
    out(q ? asQuiz(q) : `Nie ma pytania nr ${args[1]}.`);
    break;
  }
  case "umiec": {
    const U = literal("UMIEC"), N = literal("NAUKA"), sz = opt("szukaj");
    const lessonOf = {};
    N.forEach(ch => ch[2].forEach(l => (l.u || []).forEach(u => { lessonOf[u] ??= l.id; })));
    const r = sz ? new RegExp(sz, "i") : null;
    out(U.map(g => ({ dzial: g[0], punkty: g[2].filter(t => !r || r.test(t[1])).map(t => ({ id: t[0], umiesz: t[1], czesc: t[2], gdzie: t[3], lekcja: lessonOf[t[0]] ? `${SITE}#nauka/${lessonOf[t[0]]}` : null })) })).filter(g => g.punkty.length));
    break;
  }
  case "lekcja": {
    const L = literal("NAUKA").flatMap(ch => ch[2].map(l => ({ ...l, rozdzial: ch[0] })));
    const sz = opt("szukaj");
    const found = sz ? L.filter(l => new RegExp(sz, "i").test(l.t + " " + (l.d || "") + " " + l.body)) : L.filter(l => l.id === args[1]);
    if (!found.length) { out("Nie znalazłem lekcji. Dostępne id: " + L.map(l => l.id).join(", ")); break; }
    if (sz && found.length > 1) { out(found.map(l => ({ id: l.id, tytul: l.t, opis: l.d }))); break; }
    const l = found[0];
    out(`# ${l.t} (${l.rozdzial})\n${SITE}#nauka/${l.id}\n\n${l.why ? "Na egzaminie: " + text(l.why) + "\n\n" : ""}${text(l.body)}${l.trap ? "\n\nPułapki na teście: " + text(l.trap) : ""}${l.wt ? `\n\nNa stronie jest wizualizacja: „${l.wt}”${l.wt2 ? ` i „${l.wt2}”` : ""}.` : ""}`);
    break;
  }
  case "lab": {
    const T = literal("LAB_TASKS"), S = literal("LAB_SETUP");
    if (args[1]) { const t = T.find(x => x[0].toLowerCase() === args[1].toLowerCase()); out(t ? { zadanie: t[0], tresc: t[1], czas: t[2], kroki: t[3] } : "Nie ma takiego zadania. Są: " + T.map(x => x[0]).join(", ")); }
    else out({ przygotowanie: S.map(s => ({ krok: s[1], opis: s[2] })), zadania: T.map(t => ({ zadanie: t[0], tresc: t[1], czas: t[2] })) });
    break;
  }
  case "arkusze":
    {
      const list = literal("PRAKT_LIST");
      if (!args[1]) { out(list.map(a => ({ id: a[0], sesja: a[1], zadanie: a[2], oznaczenie: a[3] }))); break; }
      const src = readFileSync(join(dirname(HTML_PATH), "arkusze", "praktyczne.js"), "utf8");
      const all = vm.runInNewContext(src.replace(/^window\.CKE_PRAKT\s*=/m, "CKE_PRAKT =") + ";CKE_PRAKT", {});
      const html = all[args[1]];
      if (!html) { console.error("Nie ma arkusza " + args[1]); process.exit(1); }
      console.log(html.replace(/<li>/g, "\n- ").replace(/<\/(p|h3|h4|dd|dt)>/g, "\n").replace(/<img[^>]*>/g, "[rysunek]").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&oacute;/g, "ó").replace(/&Oacute;/g, "Ó").replace(/&ndash;/g, "–").replace(/&bdquo;/g, "„").replace(/&rdquo;/g, "”").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\n{3,}/g, "\n\n").trim());
    }
    break;
  default:
    out(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 14).map(l => l.replace(/^\/\/ ?/, "")).join("\n"));
}

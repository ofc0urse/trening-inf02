/* Zakładka „Sprzęt”: emulator panelu rutera TP-Link TL-WR841N (stary wygląd, jak w emulatorze producenta)
   i stacja robocza z ipconfig i ping. Ustawienia zapisują się w tej przeglądarce (localStorage).
   Wygląd i działanie napisane od zera na wzór panelu, bez plików TP-Link. */
(function () {
  "use strict";
  const KEY = "inf02-sprzet";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = a => a[Math.floor(Math.random() * a.length)];

  /* ---------- adresy ---------- */
  const ipn = s => { const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(s || "").trim()); if (!m) return null; const o = m.slice(1).map(Number); return o.some(x => x > 255) ? null : ((o[0] * 16777216) + (o[1] << 16) + (o[2] << 8) + o[3]) >>> 0; };
  const nip = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");
  const maskOk = s => { const n = ipn(s); if (n === null || n === 0) return false; const inv = (~n) >>> 0; return ((inv + 1) & inv) === 0; };
  const same = (a, b, m) => ((a & m) >>> 0) === ((b & m) >>> 0);
  const macNorm = s => { const h = String(s || "").replace(/[-:\s]/g, "").toUpperCase(); return /^[0-9A-F]{12}$/.test(h) ? h : null; };
  const macFmt = h => h.match(/../g).join("-");
  const randMac = () => "9C5C8E" + Array.from({ length: 6 }, () => "0123456789ABCDEF"[rnd(0, 15)]).join("");

  /* ---------- stan ---------- */
  const defRouter = () => ({
    lan: { ip: "192.168.0.1", mask: "255.255.255.0" },
    wan: { type: "dyn", ip: "", mask: "", gw: "", dns1: "", dns2: "" },
    dhcp: { on: true, start: "192.168.0.100", end: "192.168.0.199", lease: 120, gw: "", domain: "", dns1: "", dns2: "" },
    resv: [], routes: [],
    wlan: { on: true, ssid: "TP-LINK_" + randMac().slice(6, 12), chan: "Auto", bcast: true },
    wsec: { type: "none", pass: "" },
    clients: [], pwd: "admin"
  });
  const defState = () => ({ router: defRouter(), pc: { mac: randMac(), mode: "dhcp", ip: "", mask: "", gw: "", dns: "", dhcpOn: "", log: [] }, task: null });
  let S;
  try { S = Object.assign(defState(), JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { S = defState(); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

  /* ---------- DHCP i stacja ---------- */
  function leaseFor(mac) {
    const R = S.router, d = R.dhcp;
    if (!d.on) return null;
    const lan = ipn(R.lan.ip), mk = ipn(R.lan.mask), a = ipn(d.start), b = ipn(d.end);
    if (lan === null || mk === null || a === null || b === null || a > b) return null;
    const m = macNorm(mac);
    const mine = R.resv.find(r => r.on && macNorm(r.mac) === m);
    if (mine) { const x = ipn(mine.ip); return x === null ? null : x; }
    const taken = new Set(R.resv.filter(r => r.on).map(r => ipn(r.ip)));
    taken.add(lan);
    for (let x = a; x <= b; x++) if (!taken.has(x) && same(x, lan, mk)) return x;
    return null;
  }
  function renew() {
    const p = S.pc, R = S.router;
    const x = leaseFor(p.mac);
    if (x === null) { p.ip = p.mask = p.gw = p.dns = ""; return false; }
    const d = R.dhcp;
    p.ip = nip(x); p.mask = R.lan.mask; p.gw = d.gw || R.lan.ip; p.dns = d.dns1 || R.lan.ip; p.dhcpOn = R.lan.ip;
    R.clients = R.clients.filter(c => c.mac !== macNorm(p.mac));
    R.clients.push({ name: "PC-STACJA", mac: macNorm(p.mac), ip: p.ip, lease: d.lease * 60 });
    return true;
  }
  function release() { const p = S.pc; S.router.clients = S.router.clients.filter(c => c.mac !== macNorm(p.mac)); p.ip = p.mask = p.gw = p.dns = p.dhcpOn = ""; }
  function pingResult(target) {
    const p = S.pc, R = S.router, t = ipn(target);
    if (t === null) return { ok: false, msg: "Ping: nie można odnaleźć hosta " + target + ". Sprawdź nazwę i spróbuj ponownie." };
    const me = ipn(p.ip), mk = ipn(p.mask);
    if (me === null || mk === null) return { ok: false, msg: "Błąd ogólny." };
    if (t === me) return { ok: true, ttl: 128 };
    const lan = ipn(R.lan.ip), gw = ipn(p.gw);
    const viaGw = gw !== null && same(gw, me, mk) && gw === lan;
    if (t === lan) return same(t, me, mk) || viaGw ? { ok: true, ttl: 64 } : { ok: false, msg: "Host docelowy jest nieosiągalny." };
    const wan = ipn(R.wan.ip);
    if (wan !== null && t === wan) return viaGw ? { ok: true, ttl: 64 } : { ok: false, msg: "Upłynął limit czasu żądania." };
    if (same(t, me, mk)) return { ok: false, msg: "Odpowiedź z " + p.ip + ": Host docelowy jest nieosiągalny." };
    return { ok: false, msg: viaGw ? "Upłynął limit czasu żądania." : "Host docelowy jest nieosiągalny." };
  }
  function term(cmdline) {
    const p = S.pc, L = p.log, say = s => L.push({ t: "out", s });
    L.push({ t: "cmd", s: cmdline });
    const a = cmdline.trim().split(/\s+/), c = (a[0] || "").toLowerCase(), f = (a[1] || "").toLowerCase();
    if (!c) return;
    if (c === "cls" || c === "clear") { p.log = []; return; }
    if (c === "help" || c === "?") { say("Polecenia: ipconfig, ipconfig /all, ipconfig /release, ipconfig /renew, ping <adres> [-n liczba], cls"); return; }
    if (c === "ipconfig") {
      if (f === "/release") { release(); say("Konfiguracja protokołu IP systemu Windows\n\nAdres IP został zwolniony dla karty Ethernet."); return; }
      if (f === "/renew") {
        if (p.mode !== "dhcp") { say("Operacja nie powiodła się, ponieważ żadna karta nie jest skonfigurowana do korzystania z DHCP."); return; }
        if (!renew()) { say("Wystąpił błąd podczas odnawiania interfejsu Ethernet: nie można skontaktować się z serwerem DHCP."); return; }
        say("Konfiguracja protokołu IP systemu Windows\n\nKarta Ethernet:\n   Adres IPv4. . . . . . . . . . . . : " + p.ip + "\n   Maska podsieci. . . . . . . . . . : " + p.mask + "\n   Brama domyślna. . . . . . . . . . : " + p.gw); return;
      }
      const all = f === "/all", has = !!p.ip;
      let s = "Konfiguracja protokołu IP systemu Windows\n\nKarta Ethernet:\n\n   Sufiks DNS konkretnego połączenia :\n";
      if (all) s += "   Adres fizyczny. . . . . . . . . . : " + macFmt(macNorm(p.mac)) + "\n   DHCP włączone . . . . . . . . . . : " + (p.mode === "dhcp" ? "Tak" : "Nie") + "\n";
      if (!has) s += "   Adres IPv4. . . . . . . . . . . . : 169.254.12.7 (Preferowane)\n   Maska podsieci. . . . . . . . . . : 255.255.0.0\n   Brama domyślna. . . . . . . . . . :\n";
      else {
        s += "   Adres IPv4. . . . . . . . . . . . : " + p.ip + (all ? "(Preferowane)" : "") + "\n   Maska podsieci. . . . . . . . . . : " + p.mask + "\n   Brama domyślna. . . . . . . . . . : " + p.gw + "\n";
        if (all) s += (p.mode === "dhcp" ? "   Serwer DHCP . . . . . . . . . . . : " + p.dhcpOn + "\n" : "") + "   Serwery DNS . . . . . . . . . . . : " + p.dns + "\n";
      }
      say(s.trimEnd()); return;
    }
    if (c === "ping") {
      const tgt = a[1]; let n = 4; const i = a.findIndex(x => x.toLowerCase() === "-n"); if (i > 0 && +a[i + 1] > 0) n = Math.min(+a[i + 1], 10);
      if (!tgt) { say("Sposób użycia: ping [-n liczba] adres"); return; }
      if (!p.ip) { say("Pinging " + tgt + " z 32 bajtami danych:\nBłąd ogólny.\nBłąd ogólny."); return; }
      const r = pingResult(tgt); let s = "Badanie " + tgt + " z 32 bajtami danych:\n";
      for (let k = 0; k < n; k++) s += (r.ok ? "Odpowiedź z " + tgt + ": bajtów=32 czas<1 ms TTL=" + r.ttl : r.msg) + "\n";
      s += "\nStatystyka badania ping dla " + tgt + ":\n    Pakiety: Wysłane = " + n + ", Odebrane = " + (r.ok ? n : 0) + ", Utracone = " + (r.ok ? 0 : n) + " (" + (r.ok ? 0 : 100) + "% straty)";
      say(s); return;
    }
    say("'" + a[0] + "' nie jest rozpoznawane jako polecenie wewnętrzne lub zewnętrzne, program wykonywalny lub plik wsadowy. Wpisz help.");
  }

  /* ---------- zadanie w stylu arkusza ---------- */
  function mkTask() {
    const n = rnd(2, 200), base = "192.168." + n, start = rnd(20, 60), end = start + rnd(10, 30), res = start + rnd(1, end - start);
    const pre = rnd(80, 99), ssid = pick(["TEB", "FIRMA", "SERWIS", "BIURO"]) + rnd(10, 99), pass = "Wi" + rnd(1000, 9999) + "!fi";
    const t = { lanIp: base + ".1", mask: "255.255.255.0", start: base + "." + start, end: base + "." + end, resv: base + "." + res, dns: "8.8.8.8",
      wanIp: pre + ".0.0.3", wanMask: "255.255.255.240", wanGw: pre + ".0.0.2", ssid, pass };
    S.router = defRouter(); S.pc.mac = randMac(); S.pc.mode = "dhcp"; S.pc.ip = S.pc.mask = S.pc.gw = S.pc.dns = S.pc.dhcpOn = ""; S.task = t; save();
  }
  function grade() {
    const t = S.task, R = S.router, mac = macNorm(S.pc.mac), r = R.resv.find(x => x.on && macNorm(x.mac) === mac);
    const L = [
      ["Adres LAN rutera " + t.lanIp + ", maska " + t.mask, R.lan.ip === t.lanIp && R.lan.mask === t.mask],
      ["Serwer DHCP włączony, zakres " + t.start + " do " + t.end, R.dhcp.on && R.dhcp.start === t.start && R.dhcp.end === t.end],
      ["DHCP: brama " + t.lanIp + ", DNS " + t.dns, (R.dhcp.gw || R.lan.ip) === t.lanIp && R.dhcp.dns1 === t.dns],
      ["Rezerwacja " + t.resv + " dla MAC stacji", !!r && r.ip === t.resv],
      ["Stacja po odnowieniu DHCP dostaje " + t.resv, (() => { const x = leaseFor(S.pc.mac); return x !== null && nip(x) === t.resv; })()],
      ["WAN statyczny " + t.wanIp + ", maska " + t.wanMask + ", brama " + t.wanGw, R.wan.type === "static" && R.wan.ip === t.wanIp && R.wan.mask === t.wanMask && R.wan.gw === t.wanGw],
      ["Sieć bezprzewodowa włączona, SSID " + t.ssid, R.wlan.on && R.wlan.ssid === t.ssid],
      ["Zabezpieczenie WPA2-PSK, hasło " + t.pass, R.wsec.type === "wpa" && R.wsec.pass === t.pass]
    ];
    return L;
  }

  /* ---------- panel rutera ---------- */
  const MENU = [
    ["status", "Status"], ["wizard", "Quick Setup"], ["wps", "WPS"],
    ["Network", [["wan", "WAN"], ["macclone", "MAC Clone"], ["lan", "LAN"]]],
    ["Wireless", [["wlan", "Wireless Settings"], ["wsec", "Wireless Security"], ["wmac", "Wireless MAC Filtering"], ["wadv", "Wireless Advanced"], ["wstat", "Wireless Statistics"]]],
    ["DHCP", [["dhcp", "DHCP Settings"], ["clients", "DHCP Clients List"], ["resv", "Address Reservation"]]],
    ["Forwarding", [["vs", "Virtual Servers"], ["pt", "Port Triggering"], ["dmz", "DMZ"], ["upnp", "UPnP"]]],
    ["Security", [["fw", "Basic Security"], ["advsec", "Advanced Security"], ["local", "Local Management"], ["remote", "Remote Management"]]],
    ["parent", "Parental Control"],
    ["Access Control", [["acr", "Rule"], ["ach", "Host"], ["act", "Target"], ["acs", "Schedule"]]],
    ["routes", "Static Routing"], ["bw", "Bandwidth Control"], ["ipmac", "IP & MAC Binding"], ["ddns", "Dynamic DNS"],
    ["System Tools", [["time", "Time Settings"], ["diag", "Diagnostic"], ["fwup", "Firmware Upgrade"], ["factory", "Factory Defaults"], ["backup", "Backup & Restore"], ["reboot", "Reboot"], ["pwd", "Password"], ["log", "System Log"], ["stats", "Statistics"]]]
  ];
  const TITLES = {}; MENU.forEach(m => { if (typeof m[1] === "string") TITLES[m[0]] = m[1]; else m[1].forEach(c => TITLES[c[0]] = c[1]); });
  const HELP = {
    lan: "Ten ekran ustawia adres IP rutera od strony sieci lokalnej. Zmiana adresu LAN przestawia też zakres DHCP na nową podsieć.",
    wan: "Ustawienia połączenia z dostawcą. Przy typie Static IP podajesz adres, maskę, bramę i DNS od dostawcy.",
    dhcp: "Serwer DHCP nadaje adresy komputerom w sieci. Zakres musi leżeć w podsieci adresu LAN.",
    clients: "Lista komputerów, które dostały adres z DHCP. Odśwież ją po odnowieniu adresu na stacji.",
    resv: "Rezerwacja przypisuje stały adres IP do adresu MAC komputera. MAC odczytasz poleceniem ipconfig /all.",
    wlan: "Nazwa sieci (SSID), kanał i włączenie radia.", wsec: "Zabezpieczenie sieci. Wybierz WPA-PSK/WPA2-PSK i wpisz hasło (8 do 63 znaków).",
    status: "Podsumowanie ustawień rutera.", routes: "Trasy statyczne: sieć docelowa, maska i brama.", fw: "Podstawowe opcje zapory."
  };
  const ui = { dev: "router", page: "status", note: "", err: "", resvEdit: null, routeEdit: null, grade: null, wanType: null };
  let root;

  const row = (l, h) => `<tr><td class="tp-item">${l}</td><td>${h}</td></tr>`;
  const inp = (f, v, size, ml) => `<input class="tp-text" data-f="${f}" value="${esc(v)}" size="${size || 15}" maxlength="${ml || 15}">`;
  const page = (title, body, save) => `<div class="tp-h1">${esc(title)}</div><div class="tp-blue"></div>${ui.err ? `<div class="tp-err">${esc(ui.err)}</div>` : ""}<table class="tp-t">${body}</table><div class="tp-blue"></div>${save === false ? "" : `<button class="tp-btn" data-act="save">Save</button>`}`;
  const maskSel = v => { const std = ["255.0.0.0", "255.255.0.0", "255.255.255.0"], o = std.includes(v) ? v : "other"; return `<select data-f="maskSel">${std.map(m => `<option${m === o ? " selected" : ""}>${m}</option>`).join("")}<option value="other"${o === "other" ? " selected" : ""}>Other Mask</option></select> <input class="tp-text" data-f="maskOther" size="15" maxlength="15" value="${o === "other" ? esc(v) : "255.255.255.0"}">`; };
  const selVal = (el, f) => { const s = el.querySelector(`[data-f="${f}"]`); return s ? s.value : ""; };
  const V = (el, f) => { const x = el.querySelector(`[data-f="${f}"]`); return x ? (x.type === "checkbox" ? x.checked : x.value.trim()) : ""; };
  const radio = (name, val, opts) => opts.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}"${String(val) === String(v) ? " checked" : ""}> ${l}</label>`).join(" &nbsp; ");
  const R_ = (el, name) => { const x = el.querySelector(`input[name="${name}"]:checked`); return x ? x.value : ""; };

  const PAGES = {
    status() {
      const R = S.router;
      const wanOn = R.wan.type === "static" && R.wan.ip;
      const sec = (t, r) => `<tr><td colspan="2" class="tp-sub">${t}</td></tr>${r}`;
      return `<div class="tp-h1">Status</div><div class="tp-blue"></div><table class="tp-t tp-st">
        ${sec("Firmware", row("Firmware Version:", "3.16.9 (emulator)") + row("Hardware Version:", "WR841N v9 00000000"))}
        ${sec("LAN", row("MAC Address:", "9C-5C-8E-11-22-33") + row("IP Address:", esc(R.lan.ip)) + row("Subnet Mask:", esc(R.lan.mask)))}
        ${sec("Wireless", row("Wireless Radio:", R.wlan.on ? "Enable" : "Disable") + row("Name (SSID):", esc(R.wlan.ssid)) + row("Channel:", esc(R.wlan.chan)))}
        ${sec("WAN", row("MAC Address:", "9C-5C-8E-11-22-34") + row("IP Address:", wanOn ? esc(R.wan.ip) : "0.0.0.0") + row("Subnet Mask:", wanOn ? esc(R.wan.mask) : "0.0.0.0") + row("Default Gateway:", wanOn ? esc(R.wan.gw) : "0.0.0.0") + row("DNS Server:", esc(R.wan.dns1 || "0.0.0.0")))}
      </table>`;
    },
    lan() { const R = S.router.lan; return page("LAN", row("IP Address:", inp("ip", R.ip)) + row("Subnet Mask:", maskSel(R.mask)) + row("IGMP Proxy:", `<select><option>Disable</option><option>Enable</option></select>`)); },
    wan() {
      const W = S.router.wan, ty = ui.wanType || W.type, st = ty === "static";
      return page("WAN", row("WAN Connection Type:", `<select data-f="type" data-chg="1"><option value="dyn"${ty === "dyn" ? " selected" : ""}>Dynamic IP</option><option value="static"${st ? " selected" : ""}>Static IP</option><option value="pppoe"${ty === "pppoe" ? " selected" : ""}>PPPoE/Russia PPPoE</option></select>`) +
        (st ? row("IP Address:", inp("ip", W.ip)) + row("Subnet Mask:", inp("mask", W.mask)) + row("Default Gateway:", inp("gw", W.gw)) + row("Primary DNS:", inp("dns1", W.dns1)) + row("Secondary DNS:", inp("dns2", W.dns2)) : `<tr><td></td><td class="tp-gray">${ty === "dyn" ? "Adres z DHCP dostawcy." : "PPPoE nie ma w emulatorze ustawień."}</td></tr>`));
    },
    dhcp() { const D = S.router.dhcp; return page("DHCP Settings", row("DHCP Server:", radio("dh", D.on ? 1 : 0, [[0, "Disable"], [1, "Enable"]])) + row("Start IP Address:", inp("start", D.start)) + row("End IP Address:", inp("end", D.end)) + row("Address Lease Time:", inp("lease", D.lease, 4, 4) + " minutes (1~2880 minutes, the default value is 120)") + row("Default Gateway:", inp("gw", D.gw) + " (Optional)") + row("Default Domain:", inp("domain", D.domain, 15, 30) + " (Optional)") + row("Primary DNS:", inp("dns1", D.dns1) + " (Optional)") + row("Secondary DNS:", inp("dns2", D.dns2) + " (Optional)")); },
    clients() {
      const c = S.router.clients;
      return `<div class="tp-h1">DHCP Clients List</div><div class="tp-blue"></div><table class="tp-t tp-list"><tr><th>ID</th><th>Client Name</th><th>MAC Address</th><th>Assigned IP</th><th>Lease Time</th></tr>${c.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.name)}</td><td>${macFmt(x.mac)}</td><td>${x.ip}</td><td>${Math.floor(x.lease / 3600)}:${String(Math.floor(x.lease / 60) % 60).padStart(2, "0")}:00</td></tr>`).join("")}</table><div class="tp-blue"></div><button class="tp-btn" data-act="refresh">Refresh</button>`;
    },
    resv() {
      const R = S.router;
      if (ui.resvEdit !== null) {
        const e = ui.resvEdit === -1 ? { mac: "", ip: "", on: true } : R.resv[ui.resvEdit];
        return `<div class="tp-h1">Add or Modify an Address Reservation Entry</div><div class="tp-blue"></div>${ui.err ? `<div class="tp-err">${esc(ui.err)}</div>` : ""}<table class="tp-t">${row("MAC Address:", inp("mac", e.mac, 17, 17)) + row("Reserved IP Address:", inp("ip", e.ip)) + row("Status:", `<select data-f="on"><option value="1"${e.on ? " selected" : ""}>Enabled</option><option value="0"${e.on ? "" : " selected"}>Disabled</option></select>`)}</table><div class="tp-blue"></div><button class="tp-btn" data-act="save">Save</button> <button class="tp-btn" data-act="back">Back</button>`;
      }
      return `<div class="tp-h1">Address Reservation</div><div class="tp-blue"></div><table class="tp-t tp-list"><tr><th>ID</th><th>MAC Address</th><th>Reserved IP Address</th><th>Status</th><th>Modify</th></tr>${R.resv.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.mac)}</td><td>${esc(x.ip)}</td><td>${x.on ? "Enabled" : "Disabled"}</td><td><a href="#" data-act="redit" data-i="${i}">Modify</a> <a href="#" data-act="rdel" data-i="${i}">Delete</a></td></tr>`).join("")}</table>
        <div class="tp-btns"><button class="tp-btn" data-act="radd">Add New...</button> <button class="tp-btn" data-act="ren">Enable All</button> <button class="tp-btn" data-act="rdis">Disable All</button> <button class="tp-btn" data-act="rall">Delete All</button></div><div class="tp-blue"></div>`;
    },
    wlan() { const W = S.router.wlan; return page("Wireless Settings", row("SSID:", inp("ssid", W.ssid, 20, 32)) + row("Region:", `<select><option>Poland</option></select>`) + row("Channel:", `<select data-f="chan">${["Auto", 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(c => `<option${String(c) === String(W.chan) ? " selected" : ""}>${c}</option>`).join("")}</select>`) + row("Mode:", `<select><option>11bgn mixed</option></select>`) + row("", `<label><input type="checkbox" data-f="on"${W.on ? " checked" : ""}> Enable Wireless Router Radio</label><br><label><input type="checkbox" data-f="bcast"${W.bcast ? " checked" : ""}> Enable SSID Broadcast</label>`)); },
    wsec() { const W = S.router.wsec; return page("Wireless Security", row("", radio("ws", W.type, [["none", "Disable Security"], ["wep", "WEP"], ["wpa", "WPA-PSK/WPA2-PSK"]])) + row("Version:", `<select><option>WPA2-PSK</option><option>WPA-PSK</option><option>Automatic</option></select>`) + row("Encryption:", `<select><option>AES</option><option>TKIP</option><option>Automatic</option></select>`) + row("PSK Password:", inp("pass", W.pass, 30, 63) + "<br>(You can enter ASCII characters between 8 and 63 or Hexadecimal characters between 8 and 64.)")); },
    routes() {
      const R = S.router;
      if (ui.routeEdit !== null) { const e = ui.routeEdit === -1 ? { net: "", mask: "", gw: "", on: true } : R.routes[ui.routeEdit]; return `<div class="tp-h1">Add or Modify a Static Route Entry</div><div class="tp-blue"></div>${ui.err ? `<div class="tp-err">${esc(ui.err)}</div>` : ""}<table class="tp-t">${row("Destination Network:", inp("net", e.net)) + row("Subnet Mask:", inp("mask", e.mask)) + row("Default Gateway:", inp("gw", e.gw)) + row("Status:", `<select data-f="on"><option value="1"${e.on ? " selected" : ""}>Enabled</option><option value="0"${e.on ? "" : " selected"}>Disabled</option></select>`)}</table><div class="tp-blue"></div><button class="tp-btn" data-act="save">Save</button> <button class="tp-btn" data-act="back">Back</button>`; }
      return `<div class="tp-h1">Static Routing</div><div class="tp-blue"></div><table class="tp-t tp-list"><tr><th>ID</th><th>Destination Network</th><th>Subnet Mask</th><th>Default Gateway</th><th>Status</th><th>Modify</th></tr>${R.routes.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.net)}</td><td>${esc(x.mask)}</td><td>${esc(x.gw)}</td><td>${x.on ? "Enabled" : "Disabled"}</td><td><a href="#" data-act="tedit" data-i="${i}">Modify</a> <a href="#" data-act="tdel" data-i="${i}">Delete</a></td></tr>`).join("")}</table><div class="tp-btns"><button class="tp-btn" data-act="tadd">Add New...</button></div><div class="tp-blue"></div>`;
    },
    fw() { return page("Basic Security", row("Firewall:", `<label><input type="checkbox" checked> Enable SPI Firewall</label>`) + row("VPN:", `<label><input type="checkbox" checked> PPTP Passthrough</label><br><label><input type="checkbox" checked> L2TP Passthrough</label><br><label><input type="checkbox" checked> IPSec Passthrough</label>`) + row("ALG:", `<label><input type="checkbox" checked> FTP ALG</label><br><label><input type="checkbox" checked> TFTP ALG</label>`)); },
    factory() { return page("Factory Defaults", `<tr><td colspan="2">Click the following button to reset all configuration settings to their default values.</td></tr>`, false) + `<button class="tp-btn" data-act="factory">Restore</button>`; },
    reboot() { return page("Reboot", `<tr><td colspan="2">Click this button to reboot the device.</td></tr>`, false) + `<button class="tp-btn" data-act="reboot">Reboot</button>`; },
    pwd() { return page("Password", row("Old User Name:", inp("ou", "admin", 15, 14)) + row("Old Password:", inp("op", "", 15, 14)) + row("New User Name:", inp("nu", "", 15, 14)) + row("New Password:", inp("np", "", 15, 14)) + row("Confirm New Password:", inp("cp", "", 15, 14))); }
  };
  const generic = id => `<div class="tp-h1">${esc(TITLES[id] || id)}</div><div class="tp-blue"></div><p class="tp-gray" style="padding:20px">Ta strona istnieje w prawdziwym ruterze, ale w emulatorze nie ma jej ustawień. Do zadań z arkuszy nie jest potrzebna.</p>`;

  const SAVE = {
    lan(el) {
      const ip = V(el, "ip"), m = selVal(el, "maskSel") === "other" ? V(el, "maskOther") : selVal(el, "maskSel");
      if (ipn(ip) === null) return "The IP address is invalid. Please input again.";
      if (!maskOk(m)) return "The subnet mask is invalid. Please input again.";
      const R = S.router, old = ipn(R.lan.ip), om = ipn(R.lan.mask), n = ipn(ip), nm = ipn(m);
      R.lan = { ip, mask: m };
      if (!same(n, old, om) || nm !== om) { const net = (n & nm) >>> 0; R.dhcp.start = nip(net + 100); R.dhcp.end = nip(net + 199); R.dhcp.gw = ""; } // shortcut: po zmianie sieci zakres .100 do .199, jak w prawdziwym ruterze; przy masce /25 i mniejszej wyjdzie poza sieć
      return "";
    },
    wan(el) {
      const W = S.router.wan, t = V(el, "type"); if (!t) return "";
      if (t !== "static") { W.type = t; ui.wanType = null; return ""; }
      const ip = V(el, "ip"), mk = V(el, "mask"), gw = V(el, "gw");
      if (ipn(ip) === null) return "The IP address is invalid. Please input again.";
      if (!maskOk(mk)) return "The subnet mask is invalid. Please input again.";
      if (ipn(gw) === null) return "The gateway is invalid. Please input again.";
      if (!same(ipn(gw), ipn(ip), ipn(mk))) return "The gateway should be in the same subnet as the IP address.";
      for (const k of ["dns1", "dns2"]) if (V(el, k) && ipn(V(el, k)) === null) return "The DNS server address is invalid.";
      Object.assign(W, { type: t, ip, mask: mk, gw, dns1: V(el, "dns1"), dns2: V(el, "dns2") }); ui.wanType = null; return "";
    },
    dhcp(el) {
      const R = S.router, on = R_(el, "dh") === "1", a = V(el, "start"), b = V(el, "end"), ls = +V(el, "lease"), gw = V(el, "gw");
      if (on) {
        if (ipn(a) === null || ipn(b) === null) return "The IP address is invalid. Please input again.";
        const lan = ipn(R.lan.ip), mk = ipn(R.lan.mask);
        if (!same(ipn(a), lan, mk) || !same(ipn(b), lan, mk)) return "The start and end IP addresses must be in the same subnet as the LAN IP address.";
        if (ipn(a) > ipn(b)) return "The start IP address must not be greater than the end IP address.";
        if (!(ls >= 1 && ls <= 2880)) return "The lease time is invalid (1~2880).";
        if (gw && ipn(gw) === null) return "The default gateway is invalid.";
        for (const k of ["dns1", "dns2"]) if (V(el, k) && ipn(V(el, k)) === null) return "The DNS server address is invalid.";
      }
      R.dhcp = { on, start: a, end: b, lease: ls || 120, gw, domain: V(el, "domain"), dns1: V(el, "dns1"), dns2: V(el, "dns2") }; return "";
    },
    resv(el) {
      const R = S.router, m = macNorm(V(el, "mac")), ip = V(el, "ip");
      if (!m) return "The MAC address is invalid. Please input again (XX-XX-XX-XX-XX-XX).";
      if (ipn(ip) === null || !same(ipn(ip), ipn(R.lan.ip), ipn(R.lan.mask))) return "The reserved IP address must be in the same subnet as the LAN IP address.";
      const e = { mac: macFmt(m), ip, on: V(el, "on") === "1" };
      if (ui.resvEdit === -1) R.resv.push(e); else R.resv[ui.resvEdit] = e;
      ui.resvEdit = null; return "";
    },
    wlan(el) { const W = S.router.wlan, s = V(el, "ssid"); if (!s) return "The SSID must not be empty."; Object.assign(W, { ssid: s, chan: selVal(el, "chan"), on: V(el, "on"), bcast: V(el, "bcast") }); return ""; },
    wsec(el) { const t = R_(el, "ws"), p = V(el, "pass"); if (t === "wpa" && (p.length < 8 || p.length > 63)) return "The PSK password must be 8 to 63 characters."; S.router.wsec = { type: t || "none", pass: p }; return ""; },
    routes(el) {
      const R = S.router, n = V(el, "net"), mk = V(el, "mask"), gw = V(el, "gw");
      if (ipn(n) === null || !maskOk(mk) || ipn(gw) === null) return "Check the destination network, subnet mask and gateway.";
      const e = { net: n, mask: mk, gw, on: V(el, "on") === "1" };
      if (ui.routeEdit === -1) R.routes.push(e); else R.routes[ui.routeEdit] = e;
      ui.routeEdit = null; return "";
    },
    pwd() { return ""; }
  };

  /* ---------- widok ---------- */
  const CSS = `
.sp-tabs{display:flex;gap:8px;margin:18px 0 14px;flex-wrap:wrap}
.sp-tabs button{font:800 15px var(--f-head);padding:9px 16px;border-radius:12px;border:2px solid var(--line);background:var(--paper);color:var(--ink);cursor:pointer}
.sp-tabs button[aria-pressed=true]{border-color:var(--accent);background:var(--accent-soft)}
.sp-task{padding:18px 22px;margin-bottom:18px}
.sp-task h3{margin:0 0 6px;font:900 18px var(--f-head)}
.sp-task ol{margin:8px 0 0;padding-left:22px}.sp-task li{margin:3px 0}
.sp-task code{font-family:Consolas,monospace;background:var(--accent-soft);padding:1px 5px;border-radius:5px}
.sp-row{display:flex;gap:10px;margin-top:14px;flex-wrap:wrap}
.sp-b{font:800 14px var(--f-head);padding:8px 14px;border-radius:10px;border:2px solid var(--line);background:var(--paper);color:var(--ink);cursor:pointer}
.sp-b.main{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.sp-res li{list-style:none;margin-left:-22px}.sp-res b{display:inline-block;width:26px}.sp-t{color:var(--accent-deep)}.sp-n{color:var(--bad)}
.sp-note{margin-top:8px;font-size:14px;color:var(--muted);min-height:20px}
.tp{border:1px solid #666;background:#fafafa;color:#000;font:12px Arial,Helvetica,sans-serif;min-width:900px;overflow:hidden;border-radius:4px}
.tp *{box-sizing:border-box}
.tp-top{background:#000;color:#fff;height:90px;display:flex;align-items:center;justify-content:space-between;padding:0 30px;border-bottom:4px solid rgb(102,186,51)}
.tp-logo{font:italic 900 34px Arial Black,Arial,sans-serif;letter-spacing:-1px}.tp-logo i{color:rgb(102,186,51);font-style:normal}
.tp-model{text-align:right;font-weight:bold}.tp-model b{font-size:16px;display:block}
.tp-body{display:flex;min-height:560px}
.tp-menu{width:182px;background:rgb(150,150,150);padding-top:20px;flex:none}
.tp a.tp-g,.tp a.tp-s{font-weight:bold;text-decoration:none}.tp-g{margin:2px 0 0;padding-left:13px;height:22px;line-height:22px;background:#424242;color:#fff;font-weight:bold;cursor:pointer;display:block;text-decoration:none}
.tp-g.open{background:rgb(102,186,51)}
.tp-s{display:block;height:22px;line-height:22px;padding-left:23px;background:#606060;color:#fff;text-decoration:none;font-weight:bold;margin:0}
.tp-s.cur,.tp-g.cur{color:rgb(171,221,47)}.tp-s:hover,.tp-g:hover{color:rgb(171,221,47)}
.tp-main{flex:1;background:rgb(250,250,250);padding:42px 30px 30px;min-width:0}
.tp-help{width:260px;flex:none;padding:42px 14px;color:#333;border-left:1px solid #bbb;background:#f3f3f3;line-height:1.5}
.tp-help b{display:block;margin-bottom:8px;color:#003399}
.tp-h1{background:rgb(102,186,51);color:#fff;font:bold 16px Arial;padding:3px 15px;margin-top:0}
.tp-blue{height:6px;background:linear-gradient(#cfe9c4,#eaf5e5)}
.tp-t{border-collapse:collapse;margin:8px 0;width:100%}.tp-t td{padding:5px 6px;vertical-align:top}
.tp-item{text-align:right;font-weight:bold;width:210px;white-space:nowrap;padding-right:14px!important;font-size:13px}
.tp-sub{background:#ddd;font-weight:bold;font-size:13px;padding:3px 10px!important}
.tp-st .tp-item{width:150px;font-weight:normal}
.tp-list th{background:#ddd;text-align:left;padding:4px 8px}.tp-list td{border-bottom:1px solid #ddd}
.tp input.tp-text{height:22px;min-height:0;padding:0 3px;border:1px solid #767676;border-radius:0;box-shadow:none;background:#fff;color:#000;font:12px Arial}
.tp input.tp-text:focus{outline:1px solid #3a7d1e}
.tp select{height:22px;min-height:0;background:#fff;color:#000;border:1px solid #767676;border-radius:0;font:12px Arial;padding:0 2px}.tp input[type=radio],.tp input[type=checkbox]{accent-color:#3a7d1e;width:auto;height:auto}
.tp button.tp-btn{height:24px;min-height:0;min-width:80px;padding:0 12px;font:bold 13px Arial;margin:6px 4px 0 0;border:1px solid #767676;border-radius:0;background:#efefef;color:#000;cursor:pointer;transform:none}.tp button.tp-btn:hover:not(:disabled){background:#e0e0e0}
.tp-btns{margin:10px 0}.tp-err{color:#c00;font-weight:bold;padding:6px 10px}.tp-gray{color:#666}
.tp-main a{color:#2a166b;font-weight:normal;text-decoration:underline}.tp a.tp-g,.tp a.tp-s{color:#fff}.tp a.tp-g.cur,.tp a.tp-s.cur,.tp a.tp-g:hover,.tp a.tp-s:hover{color:rgb(171,221,47)}
.sp-pc{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:16px}
@media(max-width:900px){.sp-pc{grid-template-columns:1fr}.sp-win{overflow-x:auto}}
.sp-term{background:#0c0c0c;color:#ccc;font:14px/1.35 Consolas,monospace;padding:12px;height:420px;overflow:auto;border-radius:8px;white-space:pre-wrap}
.sp-term .c{color:#fff}.sp-term input{background:transparent;border:0;outline:0;color:#fff;font:inherit;width:70%}
.sp-pcf{padding:18px 20px}.sp-pcf h3{margin:0 0 10px;font:900 17px var(--f-head)}
.sp-pcf label{display:block;margin:8px 0 2px;font-size:14px}.sp-pcf input[type=text]{width:100%;padding:6px 8px;border:2px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink);font:15px Consolas,monospace}
.sp-pcf input[type=text]:disabled{opacity:.5}
`;

  function taskHtml() {
    const t = S.task;
    if (!t) return `<div class="card sp-task"><h3>Zadanie w stylu arkusza</h3><p>Losowe zadanie z ruterem: adres LAN, DHCP z rezerwacją, WAN i Wi-Fi. Ustawiasz panel jak na egzaminie, a „Sprawdź” ocenia T/N według kryteriów.</p><div class="sp-row"><button class="sp-b main" data-act="newtask">Nowe zadanie</button></div></div>`;
    return `<div class="card sp-task"><h3>Zadanie: ruter i stacja</h3><p>Skonfiguruj ruter. Adres fizyczny stacji roboczej odczytasz w zakładce Stacja poleceniem <code>ipconfig /all</code>.</p><ol>
      <li>Adres LAN rutera: <code>${t.lanIp}</code>, maska <code>${t.mask}</code>.</li>
      <li>Serwer DHCP włączony, zakres od <code>${t.start}</code> do <code>${t.end}</code>, brama <code>${t.lanIp}</code>, DNS <code>${t.dns}</code>.</li>
      <li>Zarezerwuj adres <code>${t.resv}</code> dla stacji roboczej (po MAC). Na stacji odnów adres (<code>ipconfig /renew</code>).</li>
      <li>WAN: statyczny <code>${t.wanIp}</code>, maska <code>${t.wanMask}</code>, brama <code>${t.wanGw}</code>.</li>
      <li>Wi-Fi: SSID <code>${t.ssid}</code>, zabezpieczenie WPA2-PSK, hasło <code>${t.pass}</code>.</li></ol>
      <div class="sp-row"><button class="sp-b main" data-act="grade">Sprawdź</button><button class="sp-b" data-act="newtask">Nowe zadanie</button></div>
      ${ui.grade ? `<ul class="sp-res" style="margin-top:12px;padding:0">${ui.grade.map(([l, ok]) => `<li><b class="${ok ? "sp-t" : "sp-n"}">${ok ? "T" : "N"}</b>${esc(l)}</li>`).join("")}</ul><p><b>${ui.grade.filter(x => x[1]).length} z ${ui.grade.length}</b> (${Math.round(100 * ui.grade.filter(x => x[1]).length / ui.grade.length)}%). Próg zdania to 75%.</p>` : ""}</div>`;
  }
  function routerHtml() {
    const menu = MENU.map(m => {
      if (typeof m[1] === "string") return `<a class="tp-g${ui.page === m[0] ? " cur" : ""}" href="#" data-act="go" data-p="${m[0]}">${m[1]}</a>`;
      const open = m[1].some(c => c[0] === ui.page);
      return `<a class="tp-g${open ? " open" : ""}" href="#" data-act="go" data-p="${m[1][0][0]}">${m[0]}</a>` + (open ? m[1].map(c => `<a class="tp-s${ui.page === c[0] ? " cur" : ""}" href="#" data-act="go" data-p="${c[0]}">${c[1]}</a>`).join("") : "");
    }).join("");
    const body = PAGES[ui.page] ? PAGES[ui.page]() : generic(ui.page);
    return `<div class="sp-win"><div class="tp"><div class="tp-top"><div class="tp-logo">tp<i>-</i>link</div><div class="tp-model"><b>300M Wireless N Router</b>Model No. TL-WR841N</div></div>
      <div class="tp-body"><div class="tp-menu">${menu}</div><div class="tp-main" id="tp-main">${body}</div><div class="tp-help"><b>Help</b>${esc(HELP[ui.page] || "Pomoc dla tej strony nie jest dostępna w emulatorze.")}</div></div></div></div>`;
  }
  function pcHtml() {
    const p = S.pc, st = p.mode === "static";
    return `<div class="sp-pc"><div><div class="sp-term" id="sp-term">${p.log.map(l => l.t === "cmd" ? `<div class="c">C:\\&gt; ${esc(l.s)}</div>` : `<div>${esc(l.s)}</div>`).join("")}<div class="c">C:\\&gt; <input id="sp-cmd" autocomplete="off" spellcheck="false" aria-label="Wiersz poleceń"></div></div>
      <p class="sp-note">Polecenia: ipconfig, ipconfig /all, ipconfig /renew, ipconfig /release, ping 192.168.0.1, help.</p></div>
      <div class="card sp-pcf"><h3>Karta sieciowa stacji</h3>
        <label>Adres fizyczny (MAC)</label><input type="text" data-f="pmac" value="${esc(macFmt(macNorm(p.mac)))}">
        <label><input type="radio" name="pm" value="dhcp"${st ? "" : " checked"}> Uzyskaj adres IP automatycznie</label>
        <label><input type="radio" name="pm" value="static"${st ? " checked" : ""}> Użyj następującego adresu IP</label>
        <label>Adres IP</label><input type="text" data-f="pip" value="${st ? esc(p.ip) : ""}"${st ? "" : " disabled"}>
        <label>Maska podsieci</label><input type="text" data-f="pmask" value="${st ? esc(p.mask) : ""}"${st ? "" : " disabled"}>
        <label>Brama domyślna</label><input type="text" data-f="pgw" value="${st ? esc(p.gw) : ""}"${st ? "" : " disabled"}>
        <label>Serwer DNS</label><input type="text" data-f="pdns" value="${st ? esc(p.dns) : ""}"${st ? "" : " disabled"}>
        <div class="sp-row"><button class="sp-b main" data-act="pcsave">Zapisz</button></div></div></div>`;
  }
  function render() {
    root.innerHTML = `${taskHtml()}<div class="sp-tabs" role="group" aria-label="Urządzenie"><button data-act="dev" data-d="router" aria-pressed="${ui.dev === "router"}">Ruter TL-WR841N</button><button data-act="dev" data-d="pc" aria-pressed="${ui.dev === "pc"}">Stacja robocza</button></div>${ui.dev === "router" ? routerHtml() : pcHtml()}<div class="sp-note" id="sp-note">${esc(ui.note)}</div>`;
    const t = document.getElementById("sp-term"); if (t) { t.scrollTop = t.scrollHeight; const c = document.getElementById("sp-cmd"); if (c) c.focus({ preventScroll: true }); }
  }
  function onClick(e) {
    const a = e.target.closest("[data-act]"); if (!a) return;
    const act = a.dataset.act, R = S.router, main = document.getElementById("tp-main"); ui.note = "";
    if (a.tagName === "A") e.preventDefault();
    if (act === "go") { ui.page = a.dataset.p; ui.err = ""; ui.resvEdit = ui.routeEdit = ui.wanType = null; }
    else if (act === "dev") ui.dev = a.dataset.d;
    else if (act === "newtask") { mkTask(); ui.grade = null; }
    else if (act === "grade") ui.grade = grade();
    else if (act === "save") {
      if (a.closest("#tp-main")) {
        const fn = SAVE[ui.page]; ui.err = fn ? fn(main) : "";
        if (!ui.err) { save(); ui.note = "Zapisano ustawienia rutera."; }
      }
    }
    else if (act === "back") { ui.resvEdit = ui.routeEdit = null; ui.err = ""; }
    else if (act === "radd") { ui.resvEdit = -1; ui.err = ""; }
    else if (act === "redit") { ui.resvEdit = +a.dataset.i; ui.err = ""; }
    else if (act === "rdel") { R.resv.splice(+a.dataset.i, 1); save(); }
    else if (act === "ren" || act === "rdis") { R.resv.forEach(r => r.on = act === "ren"); save(); }
    else if (act === "rall") { R.resv = []; save(); }
    else if (act === "tadd") { ui.routeEdit = -1; ui.err = ""; }
    else if (act === "tedit") { ui.routeEdit = +a.dataset.i; ui.err = ""; }
    else if (act === "tdel") { R.routes.splice(+a.dataset.i, 1); save(); }
    else if (act === "factory") { S.router = defRouter(); save(); ui.note = "Przywrócono ustawienia fabryczne."; }
    else if (act === "reboot") { ui.note = "Ruter uruchomiony ponownie. Ustawienia zostały zachowane."; }
    else if (act === "pcsave") {
      const p = S.pc, m = macNorm(root.querySelector('[data-f="pmac"]').value), mode = (root.querySelector('input[name="pm"]:checked') || {}).value;
      if (!m) { ui.note = "Adres MAC musi mieć format XX-XX-XX-XX-XX-XX."; render(); return; }
      p.mac = m; p.mode = mode;
      if (mode === "static") { const g = f => root.querySelector(`[data-f="${f}"]`).value.trim(); if (ipn(g("pip")) === null || !maskOk(g("pmask"))) { ui.note = "Adres IP albo maska jest nieprawidłowa."; render(); return; } Object.assign(p, { ip: g("pip"), mask: g("pmask"), gw: g("pgw"), dns: g("pdns") }); S.router.clients = S.router.clients.filter(c => c.mac !== m); }
      else release();
      save(); ui.note = "Zapisano ustawienia karty.";
    }
    else if (act === "refresh") { /* tylko odświeża widok */ }
    render();
  }
  function onChange(e) {
    const t = e.target;
    if (t.matches('input[name="pm"]')) { const st = t.value === "static"; root.querySelectorAll('[data-f="pip"],[data-f="pmask"],[data-f="pgw"],[data-f="pdns"]').forEach(i => i.disabled = !st); }
    if (t.dataset && t.dataset.chg && ui.page === "wan") { ui.wanType = t.value; ui.err = ""; render(); }
  }
  function onKey(e) {
    if (e.target.id === "sp-cmd" && e.key === "Enter") { term(e.target.value); save(); render(); }
  }
  let mounted = false;
  function mount(el) {
    if (mounted) return; mounted = true; root = el;
    const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    root.addEventListener("click", onClick); root.addEventListener("change", onChange); root.addEventListener("keydown", onKey);
    render();
  }
  window.Sprzet = { mount, _state: () => S, _ui: ui, _leaseFor: leaseFor, _grade: grade };
})();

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

  /* ---------- przełącznik TL-SG2008 v3 (nowy panel JetStream) ---------- */
  const NP = 8, ALLP = [1, 2, 3, 4, 5, 6, 7, 8];
  const swDefault = () => ({ vlans: [{ id: 1, name: "System-VLAN", untag: ALLP.slice(), tag: [] }], pvid: ALLP.reduce((o, p) => (o[p] = 1, o), {}), ifaces: [{ vid: 1, mode: "static", ip: "192.168.0.1", mask: "255.255.255.0", name: "", up: true }], routes: [], routing: true });
  const parsePorts = s => { const t = String(s || "").replace(/\s/g, ""); if (!t) return []; const out = new Set(); for (const part of t.split(",")) { const m = /^(?:1\/0\/)?(\d+)(?:-(?:1\/0\/)?(\d+))?$/.exec(part); if (!m) return null; const a = +m[1], b = m[2] ? +m[2] : a; if (a < 1 || b > NP || a > b) return null; for (let i = a; i <= b; i++) out.add(i); } return [...out].sort((x, y) => x - y); };
  const fmtPorts = a => { const s = a.slice().sort((x, y) => x - y), o = []; for (let i = 0; i < s.length;) { let j = i; while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++; o.push(j > i ? `1/0/${s[i]}-${s[j]}` : `1/0/${s[i]}`); i = j + 1; } return o.join(","); };
  const parseIds = s => { const t = String(s || "").replace(/\s/g, ""); if (!t) return null; const out = []; for (const part of t.split(",")) { const m = /^(\d+)(?:-(\d+))?$/.exec(part); if (!m) return null; const a = +m[1], b = m[2] ? +m[2] : a; if (a < 2 || b > 4094 || a > b || b - a > 50) return null; for (let i = a; i <= b; i++) out.push(i); } return out; };
  const SWM = {
    system: ["SYSTEM", [["info", "System Info", [["summary", "System Summary"], ["descr", "Device Description"], ["time", "System Time"], ["dst", "Daylight Saving Time"]]], ["users", "User Management"], ["tools", "System Tools"], ["eee", "EEE"], ["sdm", "SDM Template"]]],
    l2: ["L2 FEATURES", [["switching", "Switching", [["port", "Port"], ["lag", "LAG"], ["mac", "MAC Address"]]], ["vlan", "VLAN", [["q", "802.1Q VLAN"], ["macv", "MAC VLAN"], ["protov", "Protocol VLAN"], ["gvrp", "GVRP"]]], ["multicast", "Multicast"], ["stp", "Spanning Tree"], ["lldp", "LLDP"]]],
    l3: ["L3 FEATURES", [["rt", "Routing Table", [["rt4", "IPv4 Routing Table"], ["rt6", "IPv6 Routing Table"]]], ["arp", "ARP"], ["iface", "Interface"], ["sroute", "Static Routing", [["sr4", "IPv4 Static Routing"], ["sr6", "IPv6 Static Routing"]]], ["dhcpsvc", "DHCP Service"]]],
    qos: ["QoS", [["cos", "Class of Service"], ["bw", "Bandwidth Control"], ["voice", "Voice VLAN"]]],
    sec: ["SECURITY", [["acl", "ACL"], ["portsec", "Port Security"], ["storm", "Storm Control"], ["dhcpsn", "DHCP Snooping"]]],
    maint: ["MAINTENANCE", [["mon", "System Monitor"], ["log", "Log"], ["diag", "Diagnostics"], ["backup", "Backup & Restore"], ["reboot", "Reboot"]]]
  };
  const swUi = { top: "l2", group: "vlan", page: "q", vtab: "cfg", modal: null, err: "", sel: new Set() };
  const swGo = t => { swUi.top = t; const it = SWM[t][1][0]; swUi.group = it[0]; swUi.page = it[2] ? it[2][0][0] : it[0]; swUi.modal = null; swUi.err = ""; swUi.sel = new Set(); swUi.vtab = "cfg"; };
  const swVlan = id => S.sw.vlans.find(v => v.id === id);
  const swPorts = (set, m) => { const other = set === "untag" ? "tag" : "untag"; return `<input class="sw-in" data-m="${set}Txt" value="${esc(fmtPorts(m[set]))}"> <span class="sw-hint">(Format: 1/0/1, input or choose below)</span><div class="sw-grid">${[[2, 4, 6, 8], [1, 3, 5, 7]].map(r => `<div>${r.map(p => `<button class="sw-port${m[set].includes(p) ? " on" : ""}${m[other].includes(p) ? " na" : ""}" data-act="swport" data-set="${set}" data-p="${p}"${m[other].includes(p) ? " disabled" : ""}>${p}</button>`).join("")}</div>`).join("")}</div><div class="sw-leg"><i class="on"></i>Selected <i></i>Unselected <i class="na"></i>Not Available</div>`; };
  const swRow = (l, h) => `<tr><td class="sw-l">${l}</td><td>${h}</td></tr>`;
  function swModal() {
    const m = swUi.modal; if (!m) return "";
    let title = "", body = "";
    if (m.kind === "vlan") {
      title = "VLAN Config";
      body = `<table class="sw-f">${swRow("VLAN ID", `<input class="sw-in" data-m="id" value="${esc(m.id)}"${m.edit ? " disabled" : ""}> <span class="sw-hint">(2-4094, format: 2,4-5,8)</span>`)}${swRow("VLAN Name", `<input class="sw-in" data-m="name" value="${esc(m.name)}" maxlength="16"> <span class="sw-hint">(1-16 characters)</span>`)}</table><h4>Untagged Ports</h4>${swPorts("untag", m)}<h4>Tagged Ports</h4>${swPorts("tag", m)}`;
    } else if (m.kind === "pvid") {
      title = "802.1Q PVID Config";
      body = `<table class="sw-f">${swRow("Port", `<input class="sw-in" data-m="ports" value="${esc(m.ports)}">`)}${swRow("PVID", `<input class="sw-in" data-m="pvid" value="${esc(m.pvid)}"> <span class="sw-hint">(1-4094)</span>`)}</table>`;
    } else if (m.kind === "if") {
      title = m.edit ? "Edit IPv4 Interface" : "Add Interface";
      body = `<table class="sw-f">${swRow("Interface ID", `<span>VLAN</span> <input class="sw-in sw-s" data-m="vid" value="${esc(m.vid)}"${m.edit ? " disabled" : ""}> <span class="sw-hint">(1-4094)</span>`)}${swRow("IP Address Mode", `<select class="sw-in" data-m="mode">${["none", "static", "dhcp", "bootp"].map(x => `<option value="${x}"${m.mode === x ? " selected" : ""}>${{ none: "None", static: "Static", dhcp: "DHCP", bootp: "BOOTP" }[x]}</option>`).join("")}</select>`)}${swRow("IP Address", `<input class="sw-in" data-m="ip" value="${esc(m.ip)}">`)}${swRow("Subnet Mask", `<input class="sw-in" data-m="mask" value="${esc(m.mask)}">`)}${swRow("Interface Name", `<input class="sw-in" data-m="name" value="${esc(m.name)}" maxlength="16"> <span class="sw-hint">(Optional)</span>`)}${swRow("Admin Status", `<select class="sw-in" data-m="up"><option value="1"${m.up ? " selected" : ""}>Enable</option><option value="0"${m.up ? "" : " selected"}>Disable</option></select>`)}</table>`;
    } else if (m.kind === "route") {
      title = "Add IPv4 Static Routing";
      body = `<table class="sw-f">${swRow("Destination IP", `<input class="sw-in" data-m="net" value="${esc(m.net)}">`)}${swRow("Subnet Mask", `<input class="sw-in" data-m="mask" value="${esc(m.mask)}">`)}${swRow("Next Hop", `<input class="sw-in" data-m="hop" value="${esc(m.hop)}">`)}${swRow("Distance", `<input class="sw-in sw-s" data-m="dist" value="${esc(m.dist)}"> <span class="sw-hint">(1-255)</span>`)}</table>`;
    }
    return `<div class="sw-ov"><div class="sw-modal"><div class="sw-mh">${title}</div><div class="sw-mb">${swUi.err ? `<div class="sw-err">${esc(swUi.err)}</div>` : ""}${body}</div><div class="sw-mf"><button class="sw-btn" data-act="swcancel">Cancel</button><button class="sw-btn pri" data-act="swok">${m.kind === "pvid" ? "Apply" : m.edit ? "Apply" : m.kind === "vlan" ? "Create" : "Create"}</button></div></div></div>`;
  }
  const swHead = (t, b) => `<h3 class="sw-h">${t}</h3><div class="sw-bar">${b || ""}</div>`;
  const swChk = (k, i) => `<input type="checkbox" data-act="swchk" data-k="${k}" data-i="${i}"${swUi.sel.has(k + i) ? " checked" : ""}>`;
  function swPage() {
    const W = S.sw, p = swUi.page, ifl = W.ifaces.slice().sort((a, b) => a.vid - b.vid);
    if (p === "summary") return `<h3 class="sw-h">System Info</h3><table class="sw-kv">${[["System Description", "JetStream 8-Port Gigabit Smart Switch"], ["Device Name", "TL-SG2008"], ["Device Location", ""], ["Contact Information", "www.tp-link.com"], ["Hardware Version", "TL-SG2008 3.0"], ["Firmware Version", "3.0.0 (emulator)"], ["MAC Address", "00-0A-EB-13-18-21"], ["System Time", "2006-01-01 08:24:29"]].map(r => `<tr><td>${r[0]}:</td><td>${esc(r[1])}</td></tr>`).join("")}</table>`;
    if (p === "q") {
      const tabs = `<div class="sw-tabs"><button data-act="swvtab" data-t="cfg" class="${swUi.vtab === "cfg" ? "on" : ""}">VLAN Config</button><button data-act="swvtab" data-t="port" class="${swUi.vtab === "port" ? "on" : ""}">Port Config</button></div>`;
      if (swUi.vtab === "cfg") {
        const rows = W.vlans.slice().sort((a, b) => a.id - b.id).map(v => `<tr><td>${swChk("v", v.id)}</td><td>${v.id}</td><td>${esc(v.name)}</td><td>${esc(fmtPorts(v.untag))}${v.tag.length ? ` <small>(Tagged: ${esc(fmtPorts(v.tag))})</small>` : ""}</td><td><a href="#" data-act="swedit" data-k="vlan" data-i="${v.id}" title="Edit">&#9998;</a> <a href="#" data-act="swdel1" data-k="v" data-i="${v.id}" title="Delete">&#128465;</a></td></tr>`).join("");
        return tabs + swHead("VLAN Config", `<button class="sw-link" data-act="swadd" data-k="vlan">+ Add</button><button class="sw-link" data-act="swdel" data-k="v">&minus; Delete</button>`) + `<table class="sw-t"><tr><th></th><th>VLAN ID</th><th>VLAN Name</th><th>Members</th><th>Operation</th></tr>${rows}<tr class="sw-tot"><td colspan="5">Total: ${W.vlans.length}</td></tr></table><p class="sw-notes">Notes:<br>Deleting VLANs may affect some other related features, such as ACL, IP-MAC binding, Static Address and so on.</p>`;
      }
      const rows = ALLP.map(n => `<tr><td>${swChk("p", n)}</td><td>1/0/${n}</td><td>${W.pvid[n]}</td><td>All</td><td>Enable</td><td>--</td></tr>`).join("");
      return tabs + swHead("Port Config", `<button class="sw-link" data-act="swpedit">&#9998; Edit</button>`) + `<table class="sw-t"><tr><th></th><th>Port</th><th>PVID</th><th>Acceptable Frame Type</th><th>Ingress Checking</th><th>LAG</th></tr>${rows}<tr class="sw-tot"><td colspan="6">Total: ${NP}</td></tr></table><p class="sw-notes">Zaznacz porty i kliknij Edit, żeby ustawić PVID.</p>`;
    }
    if (p === "iface") {
      const rows = ifl.map(i => `<tr><td>${swChk("i", i.vid)}</td><td>VLAN${i.vid}</td><td>${{ none: "None", static: "Static", dhcp: "DHCP", bootp: "BOOTP" }[i.mode]}</td><td>${i.mode === "static" ? esc(i.ip) : ""}</td><td>${i.mode === "static" ? esc(i.mask) : ""}</td><td>${esc(i.name)}</td><td>${i.up ? "Up" : "Down"}</td><td><a href="#" data-act="swedit" data-k="if" data-i="${i.vid}" title="Edit IPv4">&#9998;</a> <a href="#" data-act="swdel1" data-k="i" data-i="${i.vid}" title="Delete">&#128465;</a></td></tr>`).join("");
      return swHead("Routing Config") + `<table class="sw-kv"><tr><td>IPv4 Routing:</td><td><label><input type="checkbox" data-act="swrouting"${W.routing ? " checked" : ""}> Enable</label></td></tr><tr><td>IPv6 Routing:</td><td><label><input type="checkbox" disabled> Enable</label></td></tr></table>` + swHead("Interface Config", `<button class="sw-link" data-act="swadd" data-k="if">+ Add</button><button class="sw-link" data-act="swdel" data-k="i">&minus; Delete</button>`) + `<table class="sw-t"><tr><th></th><th>Interface ID</th><th>IP Address Mode</th><th>IP Address</th><th>Subnet Mask</th><th>Interface Name</th><th>Status</th><th>Operation</th></tr>${rows}<tr class="sw-tot"><td colspan="8">Total: ${ifl.length}</td></tr></table>`;
    }
    if (p === "sr4") {
      const rows = W.routes.map((r, k) => `<tr><td>${swChk("r", k)}</td><td>${esc(r.net)}</td><td>${esc(r.mask)}</td><td>${esc(r.hop)}</td><td>${r.dist}</td><td><a href="#" data-act="swdel1" data-k="r" data-i="${k}" title="Delete">&#128465;</a></td></tr>`).join("");
      return swHead("IPv4 Static Routing", `<button class="sw-link" data-act="swadd" data-k="route">+ Add</button><button class="sw-link" data-act="swdel" data-k="r">&minus; Delete</button>`) + `<table class="sw-t"><tr><th></th><th>Destination IP</th><th>Subnet Mask</th><th>Next Hop</th><th>Distance</th><th>Operation</th></tr>${rows}<tr class="sw-tot"><td colspan="6">Total: ${W.routes.length}</td></tr></table>`;
    }
    if (p === "rt4") {
      const rows = ifl.filter(i => i.mode === "static" && i.up && ipn(i.ip) !== null && maskOk(i.mask)).map(i => { const net = (ipn(i.ip) & ipn(i.mask)) >>> 0, bits = ipn(i.mask).toString(2).replace(/0/g, "").length; return `<tr><td>Connected</td><td>${nip(net)}/${bits}</td><td>${esc(i.ip)}</td><td>0</td><td>1</td><td>VLAN${i.vid}</td></tr>`; }).concat(W.routes.map(r => { const bits = (ipn(r.mask) >>> 0).toString(2).replace(/0/g, "").length; return `<tr><td>Static</td><td>${esc(r.net)}/${bits}</td><td>${esc(r.hop)}</td><td>${r.dist}</td><td>0</td><td>--</td></tr>`; })).join("");
      return swHead("IPv4 Routing Table", `<button class="sw-link" data-act="swnone">&#8635; Refresh</button>`) + `<table class="sw-t"><tr><th>Protocol</th><th>Destination Network</th><th>Next Hop</th><th>Distance</th><th>Metric</th><th>Interface Name</th></tr>${rows}</table>`;
    }
    const label = (SWM[swUi.top][1].flatMap(x => x[2] ? x[2] : [x]).find(x => x[0] === p) || [0, p])[1];
    return `<h3 class="sw-h">${esc(label)}</h3><p class="tp-gray" style="padding:20px 4px">Ta strona istnieje w prawdziwym przełączniku, ale w emulatorze nie ma jej ustawień. Do zadań z arkuszy nie jest potrzebna.</p>`;
  }
  function swHtml() {
    const side = SWM[swUi.top][1].map(it => {
      const open = swUi.group === it[0], kids = it[2];
      return `<a href="#" class="sw-s${open ? " open" : ""}" data-act="swside" data-id="${it[0]}">${it[1]}${kids ? `<b>${open ? "&#8964;" : "&rsaquo;"}</b>` : ""}</a>` + (open && kids ? kids.map(k => `<a href="#" class="sw-k${swUi.page === k[0] ? " cur" : ""}" data-act="swkid" data-id="${k[0]}">&bull; ${k[1]}</a>`).join("") : "");
    }).join("");
    return `<div class="sp-win"><div class="swp"><div class="sw-top"><div class="sw-logo"><svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><path fill="#68c9d8" fill-rule="evenodd" d="M3 2h14a8.5 8.5 0 010 17H10v9H3zM10 8.5v4h7a2 2 0 000-4z"/></svg> tp-link</div><nav>${Object.keys(SWM).map(t => `<a href="#" data-act="swtop" data-t="${t}" class="${swUi.top === t ? "on" : ""}">${SWM[t][0]}</a>`).join("")}</nav><div class="sw-act"><a href="#" data-act="swsave">&#128190; Save</a><a href="#" data-act="swout">&#10162; Log Out</a></div></div><div class="sw-body"><div class="sw-side">${side}</div><div class="sw-main">${swPage()}</div></div><div class="sw-foot">Copyright &copy; 2018 &nbsp; TP-Link Technologies Co., Ltd. All rights reserved.<span>TL-SG2008 3.0</span></div>${swModal()}</div></div>`;
  }
  function swApply() {
    const m = swUi.modal, W = S.sw, root_ = document.querySelector(".sw-modal");
    if (root_) root_.querySelectorAll("[data-m]").forEach(e => { m[e.dataset.m] = e.value.trim(); });
    if (m.kind === "vlan") {
      const ids = m.edit ? [m.edit] : parseIds(m.id), un = parsePorts(m.untagTxt != null ? m.untagTxt : fmtPorts(m.untag)), tg = parsePorts(m.tagTxt != null ? m.tagTxt : fmtPorts(m.tag));
      if (!ids) return "Please enter a valid VLAN ID (2-4094, format: 2,4-5,8).";
      if (String(m.name || "").length > 16) return "The VLAN name must be 1-16 characters.";
      if (un === null || tg === null) return "Invalid port format. Use 1/0/1-4.";
      if (un.some(p => tg.includes(p))) return "A port cannot be both untagged and tagged in one VLAN.";
      ids.forEach(id => { const v = swVlan(id), e = { id, name: ids.length > 1 || !m.name ? "VLAN" + id : m.name, untag: un.slice(), tag: tg.slice() }; if (v) Object.assign(v, e); else W.vlans.push(e); });
    } else if (m.kind === "pvid") {
      const ps = parsePorts(m.ports), pv = +m.pvid;
      if (!ps || !ps.length) return "Please select at least one port.";
      if (!(pv >= 1 && pv <= 4094)) return "The PVID must be 1-4094.";
      if (!swVlan(pv)) return "The VLAN does not exist. Create it first.";
      ps.forEach(p => W.pvid[p] = pv);
    } else if (m.kind === "if") {
      const vid = +m.vid, mode = m.mode;
      if (!(vid >= 1 && vid <= 4094)) return "The VLAN ID must be 1-4094.";
      if (!swVlan(vid)) return "The VLAN does not exist. Create it first.";
      if (!m.edit && W.ifaces.some(i => i.vid === vid)) return "The interface already exists.";
      if (mode === "static") {
        if (ipn(m.ip) === null) return "The IP address is invalid.";
        if (!maskOk(m.mask)) return "The subnet mask is invalid.";
        const n = ipn(m.ip), mk = ipn(m.mask), clash = W.ifaces.find(i => i.vid !== vid && i.mode === "static" && ipn(i.ip) !== null && same(n, ipn(i.ip), mk & ipn(i.mask)));
        if (clash) return "The IP address conflicts with the subnet of VLAN" + clash.vid + ".";
      }
      const e = { vid, mode, ip: mode === "static" ? m.ip : "", mask: mode === "static" ? m.mask : "", name: m.name, up: String(m.up) !== "0" };
      const k = W.ifaces.findIndex(i => i.vid === vid); if (k >= 0) W.ifaces[k] = e; else W.ifaces.push(e);
    } else if (m.kind === "route") {
      if (ipn(m.net) === null || !maskOk(m.mask) && ipn(m.mask) !== 0) return "The destination IP or subnet mask is invalid.";
      if (ipn(m.hop) === null) return "The next hop is invalid.";
      const d = +m.dist; if (!(d >= 1 && d <= 255)) return "The distance must be 1-255.";
      const h = ipn(m.hop); if (!W.ifaces.some(i => i.mode === "static" && i.up && ipn(i.ip) !== null && same(h, ipn(i.ip), ipn(i.mask)))) return "The next hop is unreachable: it must be in a subnet of an interface.";
      const e = { net: m.net, mask: m.mask, hop: m.hop, dist: d }, k = W.routes.findIndex(r => r.net === e.net && r.mask === e.mask && r.hop === e.hop);
      if (k >= 0) W.routes[k] = e; else W.routes.push(e);
    }
    return "";
  }
  function swClick(a) {
    const act = a.dataset.act, W = S.sw, i = a.dataset.i, k = a.dataset.k;
    if (act === "swtop") swGo(a.dataset.t);
    else if (act === "swside") { const it = SWM[swUi.top][1].find(x => x[0] === a.dataset.id); swUi.group = it[0]; swUi.page = it[2] ? it[2][0][0] : it[0]; swUi.sel = new Set(); swUi.vtab = "cfg"; }
    else if (act === "swkid") { swUi.page = a.dataset.id; swUi.sel = new Set(); swUi.vtab = "cfg"; }
    else if (act === "swvtab") { swUi.vtab = a.dataset.t; swUi.sel = new Set(); }
    else if (act === "swadd") { swUi.err = ""; swUi.modal = k === "vlan" ? { kind: "vlan", id: "", name: "", untag: [], tag: [] } : k === "if" ? { kind: "if", vid: "", mode: "static", ip: "", mask: "255.255.255.0", name: "", up: true } : { kind: "route", net: "", mask: "", hop: "", dist: "1" }; }
    else if (act === "swedit") { swUi.err = ""; if (k === "vlan") { const v = swVlan(+i); swUi.modal = { kind: "vlan", edit: v.id, id: String(v.id), name: v.name, untag: v.untag.slice(), tag: v.tag.slice() }; } else { const f = W.ifaces.find(x => x.vid === +i); swUi.modal = { kind: "if", edit: f.vid, vid: String(f.vid), mode: f.mode, ip: f.ip, mask: f.mask || "255.255.255.0", name: f.name, up: f.up }; } }
    else if (act === "swpedit") { const ps = [...swUi.sel].filter(x => x[0] === "p").map(x => +x.slice(1)); swUi.err = ""; swUi.modal = { kind: "pvid", ports: fmtPorts(ps), pvid: "" }; if (!ps.length) { swUi.modal.ports = ""; } }
    else if (act === "swchk") { const key = k + i; if (swUi.sel.has(key)) swUi.sel.delete(key); else swUi.sel.add(key); return; }
    else if (act === "swdel1" || act === "swdel") { const keys = act === "swdel1" ? [k + i] : [...swUi.sel].filter(x => x[0] === k); swUi.err = ""; swDelete(keys); swUi.sel = new Set(); save(); }
    else if (act === "swport") { const m = swUi.modal, set = a.dataset.set, p = +a.dataset.p; m[set] = m[set].includes(p) ? m[set].filter(x => x !== p) : m[set].concat(p).sort((x, y) => x - y); delete m[set + "Txt"]; }
    else if (act === "swcancel") { swUi.modal = null; swUi.err = ""; }
    else if (act === "swok") { swUi.err = swApply(); if (!swUi.err) { swUi.modal = null; save(); ui.note = "Ustawienia przełącznika zmienione. Kliknij Save w prawym górnym rogu, jak na prawdziwym urządzeniu."; } }
    else if (act === "swrouting") { W.routing = a.checked; save(); return; }
    else if (act === "swsave") { ui.note = "Zapisano konfigurację przełącznika (Save)."; }
    else if (act === "swout") { ui.note = "W emulatorze nie trzeba się wylogowywać."; }
  }
  function swDelete(keys) {
    const W = S.sw;
    keys.forEach(x => {
      const t = x[0], v = +x.slice(1);
      if (t === "v") { if (v === 1) { swUi.err = "VLAN 1 cannot be deleted."; ui.note = "VLAN 1 (System-VLAN) nie może zostać usunięty."; return; } W.vlans = W.vlans.filter(a => a.id !== v); W.ifaces = W.ifaces.filter(a => a.vid !== v); ALLP.forEach(p => { if (W.pvid[p] === v) W.pvid[p] = 1; }); }
      else if (t === "i") { if (v === 1 && W.ifaces.length === 1) { ui.note = "Nie można usunąć ostatniego interfejsu (zarządzania)."; return; } W.ifaces = W.ifaces.filter(a => a.vid !== v); }
      else if (t === "r") W.routes[v] = null;
    });
    W.routes = W.routes.filter(Boolean);
  }

  /* ---------- stan ---------- */
  const defRouter = () => ({
    lan: { ip: "192.168.0.1", mask: "255.255.255.0" },
    wan: { type: "dyn", ip: "", mask: "", gw: "", dns1: "", dns2: "", mtu: 1500 },
    dhcp: { on: true, start: "192.168.0.100", end: "192.168.0.199", lease: 120, gw: "", domain: "", dns1: "", dns2: "" },
    resv: [], routes: [],
    wlan: { on: true, ssid: "TP-LINK_9415E8", mode: "11bgn mixed", width: "Auto", chan: "Auto", bcast: true },
    wsec: { type: "none", pass: "" },
    clients: [], pwd: "admin"
  });
  const defState = () => ({ router: defRouter(), sw: swDefault(), pc: { mac: randMac(), mode: "dhcp", link: "router", ip: "", mask: "", gw: "", dns: "", dhcpOn: "", log: [] }, task: null });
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
    const x = (p.link || "router") === "router" ? leaseFor(p.mac) : null; // przy przełączniku w emulatorze nie ma DHCP, adres ustawiasz ręcznie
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
    const link = p.link || "router", W = S.sw;
    if (link !== "router") { // stacja wpięta w port przełącznika: odpowiada tylko interfejs VLAN-u, w którym stoi ten port
      const port = +link.slice(2), f = W.ifaces.find(i => i.mode === "static" && i.up && ipn(i.ip) === t), v = f && swVlan(f.vid);
      return f && v && W.pvid[port] === f.vid && v.untag.includes(port) && same(me, t, ipn(f.mask)) ? { ok: true, ttl: 64 } : { ok: false, msg: "Upłynął limit czasu żądania." };
    }
    const lan = ipn(R.lan.ip), gw = ipn(p.gw);
    const viaGw = gw !== null && same(gw, me, mk) && gw === lan;
    if (t === lan) return same(t, me, mk) || viaGw ? { ok: true, ttl: 64 } : { ok: false, msg: "Host docelowy jest nieosiągalny." };
    const wan = ipn(R.wan.ip);
    if (wan !== null && t === wan) return viaGw ? { ok: true, ttl: 64 } : { ok: false, msg: "Upłynął limit czasu żądania." };
    const sf = W.ifaces.find(i => i.mode === "static" && i.up && ipn(i.ip) === t); // przełącznik za ruterem: dostępny, gdy jego adres leży w VLAN 1
    if (sf && sf.vid === 1 && same(t, me, mk)) return { ok: true, ttl: 64 };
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
    const vid = pick([2, 3, 10, 13, 20, 200]), np = rnd(3, 4), pre = rnd(80, 99), ssid = pick(["TEB", "FIRMA", "SERWIS", "BIURO"]) + rnd(10, 99), pass = "Wi" + rnd(1000, 9999) + "!fi";
    const t = { lanIp: base + ".1", mask: "255.255.255.0", start: base + "." + start, end: base + "." + end, resv: base + "." + res, dns: "8.8.8.8",
      wanIp: pre + ".0.0.3", wanMask: "255.255.255.240", wanGw: pre + ".0.0.2", ssid, pass, swIp: base + ".2", vid, np };
    S.router = defRouter(); S.sw = swDefault(); S.pc.mac = randMac(); S.pc.link = "router"; S.pc.mode = "dhcp"; S.pc.ip = S.pc.mask = S.pc.gw = S.pc.dns = S.pc.dhcpOn = ""; S.task = t; save();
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
      ["Zabezpieczenie WPA2-PSK, hasło " + t.pass, R.wsec.type === "wpa" && R.wsec.pass === t.pass],
      ["Przełącznik: adres " + t.swIp + "/24 przypisany do interfejsu VLAN " + t.vid, S.sw.ifaces.some(i => i.vid === t.vid && i.mode === "static" && i.ip === t.swIp && i.mask === t.mask)],
      ["Przełącznik: brama domyślna " + t.lanIp + " (trasa 0.0.0.0/0)", S.sw.routes.some(r => r.net === "0.0.0.0" && r.mask === "0.0.0.0" && r.hop === t.lanIp)],
      ["Przełącznik: utworzony VLAN 802.1Q o ID " + t.vid, !!swVlan(t.vid)],
      ["Przełącznik: porty 1 do " + t.np + " bez tagowania w VLAN " + t.vid + ", PVID " + t.vid, !!swVlan(t.vid) && Array.from({ length: t.np }, (_, k) => k + 1).every(q => swVlan(t.vid).untag.includes(q) && S.sw.pvid[q] === t.vid)]
    ];
    return L;
  }

  /* ---------- panel rutera ---------- */
  const MENU = [
    ["status", "Status"], ["wizard", "Quick Setup"], ["wps", "WPS"],
    ["Network", [["wan", "WAN"], ["macclone", "MAC Clone"], ["lan", "LAN"]]],
    ["Wireless", [["wlan", "Wireless Settings"], ["wsec", "Wireless Security"], ["wmac", "Wireless MAC Filtering"], ["wadv", "Wireless Advanced"], ["wstat", "Wireless Statistics"]]],
    ["DHCP", [["dhcp", "DHCP Settings"], ["clients", "DHCP Client List"], ["resv", "Address Reservation"]]],
    ["Forwarding", [["vs", "Virtual Servers"], ["pt", "Port Triggering"], ["dmz", "DMZ"], ["upnp", "UPnP"]]],
    ["Security", [["fw", "Basic Security"], ["advsec", "Advanced Security"], ["local", "Local Management"], ["remote", "Remote Management"]]],
    ["parent", "Parental Control"],
    ["Access Control", [["acr", "Rule"], ["ach", "Host"], ["act", "Target"], ["acs", "Schedule"]]],
    ["Advanced Routing", [["routes", "Static Routing List"], ["rtable", "System Routing Table"]]], ["bw", "Bandwidth Control"], ["ipmac", "IP & MAC Binding"], ["ddns", "Dynamic DNS"],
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

  const sec = t => `<tr><td colspan="2" class="tp-sh">${esc(t)}</td></tr>`;
  const prevNext = `<div class="tp-btns"><button class="tp-btn" data-act="none">Previous</button> <button class="tp-btn" data-act="none">Next</button></div>`;
  const PAGES = {
    status() {
      const R = S.router, w = R.wlan, up = R.wan.type === "static" && R.wan.ip;
      return `<div class="tp-h1">Status</div><div class="tp-blue"></div><table class="tp-t tp-st">
        ${row("Firmware Version:", "3.14.2 Build 130626 Rel.41505n")}${row("Hardware Version:", "WR841N v9 00000000")}
        ${sec("LAN")}${row("MAC Address:", "00-0A-EB-94-15-E8")}${row("IP Address:", esc(R.lan.ip))}${row("Subnet Mask:", esc(R.lan.mask))}
        ${sec("Wireless")}${row("Wireless Radio:", w.on ? "Enable" : "Disable")}${row("Name (SSID):", esc(w.ssid))}${row("Mode:", esc(w.mode))}${row("Channel Width:", w.width === "Auto" ? "Automatic" : esc(w.width))}${row("Channel:", w.chan === "Auto" ? "Auto (Current channel 2)" : esc(w.chan))}${row("Max Tx Rate:", "300Mbps")}${row("MAC Address:", "00-0A-EB-94-15-E8")}${row("WDS Status:", "Disable")}
        ${sec("WAN")}${row("MAC Address:", "00-0A-EB-94-15-E9")}${row("IP Address:", up ? esc(R.wan.ip) : "0.0.0.0")}${row("Subnet Mask:", up ? esc(R.wan.mask) : "0.0.0.0")}${row("Default Gateway:", up ? esc(R.wan.gw) : "0.0.0.0")}${row("DNS Server:", esc(R.wan.dns1 || "0.0.0.0") + ", " + esc(R.wan.dns2 || "0.0.0.0"))}
      </table>`;
    },
    lan() { const R = S.router.lan; return page("LAN", row("MAC Address:", "00-0A-EB-94-15-E8") + row("IP Address:", inp("ip", R.ip)) + row("Subnet Mask:", maskSel(R.mask)) + row("IGMP Proxy:", `<select><option>Disable</option><option>Enable</option></select>`)); },
    wan() {
      const W = S.router.wan, ty = ui.wanType || W.type, st = ty === "static", T = [["dyn", "Dynamic IP"], ["static", "Static IP"], ["pppoe", "PPPoE/Russia PPPoE"], ["l2tp", "L2TP/Russia L2TP"], ["pptp", "PPTP/Russia PPTP"]];
      const head = row("WAN Connection Type:", `<select data-f="type" data-chg="1">${T.map(t => `<option value="${t[0]}"${ty === t[0] ? " selected" : ""}>${t[1]}</option>`).join("")}</select>`);
      if (st) return page("WAN", head + row("IP Address:", inp("ip", W.ip)) + row("Subnet Mask:", inp("mask", W.mask)) + row("Default Gateway:", inp("gw", W.gw)) + row("MTU Size (in bytes):", inp("mtu", W.mtu || 1500, 5, 4) + " (The default is 1500, do not change unless necessary.)") + row("Primary DNS:", inp("dns1", W.dns1)) + row("Secondary DNS:", inp("dns2", W.dns2) + " (Optional)"));
      if (ty === "dyn") return page("WAN", head + row("IP Address:", "0.0.0.0") + row("Subnet Mask:", "0.0.0.0") + row("Default Gateway:", "0.0.0.0 &nbsp;<button class=\"tp-btn\" disabled>Renew</button> <button class=\"tp-btn\" disabled>Release</button>") + row("MTU Size (in bytes):", inp("mtu", W.mtu || 1500, 5, 4) + " (The default is 1500, do not change unless necessary.)") + row("", `<label><input type="checkbox"> Use These DNS Servers</label>`) + row("Primary DNS:", inp("dns1", W.dns1)) + row("Secondary DNS:", inp("dns2", W.dns2) + " (Optional)") + row("", `<label><input type="checkbox"> Get IP with Unicast DHCP (It is usually not required.)</label>`));
      return page("WAN", head + `<tr><td></td><td class="tp-gray">Ten typ połączenia nie ma w emulatorze ustawień.</td></tr>`);
    },
    dhcp() { const D = S.router.dhcp; return page("DHCP Settings", row("DHCP Server:", radio("dh", D.on ? 1 : 0, [[0, "Disable"], [1, "Enable"]])) + row("Start IP Address:", inp("start", D.start)) + row("End IP Address:", inp("end", D.end)) + row("Address Lease Time:", inp("lease", D.lease, 4, 4) + " minutes (1~2880 minutes, the default value is 120)") + row("Default Gateway:", inp("gw", D.gw) + " (Optional)") + row("Default Domain:", inp("domain", D.domain, 15, 30) + " (Optional)") + row("Primary DNS:", inp("dns1", D.dns1) + " (Optional)") + row("Secondary DNS:", inp("dns2", D.dns2) + " (Optional)")); },
    clients() {
      const c = S.router.clients;
      return `<div class="tp-h1">DHCP Client List</div><div class="tp-blue"></div><table class="tp-t tp-list"><tr><th>ID</th><th>Client Name</th><th>MAC Address</th><th>Assigned IP</th><th>Lease Time</th></tr>${c.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.name)}</td><td>${macFmt(x.mac)}</td><td>${x.ip}</td><td>${Math.floor(x.lease / 3600)}:${String(Math.floor(x.lease / 60) % 60).padStart(2, "0")}:00</td></tr>`).join("")}</table><div class="tp-blue"></div><button class="tp-btn" data-act="refresh">Refresh</button>`;
    },
    resv() {
      const R = S.router;
      if (ui.resvEdit !== null) {
        const e = ui.resvEdit === -1 ? { mac: "", ip: "", on: true } : R.resv[ui.resvEdit];
        return `<div class="tp-h1">Add or Modify an Address Reservation Entry</div><div class="tp-blue"></div>${ui.err ? `<div class="tp-err">${esc(ui.err)}</div>` : ""}<table class="tp-t">${row("MAC Address:", inp("mac", e.mac, 17, 17)) + row("Reserved IP Address:", inp("ip", e.ip)) + row("Status:", `<select data-f="on"><option value="1"${e.on ? " selected" : ""}>Enabled</option><option value="0"${e.on ? "" : " selected"}>Disabled</option></select>`)}</table><div class="tp-blue"></div><button class="tp-btn" data-act="save">Save</button> <button class="tp-btn" data-act="back">Back</button>`;
      }
      return `<div class="tp-h1">Address Reservation</div><div class="tp-blue"></div><table class="tp-t tp-list"><tr><th>ID</th><th>MAC Address</th><th>Reserved IP Address</th><th>Status</th><th>Modify</th></tr>${R.resv.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.mac)}</td><td>${esc(x.ip)}</td><td>${x.on ? "Enabled" : "Disabled"}</td><td><a href="#" data-act="redit" data-i="${i}">Modify</a> <a href="#" data-act="rdel" data-i="${i}">Delete</a></td></tr>`).join("")}</table>
        <div class="tp-btns"><button class="tp-btn" data-act="radd">Add New...</button> <button class="tp-btn" data-act="ren">Enable All</button> <button class="tp-btn" data-act="rdis">Disable All</button> <button class="tp-btn" data-act="rall">Delete All</button></div><div class="tp-blue"></div>${prevNext}`;
    },
    wlan() {
      const W = S.router.wlan, sel = (f, v, o) => `<select data-f="${f}">${o.map(x => `<option${String(x) === String(v) ? " selected" : ""}>${x}</option>`).join("")}</select>`;
      return page("Wireless Settings", row("Wireless Network Name:", inp("ssid", W.ssid, 20, 32) + " (Also called the SSID)") + row("Mode:", sel("mode", W.mode, ["11bg mixed", "11bgn mixed"])) + row("Channel Width:", sel("width", W.width, ["Auto", "20MHz", "40MHz"])) + row("Channel:", sel("chan", W.chan, ["Auto", 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13])) + row("Max Tx Rate:", sel("rate", "300Mbps", ["300Mbps", "150Mbps", "54Mbps"])) + row("", `<label><input type="checkbox" data-f="on"${W.on ? " checked" : ""}> Enable Wireless Router Radio</label><br><label><input type="checkbox" data-f="bcast"${W.bcast ? " checked" : ""}> Enable SSID Broadcast</label><br><label><input type="checkbox" data-f="wds"> Enable WDS Bridging</label>`));
    },
    wsec() {
      const W = S.router.wsec, o = (a, v) => `<select>${a.map(x => `<option${x === v ? " selected" : ""}>${x}</option>`).join("")}</select>`;
      return page("Wireless Security",
        `<tr><td colspan="2"><label><input type="radio" name="ws" value="none"${W.type === "none" ? " checked" : ""}> <b>Disable Security</b></label></td></tr>` +
        `<tr><td colspan="2"><label><input type="radio" name="ws" value="wpa"${W.type === "wpa" ? " checked" : ""}> <b>WPA/WPA2 - Personal(Recommended)</b></label></td></tr>` +
        row("Version:", o(["Automatic(Recommended)", "WPA-PSK", "WPA2-PSK"], "Automatic(Recommended)")) + row("Encryption:", o(["Automatic", "TKIP", "AES"], "AES")) +
        row("Wireless Password:", inp("pass", W.pass, 30, 63) + "<br>(You can enter ASCII characters between 8 and 63 or Hexadecimal characters between 8 and 64.)") +
        row("Group Key Update Period:", inp("gk", "0", 6, 6) + " Seconds (Keep it default if you are not sure, minimum is 30, 0 means no update)") +
        `<tr><td colspan="2"><label><input type="radio" name="ws" value="ent"${W.type === "ent" ? " checked" : ""}> <b>WPA/WPA2 - Enterprise</b></label></td></tr>` +
        `<tr><td colspan="2"><label><input type="radio" name="ws" value="wep"${W.type === "wep" ? " checked" : ""}> <b>WEP</b></label></td></tr>`);
    },
    routes() {
      const R = S.router;
      if (ui.routeEdit !== null) { const e = ui.routeEdit === -1 ? { net: "", mask: "", gw: "", on: true } : R.routes[ui.routeEdit]; return `<div class="tp-h1">Add or Modify a Static Route Entry</div><div class="tp-blue"></div>${ui.err ? `<div class="tp-err">${esc(ui.err)}</div>` : ""}<table class="tp-t">${row("Destination Network:", inp("net", e.net)) + row("Subnet Mask:", inp("mask", e.mask)) + row("Default Gateway:", inp("gw", e.gw)) + row("Status:", `<select data-f="on"><option value="1"${e.on ? " selected" : ""}>Enabled</option><option value="0"${e.on ? "" : " selected"}>Disabled</option></select>`)}</table><div class="tp-blue"></div><button class="tp-btn" data-act="save">Save</button> <button class="tp-btn" data-act="back">Back</button>`; }
      return `<div class="tp-h1">Static Routing</div><div class="tp-blue"></div><table class="tp-t tp-list"><tr><th>ID</th><th>Destination Network</th><th>Subnet Mask</th><th>Default Gateway</th><th>Status</th><th>Modify</th></tr>${R.routes.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.net)}</td><td>${esc(x.mask)}</td><td>${esc(x.gw)}</td><td>${x.on ? "Enabled" : "Disabled"}</td><td><a href="#" data-act="tedit" data-i="${i}">Modify</a> <a href="#" data-act="tdel" data-i="${i}">Delete</a></td></tr>`).join("")}</table><div class="tp-btns"><button class="tp-btn" data-act="tadd">Add New...</button> <button class="tp-btn" data-act="tena">Enable All</button> <button class="tp-btn" data-act="tdisa">Disable All</button> <button class="tp-btn" data-act="tdela">Delete All</button></div><div class="tp-blue"></div>${prevNext}`;
    },
    fw() { return page("Basic Security", row("Firewall:", `<label><input type="checkbox" checked> Enable SPI Firewall</label>`) + row("VPN:", `<label><input type="checkbox" checked> PPTP Passthrough</label><br><label><input type="checkbox" checked> L2TP Passthrough</label><br><label><input type="checkbox" checked> IPSec Passthrough</label>`) + row("ALG:", `<label><input type="checkbox" checked> FTP ALG</label><br><label><input type="checkbox" checked> TFTP ALG</label>`)); },
    factory() { return page("Factory Defaults", `<tr><td colspan="2">Click the following button to reset all configuration settings to their default values.</td></tr>`, false) + `<button class="tp-btn" data-act="factory">Restore</button>`; },
    reboot() { return page("Reboot", `<tr><td colspan="2">Click this button to reboot this device.</td></tr>`, false) + `<button class="tp-btn" data-act="reboot">Reboot</button>`; },
    pwd() { return page("Password", `<tr><td colspan="2" class="tp-gray">The username and password must not exceed 14 characters in length and must not include any spaces!</td></tr>` + row("Old User Name:", inp("ou", "", 15, 14)) + row("Old Password:", inp("op", "", 15, 14)) + row("New User Name:", inp("nu", "", 15, 14)) + row("New Password:", inp("np", "", 15, 14)) + row("Confirm New Password:", inp("cp", "", 15, 14))); }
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
      const mtu = el.querySelector('[data-f="mtu"]') ? +V(el, "mtu") : W.mtu;
      if (el.querySelector('[data-f="mtu"]') && !(mtu >= 576 && mtu <= 1500)) return "The MTU size is invalid (576~1500).";
      if (t !== "static") { W.type = t; W.mtu = mtu || 1500; ui.wanType = null; return ""; }
      const ip = V(el, "ip"), mk = V(el, "mask"), gw = V(el, "gw");
      if (ipn(ip) === null) return "The IP address is invalid. Please input again.";
      if (!maskOk(mk)) return "The subnet mask is invalid. Please input again.";
      if (ipn(gw) === null) return "The gateway is invalid. Please input again.";
      if (!same(ipn(gw), ipn(ip), ipn(mk))) return "The gateway should be in the same subnet as the IP address.";
      for (const k of ["dns1", "dns2"]) if (V(el, k) && ipn(V(el, k)) === null) return "The DNS server address is invalid.";
      Object.assign(W, { type: t, ip, mask: mk, gw, mtu, dns1: V(el, "dns1"), dns2: V(el, "dns2") }); ui.wanType = null; return "";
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
    wlan(el) { const W = S.router.wlan, n = V(el, "ssid"); if (!n) return "The SSID must not be empty."; Object.assign(W, { ssid: n, mode: selVal(el, "mode"), width: selVal(el, "width"), chan: selVal(el, "chan"), on: V(el, "on"), bcast: V(el, "bcast") }); return ""; },
    wsec(el) { const t = R_(el, "ws") || "none", p = V(el, "pass"); if (t === "wpa" && (p.length < 8 || p.length > 63)) return "The Wireless Password must be 8 to 63 characters."; S.router.wsec = { type: t, pass: t === "wpa" ? p : S.router.wsec.pass }; return ""; },
    routes(el) {
      const R = S.router, n = V(el, "net"), mk = V(el, "mask"), gw = V(el, "gw");
      if (ipn(n) === null || !maskOk(mk) || ipn(gw) === null) return "Check the destination network, subnet mask and gateway.";
      const e = { net: n, mask: mk, gw, on: V(el, "on") === "1" };
      if (ui.routeEdit === -1) R.routes.push(e); else R.routes[ui.routeEdit] = e;
      ui.routeEdit = null; return "";
    },
    pwd(el) {
      if (V(el, "ou") !== "admin" || V(el, "op") !== S.router.pwd) return "The old user name or password is incorrect.";
      const nu = V(el, "nu"), np = V(el, "np");
      if (!nu || !np || /\s/.test(nu + np) || nu.length > 14 || np.length > 14) return "The user name and password must not be empty, exceed 14 characters or include spaces.";
      if (np !== V(el, "cp")) return "The new password and the confirmation do not match.";
      S.router.pwd = np; return "";
    }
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
.tp-top{background:linear-gradient(#2b6a22,#5aa63c 55%,#3e8a2f);color:#fff;height:90px;display:flex;align-items:center;justify-content:space-between;padding:0 26px}
.tp-logo{font:900 34px Arial Black,Arial,sans-serif;letter-spacing:1px;color:#fff;text-shadow:1px 1px 0 #1d4c16,-1px -1px 0 #1d4c16,1px -1px 0 #1d4c16,-1px 1px 0 #1d4c16}
.tp-model{text-align:right;font-weight:bold}.tp-model b{font-size:16px;display:block}
.tp-body{display:flex;min-height:560px}
.tp-menu{width:182px;background:rgb(150,150,150);padding-top:20px;flex:none}
.tp a.tp-g,.tp a.tp-s{font-weight:bold;text-decoration:none}.tp-g{margin:2px 0 0;padding-left:13px;height:22px;line-height:22px;background:#424242;color:#fff;font-weight:bold;cursor:pointer;display:block;text-decoration:none}
.tp-g.open{background:rgb(102,186,51)}
.tp-s{display:block;height:22px;line-height:22px;padding-left:23px;background:#606060;color:#fff;text-decoration:none;font-weight:bold;margin:0}
.tp-s.cur,.tp-g.cur{color:rgb(171,221,47)}.tp-s:hover,.tp-g:hover{color:rgb(171,221,47)}
.tp-main{flex:1;background:#fff;padding:42px 30px 30px;min-width:0}
.tp-help{width:260px;flex:none;padding:42px 14px;color:#222;border-left:1px solid #b9c9b2;background:#edf5e9;line-height:1.5}
.tp-help b{display:block;margin-bottom:10px;color:#000;font-size:15px}
.tp-h1{background:rgb(102,186,51);color:#fff;font:bold 16px Arial;padding:3px 15px;margin-top:0}
.tp-blue{height:6px;background:linear-gradient(#cfe9c4,#eaf5e5)}
.tp-t{border-collapse:collapse;margin:8px 0;width:100%}.tp-t td{padding:5px 6px;vertical-align:top}
.tp-item{text-align:right;font-weight:bold;width:210px;white-space:nowrap;padding-right:14px!important;font-size:13px}
.tp-sub{background:#ddd;font-weight:bold;font-size:13px;padding:3px 10px!important}
.tp-sh{font:bold 16px Arial;padding:16px 0 6px!important;border-top:1px solid #8bb87a}.tp-st .tp-item{width:220px}
.tp-list th{background:#ddd;text-align:left;padding:4px 8px}.tp-list td{border-bottom:1px solid #ddd}
.tp input.tp-text{height:22px;min-height:0;padding:0 3px;border:1px solid #767676;border-radius:0;box-shadow:none;background:#fff;color:#000;font:12px Arial}
.tp input.tp-text:focus{outline:1px solid #3a7d1e}
.tp select{height:22px;min-height:0;background:#fff;color:#000;border:1px solid #767676;border-radius:0;font:12px Arial;padding:0 2px}.tp input[type=radio],.tp input[type=checkbox]{accent-color:#3a7d1e;width:auto;height:auto}
.tp button.tp-btn{height:24px;min-height:0;min-width:80px;padding:0 12px;font:bold 13px Arial;margin:6px 4px 0 0;border:1px solid #767676;border-radius:0;background:#efefef;color:#000;cursor:pointer;transform:none}.tp button.tp-btn:hover:not(:disabled){background:#e0e0e0}
.tp-btns{margin:10px 0}.tp-err{color:#c00;font-weight:bold;padding:6px 10px}.tp-gray{color:#666}
.tp-main a{color:#2a166b;font-weight:normal;text-decoration:underline}.tp a.tp-g,.tp a.tp-s{color:#fff}.tp a.tp-g.cur,.tp a.tp-s.cur,.tp a.tp-g:hover,.tp a.tp-s:hover{color:rgb(171,221,47)}
.swp{position:relative;border:1px solid #cfd3d6;background:#fff;color:#333;font:13px Arial,Helvetica,sans-serif;min-width:900px;overflow:hidden;border-radius:2px}
.swp *{box-sizing:border-box}
.swp a{text-decoration:none;font-weight:normal}
.swp button{min-height:0;border-radius:2px;border-width:1px;transform:none;font:13px Arial}
.sw-top{display:flex;align-items:center;background:#3d4852;height:56px;padding-left:14px}
.sw-logo{color:#fff;font:22px Arial;width:170px;display:flex;align-items:center;gap:8px}
.sw-top nav{display:flex;flex:1;height:100%}
.sw-top nav a{display:flex;align-items:center;padding:0 22px;color:#c9d0d6;font-size:13px;border-bottom:3px solid transparent}
.sw-top nav a.on{color:#68c9d8;background:#323d46;border-bottom-color:#68c9d8;font-weight:bold}
.sw-act{display:flex;gap:18px;padding-right:18px}.sw-act a{color:#68c9d8}
.sw-body{display:flex;min-height:580px}
.sw-side{width:176px;flex:none;background:#e9eaeb;padding:8px 6px}
.sw-s{display:flex;justify-content:space-between;padding:8px 12px;color:#666;margin-bottom:2px}.sw-s b{font-weight:normal}
.sw-s.open{background:#22505d;color:#fff;font-weight:bold}
.sw-k{display:block;padding:7px 12px;color:#4b5a63;background:#c8eaef;font-size:12.5px}.sw-k.cur{background:#6bc9d8;color:#fff}
.sw-main{flex:1;padding:18px 28px;min-width:0}
.sw-h{margin:6px 0 12px;font:15px Arial;color:#333;border-bottom:1px solid #d5d7d9;padding-bottom:8px;font-weight:normal}
.sw-bar{display:flex;gap:6px;margin:0 0 10px}
.sw-link{background:none!important;border:0!important;color:#3aa7b8;cursor:pointer;padding:4px 8px}
.sw-tabs{display:flex;gap:8px;margin-bottom:14px}
.sw-tabs button{background:#fff;border:1px solid #bbb;border-radius:16px;padding:5px 16px;color:#666;cursor:pointer;min-height:0}
.sw-tabs button.on{border-color:#68c9d8;color:#2a7b8a}
.sw-t{width:100%;border-collapse:collapse}.sw-t th{background:#e8e9ea;font-weight:normal;color:#555;padding:9px 6px}.sw-t td{text-align:center;padding:9px 6px;border-bottom:1px solid #e1e2e3}
.sw-t a{color:#3aa7b8;font-size:15px;margin:0 3px}
.sw-tot td{background:#eceded;text-align:left;font-size:12px;padding:5px 8px}
.sw-kv td{padding:7px 12px;color:#444}.sw-kv td:first-child{text-align:right;color:#666;min-width:200px}
.sw-notes{color:#999;font-size:12px;margin-top:18px}
.sw-foot{background:#e9eaeb;color:#555;font-size:12px;padding:12px 14px;display:flex;justify-content:space-between}
.sw-ov{position:absolute;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:5}
.sw-modal{background:#fff;width:600px;max-height:94%;overflow:auto;border-radius:6px}
.sw-mh{background:#6bc9d8;color:#fff;font-size:17px;padding:14px 22px}.sw-mb{padding:18px 26px}.sw-mb h4{margin:14px 0 6px;font:14px Arial;color:#555;border-bottom:1px solid #ddd;padding-bottom:5px}
.sw-mf{display:flex;justify-content:flex-end;gap:12px;padding:10px 26px 20px}
.sw-btn{padding:7px 26px;border:1px solid #6bc9d8;background:#fff;color:#3aa7b8;border-radius:4px!important;cursor:pointer}.sw-btn.pri{background:#6bc9d8;color:#fff}
.sw-f td{padding:5px 6px}.sw-l{text-align:right;color:#555;width:130px;padding-right:12px!important}
.sw-in{height:28px;min-height:0;border:1px solid #bbb;border-radius:3px;padding:0 8px;background:#fff;color:#333;font:13px Arial;width:200px}.sw-in.sw-s{width:80px}.sw-in:disabled{background:#f0f0f0}
.sw-hint{color:#999;font-size:12px}.sw-err{color:#c00;margin-bottom:10px;font-weight:bold}
.sw-grid{margin-top:8px;display:inline-block}.sw-grid>div{display:flex}
.sw-port{width:32px;height:26px;margin:3px;padding:0!important;border:1px solid #999;background:#fff;color:#333;cursor:pointer}.sw-port.on{background:#6bc9d8;color:#fff;border-color:#4aa9b8}.sw-port.na{background:#999;color:#fff;cursor:default}
.sw-leg{font-size:12px;color:#666;margin:6px 0}.sw-leg i{display:inline-block;width:14px;height:12px;border:1px solid #999;background:#fff;vertical-align:middle;margin:0 4px 0 12px}.sw-leg i.on{background:#6bc9d8}.sw-leg i.na{background:#999}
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
    if (!t || !t.swIp) return `<div class="card sp-task"><h3>Zadanie w stylu arkusza</h3><p>Losowe zadanie z ruterem i przełącznikiem: adres LAN, DHCP z rezerwacją, WAN, Wi-Fi, VLAN i adres przełącznika. Ustawiasz panel jak na egzaminie, a „Sprawdź” ocenia T/N według kryteriów.</p><div class="sp-row"><button class="sp-b main" data-act="newtask">Nowe zadanie</button></div></div>`;
    return `<div class="card sp-task"><h3>Zadanie: ruter i stacja</h3><p>Skonfiguruj ruter i przełącznik. Adres fizyczny stacji roboczej odczytasz w zakładce Stacja poleceniem <code>ipconfig /all</code>.</p><ol>
      <li>Adres LAN rutera: <code>${t.lanIp}</code>, maska <code>${t.mask}</code>.</li>
      <li>Serwer DHCP włączony, zakres od <code>${t.start}</code> do <code>${t.end}</code>, brama <code>${t.lanIp}</code>, DNS <code>${t.dns}</code>.</li>
      <li>Zarezerwuj adres <code>${t.resv}</code> dla stacji roboczej (po MAC). Na stacji odnów adres (<code>ipconfig /renew</code>).</li>
      <li>WAN: statyczny <code>${t.wanIp}</code>, maska <code>${t.wanMask}</code>, brama <code>${t.wanGw}</code>.</li>
      <li>Wi-Fi: SSID <code>${t.ssid}</code>, zabezpieczenie WPA2-PSK, hasło <code>${t.pass}</code>.</li>
      <li>Przełącznik: adres IP <code>${t.swIp}/24</code> (dla przełącznika L3 adres przypisany do VLAN o <code>ID=${t.vid}</code>), brama domyślna: adres rutera <code>${t.lanIp}</code>, utworzona sieć VLAN 802.1Q o <code>ID=${t.vid}</code>, porty <code>1 do ${t.np}</code> bez tagowania w tym VLAN-ie.</li></ol>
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
    return `<div class="sp-win"><div class="tp"><div class="tp-top"><div class="tp-logo">TP-LINK</div><div class="tp-model"><b>300M Wireless N Router</b>Model No. TL-WR841N / TL-WR841ND</div></div>
      <div class="tp-body"><div class="tp-menu">${menu}</div><div class="tp-main" id="tp-main">${body}</div><div class="tp-help"><b>${esc(TITLES[ui.page] || "Page")} Help</b>${esc(HELP[ui.page] || "Pomoc dla tej strony nie jest dostępna w emulatorze.")}</div></div></div></div>`;
  }
  function pcHtml() {
    const p = S.pc, st = p.mode === "static";
    return `<div class="sp-pc"><div><div class="sp-term" id="sp-term">${p.log.map(l => l.t === "cmd" ? `<div class="c">C:\\&gt; ${esc(l.s)}</div>` : `<div>${esc(l.s)}</div>`).join("")}<div class="c">C:\\&gt; <input id="sp-cmd" autocomplete="off" spellcheck="false" aria-label="Wiersz poleceń"></div></div>
      <p class="sp-note">Polecenia: ipconfig, ipconfig /all, ipconfig /renew, ipconfig /release, ping 192.168.0.1, help.</p></div>
      <div class="card sp-pcf"><h3>Karta sieciowa stacji</h3>
        <label>Adres fizyczny (MAC)</label><input type="text" data-f="pmac" value="${esc(macFmt(macNorm(p.mac)))}">
        <label>Stacja jest wpięta w</label><select data-f="plink"><option value="router"${(p.link || "router") === "router" ? " selected" : ""}>Ruter (port LAN)</option>${ALLP.map(n => `<option value="sw${n}"${p.link === "sw" + n ? " selected" : ""}>Przełącznik, port ${n}</option>`).join("")}</select>
        <label><input type="radio" name="pm" value="dhcp"${st ? "" : " checked"}> Uzyskaj adres IP automatycznie</label>
        <label><input type="radio" name="pm" value="static"${st ? " checked" : ""}> Użyj następującego adresu IP</label>
        <label>Adres IP</label><input type="text" data-f="pip" value="${st ? esc(p.ip) : ""}"${st ? "" : " disabled"}>
        <label>Maska podsieci</label><input type="text" data-f="pmask" value="${st ? esc(p.mask) : ""}"${st ? "" : " disabled"}>
        <label>Brama domyślna</label><input type="text" data-f="pgw" value="${st ? esc(p.gw) : ""}"${st ? "" : " disabled"}>
        <label>Serwer DNS</label><input type="text" data-f="pdns" value="${st ? esc(p.dns) : ""}"${st ? "" : " disabled"}>
        <div class="sp-row"><button class="sp-b main" data-act="pcsave">Zapisz</button></div></div></div>`;
  }
  function render() {
    root.innerHTML = `${taskHtml()}<div class="sp-tabs" role="group" aria-label="Urządzenie"><button data-act="dev" data-d="router" aria-pressed="${ui.dev === "router"}">Ruter TL-WR841N</button><button data-act="dev" data-d="sw" aria-pressed="${ui.dev === "sw"}">Przełącznik TL-SG2008 v3</button><button data-act="dev" data-d="pc" aria-pressed="${ui.dev === "pc"}">Stacja robocza</button></div>${ui.dev === "router" ? routerHtml() : ui.dev === "sw" ? swHtml() : pcHtml()}<div class="sp-note" id="sp-note">${esc(ui.note)}</div>`;
    const t = document.getElementById("sp-term"); if (t) { t.scrollTop = t.scrollHeight; const c = document.getElementById("sp-cmd"); if (c) c.focus({ preventScroll: true }); }
  }
  function onClick(e) {
    const a = e.target.closest("[data-act]"); if (!a) return;
    const act = a.dataset.act, R = S.router, main = document.getElementById("tp-main"); ui.note = "";
    if (a.tagName === "A") e.preventDefault();
    if (act.indexOf("sw") === 0) { swClick(a); render(); return; }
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
    else if (act === "tena" || act === "tdisa") { R.routes.forEach(r => r.on = act === "tena"); save(); }
    else if (act === "tdela") { R.routes = []; save(); }
    else if (act === "factory") { S.router = defRouter(); save(); ui.note = "Przywrócono ustawienia fabryczne."; }
    else if (act === "reboot") { ui.note = "Ruter uruchomiony ponownie. Ustawienia zostały zachowane."; }
    else if (act === "pcsave") {
      const p = S.pc, m = macNorm(root.querySelector('[data-f="pmac"]').value), mode = (root.querySelector('input[name="pm"]:checked') || {}).value;
      if (!m) { ui.note = "Adres MAC musi mieć format XX-XX-XX-XX-XX-XX."; render(); return; }
      p.mac = m; p.mode = mode; p.link = root.querySelector('[data-f="plink"]').value;
      if (mode === "static") { const g = f => root.querySelector(`[data-f="${f}"]`).value.trim(); if (ipn(g("pip")) === null || !maskOk(g("pmask"))) { ui.note = "Adres IP albo maska jest nieprawidłowa."; render(); return; } Object.assign(p, { ip: g("pip"), mask: g("pmask"), gw: g("pgw"), dns: g("pdns") }); S.router.clients = S.router.clients.filter(c => c.mac !== m); }
      else release();
      save(); ui.note = "Zapisano ustawienia karty.";
    }
    else if (act === "refresh") { /* tylko odświeża widok */ }
    render();
  }
  function onChange(e) {
    const t = e.target;
    if (t.dataset && t.dataset.m && swUi.modal) {
      const m = swUi.modal; m[t.dataset.m] = t.value.trim();
      if (t.dataset.m === "untagTxt" || t.dataset.m === "tagTxt") { const set = t.dataset.m.slice(0, -3), ps = parsePorts(t.value); if (ps) { m[set] = ps.filter(q => !m[set === "untag" ? "tag" : "untag"].includes(q)); delete m[t.dataset.m]; render(); } }
      return;
    }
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

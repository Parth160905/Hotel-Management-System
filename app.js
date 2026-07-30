/* =========================================================
   Dream Hotel Inn — Property Desk
   Vanilla JS property management demo (single hotel, in-browser)
   Data is saved to localStorage under the key below.
   ========================================================= */

const STORAGE_KEY = "dream-hotel-inn-v1";

const ROOM_TYPES = {
  Standard: { rate: 120, cap: 2 },
  Deluxe: { rate: 185, cap: 3 },
  Suite: { rate: 310, cap: 4 },
  Family: { rate: 245, cap: 5 },
};

const ROOM_STATUS = {
  available: { label: "Vacant", chip: "chip-available", dot: "dot-available" },
  occupied: { label: "Occupied", chip: "chip-occupied", dot: "dot-occupied" },
  cleaning: { label: "Cleaning", chip: "chip-cleaning", dot: "dot-cleaning" },
  maintenance: { label: "Maintenance", chip: "chip-maintenance", dot: "dot-maintenance" },
};

const RES_STATUS = {
  confirmed: { label: "Confirmed", chip: "chip-confirmed" },
  "checked-in": { label: "In house", chip: "chip-checked-in" },
  "checked-out": { label: "Departed", chip: "chip-checked-out" },
  cancelled: { label: "Cancelled", chip: "chip-cancelled" },
};
const RES_ACTIVE = ["confirmed", "checked-in"];

/* ----------------------------- date helpers ----------------------------- */

function iso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function parseDate(s) { return new Date(s + "T00:00:00"); }
function addDays(s, n) { const d = parseDate(s); d.setDate(d.getDate() + n); return iso(d); }
function nightsBetween(a, b) { return Math.max(0, Math.round((parseDate(b) - parseDate(a)) / 86400000)); }
function fmtDate(s) { return parseDate(s).toLocaleDateString(undefined, { day: "2-digit", month: "short" }); }
function fmtLong(s) { return parseDate(s).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" }); }
function money(n) { return "$" + Math.round(n).toLocaleString(); }
function overlaps(a1, a2, b1, b2) { return a1 < b2 && b1 < a2; }
function uid() { return Math.random().toString(36).slice(2, 9); }
function escapeHtml(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* --------------------------------- state --------------------------------- */

let state = { rooms: [], guests: [], reservations: [] };
let currentView = "dashboard";
let resFilter = "all";
let resSearch = "";
let guestSearch = "";
let roomFloorFilter = "all";
let openGuestRow = null;

const TODAY = iso(new Date());

/* --------------------------------- seed data ------------------------------ */

function seedData() {
  const rooms = [];
  const layout = [
    { floor: 1, type: "Standard", count: 6 },
    { floor: 2, type: "Standard", count: 4 },
    { floor: 2, type: "Deluxe", count: 2 },
    { floor: 3, type: "Deluxe", count: 4 },
    { floor: 3, type: "Family", count: 2 },
    { floor: 4, type: "Suite", count: 3 },
  ];
  layout.forEach((grp) => {
    for (let i = 0; i < grp.count; i++) {
      const n = grp.floor * 100 + rooms.filter((r) => r.floor === grp.floor).length + 1;
      rooms.push({
        id: uid(), number: String(n), floor: grp.floor, type: grp.type,
        rate: ROOM_TYPES[grp.type].rate, capacity: ROOM_TYPES[grp.type].cap,
        status: "available", note: "",
      });
    }
  });

  const people = [
    ["Amara Osei", "amara.osei@mail.com", "+233 24 118 4420", "Ghana", true],
    ["Tomás Iglesias", "t.iglesias@correo.es", "+34 611 22 09 88", "Spain", false],
    ["Hannah Whitlock", "h.whitlock@mail.co.uk", "+44 7700 900412", "United Kingdom", false],
    ["Kenji Watanabe", "kenji.w@mail.jp", "+81 90 1234 5678", "Japan", true],
    ["Priya Raghavan", "priya.r@mail.in", "+91 98200 41123", "India", false],
    ["Lars Bergqvist", "lars.b@mail.se", "+46 70 123 45 67", "Sweden", false],
    ["Nadia Haddad", "nadia.haddad@mail.com", "+961 3 445 220", "Lebanon", false],
    ["Owen Mbeki", "owen.mbeki@mail.co.za", "+27 82 445 1180", "South Africa", false],
    ["Clara Fontaine", "clara.f@mail.fr", "+33 6 12 88 40 21", "France", true],
    ["Diego Salazar", "d.salazar@mail.mx", "+52 55 1234 8890", "Mexico", false],
    ["Ingrid Møller", "ingrid.m@mail.no", "+47 900 41 220", "Norway", false],
    ["Samuel Adeyemi", "s.adeyemi@mail.ng", "+234 803 221 4400", "Nigeria", false],
  ];
  const guests = people.map(([name, email, phone, country, vip]) => ({
    id: uid(), name, email, phone, country, vip,
    idNumber: "P" + Math.floor(1000000 + Math.random() * 8999999),
    note: vip ? "Repeat guest — prefers a high floor, late checkout." : "",
  }));

  const reservations = [];
  const plan = [
    [0, -3, 2, "checked-in"], [1, -1, 3, "checked-in"], [2, -2, 1, "checked-in"],
    [3, 0, 4, "confirmed"], [4, 0, 2, "confirmed"], [5, 1, 3, "confirmed"],
    [6, 2, 5, "confirmed"], [7, -5, 0, "checked-out"], [8, 3, 2, "confirmed"],
    [9, -4, 1, "checked-in"], [10, 4, 3, "confirmed"], [11, 6, 2, "confirmed"],
    [0, 8, 3, "confirmed"], [3, -8, 3, "checked-out"], [5, 9, 4, "confirmed"],
    [7, 1, 2, "confirmed"], [2, 5, 2, "confirmed"], [8, -6, 2, "cancelled"],
  ];
  plan.forEach(([gi, startOffset, len, status]) => {
    const ci = addDays(TODAY, startOffset);
    const co = addDays(ci, Math.max(1, len));
    const free = rooms.filter((r) => !reservations.some((x) =>
      x.roomId === r.id && x.status !== "cancelled" && overlaps(ci, co, x.checkIn, x.checkOut)));
    if (!free.length) return;
    const room = free[Math.floor(Math.random() * free.length)];
    reservations.push({
      id: uid(), code: "BK-" + String(1000 + reservations.length),
      guestId: guests[gi].id, roomId: room.id, checkIn: ci, checkOut: co,
      adults: Math.min(2, room.capacity), children: room.type === "Family" ? 2 : 0,
      rate: room.rate, status,
      source: ["Direct", "Website", "Booking.com", "Phone", "Walk-in"][Math.floor(Math.random() * 5)],
      note: "", extras: status === "checked-in" ? [{ id: uid(), desc: "Breakfast x2", amount: 34 }] : [],
      payments: status === "checked-out" ? [{ id: uid(), amount: room.rate * Math.max(1, len), method: "Card", date: co }]
        : status === "checked-in" ? [{ id: uid(), amount: room.rate, method: "Card", date: ci }] : [],
    });
    if (status === "checked-in") room.status = "occupied";
  });
  rooms[4].status = "cleaning";
  rooms[11].status = "maintenance";
  rooms[11].note = "Shower valve replacement — plumber booked.";
  return { rooms, guests, reservations };
}

/* -------------------------------- persistence ----------------------------- */

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) throw new Error("empty");
    state = JSON.parse(raw);
  } catch (e) {
    state = seedData();
    saveState();
  }
}
function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
function resetDemo() {
  state = seedData();
  saveState();
  say("Demo data restored.");
  renderAll();
}

/* ---------------------------------- lookups -------------------------------- */

function guestOf(id) { return state.guests.find((g) => g.id === id); }
function roomOf(id) { return state.rooms.find((r) => r.id === id); }
function isFree(roomId, ci, co, exceptId) {
  return !state.reservations.some((r) =>
    r.roomId === roomId && r.id !== exceptId &&
    r.status !== "cancelled" && r.status !== "checked-out" &&
    overlaps(ci, co, r.checkIn, r.checkOut));
}
function resTotal(r) {
  return r.rate * nightsBetween(r.checkIn, r.checkOut) + r.extras.reduce((a, e) => a + e.amount, 0);
}
function resBalance(r) {
  return resTotal(r) - r.payments.reduce((a, p) => a + p.amount, 0);
}

/* ----------------------------------- toast --------------------------------- */

let toastTimer = null;
function say(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 2600);
}

/* ----------------------------------- nav ------------------------------------ */

function switchView(view) {
  currentView = view;
  document.querySelectorAll(".view").forEach((v) => v.classList.add("hidden"));
  document.getElementById("view-" + view).classList.remove("hidden");
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  renderAll();
}

/* =========================================================================
   RENDER: Dashboard
   ========================================================================= */

function renderDashboard() {
  document.getElementById("todayLabel").textContent = fmtLong(TODAY);

  const arrivals = state.reservations.filter((r) => r.checkIn === TODAY && r.status === "confirmed");
  const departures = state.reservations.filter((r) => r.checkOut === TODAY && r.status === "checked-in");
  const inHouse = state.reservations.filter((r) => r.status === "checked-in");
  const occupied = state.rooms.filter((r) => r.status === "occupied").length;
  const occupancy = state.rooms.length ? Math.round((occupied / state.rooms.length) * 100) : 0;
  const monthStart = TODAY.slice(0, 8) + "01";
  const revenue = state.reservations
    .filter((r) => r.status !== "cancelled" && r.checkOut >= monthStart)
    .reduce((s, r) => s + resTotal(r), 0);

  document.getElementById("statGrid").innerHTML = `
    <div class="stat-box"><div class="stat-label">Occupancy</div><div class="stat-value">${occupancy}%</div><div class="stat-sub">${occupied} of ${state.rooms.length} rooms sold</div></div>
    <div class="stat-box"><div class="stat-label">Arriving Today</div><div class="stat-value">${arrivals.length}</div><div class="stat-sub">${arrivals.length ? "Waiting to check in" : "Nothing pending"}</div></div>
    <div class="stat-box"><div class="stat-label">Departing Today</div><div class="stat-value">${departures.length}</div><div class="stat-sub">${departures.length ? "Settle folios before noon" : "All clear"}</div></div>
    <div class="stat-box"><div class="stat-label">Month to Date</div><div class="stat-value">${money(revenue)}</div><div class="stat-sub">Room and extras</div></div>
  `;

  document.getElementById("arrivalCount").textContent = arrivals.length + " today";
  document.getElementById("arrivalsList").innerHTML = arrivals.length ? arrivals.map((r) => {
    const g = guestOf(r.guestId), rm = roomOf(r.roomId);
    return `<div class="list-row">
      <div><div class="list-name">${escapeHtml(g?.name)} ${g?.vip ? "★" : ""}</div>
      <div class="list-sub">Room ${escapeHtml(rm?.number)} · ${nightsBetween(r.checkIn, r.checkOut)}n · ${escapeHtml(r.source)}</div></div>
      <button class="btn btn-primary btn-sm" onclick="doCheckIn('${r.id}')">Check in</button>
    </div>`;
  }).join("") : emptyBox("No arrivals today", "The next check-in will show up here on the day.");

  document.getElementById("departureCount").textContent = departures.length + " today";
  document.getElementById("departuresList").innerHTML = departures.length ? departures.map((r) => {
    const g = guestOf(r.guestId), rm = roomOf(r.roomId);
    return `<div class="list-row">
      <div><div class="list-name">${escapeHtml(g?.name)}</div>
      <div class="list-sub">Room ${escapeHtml(rm?.number)} · balance ${money(resBalance(r))}</div></div>
      <div class="row-actions">
        <button class="btn btn-ghost btn-sm" onclick="openFolio('${r.id}')">Folio</button>
        <button class="btn btn-primary btn-sm" onclick="doCheckOut('${r.id}')">Check out</button>
      </div>
    </div>`;
  }).join("") : emptyBox("No departures today", "Rooms stay as they are until a checkout is due.");

  const counts = Object.keys(ROOM_STATUS).map((k) => ({ k, n: state.rooms.filter((r) => r.status === k).length }));
  document.getElementById("houseStatus").innerHTML = `
    <div class="status-bar">${counts.map((c) => c.n ? `<div class="${ROOM_STATUS[c.k].dot}" style="width:${(c.n / state.rooms.length) * 100}%"></div>` : "").join("")}</div>
    <div class="status-legend">${counts.map((c) => `
      <button onclick="switchView('rooms')"><span class="dot ${ROOM_STATUS[c.k].dot}"></span>${ROOM_STATUS[c.k].label} <span class="mono">${c.n}</span></button>
    `).join("")}</div>
  `;

  document.getElementById("inHouseList").innerHTML = inHouse.length ? inHouse.map((r) => {
    const g = guestOf(r.guestId), rm = roomOf(r.roomId);
    return `<div class="list-row" style="padding:8px 16px">
      <span style="font-size:13px">${escapeHtml(g?.name)}</span>
      <span class="list-sub">${escapeHtml(rm?.number)} · out ${fmtDate(r.checkOut)}</span>
    </div>`;
  }).join("") : emptyBox("The house is empty", "Check a confirmed arrival in to see them here.");
}

function emptyBox(title, body) {
  return `<div class="empty-box"><div class="title">${title}</div><div class="body">${body}</div></div>`;
}

/* =========================================================================
   RENDER: Reservations
   ========================================================================= */

const RES_TABS = [
  ["all", "All"], ["today", "Today"], ["confirmed", "Confirmed"],
  ["checked-in", "In house"], ["checked-out", "Departed"], ["cancelled", "Cancelled"],
];

function renderReservations() {
  document.getElementById("resCountLabel").textContent = state.reservations.length + " on the books";
  document.getElementById("resTabs").innerHTML = RES_TABS.map(([k, l]) =>
    `<button class="tab-btn ${resFilter === k ? "active" : ""}" onclick="setResFilter('${k}')">${l}</button>`).join("");

  const rows = state.reservations
    .filter((r) => resFilter === "all" ? true : resFilter === "today" ? (r.checkIn === TODAY || r.checkOut === TODAY) : r.status === resFilter)
    .filter((r) => {
      const g = guestOf(r.guestId), rm = roomOf(r.roomId);
      const s = resSearch.toLowerCase();
      return !s || [g?.name, g?.email, rm?.number, r.code, r.source].join(" ").toLowerCase().includes(s);
    })
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn));

  const tbody = document.getElementById("resTableBody");
  const emptyEl = document.getElementById("resEmpty");

  if (rows.length === 0) {
    tbody.innerHTML = "";
    emptyEl.classList.remove("hidden");
    emptyEl.innerHTML = `<div class="title">Nothing matches</div><div class="body">Try a different filter, or take a new booking.</div>`;
    return;
  }
  emptyEl.classList.add("hidden");

  tbody.innerHTML = rows.map((r) => {
    const g = guestOf(r.guestId), rm = roomOf(r.roomId);
    const n = nightsBetween(r.checkIn, r.checkOut);
    const total = resTotal(r);
    const canCancel = RES_ACTIVE.includes(r.status);
    return `<tr>
      <td class="mono" style="font-size:12px;color:var(--stone-500)">${r.code}<div>${escapeHtml(r.source)}</div></td>
      <td><div style="font-weight:600">${escapeHtml(g?.name || "—")} ${g?.vip ? "★" : ""}</div><div class="list-sub">${r.adults} ad · ${r.children} ch</div></td>
      <td class="mono">${escapeHtml(rm?.number)}<div class="list-sub">${escapeHtml(rm?.type)}</div></td>
      <td style="white-space:nowrap">${fmtDate(r.checkIn)} → ${fmtDate(r.checkOut)}<div class="list-sub">${n} night${n === 1 ? "" : "s"}</div></td>
      <td class="mono">${money(total)}</td>
      <td><span class="chip ${RES_STATUS[r.status].chip}">${RES_STATUS[r.status].label}</span></td>
      <td>
        <div class="row-actions">
          ${r.status === "confirmed" ? `<button class="btn btn-primary btn-sm" onclick="doCheckIn('${r.id}')">In</button>` : ""}
          ${r.status === "checked-in" ? `<button class="btn btn-primary btn-sm" onclick="doCheckOut('${r.id}')">Out</button>` : ""}
          <button class="btn btn-ghost btn-sm btn-icon" title="Folio" onclick="openFolio('${r.id}')">🧾</button>
          <button class="btn btn-ghost btn-sm btn-icon" title="Edit" onclick="openReservationForm('${r.id}')">✎</button>
          ${canCancel
            ? `<button class="btn btn-danger btn-sm btn-icon" title="Cancel" onclick="doCancelRes('${r.id}')">⊘</button>`
            : `<button class="btn btn-danger btn-sm btn-icon" title="Delete" onclick="doDeleteRes('${r.id}')">🗑</button>`}
        </div>
      </td>
    </tr>`;
  }).join("");
}

function setResFilter(k) { resFilter = k; renderReservations(); }

/* =========================================================================
   RENDER: Rooms
   ========================================================================= */

function renderRooms() {
  const floors = [...new Set(state.rooms.map((r) => r.floor))].sort((a, b) => a - b);
  document.getElementById("roomCountLabel").textContent = `${state.rooms.length} rooms · ${floors.length} floors`;

  const floorSel = document.getElementById("floorFilter");
  floorSel.innerHTML = `<option value="all">All floors</option>` + floors.map((f) => `<option value="${f}">Floor ${f}</option>`).join("");
  floorSel.value = roomFloorFilter;

  const list = state.rooms
    .filter((r) => roomFloorFilter === "all" || String(r.floor) === String(roomFloorFilter))
    .sort((a, b) => a.number.localeCompare(b.number));

  document.getElementById("roomGrid").innerHTML = list.map((room) => {
    const res = state.reservations.find((r) => r.roomId === room.id && r.status === "checked-in");
    const guest = res && guestOf(res.guestId);
    let body;
    if (guest) {
      body = `<div class="room-occupant"><div style="font-weight:600">${escapeHtml(guest.name)}</div><div class="list-sub">until ${fmtDate(res.checkOut)}</div></div>`;
    } else if (room.status === "maintenance") {
      body = `<div style="color:#9f1239;font-size:12px">${escapeHtml(room.note || "Out of service.")}</div>`;
    } else {
      body = `<div style="color:var(--stone-400);font-size:12px">No one in the room.</div>`;
    }

    let actions = "";
    if (room.status === "cleaning") actions += `<button class="btn btn-ghost btn-sm btn-icon" title="Mark clean" onclick="setRoomStatus('${room.id}','available')">✓</button>`;
    if (room.status === "available") {
      actions += `<button class="btn btn-ghost btn-sm btn-icon" title="Send to housekeeping" onclick="setRoomStatus('${room.id}','cleaning')">✨</button>`;
      actions += `<button class="btn btn-ghost btn-sm btn-icon" title="Take out of service" onclick="setRoomStatus('${room.id}','maintenance')">🔧</button>`;
      actions += `<button class="btn btn-ghost btn-sm btn-icon" title="Book this room" onclick="openReservationForm(null,'${room.id}')">+</button>`;
    }
    if (room.status === "maintenance") actions += `<button class="btn btn-ghost btn-sm btn-icon" title="Return to service" onclick="setRoomStatus('${room.id}','available')">✓</button>`;
    actions += `<button class="btn btn-ghost btn-sm btn-icon" title="Edit room" onclick="openRoomForm('${room.id}')">✎</button>`;
    actions += `<button class="btn btn-danger btn-sm btn-icon" title="Remove room" onclick="doDeleteRoom('${room.id}')">🗑</button>`;

    return `<div class="room-card">
      <div class="room-top">
        <div><div class="room-number">${escapeHtml(room.number)}</div><div class="room-type">${escapeHtml(room.type)} · sleeps ${room.capacity}</div></div>
        <span class="chip ${ROOM_STATUS[room.status].chip}">${ROOM_STATUS[room.status].label}</span>
      </div>
      <div class="room-body">${body}</div>
      <div class="room-foot">
        <div class="room-rate">${money(room.rate)}<span>/night</span></div>
        <div class="row-actions">${actions}</div>
      </div>
    </div>`;
  }).join("");
}

function setRoomFloorFilter(v) { roomFloorFilter = v; renderRooms(); }
function setRoomStatus(roomId, status) {
  const room = roomOf(roomId);
  room.status = status;
  saveState();
  renderRooms();
  renderDashboard();
}

/* =========================================================================
   RENDER: Guests
   ========================================================================= */

function renderGuests() {
  document.getElementById("guestCountLabel").textContent = state.guests.length + " profiles";
  const list = state.guests
    .filter((g) => {
      const s = guestSearch.toLowerCase();
      return !s || [g.name, g.email, g.phone, g.country].join(" ").toLowerCase().includes(s);
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const tbody = document.getElementById("guestTableBody");
  const emptyEl = document.getElementById("guestEmpty");

  if (list.length === 0) {
    tbody.innerHTML = "";
    emptyEl.classList.remove("hidden");
    emptyEl.innerHTML = `<div class="title">No guests yet</div><div class="body">Add a profile and it will be ready to attach to a booking.</div>`;
    return;
  }
  emptyEl.classList.add("hidden");

  tbody.innerHTML = list.map((g) => {
    const hist = state.reservations.filter((r) => r.guestId === g.id);
    const isOpen = openGuestRow === g.id;
    let rows = `<tr>
      <td>
        <button style="background:none;border:none;font-weight:600;cursor:pointer;padding:0;font-size:13.5px" onclick="toggleGuestRow('${g.id}')">
          ${escapeHtml(g.name)} ${g.vip ? "★" : ""}
        </button>
        <div class="list-sub">${escapeHtml(g.idNumber)}</div>
      </td>
      <td>${escapeHtml(g.email)}<div class="list-sub">${escapeHtml(g.phone)}</div></td>
      <td>${escapeHtml(g.country)}</td>
      <td class="mono">${hist.length}</td>
      <td>
        <div class="row-actions">
          <button class="btn btn-ghost btn-sm btn-icon" title="Book a stay" onclick="openReservationForm(null,null,'${g.id}')">+</button>
          <button class="btn btn-ghost btn-sm btn-icon" title="Edit profile" onclick="openGuestForm('${g.id}')">✎</button>
          <button class="btn btn-danger btn-sm btn-icon" title="Remove guest" onclick="doDeleteGuest('${g.id}')">🗑</button>
        </div>
      </td>
    </tr>`;

    if (isOpen) {
      const histRows = hist.length
        ? hist.sort((a, b) => b.checkIn.localeCompare(a.checkIn)).map((r) => `
          <div style="display:flex;gap:12px;align-items:center;font-size:13px;padding:3px 0">
            <span class="mono" style="color:var(--stone-500);font-size:12px">${r.code}</span>
            <span class="mono">Rm ${escapeHtml(roomOf(r.roomId)?.number)}</span>
            <span>${fmtDate(r.checkIn)} → ${fmtDate(r.checkOut)}</span>
            <span class="chip ${RES_STATUS[r.status].chip}">${RES_STATUS[r.status].label}</span>
            <button style="background:none;border:none;color:var(--teal-800);text-decoration:underline;font-size:12px;cursor:pointer" onclick="openFolio('${r.id}')">folio</button>
          </div>`).join("")
        : `<div style="font-size:13px;color:var(--stone-500)">No stays on record.</div>`;
      rows += `<tr style="background:var(--stone-50)"><td colspan="5">
        ${g.note ? `<p style="font-style:italic;font-size:13px;color:var(--stone-700);margin:0 0 8px">${escapeHtml(g.note)}</p>` : ""}
        ${histRows}
      </td></tr>`;
    }
    return rows;
  }).join("");
}

function toggleGuestRow(id) { openGuestRow = openGuestRow === id ? null : id; renderGuests(); }

/* =========================================================================
   ACTIONS
   ========================================================================= */

function doCheckIn(resId) {
  const r = state.reservations.find((x) => x.id === resId);
  r.status = "checked-in";
  roomOf(r.roomId).status = "occupied";
  saveState();
  say(guestOf(r.guestId).name + " checked in to room " + roomOf(r.roomId).number + ".");
  renderAll();
}
function doCheckOut(resId) {
  const r = state.reservations.find((x) => x.id === resId);
  r.status = "checked-out";
  roomOf(r.roomId).status = "cleaning";
  saveState();
  say("Room " + roomOf(r.roomId).number + " checked out — sent to housekeeping.");
  renderAll();
}
function doCancelRes(resId) {
  const r = state.reservations.find((x) => x.id === resId);
  if (!confirm("Cancel this reservation?")) return;
  if (roomOf(r.roomId)?.status === "occupied") roomOf(r.roomId).status = "available";
  r.status = "cancelled";
  saveState();
  say("Reservation " + r.code + " cancelled.");
  renderAll();
}
function doDeleteRes(resId) {
  const r = state.reservations.find((x) => x.id === resId);
  if (!confirm("Permanently delete this reservation?")) return;
  state.reservations = state.reservations.filter((x) => x.id !== resId);
  saveState();
  say("Reservation " + r.code + " deleted.");
  renderAll();
}
function doDeleteGuest(guestId) {
  const g = guestOf(guestId);
  if (state.reservations.some((r) => r.guestId === guestId && RES_ACTIVE.includes(r.status))) {
    say("Can't remove " + g.name + " — they have an active booking.");
    return;
  }
  if (!confirm("Remove " + g.name + " from the guest book?")) return;
  state.guests = state.guests.filter((x) => x.id !== guestId);
  state.reservations = state.reservations.filter((r) => r.guestId !== guestId);
  saveState();
  say(g.name + " removed.");
  renderAll();
}
function doDeleteRoom(roomId) {
  const room = roomOf(roomId);
  if (state.reservations.some((x) => x.roomId === roomId && RES_ACTIVE.includes(x.status))) {
    say("Room " + room.number + " has bookings on it — move them first.");
    return;
  }
  if (!confirm("Remove room " + room.number + "?")) return;
  state.rooms = state.rooms.filter((x) => x.id !== roomId);
  saveState();
  say("Room " + room.number + " removed.");
  renderAll();
}

/* =========================================================================
   MODALS: shared
   ========================================================================= */

function openModal(html) {
  document.getElementById("modalRoot").innerHTML = html;
}
function closeModal() {
  document.getElementById("modalRoot").innerHTML = "";
}

/* --------------------------- Reservation form ------------------------------ */

function openReservationForm(resId, presetRoomId, presetGuestId) {
  const existing = resId ? state.reservations.find((r) => r.id === resId) : null;
  const f = existing ? { ...existing } : {
    id: null,
    guestId: presetGuestId || state.guests[0]?.id || "",
    roomId: presetRoomId || "",
    checkIn: TODAY, checkOut: addDays(TODAY, 1),
    adults: 2, children: 0,
    rate: presetRoomId ? roomOf(presetRoomId).rate : 120,
    status: "confirmed", source: "Direct", note: "",
  };
  renderReservationForm(f, "");
}

function renderReservationForm(f, err) {
  const n = nightsBetween(f.checkIn, f.checkOut);
  const available = state.rooms.filter((r) => isFree(r.id, f.checkIn, f.checkOut, f.id) && r.status !== "maintenance");
  const chosen = roomOf(f.roomId);
  const guestOptions = [...state.guests].sort((a, b) => a.name.localeCompare(b.name))
    .map((g) => `<option value="${g.id}" ${g.id === f.guestId ? "selected" : ""}>${escapeHtml(g.name)}${g.vip ? " ★" : ""}</option>`).join("");
  const roomOptions = available.map((r) =>
    `<option value="${r.id}" ${r.id === f.roomId ? "selected" : ""}>${escapeHtml(r.number)} · ${r.type} · sleeps ${r.capacity} · ${money(r.rate)}</option>`).join("")
    + (chosen && !available.some((r) => r.id === chosen.id) ? `<option value="${chosen.id}" selected>${escapeHtml(chosen.number)} · ${chosen.type} (current)</option>` : "");
  const sourceOptions = ["Direct", "Website", "Phone", "Walk-in", "Booking.com", "Expedia", "Airbnb"]
    .map((s) => `<option ${s === f.source ? "selected" : ""}>${s}</option>`).join("");
  const statusOptions = Object.keys(RES_STATUS).map((k) => `<option value="${k}" ${k === f.status ? "selected" : ""}>${RES_STATUS[k].label}</option>`).join("");

  openModal(`
    <div class="modal-overlay" onmousedown="if(event.target===this) closeModal()">
      <div class="modal-box wide" onmousedown="event.stopPropagation()">
        <div class="modal-head"><h2>${f.id ? "Edit Reservation" : "New Reservation"}</h2><button class="modal-close" onclick="closeModal()">✕</button></div>
        <div class="modal-body">
          <div class="form-grid">
            <div class="field"><label>Guest</label>
              <div style="display:flex;gap:8px">
                <select id="rf_guestId">${f.guestId ? guestOptions : `<option value="">Select a guest</option>` + guestOptions}</select>
                <button class="btn btn-ghost btn-icon" title="Add new guest" onclick="closeModal();openGuestForm(null,true)">+</button>
              </div>
            </div>
            <div class="field"><label>Booking Source</label><select id="rf_source">${sourceOptions}</select></div>
            <div class="field"><label>Check In</label><input type="date" id="rf_checkIn" value="${f.checkIn}" onchange="rfDateChanged()" /></div>
            <div class="field"><label>Check Out</label><input type="date" id="rf_checkOut" value="${f.checkOut}" /><div class="hint">${n ? n + " night" + (n === 1 ? "" : "s") : "Must be after check-in"}</div></div>
            <div class="field"><label>Room</label><select id="rf_roomId"><option value="">Select a room</option>${roomOptions}</select><div class="hint">${available.length} free for these dates</div></div>
            <div class="field"><label>Nightly Rate</label><input type="number" min="0" id="rf_rate" value="${f.rate}" /></div>
            <div class="form-grid" style="grid-column:1/-1">
              <div class="field"><label>Adults</label><input type="number" min="1" id="rf_adults" value="${f.adults}" /></div>
              <div class="field"><label>Children</label><input type="number" min="0" id="rf_children" value="${f.children}" /></div>
            </div>
            <div class="field"><label>Status</label><select id="rf_status">${statusOptions}</select></div>
            <div class="field span2"><label>Notes for the Desk</label><textarea id="rf_note" rows="2" placeholder="Late arrival, cot needed, allergies…">${escapeHtml(f.note)}</textarea></div>
          </div>
        </div>
        <div class="modal-foot">
          <span class="modal-error">${err || ""}</span>
          <button class="btn btn-ghost" onclick="closeModal()">Discard</button>
          <button class="btn btn-primary" onclick='submitReservationForm(${JSON.stringify(f.id)})'>${f.id ? "Save Changes" : "Create Reservation"}</button>
        </div>
      </div>
    </div>
  `);
}

function rfDateChanged() {
  const ci = document.getElementById("rf_checkIn").value;
  const co = document.getElementById("rf_checkOut").value;
  if (ci >= co) document.getElementById("rf_checkOut").value = addDays(ci, 1);
}

function submitReservationForm(id) {
  const f = {
    id,
    guestId: document.getElementById("rf_guestId").value,
    roomId: document.getElementById("rf_roomId").value,
    checkIn: document.getElementById("rf_checkIn").value,
    checkOut: document.getElementById("rf_checkOut").value,
    adults: Number(document.getElementById("rf_adults").value) || 1,
    children: Number(document.getElementById("rf_children").value) || 0,
    rate: Number(document.getElementById("rf_rate").value) || 0,
    status: document.getElementById("rf_status").value,
    source: document.getElementById("rf_source").value,
    note: document.getElementById("rf_note").value,
  };
  const n = nightsBetween(f.checkIn, f.checkOut);
  const chosen = roomOf(f.roomId);

  if (!f.guestId) return renderReservationForm(f, "Pick a guest, or add a new profile first.");
  if (!f.roomId) return renderReservationForm(f, "Pick a room for this stay.");
  if (n < 1) return renderReservationForm(f, "Check-out has to be at least one night after check-in.");
  if (!isFree(f.roomId, f.checkIn, f.checkOut, f.id)) return renderReservationForm(f, "That room is already sold for part of those dates.");
  if (chosen && f.adults + f.children > chosen.capacity) return renderReservationForm(f, `Room ${chosen.number} sleeps ${chosen.capacity}. Choose a larger room.`);

  if (f.id) {
    const existing = state.reservations.find((r) => r.id === f.id);
    Object.assign(existing, f);
    say("Reservation updated.");
  } else {
    state.reservations.push({
      ...f, id: uid(), code: "BK-" + String(1000 + state.reservations.length + 1),
      extras: [], payments: [],
    });
    say("Reservation created for " + guestOf(f.guestId).name + ".");
  }
  saveState();
  closeModal();
  renderAll();
}

/* ----------------------------- Guest form ----------------------------------- */

function openGuestForm(guestId, fromReservation) {
  const existing = guestId ? guestOf(guestId) : null;
  const f = existing ? { ...existing } : { id: null, name: "", email: "", phone: "", country: "", idNumber: "", vip: false, note: "" };
  renderGuestForm(f, "");
}

function renderGuestForm(f, err) {
  openModal(`
    <div class="modal-overlay" onmousedown="if(event.target===this) closeModal()">
      <div class="modal-box" onmousedown="event.stopPropagation()">
        <div class="modal-head"><h2>${f.id ? "Edit Guest" : "Add Guest"}</h2><button class="modal-close" onclick="closeModal()">✕</button></div>
        <div class="modal-body">
          <div class="form-grid">
            <div class="field span2"><label>Full Name</label><input id="gf_name" value="${escapeHtml(f.name)}" placeholder="As it appears on their ID" /></div>
            <div class="field"><label>Email</label><input id="gf_email" value="${escapeHtml(f.email)}" /></div>
            <div class="field"><label>Phone</label><input id="gf_phone" value="${escapeHtml(f.phone)}" /></div>
            <div class="field"><label>Country</label><input id="gf_country" value="${escapeHtml(f.country)}" /></div>
            <div class="field"><label>ID or Passport</label><input id="gf_idNumber" value="${escapeHtml(f.idNumber)}" /></div>
            <div class="field span2"><label>Preferences and Notes</label><textarea id="gf_note" rows="2" placeholder="Quiet room, feather-free bedding, arrives late…">${escapeHtml(f.note)}</textarea></div>
          </div>
          <label class="checkline" style="margin-top:12px"><input type="checkbox" id="gf_vip" ${f.vip ? "checked" : ""} /> Mark as VIP</label>
        </div>
        <div class="modal-foot">
          <span class="modal-error">${err || ""}</span>
          <button class="btn btn-ghost" onclick="closeModal()">Discard</button>
          <button class="btn btn-primary" onclick='submitGuestForm(${JSON.stringify(f.id)})'>${f.id ? "Save Changes" : "Add Guest"}</button>
        </div>
      </div>
    </div>
  `);
}

function submitGuestForm(id) {
  const f = {
    id, name: document.getElementById("gf_name").value.trim(),
    email: document.getElementById("gf_email").value,
    phone: document.getElementById("gf_phone").value,
    country: document.getElementById("gf_country").value,
    idNumber: document.getElementById("gf_idNumber").value,
    note: document.getElementById("gf_note").value,
    vip: document.getElementById("gf_vip").checked,
  };
  if (!f.name) return renderGuestForm(f, "A name is required.");
  if (f.id) {
    Object.assign(guestOf(f.id), f);
    say("Guest profile updated.");
  } else {
    state.guests.push({ ...f, id: uid() });
    say(f.name + " added to the guest book.");
  }
  saveState();
  closeModal();
  renderAll();
}

/* ------------------------------ Room form ------------------------------------ */

function openRoomForm(roomId) {
  const existing = roomId ? roomOf(roomId) : null;
  const f = existing ? { ...existing } : { id: null, number: "", floor: 1, type: "Standard", rate: 120, capacity: 2, status: "available", note: "" };
  renderRoomForm(f, "");
}

function renderRoomForm(f, err) {
  const typeOptions = Object.keys(ROOM_TYPES).map((t) => `<option ${t === f.type ? "selected" : ""}>${t}</option>`).join("");
  const statusOptions = Object.keys(ROOM_STATUS).map((k) => `<option value="${k}" ${k === f.status ? "selected" : ""}>${ROOM_STATUS[k].label}</option>`).join("");
  openModal(`
    <div class="modal-overlay" onmousedown="if(event.target===this) closeModal()">
      <div class="modal-box" onmousedown="event.stopPropagation()">
        <div class="modal-head"><h2>${f.id ? "Room " + escapeHtml(f.number) : "Add Room"}</h2><button class="modal-close" onclick="closeModal()">✕</button></div>
        <div class="modal-body">
          <div class="form-grid">
            <div class="field"><label>Room Number</label><input id="rmf_number" value="${escapeHtml(f.number)}" /></div>
            <div class="field"><label>Floor</label><input type="number" min="0" id="rmf_floor" value="${f.floor}" /></div>
            <div class="field"><label>Type</label><select id="rmf_type" onchange="rmfTypeChanged()">${typeOptions}</select></div>
            <div class="field"><label>Sleeps</label><input type="number" min="1" id="rmf_capacity" value="${f.capacity}" /></div>
            <div class="field"><label>Nightly Rate</label><input type="number" min="0" id="rmf_rate" value="${f.rate}" /></div>
            <div class="field"><label>Status</label><select id="rmf_status">${statusOptions}</select></div>
            <div class="field span2"><label>Housekeeping / Maintenance Note</label><input id="rmf_note" value="${escapeHtml(f.note)}" placeholder="What needs attention in this room?" /></div>
          </div>
        </div>
        <div class="modal-foot">
          <span class="modal-error">${err || ""}</span>
          <button class="btn btn-ghost" onclick="closeModal()">Discard</button>
          <button class="btn btn-primary" onclick='submitRoomForm(${JSON.stringify(f.id)})'>Save Room</button>
        </div>
      </div>
    </div>
  `);
}

function rmfTypeChanged() {
  const t = document.getElementById("rmf_type").value;
  document.getElementById("rmf_rate").value = ROOM_TYPES[t].rate;
  document.getElementById("rmf_capacity").value = ROOM_TYPES[t].cap;
}

function submitRoomForm(id) {
  const f = {
    id, number: document.getElementById("rmf_number").value.trim(),
    floor: Number(document.getElementById("rmf_floor").value) || 1,
    type: document.getElementById("rmf_type").value,
    capacity: Number(document.getElementById("rmf_capacity").value) || 1,
    rate: Number(document.getElementById("rmf_rate").value) || 0,
    status: document.getElementById("rmf_status").value,
    note: document.getElementById("rmf_note").value,
  };
  if (!f.number) return renderRoomForm(f, "Give the room a number.");
  if (f.id) {
    Object.assign(roomOf(f.id), f);
  } else {
    state.rooms.push({ ...f, id: uid() });
  }
  saveState();
  say("Room " + f.number + " saved.");
  closeModal();
  renderAll();
}

/* --------------------------------- Folio -------------------------------------- */

function openFolio(resId) {
  renderFolio(resId);
}

function renderFolio(resId) {
  const r = state.reservations.find((x) => x.id === resId);
  const guest = guestOf(r.guestId), room = roomOf(r.roomId);
  const n = nightsBetween(r.checkIn, r.checkOut);
  const roomTotal = r.rate * n;
  const extrasTotal = r.extras.reduce((a, e) => a + e.amount, 0);
  const paid = r.payments.reduce((a, p) => a + p.amount, 0);
  const balance = roomTotal + extrasTotal - paid;

  openModal(`
    <div class="modal-overlay" onmousedown="if(event.target===this) closeModal()">
      <div class="modal-box wide" onmousedown="event.stopPropagation()">
        <div class="modal-head"><h2>Folio · ${r.code}</h2><button class="modal-close" onclick="closeModal()">✕</button></div>
        <div class="modal-body">
          <div class="folio-summary">
            <div><label style="display:block;font-size:11px;text-transform:uppercase;color:var(--stone-500);margin-bottom:4px">Guest</label>${escapeHtml(guest?.name)}<div class="list-sub">${escapeHtml(guest?.email)}</div></div>
            <div><label style="display:block;font-size:11px;text-transform:uppercase;color:var(--stone-500);margin-bottom:4px">Room</label><span class="mono">${escapeHtml(room?.number)} · ${room?.type}</span></div>
            <div><label style="display:block;font-size:11px;text-transform:uppercase;color:var(--stone-500);margin-bottom:4px">Stay</label>${fmtDate(r.checkIn)} → ${fmtDate(r.checkOut)} (${n}n)</div>
          </div>

          <div class="card" style="margin-bottom:16px">
            <table class="table">
              <tbody>
                <tr><td>Accommodation · ${n} × ${money(r.rate)}</td><td class="mono" style="text-align:right">${money(roomTotal)}</td><td style="width:30px"></td></tr>
                ${r.extras.map((e) => `<tr>
                  <td>${escapeHtml(e.desc)}</td><td class="mono" style="text-align:right">${money(e.amount)}</td>
                  <td><button class="remove-x" onclick="removeFolioLine('${r.id}','${e.id}')">✕</button></td>
                </tr>`).join("")}
                ${r.payments.map((p) => `<tr class="folio-pay-row">
                  <td>Payment · ${escapeHtml(p.method)}</td><td class="mono" style="text-align:right">−${money(p.amount)}</td><td></td>
                </tr>`).join("")}
                <tr class="folio-total-row"><td>Balance Due</td><td class="mono" style="text-align:right">${money(balance)}</td><td></td></tr>
              </tbody>
            </table>
          </div>

          <div class="folio-actions">
            <div class="card">
              <label style="display:block;font-size:11px;text-transform:uppercase;color:var(--stone-500);margin-bottom:8px">Post a Charge</label>
              <div class="folio-line-form">
                <input id="folio_desc" class="input" placeholder="Minibar, laundry, dinner…" style="flex:1" />
                <input id="folio_amt" class="input" type="number" placeholder="0" style="width:90px" />
                <button class="btn btn-primary" onclick="addFolioLine('${r.id}')">Post</button>
              </div>
            </div>
            <div class="card">
              <label style="display:block;font-size:11px;text-transform:uppercase;color:var(--stone-500);margin-bottom:8px">Take a Payment</label>
              <div class="folio-line-form">
                <select id="folio_method" class="input" style="width:110px">
                  <option>Card</option><option>Cash</option><option>Transfer</option><option>Voucher</option>
                </select>
                <input id="folio_pay" class="input" type="number" placeholder="${Math.max(0, Math.round(balance))}" style="flex:1" />
                <button class="btn btn-amber" onclick="addFolioPayment('${r.id}')">Record</button>
              </div>
            </div>
          </div>
        </div>
        <div class="modal-foot"><button class="btn btn-ghost" onclick="closeModal()">Close Folio</button></div>
      </div>
    </div>
  `);
}

function addFolioLine(resId) {
  const desc = document.getElementById("folio_desc").value.trim();
  const amt = Number(document.getElementById("folio_amt").value);
  if (!desc || !amt) return;
  const r = state.reservations.find((x) => x.id === resId);
  r.extras.push({ id: uid(), desc, amount: amt });
  saveState();
  renderFolio(resId);
}
function removeFolioLine(resId, lineId) {
  const r = state.reservations.find((x) => x.id === resId);
  r.extras = r.extras.filter((e) => e.id !== lineId);
  saveState();
  renderFolio(resId);
}
function addFolioPayment(resId) {
  const r = state.reservations.find((x) => x.id === resId);
  const balance = resBalance(r);
  const method = document.getElementById("folio_method").value;
  const raw = document.getElementById("folio_pay").value;
  const amt = Number(raw) || balance;
  if (!amt) return;
  r.payments.push({ id: uid(), amount: amt, method, date: TODAY });
  saveState();
  renderFolio(resId);
  renderDashboard();
}

/* =========================================================================
   INIT
   ========================================================================= */

function renderAll() {
  renderDashboard();
  renderReservations();
  renderRooms();
  renderGuests();
}

function init() {
  loadState();

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });
  document.getElementById("resetDemoBtn").addEventListener("click", () => {
    if (confirm("Restore the original demo data? This replaces everything currently in the system.")) resetDemo();
  });
  document.getElementById("resSearch").addEventListener("input", (e) => { resSearch = e.target.value; renderReservations(); });
  document.getElementById("guestSearch").addEventListener("input", (e) => { guestSearch = e.target.value; renderGuests(); });
  document.getElementById("floorFilter").addEventListener("change", (e) => setRoomFloorFilter(e.target.value));

  renderAll();
}

document.addEventListener("DOMContentLoaded", init);
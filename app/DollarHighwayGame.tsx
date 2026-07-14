"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type EntityKind = "dollar" | "cone" | "barrier" | "pothole" | "crate" | "bump" | "pedestrian" | "light" | "toll" | "facility" | "traffic";
type Entity = { id: number; kind: EntityKind; z: number; lane: number; hit?: boolean; phase?: number; color?: string };
type Modal = "gas" | "showroom" | null;

const HIGHWAYS = [
  { name: "Metro Expressway", sky: "#76c8ff", ground: "#698660", edge: "#ccd4d7", accent: "#2de1fc" },
  { name: "Desert Turnpike", sky: "#ffbd75", ground: "#b8793d", edge: "#e6c490", accent: "#ffcc47" },
  { name: "Coastal Highway", sky: "#70d9df", ground: "#187f8f", edge: "#e9d395", accent: "#42f5ce" },
  { name: "Mountain Parkway", sky: "#99b4d1", ground: "#435b4a", edge: "#a8b0a6", accent: "#b8ff74" },
];

const CARS = [
  { name: "City Runner", price: 0, color: "#ffcf33", top: 150, economy: 1 },
  { name: "Metro Sport", price: 180, color: "#ff4d6d", top: 185, economy: 0.92 },
  { name: "Trail King", price: 360, color: "#4ee08a", top: 170, economy: 0.82 },
  { name: "Electric Flash", price: 700, color: "#7d72ff", top: 220, economy: 1.18 },
];

const SAVE_KEY = "dollar-highway-city-v1";

type GameData = {
  running: boolean; paused: boolean; x: number; speed: number; fuel: number; cash: number;
  distance: number; fines: number; car: number; owned: number[]; entities: Entity[];
  spawn: number; nextToll: number; nextFacility: number; nextLight: number; highway: number;
  message: string; messageUntil: number; serviceReady: boolean; stoppedForToll: boolean;
};

const freshGame = (): GameData => ({
  running: false, paused: false, x: 0, speed: 0, fuel: 100, cash: 30, distance: 0,
  fines: 0, car: 0, owned: [0], entities: [], spawn: 0, nextToll: 900,
  nextFacility: 520, nextLight: 330, highway: 0, message: "", messageUntil: 0,
  serviceReady: false, stoppedForToll: false,
});

function roadPoint(w: number, h: number, lane: number, z: number) {
  const horizon = h * 0.25;
  const t = Math.max(0, Math.min(1, 1 - z / 620));
  const p = Math.pow(t, 1.62);
  const half = w * (0.085 + p * 0.37);
  return { x: w / 2 + lane * half * 0.57, y: horizon + p * h * 0.68, scale: 0.16 + p * 1.15, half };
}

export default function DollarHighwayGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const game = useRef<GameData>(freshGame());
  const keys = useRef(new Set<string>());
  const last = useRef(0);
  const entityId = useRef(1);
  const [modal, setModal] = useState<Modal>(null);
  const [ui, setUi] = useState(() => ({ ...freshGame(), entities: [] as Entity[] }));

  const syncUi = useCallback(() => {
    const g = game.current;
    setUi({ ...g, entities: [] });
  }, []);

  const message = useCallback((text: string, seconds = 2.5) => {
    game.current.message = text;
    game.current.messageUntil = performance.now() + seconds * 1000;
  }, []);

  const save = useCallback(() => {
    const g = game.current;
    localStorage.setItem(SAVE_KEY, JSON.stringify({ cash: g.cash, fuel: g.fuel, fines: g.fines, car: g.car, owned: g.owned }));
  }, []);

  const startGame = useCallback(() => {
    const old = game.current;
    const next = freshGame();
    next.cash = old.cash; next.fuel = old.fuel <= 0 ? 15 : old.fuel; next.fines = old.fines; next.car = old.car; next.owned = [...old.owned];
    next.running = true; next.speed = 45;
    game.current = next;
    message("Welcome to Metro Expressway");
    syncUi();
  }, [message, syncUi]);

  const openService = useCallback((which: Modal) => {
    const g = game.current;
    if (!g.serviceReady) { message("A service plaza must be nearby"); return; }
    g.paused = true; g.speed = 0; setModal(which); syncUi();
  }, [message, syncUi]);

  const closeService = useCallback(() => {
    game.current.paused = false;
    setModal(null); save(); syncUi();
  }, [save, syncUi]);

  const buyFuel = useCallback((amount: number) => {
    const g = game.current;
    const gallons = Math.min(amount, Math.ceil((100 - g.fuel) / 5));
    const cost = gallons * 2;
    if (gallons <= 0) return message("Tank is already full");
    if (g.cash < cost) return message(`You need $${cost}`);
    g.cash -= cost; g.fuel = Math.min(100, g.fuel + gallons * 5);
    message(`Fueled up for $${cost}`); save(); syncUi();
  }, [message, save, syncUi]);

  const payFine = useCallback(() => {
    const g = game.current;
    if (!g.fines) return message("You have no fines");
    if (g.cash < g.fines) return message(`You still need $${g.fines - g.cash}`);
    const paid = g.fines; g.cash -= paid; g.fines = 0;
    message(`Fine paid: $${paid}`); save(); syncUi();
  }, [message, save, syncUi]);

  const buyCar = useCallback((index: number) => {
    const g = game.current; const car = CARS[index];
    if (g.owned.includes(index)) { g.car = index; message(`${car.name} selected`); }
    else if (g.cash >= car.price) { g.cash -= car.price; g.owned.push(index); g.car = index; message(`${car.name} is yours!`); }
    else message(`You need $${car.price - g.cash} more`);
    save(); syncUi();
  }, [message, save, syncUi]);

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
      if (stored) Object.assign(game.current, stored);
    } catch { /* ignore an invalid local save */ }
    syncUi();
  }, [syncUi]);

  useEffect(() => {
    const timer = window.setInterval(save, 5000);
    window.addEventListener("beforeunload", save);
    return () => { window.clearInterval(timer); window.removeEventListener("beforeunload", save); };
  }, [save]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      keys.current.add(e.code);
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(e.code)) e.preventDefault();
      if (e.code === "KeyP" && game.current.running) { game.current.paused = !game.current.paused; syncUi(); }
      if (e.code === "KeyE" && game.current.serviceReady) openService("gas");
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    window.addEventListener("keydown", down); window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [openService, syncUi]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(rect.width * dpr); canvas.height = Math.floor(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const observer = new ResizeObserver(resize); observer.observe(canvas); resize();

    const add = (kind: EntityKind, z: number, lane: number, extra: Partial<Entity> = {}) => {
      game.current.entities.push({ id: entityId.current++, kind, z, lane, ...extra });
    };

    const spawnOrdinary = () => {
      const g = game.current; const lane = Math.floor(Math.random() * 3) - 1; const r = Math.random();
      if (r < 0.34) add("dollar", 610, lane);
      else if (r < 0.48) add("traffic", 610, lane, { color: ["#28c3ff", "#ff5c75", "#eee", "#66d37e"][Math.floor(Math.random() * 4)] });
      else if (r < 0.60) add("cone", 610, lane);
      else if (r < 0.70) add("pothole", 610, lane);
      else if (r < 0.80) add("crate", 610, lane);
      else if (r < 0.90) add("barrier", 610, lane);
      else add("bump", 610, lane);
      g.spawn = 0.7 + Math.random() * 1.15;
    };

    const collide = (e: Entity) => {
      const g = game.current;
      if (e.hit || e.z > 25 || e.z < -8 || Math.abs(g.x - e.lane) > 0.43) return;
      e.hit = true;
      if (e.kind === "dollar") { const value = Math.random() < 0.12 ? 5 : 1; g.cash += value; message(`+$${value}`); }
      else if (e.kind === "bump") { g.speed *= 0.58; message(g.speed > 60 ? "Hard hit! Slow for speed bumps" : "Speed bump"); }
      else if (e.kind === "pothole") { g.speed *= 0.72; message("Pothole!"); }
      else if (e.kind === "pedestrian") { g.speed = 0; g.fines += 50; message("Emergency stop — $50 safety fine", 4); }
      else if (["cone", "barrier", "crate", "traffic"].includes(e.kind)) { g.speed *= 0.38; message("Collision — vehicle slowed"); }
    };

    const drawVehicle = (x: number, y: number, s: number, color: string, player = false) => {
      ctx.save(); ctx.translate(x, y); const w = (player ? 54 : 38) * s; const h = (player ? 86 : 61) * s;
      ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.beginPath(); ctx.ellipse(0, h * .08, w * .62, h * .55, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, w * .2); ctx.fill();
      ctx.fillStyle = "#b9e8ff"; ctx.beginPath(); ctx.roundRect(-w * .34, -h * .24, w * .68, h * .31, w * .09); ctx.fill();
      ctx.fillStyle = "#162334"; ctx.fillRect(-w * .44, h * .16, w * .88, h * .22);
      ctx.fillStyle = "#ff334f"; ctx.fillRect(-w * .36, h * .36, w * .2, h * .08); ctx.fillRect(w * .16, h * .36, w * .2, h * .08);
      ctx.restore();
    };

    const drawEntity = (e: Entity, w: number, h: number) => {
      if (e.hit && e.kind === "dollar") return;
      const p = roadPoint(w, h, e.lane, e.z); const s = p.scale;
      ctx.save(); ctx.translate(p.x, p.y);
      if (e.kind === "dollar") {
        ctx.fillStyle = "#ffd83d"; ctx.strokeStyle = "#fff3a5"; ctx.lineWidth = 2 * s; ctx.beginPath(); ctx.ellipse(0, 0, 13 * s, 17 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#5e4300"; ctx.font = `bold ${16 * s}px Arial`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("$", 0, 1 * s);
      } else if (e.kind === "traffic") { ctx.restore(); drawVehicle(p.x, p.y, s * .72, e.color || "#ddd"); return; }
      else if (e.kind === "cone") { ctx.fillStyle = "#ff6d28"; ctx.beginPath(); ctx.moveTo(0, -22 * s); ctx.lineTo(15 * s, 15 * s); ctx.lineTo(-15 * s, 15 * s); ctx.fill(); ctx.fillStyle = "white"; ctx.fillRect(-9 * s, -1 * s, 18 * s, 5 * s); }
      else if (e.kind === "pothole") { ctx.fillStyle = "#11161b"; ctx.beginPath(); ctx.ellipse(0, 2 * s, 24 * s, 9 * s, -.1, 0, Math.PI * 2); ctx.fill(); }
      else if (e.kind === "crate") { ctx.fillStyle = "#9b5f2b"; ctx.fillRect(-18 * s, -21 * s, 36 * s, 36 * s); ctx.strokeStyle = "#e0a461"; ctx.lineWidth = 3 * s; ctx.strokeRect(-15 * s, -18 * s, 30 * s, 30 * s); }
      else if (e.kind === "barrier") { ctx.fillStyle = "#f4f4ee"; ctx.fillRect(-28 * s, -14 * s, 56 * s, 24 * s); ctx.fillStyle = "#ff493e"; for (let i = -2; i < 3; i += 2) ctx.fillRect(i * 10 * s, -14 * s, 9 * s, 24 * s); }
      else if (e.kind === "bump") { ctx.fillStyle = "#ffd93d"; ctx.fillRect(-38 * s, -5 * s, 76 * s, 10 * s); ctx.fillStyle = "#111"; for (let i = -30; i < 35; i += 20) ctx.fillRect(i * s, -5 * s, 10 * s, 10 * s); }
      else if (e.kind === "pedestrian") { ctx.strokeStyle = "#18202c"; ctx.lineWidth = 4 * s; ctx.beginPath(); ctx.arc(0, -22 * s, 7 * s, 0, Math.PI * 2); ctx.moveTo(0, -15 * s); ctx.lineTo(0, 8 * s); ctx.moveTo(0, -4 * s); ctx.lineTo(-11 * s, 5 * s); ctx.moveTo(0, -4 * s); ctx.lineTo(11 * s, 4 * s); ctx.moveTo(0, 8 * s); ctx.lineTo(-9 * s, 20 * s); ctx.moveTo(0, 8 * s); ctx.lineTo(9 * s, 20 * s); ctx.stroke(); }
      ctx.restore();
    };

    const render = (w: number, h: number, now: number) => {
      const g = game.current; const theme = HIGHWAYS[g.highway]; const horizon = h * .25;
      const sky = ctx.createLinearGradient(0, 0, 0, horizon); sky.addColorStop(0, theme.sky); sky.addColorStop(1, "#e5f3f5"); ctx.fillStyle = sky; ctx.fillRect(0, 0, w, horizon + 2);
      ctx.fillStyle = theme.ground; ctx.fillRect(0, horizon, w, h - horizon);
      if (g.highway === 0) { ctx.fillStyle = "rgba(30,45,65,.55)"; for (let x = 0; x < w; x += 70) ctx.fillRect(x, horizon - 45 - (x % 4) * 8, 44, 48 + (x % 4) * 8); }
      if (g.highway === 2) { ctx.fillStyle = "rgba(255,255,255,.45)"; for (let x = 10; x < w; x += 110) { ctx.beginPath(); ctx.arc(x, horizon + 18, 24, 0, Math.PI * 2); ctx.fill(); } }
      ctx.fillStyle = theme.edge; ctx.beginPath(); ctx.moveTo(w * .405, horizon); ctx.lineTo(w * .065, h); ctx.lineTo(w * .935, h); ctx.lineTo(w * .595, horizon); ctx.fill();
      ctx.fillStyle = "#292e35"; ctx.beginPath(); ctx.moveTo(w * .42, horizon); ctx.lineTo(w * .12, h); ctx.lineTo(w * .88, h); ctx.lineTo(w * .58, horizon); ctx.fill();
      const stripeOffset = (g.distance * 2) % 90;
      for (let lane = -1; lane <= 1; lane += 2) for (let z = stripeOffset; z < 620; z += 90) {
        const a = roadPoint(w, h, lane * .5, z), b = roadPoint(w, h, lane * .5, Math.min(620, z + 34));
        ctx.strokeStyle = "rgba(255,255,255,.82)"; ctx.lineWidth = 2 + a.scale * 3; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      ctx.fillStyle = theme.accent; ctx.globalAlpha = .6; ctx.fillRect(0, horizon - 3, w, 3); ctx.globalAlpha = 1;

      const ordered = [...g.entities].sort((a, b) => b.z - a.z);
      for (const e of ordered) {
        if (e.kind === "toll") {
          const p = roadPoint(w, h, 0, e.z); ctx.fillStyle = "#233449"; ctx.fillRect(p.x - p.half * .9, p.y - 70 * p.scale, p.half * 1.8, 18 * p.scale);
          ctx.fillStyle = "#ffd83d"; ctx.font = `bold ${12 * p.scale}px Arial`; ctx.textAlign = "center"; ctx.fillText("FREE LOCAL  ←   |   $5 EXPRESS", p.x, p.y - 56 * p.scale);
          for (const lane of [-1, 0, 1]) { const q = roadPoint(w, h, lane, e.z); ctx.fillStyle = "#e8edf2"; ctx.fillRect(q.x - 3 * p.scale, p.y - 52 * p.scale, 6 * p.scale, 52 * p.scale); }
        } else if (e.kind === "light") {
          const p = roadPoint(w, h, 1.5, e.z); const red = ((now / 1000 + (e.phase || 0)) % 8) < 4;
          ctx.fillStyle = "#1d252c"; ctx.fillRect(p.x - 11 * p.scale, p.y - 68 * p.scale, 22 * p.scale, 43 * p.scale); ctx.fillRect(p.x - 2 * p.scale, p.y - 25 * p.scale, 4 * p.scale, 25 * p.scale);
          ctx.fillStyle = red ? "#ff3b43" : "#263333"; ctx.beginPath(); ctx.arc(p.x, p.y - 57 * p.scale, 6 * p.scale, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = red ? "#263333" : "#4dff78"; ctx.beginPath(); ctx.arc(p.x, p.y - 38 * p.scale, 6 * p.scale, 0, Math.PI * 2); ctx.fill();
        } else if (e.kind === "facility") {
          const p = roadPoint(w, h, 1.72, e.z); ctx.fillStyle = "#f7f4e8"; ctx.fillRect(p.x - 38 * p.scale, p.y - 52 * p.scale, 76 * p.scale, 52 * p.scale); ctx.fillStyle = "#12395a"; ctx.fillRect(p.x - 38 * p.scale, p.y - 52 * p.scale, 76 * p.scale, 17 * p.scale);
          ctx.fillStyle = "#fff"; ctx.font = `bold ${9 * p.scale}px Arial`; ctx.textAlign = "center"; ctx.fillText("GAS • CARS", p.x, p.y - 40 * p.scale);
          ctx.fillStyle = "#ff4d55"; ctx.fillRect(p.x - 22 * p.scale, p.y - 28 * p.scale, 15 * p.scale, 27 * p.scale); ctx.fillStyle = "#38a5e8"; ctx.fillRect(p.x + 8 * p.scale, p.y - 25 * p.scale, 22 * p.scale, 24 * p.scale);
        } else drawEntity(e, w, h);
      }
      const playerX = w / 2 + g.x * w * .14; drawVehicle(playerX, h * .83, Math.max(.76, Math.min(1.05, w / 900)), CARS[g.car].color, true);
      if (!g.running) { ctx.fillStyle = "rgba(2,7,13,.36)"; ctx.fillRect(0, 0, w, h); }
    };

    let uiTimer = 0;
    const frame = (now: number) => {
      const rect = canvas.getBoundingClientRect(); const w = rect.width, h = rect.height;
      const dt = Math.min(.04, (now - (last.current || now)) / 1000); last.current = now;
      const g = game.current;
      if (g.running && !g.paused) {
        const car = CARS[g.car];
        if (keys.current.has("ArrowLeft") || keys.current.has("KeyA")) g.x -= dt * 1.65;
        if (keys.current.has("ArrowRight") || keys.current.has("KeyD")) g.x += dt * 1.65;
        g.x = Math.max(-1.2, Math.min(1.2, g.x));
        const gas = keys.current.has("ArrowUp") || keys.current.has("KeyW"); const brake = keys.current.has("ArrowDown") || keys.current.has("KeyS");
        if (g.fuel <= 0) g.speed = Math.max(0, g.speed - 32 * dt);
        else if (gas && !g.stoppedForToll) g.speed = Math.min(car.top, g.speed + 34 * dt);
        else g.speed = Math.max(0, g.speed - (brake ? 58 : 8) * dt);
        const metres = g.speed / 3.6 * dt; g.distance += metres; g.fuel = Math.max(0, g.fuel - metres * .00155 / car.economy);
        g.spawn -= dt; if (g.spawn <= 0 && g.speed > 5) spawnOrdinary();
        if (g.distance > g.nextToll) { add("toll", 610, 0); g.nextToll += 1400 + Math.random() * 450; }
        if (g.distance > g.nextFacility) { add("facility", 610, 1.72); g.nextFacility += 980 + Math.random() * 420; }
        if (g.distance > g.nextLight) {
          add("light", 610, 1.5, { phase: Math.random() * 4 });
          for (const lane of [-1, 0, 1]) add("pedestrian", 625 + (lane + 1) * 9, lane);
          g.nextLight += 730 + Math.random() * 350;
        }
        g.serviceReady = false;
        for (const e of g.entities) {
          e.z -= metres;
          if (e.kind === "facility" && e.z < 125 && e.z > -20) g.serviceReady = true;
          if (e.kind === "toll" && !e.hit && e.z < 25) {
            if (g.x < -.48) { e.hit = true; g.stoppedForToll = false; message("Free local lane selected"); }
            else if (g.cash >= 5) { e.hit = true; g.cash -= 5; g.stoppedForToll = false; message("Express toll paid: $5"); }
            else { g.speed = Math.min(g.speed, 10); g.stoppedForToll = false; message("Need $5 — move left for the free lane", 4); }
          }
          if (e.kind === "light" && !e.hit && e.z < 20) {
            e.hit = true; const red = ((now / 1000 + (e.phase || 0)) % 8) < 4;
            if (red && g.speed > 18) { g.fines += 20; message("Red light violation: $20 fine", 4); }
          }
          collide(e);
        }
        g.entities = g.entities.filter(e => e.z > -75);
        const highway = Math.floor(g.distance / 1500) % HIGHWAYS.length;
        if (highway !== g.highway) { g.highway = highway; message(`Entering ${HIGHWAYS[highway].name}`, 3.5); }
        if (g.fuel === 0 && g.speed === 0) message("Out of gas — reach a service plaza next run", 4);
        if (now > g.messageUntil) g.message = "";
        uiTimer -= dt; if (uiTimer <= 0) { syncUi(); uiTimer = .12; }
      }
      render(w, h, now); requestAnimationFrame(frame);
    };
    const raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); observer.disconnect(); };
  }, [message, syncUi]);

  const hold = (code: string, active: boolean) => { if (active) keys.current.add(code); else keys.current.delete(code); };

  return (
    <main className="game-shell">
      <canvas ref={canvasRef} className="road-canvas" aria-label="Dollar Highway City game road" />

      <header className="topbar">
        <div className="brand"><span>DOLLAR</span> HIGHWAY <b>CITY</b></div>
        <div className="route-pill">{HIGHWAYS[ui.highway].name}</div>
        <button className="icon-button" onClick={() => { game.current.paused = !game.current.paused; syncUi(); }} aria-label="Pause game">{ui.paused ? "▶" : "Ⅱ"}</button>
      </header>

      <section className="hud" aria-label="Game status">
        <div className="stat cash"><small>WALLET</small><strong>${Math.floor(ui.cash).toLocaleString()}</strong></div>
        <div className="stat"><small>SPEED</small><strong>{Math.round(ui.speed)} <em>MPH</em></strong></div>
        <div className="stat"><small>DISTANCE</small><strong>{(ui.distance / 1000).toFixed(1)} <em>KM</em></strong></div>
        <div className="stat fuel"><small>FUEL</small><div className="meter"><i style={{ width: `${ui.fuel}%` }} /></div><strong>{Math.round(ui.fuel)}%</strong></div>
        <div className={`stat fine ${ui.fines ? "owed" : ""}`}><small>FINES</small><strong>${ui.fines}</strong></div>
      </section>

      {ui.message && <div className="toast">{ui.message}</div>}

      {ui.serviceReady && ui.running && !modal && (
        <div className="service-card">
          <span>EXIT 12 • SERVICE PLAZA</span>
          <button onClick={() => openService("gas")}>⛽ Gas & fines</button>
          <button onClick={() => openService("showroom")}>🚘 Showroom</button>
        </div>
      )}

      {!ui.running && (
        <section className="welcome-card">
          <p className="eyebrow">AN ORIGINAL ENDLESS ROAD ADVENTURE</p>
          <h1>Every highway<br /><span>has a price.</span></h1>
          <p>Collect dollar coins, choose your lane, obey city lights, pay tolls, refuel, and build a faster garage.</p>
          <div className="feature-row"><span>4 HIGHWAYS</span><span>7 OBSTACLES</span><span>LIVE ECONOMY</span></div>
          <button className="primary" onClick={startGame}>START THE ENGINE <b>→</b></button>
          <small>ARROWS / WASD TO DRIVE • E FOR SERVICE • P TO PAUSE</small>
        </section>
      )}

      {ui.paused && ui.running && !modal && <div className="pause-card"><b>PAUSED</b><button onClick={() => { game.current.paused = false; syncUi(); }}>RESUME</button></div>}

      {modal === "gas" && (
        <div className="modal-backdrop"><section className="modal-card">
          <button className="close" onClick={closeService}>×</button><p className="eyebrow">MILE 12 SERVICE PLAZA</p><h2>Fuel & Road Office</h2>
          <div className="pump"><div><small>CURRENT FUEL</small><strong>{Math.round(ui.fuel)}%</strong></div><div><small>PRICE</small><strong>$2 / 5%</strong></div></div>
          <div className="modal-actions"><button onClick={() => buyFuel(5)}>ADD 25% • $10</button><button onClick={() => buyFuel(20)}>FILL TANK</button></div>
          <div className="fine-box"><div><small>OUTSTANDING FINES</small><strong>${ui.fines}</strong></div><button disabled={!ui.fines} onClick={payFine}>PAY FINES</button></div>
          <p className="modal-note">Your wallet has no maximum. Dollars, toll payments, fuel, fines, and cars are saved on this device.</p>
        </section></div>
      )}

      {modal === "showroom" && (
        <div className="modal-backdrop"><section className="modal-card showroom-card">
          <button className="close" onClick={closeService}>×</button><p className="eyebrow">ROADSIDE AUTO GALLERY</p><h2>Choose your next ride</h2>
          <div className="car-grid">{CARS.map((car, i) => { const owned = ui.owned.includes(i); return (
            <article key={car.name} className={ui.car === i ? "selected" : ""}>
              <div className="car-swatch" style={{ background: car.color }}><i /><i /></div><h3>{car.name}</h3><p>Top speed {car.top} MPH</p>
              <button onClick={() => buyCar(i)}>{owned ? (ui.car === i ? "SELECTED" : "DRIVE THIS") : `BUY • $${car.price}`}</button>
            </article>
          ); })}</div>
        </section></div>
      )}

      {ui.running && !modal && <div className="mobile-controls">
        <button onPointerDown={() => hold("ArrowLeft", true)} onPointerUp={() => hold("ArrowLeft", false)} onPointerLeave={() => hold("ArrowLeft", false)}>←</button>
        <button onPointerDown={() => hold("ArrowRight", true)} onPointerUp={() => hold("ArrowRight", false)} onPointerLeave={() => hold("ArrowRight", false)}>→</button>
        <button className="brake" onPointerDown={() => hold("ArrowDown", true)} onPointerUp={() => hold("ArrowDown", false)} onPointerLeave={() => hold("ArrowDown", false)}>BRAKE</button>
        <button className="gas" onPointerDown={() => hold("ArrowUp", true)} onPointerUp={() => hold("ArrowUp", false)} onPointerLeave={() => hold("ArrowUp", false)}>GAS</button>
      </div>}
    </main>
  );
}

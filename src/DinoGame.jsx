import { useEffect, useRef, useState, useCallback } from "react";


const W = 800, H = 240;
const GROUND = 200;
const GRAVITY = 0.75;
const JUMP_V = -13.5;
const START_SPEED = 6;
const MAX_SPEED = 15;

// ---- Tekenfuncties (eigen ontwerp) ----
function drawDino(ctx, d, frame, dead) {
  const { x, y, w, h, ducking } = d;
  ctx.save();
  ctx.translate(x, y);

  // staart
  ctx.fillStyle = "#3fa66b";
  ctx.beginPath();
  ctx.moveTo(4, h * 0.55);
  ctx.lineTo(-14, h * 0.35);
  ctx.lineTo(6, h * 0.75);
  ctx.fill();

  // lijf (afgeronde blob)
  ctx.fillStyle = "#4cc27e";
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.58, w / 2, h * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();

  // buik
  ctx.fillStyle = "#c9f2d6";
  ctx.beginPath();
  ctx.ellipse(w * 0.6, h * 0.66, w * 0.25, h * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  // kop
  const hx = ducking ? w * 0.95 : w * 0.78;
  const hy = ducking ? h * 0.45 : h * 0.22;
  ctx.fillStyle = "#4cc27e";
  ctx.beginPath();
  ctx.arc(hx, hy, ducking ? 11 : 13, 0, Math.PI * 2);
  ctx.fill();

  // rugstekels
  ctx.fillStyle = "#f2a541";
  for (let i = 0; i < 3; i++) {
    const sx = w * 0.2 + i * 9;
    const sy = h * 0.58 - h * 0.36 + (ducking ? 4 : 0);
    ctx.beginPath();
    ctx.moveTo(sx, sy + 4);
    ctx.lineTo(sx + 4, sy - 5);
    ctx.lineTo(sx + 8, sy + 4);
    ctx.fill();
  }

  // oog
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(hx + 4, hy - 3, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#222";
  if (dead) {
    ctx.strokeStyle = "#222"; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hx + 1, hy - 6); ctx.lineTo(hx + 7, hy);
    ctx.moveTo(hx + 7, hy - 6); ctx.lineTo(hx + 1, hy);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(hx + 5, hy - 3, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // pootjes (loopanimatie)
  ctx.fillStyle = "#2f8a55";
  const onGround = d.y + d.h >= GROUND - 0.5;
  const step = onGround && !dead ? Math.floor(frame / 6) % 2 : 0;
  ctx.fillRect(w * 0.3, h * 0.88, 7, step ? 10 : 6);
  ctx.fillRect(w * 0.6, h * 0.88, 7, step ? 6 : 10);

  ctx.restore();
}

function drawCactus(ctx, o) {
  ctx.fillStyle = "#6b8f3a";
  const r = 5;
  const roundRect = (x, y, w, h) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  };
  const stemW = Math.min(14, o.w * 0.5);
  for (let i = 0; i < o.count; i++) {
    const cw = o.w / o.count;
    const bx = o.x + i * cw + (cw - stemW) / 2;
    roundRect(bx, o.y, stemW, o.h);
    roundRect(bx - 7, o.y + o.h * 0.35, 8, o.h * 0.25);
    roundRect(bx - 7, o.y + o.h * 0.15, 6, o.h * 0.3);
    roundRect(bx + stemW - 1, o.y + o.h * 0.25, 8, o.h * 0.22);
    roundRect(bx + stemW + 1, o.y + o.h * 0.08, 6, o.h * 0.25);
  }
}

function drawFlyer(ctx, o, frame) {
  // een vliegende kever
  const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
  const flap = Math.sin(frame * 0.4) * 6;
  ctx.fillStyle = "rgba(160, 200, 255, 0.8)";
  ctx.beginPath();
  ctx.ellipse(cx - 6, cy - 8 - flap / 2, 12, 6, -0.4, 0, Math.PI * 2);
  ctx.ellipse(cx + 6, cy - 8 + flap / 2, 12, 6, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#7a4fc9";
  ctx.beginPath();
  ctx.ellipse(cx, cy, o.w / 2, o.h / 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath(); ctx.arc(cx - o.w / 2 + 6, cy - 2, 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#222";
  ctx.beginPath(); ctx.arc(cx - o.w / 2 + 5, cy - 2, 1.5, 0, Math.PI * 2); ctx.fill();
}

function drawCloud(ctx, c) {
  ctx.fillStyle = "#e6e2d8";
  ctx.beginPath();
  ctx.arc(c.x, c.y, 12, 0, Math.PI * 2);
  ctx.arc(c.x + 14, c.y - 6, 15, 0, Math.PI * 2);
  ctx.arc(c.x + 30, c.y, 12, 0, Math.PI * 2);
  ctx.fill();
}

function collide(a, b, pad = 6) {
  return a.x + pad < b.x + b.w - pad &&
         a.x + a.w - pad > b.x + pad &&
         a.y + pad < b.y + b.h - pad &&
         a.y + a.h - pad > b.y + pad;
}

function newState() {
  return {
    dino: { x: 60, y: GROUND - 50, w: 46, h: 50, vy: 0, ducking: false },
    obstacles: [],
    clouds: [{ x: 200, y: 50 }, { x: 520, y: 80 }],
    groundDots: Array.from({ length: 40 }, () => ({ x: Math.random() * W, y: GROUND + 6 + Math.random() * 25 })),
    speed: START_SPEED,
    distance: 0,
    nextSpawn: 60,
    frame: 0,
  };
}

export default function DinoGame() {
  const canvasRef = useRef(null);
  const stateRef = useRef(newState());
  const keysRef = useRef({ down: false });
  const [status, setStatus] = useState("idle"); // idle | running | over
  const statusRef = useRef("idle");
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem("dino-best") || 0));

  const setStat = (s) => { statusRef.current = s; setStatus(s); };

  const jump = useCallback(() => {
    const st = statusRef.current;
    if (st === "idle") { setStat("running"); }
    if (st === "over") {
      stateRef.current = newState();
      setScore(0);
      setStat("running");
      return;
    }
    const d = stateRef.current.dino;
    if (d.y + d.h >= GROUND - 0.5 && !d.ducking) d.vy = JUMP_V;
  }, []);

  // Invoer
  useEffect(() => {
    const onKeyDown = (e) => {
      if (["Space", "ArrowUp", "KeyW"].includes(e.code)) { e.preventDefault(); jump(); }
      if (["ArrowDown", "KeyS"].includes(e.code)) { e.preventDefault(); keysRef.current.down = true; }
    };
    const onKeyUp = (e) => {
      if (["ArrowDown", "KeyS"].includes(e.code)) keysRef.current.down = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [jump]);

  // Spellus
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    let raf;
    let lastScore = -1;

    const loop = () => {
      const s = stateRef.current;
      const running = statusRef.current === "running";
      const d = s.dino;

      if (running) {
        s.frame++;
        s.speed = Math.min(MAX_SPEED, START_SPEED + s.distance / 1200);
        s.distance += s.speed;

        // bukken
        const wantDuck = keysRef.current.down;
        if (wantDuck !== d.ducking) {
          d.ducking = wantDuck;
          const bottom = d.y + d.h;
          d.h = wantDuck ? 30 : 50;
          d.w = wantDuck ? 58 : 46;
          d.y = bottom - d.h;
        }
        // zwaartekracht (sneller vallen bij bukken)
        d.vy += GRAVITY * (wantDuck && d.y + d.h < GROUND ? 2.5 : 1);
        d.y += d.vy;
        if (d.y + d.h > GROUND) { d.y = GROUND - d.h; d.vy = 0; }

        // obstakels spawnen
        s.nextSpawn -= 1;
        if (s.nextSpawn <= 0) {
          const canFly = s.distance > 3000 && Math.random() < 0.3;
          if (canFly) {
            const heights = [GROUND - 34, GROUND - 62, GROUND - 95];
            s.obstacles.push({ type: "fly", x: W + 20, y: heights[Math.floor(Math.random() * 3)], w: 36, h: 26 });
          } else {
            const count = 1 + Math.floor(Math.random() * 3);
            const h = 35 + Math.random() * 20;
            s.obstacles.push({ type: "cactus", x: W + 20, y: GROUND - h, w: 20 * count, h, count });
          }
          const gap = 55 + Math.random() * 60;
          s.nextSpawn = gap * (START_SPEED / s.speed) + 25;
        }

        for (const o of s.obstacles) o.x -= s.speed * (o.type === "fly" ? 1.15 : 1);
        s.obstacles = s.obstacles.filter((o) => o.x + o.w > -20);

        for (const c of s.clouds) c.x -= s.speed * 0.2;
        if (s.clouds[0] && s.clouds[0].x < -60) s.clouds.shift();
        if (s.clouds.length < 3 && Math.random() < 0.01) s.clouds.push({ x: W + 40, y: 30 + Math.random() * 70 });

        for (const g of s.groundDots) {
          g.x -= s.speed;
          if (g.x < 0) { g.x += W; g.y = GROUND + 6 + Math.random() * 25; }
        }

        // botsing
        if (s.obstacles.some((o) => collide(d, o))) {
          setStat("over");
          const final = Math.floor(s.distance / 10);
          setBest((b) => {
            const nb = Math.max(b, final);
            localStorage.setItem("dino-best", nb);
            return nb;
          });
        }

        const sc = Math.floor(s.distance / 10);
        if (sc !== lastScore) { lastScore = sc; setScore(sc); }
      }

      // --- tekenen ---
      ctx.clearRect(0, 0, W, H);
      s.clouds.forEach((c) => drawCloud(ctx, c));

      ctx.strokeStyle = "#555"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, GROUND); ctx.lineTo(W, GROUND); ctx.stroke();
      ctx.fillStyle = "#b8ad97";
      s.groundDots.forEach((g) => ctx.fillRect(g.x, g.y, 3, 2));

      s.obstacles.forEach((o) => o.type === "cactus" ? drawCactus(ctx, o) : drawFlyer(ctx, o, s.frame));
      drawDino(ctx, d, s.frame, statusRef.current === "over");

      ctx.textAlign = "center";
      ctx.fillStyle = "#333";
      if (statusRef.current === "idle") {
        ctx.font = "bold 22px system-ui";
        ctx.fillText("Druk op spatie of tik om te starten", W / 2, 100);
      } else if (statusRef.current === "over") {
        ctx.font = "bold 30px system-ui";
        ctx.fillText("GAME OVER", W / 2, 90);
        ctx.font = "16px system-ui";
        ctx.fillText("Spatie of tik om opnieuw te spelen", W / 2, 120);
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const pad = (n) => String(n).padStart(5, "0");

  return (
    <div className="wrap">
      <h1>🦖 Dino Runner</h1>
      <div className="hud">
        <span>HI {pad(best)}</span>
        <span>{pad(score)}</span>
      </div>
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        onPointerDown={(e) => { e.preventDefault(); jump(); }}
      />
      <div className="help">
        <kbd>Spatie</kbd> / <kbd>↑</kbd> springen &nbsp;·&nbsp; <kbd>↓</kbd> bukken &nbsp;·&nbsp; of tik op het scherm
      </div>
    </div>
  );
}


import * as THREE from "three";

/* ---------------------------------------------------------
   共用資料
--------------------------------------------------------- */
const ELEMENTS = [
  { id: "mg", name: "鎂 Mg²⁺", color: 0x8ecae6 },
  { id: "sr", name: "鍶 Sr²⁺", color: 0xffb703 },
  { id: "se", name: "硒 Se",   color: 0xff6b6b },
  { id: "zn", name: "鋅 Zn",   color: 0x9d4edd },
  { id: "ca", name: "鈣 Ca²⁺", color: 0x52b788 },
];

const state = {
  pumped: false,
  quiz1Ok: false,
  collected: [],
  fed: [],
  activation: 0,       // 0..1
  finalEmissivity: 0,
  thermalMode: false,
};

const STAGE_ORDER = ["start", "story", "level1", "level2", "level3", "ar", "complete"];
const DOT_MAP = { start: "start", story: "start", level1: "level1", level2: "level2", level3: "level3", ar: "ar", complete: "complete" };

/* ---------------------------------------------------------
   畫面切換
--------------------------------------------------------- */
function goto(name) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  const el = document.getElementById("screen-" + name);
  if (!el) return;
  el.classList.add("active");
  window.scrollTo({ top: 0, behavior: "smooth" });
  updateDots(name);
  onEnterScreen(name);
}

function updateDots(current) {
  const currentDotKey = DOT_MAP[current] || current;
  const order = ["start", "level1", "level2", "level3", "ar", "complete"];
  const idx = order.indexOf(currentDotKey);
  document.querySelectorAll("#stage-dots .dot").forEach(dot => {
    const stage = dot.dataset.stage;
    const i = order.indexOf(stage);
    dot.classList.toggle("current", stage === currentDotKey);
    dot.classList.toggle("done", i > -1 && i < idx);
  });
}

function onEnterScreen(name) {
  if (name === "level2") initLevel2Scene();
  if (name === "level3") { initLevel3Scene(); runEmissivityTest(); }
  if (name === "complete") fillCertificate();
}

document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-goto]");
  if (t) goto(t.dataset.goto);
});

/* ---------------------------------------------------------
   小測驗元件
--------------------------------------------------------- */
function createQuiz(container, question, options, correctIndex, onCorrect) {
  container.innerHTML = "";
  const q = document.createElement("div");
  q.className = "quiz-q";
  q.textContent = "🧠 小測驗：" + question;
  container.appendChild(q);
  let answered = false;
  options.forEach((opt, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "quiz-opt";
    b.textContent = opt;
    b.addEventListener("click", () => {
      if (answered) return;
      if (i === correctIndex) {
        answered = true;
        b.classList.add("correct");
        onCorrect();
      } else {
        b.classList.add("wrong");
        setTimeout(() => b.classList.remove("wrong"), 700);
      }
    });
    container.appendChild(b);
  });
}

/* ---------------------------------------------------------
   任務一：深海抽水站
--------------------------------------------------------- */
const depthSlider = document.getElementById("depth-slider");
const zoneLabel = document.getElementById("zone-label");
const depthPipe = document.getElementById("depth-pipe");
const btnPump = document.getElementById("btn-pump");
const elementChips = document.getElementById("element-chips");
const btnToLevel2 = document.getElementById("btn-to-level2");

depthSlider.addEventListener("input", () => {
  const d = Number(depthSlider.value);
  const pct = (d / 1000) * 100;
  depthPipe.style.height = pct + "%";
  zoneLabel.style.top = Math.min(pct, 90) + "%";
  zoneLabel.textContent = d < 200 ? `透光層 ${d}m` : `無光層（深層海洋水區）${d}m`;
  btnPump.disabled = d < 200;
});

btnPump.addEventListener("click", () => {
  state.pumped = true;
  elementChips.innerHTML = "";
  ELEMENTS.forEach(e => {
    const chip = document.createElement("span");
    chip.className = "chip collected";
    chip.textContent = "✅ " + e.name;
    elementChips.appendChild(chip);
  });
  state.collected = ELEMENTS.map(e => e.id);
  maybeUnlockLevel2();
});

createQuiz(
  document.getElementById("quiz1"),
  "深層海洋水通常是從水深幾公尺以下抽取的？",
  ["20 公尺", "200 公尺", "2000 公尺", "20000 公尺"],
  1,
  () => { state.quiz1Ok = true; maybeUnlockLevel2(); }
);

function maybeUnlockLevel2() {
  btnToLevel2.disabled = !(state.pumped && state.quiz1Ok);
}

/* ---------------------------------------------------------
   Three.js 蛇紋石晶格場景（共用建構函式）
--------------------------------------------------------- */
function buildLattice() {
  const group = new THREE.Group();
  const positions = [];
  const count = 14;
  for (let i = 0; i < count; i++) {
    const phi = Math.acos(-1 + (2 * i) / count);
    const theta = Math.sqrt(count * Math.PI) * phi;
    const r = 0.9;
    positions.push(new THREE.Vector3(
      r * Math.cos(theta) * Math.sin(phi),
      r * Math.sin(theta) * Math.sin(phi),
      r * Math.cos(phi)
    ));
  }
  const atomGeo = new THREE.IcosahedronGeometry(0.16, 1);
  positions.forEach((p, idx) => {
    const c = ELEMENTS[idx % ELEMENTS.length].color;
    const mat = new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.1 });
    const atom = new THREE.Mesh(atomGeo, mat);
    atom.position.copy(p);
    group.add(atom);
  });
  const bondMat = new THREE.MeshStandardMaterial({ color: 0x556677, roughness: 0.6 });
  for (let i = 0; i < positions.length; i++) {
    for (let j = i + 1; j < positions.length; j++) {
      const d = positions[i].distanceTo(positions[j]);
      if (d < 0.85) group.add(makeBond(positions[i], positions[j], bondMat));
    }
  }
  const shellGeo = new THREE.IcosahedronGeometry(1.25, 1);
  const shellMat = new THREE.MeshStandardMaterial({
    color: 0x2c7da0, emissive: 0x2c7da0, emissiveIntensity: 0.3,
    transparent: true, opacity: 0.18, wireframe: true,
  });
  const shell = new THREE.Mesh(shellGeo, shellMat);
  group.add(shell);
  group.userData.shellMat = shellMat;
  group.rotation.x = 0.35;
  return group;
}

function makeBond(a, b, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(0.035, 0.035, len, 6);
  const bond = new THREE.Mesh(geo, mat);
  bond.position.copy(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5));
  bond.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  return bond;
}

function lerpColor(c1, c2, t) {
  const r1 = (c1 >> 16) & 255, g1 = (c1 >> 8) & 255, b1 = c1 & 255;
  const r2 = (c2 >> 16) & 255, g2 = (c2 >> 8) & 255, b2 = c2 & 255;
  return (Math.round(r1 + (r2 - r1) * t) << 16) | (Math.round(g1 + (g2 - g1) * t) << 8) | Math.round(b1 + (b2 - b1) * t);
}

function setActivation(group, t) {
  const m = group.userData.shellMat;
  const color = lerpColor(0x2c7da0, 0xff6b35, t);
  m.color.setHex(color);
  m.emissive.setHex(color);
  m.emissiveIntensity = 0.3 + t * 1.6;
  m.opacity = 0.18 + t * 0.4;
}

function makeBasicScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 0, 3.2);
  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const dl = new THREE.DirectionalLight(0xffffff, 0.9);
  dl.position.set(2, 3, 4);
  scene.add(dl);
  const group = buildLattice();
  scene.add(group);
  return { renderer, scene, camera, group };
}

function resizeSceneToParent(sceneObj, canvas) {
  const rect = canvas.parentElement.getBoundingClientRect();
  const w = Math.max(rect.width, 1), h = Math.max(rect.height, 1);
  sceneObj.renderer.setSize(w, h, false);
  sceneObj.camera.aspect = w / h;
  sceneObj.camera.updateProjectionMatrix();
}

/* ---- Level 2 scene ---- */
let level2Scene = null;
function initLevel2Scene() {
  if (level2Scene) { renderFeedChips(); return; }
  const canvas = document.getElementById("canvas-level2");
  level2Scene = makeBasicScene(canvas);
  resizeSceneToParent(level2Scene, canvas);
  setActivation(level2Scene.group, state.activation);
  renderFeedChips();
  function loop() {
    level2Scene.group.rotation.y += 0.006;
    level2Scene.renderer.render(level2Scene.scene, level2Scene.camera);
    requestAnimationFrame(loop);
  }
  loop();
}

function renderFeedChips() {
  const wrap = document.getElementById("feed-chips");
  wrap.innerHTML = "";
  ELEMENTS.forEach(e => {
    const chip = document.createElement("span");
    const used = state.fed.includes(e.id);
    chip.className = "chip" + (used ? " used" : "");
    chip.textContent = (used ? "✔ " : "🧪 ") + e.name;
    if (!used) {
      chip.addEventListener("click", (ev) => feedElement(e, chip, ev));
    }
    wrap.appendChild(chip);
  });
  document.getElementById("activation-pct").textContent = Math.round(state.activation * 100) + "%";
}

function feedElement(e, chipEl, ev) {
  state.fed.push(e.id);
  state.activation = state.fed.length / ELEMENTS.length;
  setActivation(level2Scene.group, state.activation);
  flySparkle(chipEl, document.getElementById("canvas-level2"), e.color);
  renderFeedChips();
  if (state.fed.length === ELEMENTS.length) {
    document.getElementById("btn-to-level3").disabled = false;
  }
}

function flySparkle(originEl, targetEl, colorHex) {
  const o = originEl.getBoundingClientRect();
  const t = targetEl.getBoundingClientRect();
  const span = document.createElement("span");
  span.textContent = "✨";
  span.style.cssText = `position:fixed; left:${o.left + o.width/2}px; top:${o.top + o.height/2}px; font-size:22px; z-index:200; pointer-events:none; filter: drop-shadow(0 0 6px #${colorHex.toString(16).padStart(6,"0")});`;
  document.body.appendChild(span);
  const anim = span.animate([
    { transform: "translate(0,0) scale(1)", opacity: 1 },
    { transform: `translate(${t.left + t.width/2 - o.left - o.width/2}px, ${t.top + t.height/2 - o.top - o.height/2}px) scale(0.3)`, opacity: 0.2 },
  ], { duration: 650, easing: "ease-in" });
  anim.onfinish = () => span.remove();
}

/* ---- Level 3 scene ---- */
let level3Scene = null;
function initLevel3Scene() {
  if (level3Scene) return;
  const canvas = document.getElementById("canvas-level3");
  level3Scene = makeBasicScene(canvas);
  resizeSceneToParent(level3Scene, canvas);
  function loop() {
    level3Scene.group.rotation.y += 0.008;
    if (state.thermalMode) {
      const s = 1 + Math.sin(Date.now() / 200) * 0.04;
      level3Scene.group.scale.setScalar(s);
    } else {
      level3Scene.group.scale.setScalar(1);
    }
    level3Scene.renderer.render(level3Scene.scene, level3Scene.camera);
    requestAnimationFrame(loop);
  }
  loop();
}

document.getElementById("btn-thermal").addEventListener("click", () => {
  state.thermalMode = !state.thermalMode;
  document.getElementById("canvas-level3").parentElement.classList.toggle("thermal", state.thermalMode);
});

/* ---- 遠紅外線發射率量表 ---- */
const gaugeArc = document.getElementById("gauge-arc");
const gaugeValueText = document.getElementById("gauge-value");
const gaugeTarget = document.getElementById("gauge-target");
let gaugeTotalLen = 0;

function setupGaugeTarget() {
  gaugeTotalLen = gaugeArc.getTotalLength();
  const v = normEmissivity(0.95);
  const thetaDeg = 180 - 180 * v;
  const theta = (thetaDeg * Math.PI) / 180;
  const cx = 100, cy = 110;
  const rIn = 62, rOut = 98;
  gaugeTarget.setAttribute("x1", cx + rIn * Math.cos(theta));
  gaugeTarget.setAttribute("y1", cy - rIn * Math.sin(theta));
  gaugeTarget.setAttribute("x2", cx + rOut * Math.cos(theta));
  gaugeTarget.setAttribute("y2", cy - rOut * Math.sin(theta));
}
setupGaugeTarget();

function normEmissivity(v) {
  return Math.min(1, Math.max(0, (v - 0.7) / 0.3));
}

function setGauge(value) {
  const norm = normEmissivity(value);
  gaugeArc.style.strokeDashoffset = gaugeTotalLen * (1 - norm);
  gaugeValueText.textContent = value.toFixed(2);
}

function runEmissivityTest() {
  const target = 0.82 + state.activation * 0.16;
  state.finalEmissivity = target;
  const start = performance.now();
  const duration = 1400;
  const resultEl = document.getElementById("level3-result");
  resultEl.textContent = "";
  resultEl.className = "";
  const btnToAr = document.getElementById("btn-to-ar");
  btnToAr.disabled = true;

  function tick(now) {
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    setGauge(target * eased);
    if (p < 1) {
      requestAnimationFrame(tick);
    } else {
      if (target >= 0.95) {
        resultEl.textContent = "🎉 太棒了！超過 0.95，蛇紋石成功活化！";
        resultEl.className = "ok";
        btnToAr.disabled = false;
      } else {
        resultEl.textContent = "還差一點！回蛇紋石工廠把剩下的微量元素都餵給它吧～";
        resultEl.className = "no";
      }
    }
  }
  requestAnimationFrame(tick);
}

/* ---------------------------------------------------------
   任務四：AR 相機
--------------------------------------------------------- */
const arVideo = document.getElementById("ar-video");
const canvasAr = document.getElementById("canvas-ar");
let arScene = null;
let arHasVideo = false;
const arPointerState = { pointers: new Map(), prevPinchDist: null };

document.getElementById("btn-start-camera").addEventListener("click", startAr);

async function startAr() {
  const fallbackEl = document.getElementById("ar-fallback");
  fallbackEl.style.display = "none";
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("no-media");
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    arVideo.srcObject = stream;
    arHasVideo = true;
  } catch (err) {
    arHasVideo = false;
    fallbackEl.style.display = "block";
    fallbackEl.textContent = "📵 無法開啟相機（可能是桌面裝置或未授權），改為顯示 3D 結晶預覽。";
  }
  initArScene();
  document.getElementById("btn-snapshot").style.display = "inline-block";
  document.getElementById("btn-start-camera").disabled = true;
}

function initArScene() {
  if (arScene) return;
  arScene = makeBasicScene(canvasAr);
  setActivation(arScene.group, Math.max(state.activation, state.finalEmissivity >= 0.95 ? 1 : state.activation));
  resizeSceneToParent(arScene, canvasAr);

  canvasAr.addEventListener("pointerdown", onArPointerDown);
  canvasAr.addEventListener("pointermove", onArPointerMove);
  canvasAr.addEventListener("pointerup", onArPointerUp);
  canvasAr.addEventListener("pointercancel", onArPointerUp);
  window.addEventListener("resize", () => resizeSceneToParent(arScene, canvasAr));

  function loop() {
    arScene.group.rotation.y += 0.003;
    arScene.renderer.render(arScene.scene, arScene.camera);
    requestAnimationFrame(loop);
  }
  loop();
}

function onArPointerDown(e) {
  canvasAr.setPointerCapture(e.pointerId);
  arPointerState.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (arPointerState.pointers.size === 2) {
    const pts = [...arPointerState.pointers.values()];
    arPointerState.prevPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }
}

function onArPointerMove(e) {
  if (!arPointerState.pointers.has(e.pointerId)) return;
  const old = arPointerState.pointers.get(e.pointerId);
  const cur = { x: e.clientX, y: e.clientY };

  if (arPointerState.pointers.size === 1) {
    const dx = cur.x - old.x, dy = cur.y - old.y;
    arScene.group.rotation.y += dx * 0.01;
    arScene.group.rotation.x = Math.max(-1.2, Math.min(1.2, arScene.group.rotation.x + dy * 0.01));
  } else if (arPointerState.pointers.size === 2) {
    arPointerState.pointers.set(e.pointerId, cur);
    const pts = [...arPointerState.pointers.values()];
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (arPointerState.prevPinchDist) {
      const factor = dist / arPointerState.prevPinchDist;
      const s = Math.max(0.4, Math.min(2.5, arScene.group.scale.x * factor));
      arScene.group.scale.setScalar(s);
    }
    arPointerState.prevPinchDist = dist;
    return;
  }
  arPointerState.pointers.set(e.pointerId, cur);
}

function onArPointerUp(e) {
  arPointerState.pointers.delete(e.pointerId);
  arPointerState.prevPinchDist = null;
}

document.getElementById("btn-snapshot").addEventListener("click", () => {
  const stage = document.getElementById("ar-stage");
  const rect = stage.getBoundingClientRect();
  const hidden = document.getElementById("hidden-snapshot-canvas");
  hidden.width = rect.width;
  hidden.height = rect.height;
  const ctx = hidden.getContext("2d");
  if (arHasVideo) {
    ctx.drawImage(arVideo, 0, 0, hidden.width, hidden.height);
  } else {
    ctx.fillStyle = "#04182b";
    ctx.fillRect(0, 0, hidden.width, hidden.height);
  }
  ctx.drawImage(canvasAr, 0, 0, hidden.width, hidden.height);
  const dataUrl = hidden.toDataURL("image/png");
  const box = document.getElementById("snapshot-result");
  box.innerHTML = "";
  const img = document.createElement("img");
  img.src = dataUrl;
  box.appendChild(img);
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = "蛇紋石能量結晶.png";
  a.textContent = "⬇️ 下載照片";
  a.className = "btn-secondary";
  a.style.cssText = "display:block;text-align:center;text-decoration:none;";
  box.appendChild(a);
});

/* ---------------------------------------------------------
   證書
--------------------------------------------------------- */
function fillCertificate() {
  document.getElementById("cert-score").textContent = state.finalEmissivity.toFixed(2);
  const name = document.getElementById("name-input").value.trim();
  document.getElementById("cert-name").textContent = "姓名：" + (name || "______________");
}
document.getElementById("name-input").addEventListener("input", fillCertificate);
document.getElementById("btn-restart").addEventListener("click", () => location.reload());

/* ---------------------------------------------------------
   說明 modal
--------------------------------------------------------- */
const infoModal = document.getElementById("info-modal");
document.getElementById("info-btn").addEventListener("click", () => infoModal.classList.add("open"));
document.getElementById("info-close").addEventListener("click", () => infoModal.classList.remove("open"));
infoModal.addEventListener("click", (e) => { if (e.target === infoModal) infoModal.classList.remove("open"); });

/* ---------------------------------------------------------
   視窗縮放
--------------------------------------------------------- */
window.addEventListener("resize", () => {
  if (level2Scene) resizeSceneToParent(level2Scene, document.getElementById("canvas-level2"));
  if (level3Scene) resizeSceneToParent(level3Scene, document.getElementById("canvas-level3"));
});

/* 初始化 */
updateDots("start");

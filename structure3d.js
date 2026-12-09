// =====================================================================
// 3D Structure Viewer (Three.js)
// =====================================================================
// Dua scene: Double Helix + Nukleosom.
// Fitur: OrbitControls (drag/zoom), auto-rotate, snapshot PNG, record WebM.
// =====================================================================

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const BASE_COLORS_3D = {
  A: 0x22c55e,
  T: 0xef4444,
  C: 0x3b82f6,
  G: 0xf59e0b,
  N: 0x9ca3af
};

// =====================================================================
// SEQUENCE STATS & VISUAL HELPERS
// =====================================================================

/** Hitung statistik dasar sequence: count tiap basa, GC%, panjang. */
function computeSeqStats(seq) {
  const counts = { A: 0, T: 0, C: 0, G: 0, N: 0 };
  for (const b of seq) counts[b] = (counts[b] || 0) + 1;
  const len = seq.length;
  const gc = counts.G + counts.C;
  const at = counts.A + counts.T;
  const gcPct = len ? (gc / len) * 100 : 0;
  return { len, counts, gc, at, gcPct };
}

/** GC ratio di window [startFrac, endFrac] (0-1) dari sequence. */
function gcWindowRatio(seq, startFrac, endFrac) {
  if (!seq || seq.length === 0) return 0.5;
  const sStart = Math.max(0, Math.min(1, startFrac));
  const sEnd = Math.max(sStart, Math.min(1, endFrac));
  const startIdx = Math.floor(sStart * seq.length);
  const endIdx = Math.max(startIdx + 1, Math.floor(sEnd * seq.length));
  let gc = 0;
  let total = 0;
  for (let k = startIdx; k < Math.min(endIdx, seq.length); k++) {
    if (seq[k] === "G" || seq[k] === "C") gc++;
    total++;
  }
  return total ? gc / total : 0.5;
}

/**
 * Sprite stats panel: nampilin length, GC%, dan count tiap basa.
 * Selalu menghadap kamera (Three.Sprite).
 */
function makeStatsSprite(stats, title, scale = 28) {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  // Background panel rounded
  ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
  ctx.strokeStyle = "rgba(99, 102, 241, 0.7)";
  ctx.lineWidth = 4;
  const r = 16;
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(canvas.width - r, 0);
  ctx.arcTo(canvas.width, 0, canvas.width, r, r);
  ctx.lineTo(canvas.width, canvas.height - r);
  ctx.arcTo(canvas.width, canvas.height, canvas.width - r, canvas.height, r);
  ctx.lineTo(r, canvas.height);
  ctx.arcTo(0, canvas.height, 0, canvas.height - r, r);
  ctx.lineTo(0, r);
  ctx.arcTo(0, 0, r, 0, r);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Title
  ctx.fillStyle = "#c7d2fe";
  ctx.font = "bold 28px sans-serif";
  ctx.fillText(title, canvas.width / 2, 32);

  // Length & GC%
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 36px sans-serif";
  ctx.fillText(
    `${stats.len} bp · GC ${stats.gcPct.toFixed(1)}%`,
    canvas.width / 2,
    82
  );

  // Counts per basa (warna sesuai BASE_COLORS_3D)
  const colors = { A: "#22c55e", T: "#ef4444", C: "#3b82f6", G: "#f59e0b" };
  const order = ["A", "T", "C", "G"];
  const colW = canvas.width / 4;
  const cy = 150;
  order.forEach((b, i) => {
    const x = colW * i + colW / 2;
    ctx.fillStyle = colors[b];
    ctx.font = "bold 32px sans-serif";
    ctx.fillText(b, x, cy);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "bold 22px monospace";
    ctx.fillText(String(stats.counts[b] || 0), x, cy + 36);
  });

  ctx.fillStyle = "#94a3b8";
  ctx.font = "15px sans-serif";
  ctx.fillText("based on input sequence", canvas.width / 2, 226);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: texture, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale, (scale * 256) / 768, 1);
  return sprite;
}

/**
 * TubeGeometry yang diwarnai per-segment berdasarkan basa di posisi tersebut.
 * Pakai vertex colors — efisien untuk tube panjang.
 * blendFallback = seberapa banyak warna basa di-blend dengan biru fallback (0=warna penuh, 1=biru semua).
 */
function buildSequenceColoredTube(
  points,
  sequence,
  radius = 0.5,
  blendFallback = 0.4
) {
  if (points.length < 2) return new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(points);
  const tubularSegments = Math.max(20, points.length * 4);
  const radialSegments = 8;
  const geom = new THREE.TubeGeometry(
    curve,
    tubularSegments,
    radius,
    radialSegments,
    false
  );

  const colorAttr = new THREE.BufferAttribute(
    new Float32Array(geom.attributes.position.count * 3),
    3
  );

  const fallback = new THREE.Color(0x6366f1);
  const seqLen = Math.max(1, sequence.length);

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const seqIdx = Math.min(seqLen - 1, Math.floor(t * seqLen));
    const base = sequence[seqIdx] || "N";
    const color = new THREE.Color(BASE_COLORS_3D[base] || BASE_COLORS_3D.N);
    color.lerp(fallback, blendFallback);

    for (let j = 0; j <= radialSegments; j++) {
      const idx = i * (radialSegments + 1) + j;
      colorAttr.setXYZ(idx, color.r, color.g, color.b);
    }
  }

  geom.setAttribute("color", colorAttr);

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.3,
    metalness: 0.2
  });

  return new THREE.Mesh(geom, mat);
}

// State per viewer
const viewers = {
  helix: null,
  nucleosome: null,
  chromosome: null,
  compaction: null
};

// Filename context
let currentSciName = "sequence";
let currentSequence = "";

// =====================================================================
// FORM HANDLING
// =====================================================================

const form = document.getElementById("structure3dForm");
const errorBox = document.getElementById("struct3dErrorBox");
const results = document.getElementById("struct3dResults");
const titleEl = document.getElementById("struct3dTitle");
const subtitleEl = document.getElementById("struct3dSubtitle");
const exampleBtn = document.getElementById("struct3dExampleBtn");
const clearBtn = document.getElementById("struct3dClearBtn");

form.addEventListener("submit", (e) => {
  e.preventDefault();
  generate3D();
});

exampleBtn.addEventListener("click", () => {
  document.getElementById("struct3dSciName").value = "Homo sapiens";
  document.getElementById("struct3dCommon").value = "Manusia";
  document.getElementById("struct3dSequence").value =
    "ATCGATCGTAGCTAGCATCGATCGTAGCTAGCATCGATCGTAGCTAGCATCGATCG";
});

clearBtn.addEventListener("click", () => {
  form.reset();
  results.hidden = true;
  errorBox.hidden = true;
  // Cleanup all viewers
  Object.keys(viewers).forEach((key) => {
    if (viewers[key]) {
      viewers[key].dispose();
      viewers[key] = null;
    }
  });
});

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.hidden = false;
}

function cleanSeqLocal(raw) {
  return raw
    .split(/\r?\n/)
    .filter((l) => !l.startsWith(">"))
    .join("")
    .replace(/\s+/g, "")
    .toUpperCase();
}

function generate3D() {
  errorBox.hidden = true;

  const sciName = document.getElementById("struct3dSciName").value.trim();
  const commonName = document.getElementById("struct3dCommon").value.trim();
  const rawSeq = document.getElementById("struct3dSequence").value;
  const cleaned = cleanSeqLocal(rawSeq);

  if (!sciName) {
    showError("Nama ilmiah wajib diisi.");
    return;
  }
  if (!cleaned) {
    showError("Sequence DNA kosong.");
    return;
  }
  if (!/^[ATCGN]+$/.test(cleaned)) {
    showError("Sequence hanya boleh berisi karakter A, T, C, G, N.");
    return;
  }

  // Limit 80 bp untuk performa rendering 3D
  const VIS_LIMIT = 80;
  const seq = cleaned.slice(0, VIS_LIMIT);
  const truncated = cleaned.length > VIS_LIMIT;

  currentSciName = sciName.replace(/\s+/g, "_");
  currentSequence = seq;

  titleEl.textContent = sciName + (commonName ? ` (${commonName})` : "");
  subtitleEl.textContent =
    `Model 3D · ${seq.length} bp ditampilkan` +
    (truncated ? ` (dipotong dari ${cleaned.length.toLocaleString()} bp)` : "");

  // === Update sequence banner (selalu visible) ===
  const banner = document.getElementById("struct3dSequenceBanner");
  const seqPreview = document.getElementById("struct3dSequencePreview");
  const seqStats = document.getElementById("struct3dSequenceStats");
  if (banner && seqPreview && seqStats) {
    banner.hidden = false;
    // Preview: pertama 60 char, sisanya "..."
    const previewLen = 60;
    seqPreview.textContent =
      seq.length <= previewLen
        ? seq
        : seq.substring(0, previewLen) + " ... " + seq.substring(seq.length - 10);

    const counts = { A: 0, T: 0, C: 0, G: 0, N: 0 };
    for (const b of seq) counts[b] = (counts[b] || 0) + 1;
    const gc = counts.G + counts.C;
    const gcPct = seq.length ? ((gc / seq.length) * 100).toFixed(1) : 0;
    seqStats.innerHTML =
      `<span class="stat-pill">${seq.length} bp</span>` +
      `<span class="stat-pill">GC ${gcPct}%</span>` +
      `<span class="stat-pill a">A: ${counts.A}</span>` +
      `<span class="stat-pill t">T: ${counts.T}</span>` +
      `<span class="stat-pill c">C: ${counts.C}</span>` +
      `<span class="stat-pill g">G: ${counts.G}</span>`;
  }

  // Expose sequence ke global (dipakai viewer3dmol.js untuk mode sequence)
  window.currentStruct3DSequence = seq;
  window.currentStruct3DSciName = sciName;
  window.currentStruct3DCommonName = commonName;
  // Trigger custom event biar viewer3dmol bisa auto-load kalau lagi di mode sequence
  document.dispatchEvent(
    new CustomEvent("struct3d:sequence-updated", {
      detail: { seq, sciName, commonName }
    })
  );

  results.hidden = false;

  // Cleanup existing viewers sebelum bikin baru
  Object.keys(viewers).forEach((key) => {
    if (viewers[key]) viewers[key].dispose();
  });

  // Init keempat viewer
  viewers.helix = createHelixViewer(
    document.getElementById("viewer-helix"),
    seq
  );
  viewers.nucleosome = createNucleosomeViewer(
    document.getElementById("viewer-nucleosome"),
    seq
  );
  viewers.chromosome = createChromosomeViewer(
    document.getElementById("viewer-chromosome"),
    seq
  );
  viewers.compaction = createCompactionViewer(
    document.getElementById("viewer-compaction"),
    seq
  );

  results.scrollIntoView({ behavior: "smooth", block: "start" });
}

// =====================================================================
// VIEWER FACTORY (shared infra)
// =====================================================================

function createBaseViewer(container, buildScene) {
  // Bersihkan container
  container.innerHTML = "";

  const width = container.clientWidth || 800;
  const height = container.clientHeight || 520;

  const scene = new THREE.Scene();
  scene.background = null; // pakai background CSS

  const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 2000);
  camera.position.set(0, 0, 80);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true // wajib untuk snapshot PNG
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(width, height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  // Lighting
  const ambient = new THREE.AmbientLight(0xffffff, 0.5);
  scene.add(ambient);
  const dir1 = new THREE.DirectionalLight(0xffffff, 0.8);
  dir1.position.set(50, 50, 50);
  scene.add(dir1);
  const dir2 = new THREE.DirectionalLight(0xa5b4fc, 0.4);
  dir2.position.set(-50, -30, -50);
  scene.add(dir2);

  // Bangun objek scene — buildScene return scene radius (untuk preset positioning)
  const root = new THREE.Group();
  scene.add(root);
  const sceneRadius = buildScene(root, camera) || 60;

  // Simpan posisi awal kamera (untuk reset)
  const initialCameraPos = camera.position.clone();
  const initialTarget = new THREE.Vector3(0, 0, 0);

  // Controls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 10;
  controls.maxDistance = 500;

  // State
  const state = {
    autoRotate: true,
    autoRotateSpeed: 0.4, // radian per second
    isRecording: false,
    isCameraAnimating: false,
    rafId: 0,
    sceneRadius
  };

  // Resize handler
  const onResize = () => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w === 0 || h === 0) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  const ro = new ResizeObserver(onResize);
  ro.observe(container);

  // Animation loop
  const clock = new THREE.Clock();
  const animate = () => {
    state.rafId = requestAnimationFrame(animate);
    const delta = clock.getDelta();
    if (state.autoRotate) {
      root.rotation.y += state.autoRotateSpeed * delta;
    }
    controls.update();
    renderer.render(scene, camera);
  };
  animate();

  // === View presets ===
  // Posisi kamera (relatif ke origin) untuk tiap preset.
  // Dinormalisasi pakai sceneRadius supaya pas untuk berbagai ukuran objek.
  const presetPositions = () => {
    const r = state.sceneRadius;
    return {
      front: new THREE.Vector3(0, 0, r),
      side: new THREE.Vector3(r, 0, 0),
      top: new THREE.Vector3(0, r, 0.001), // sedikit offset z biar OrbitControls gak nge-flip
      iso: new THREE.Vector3(r * 0.65, r * 0.45, r * 0.65),
      reset: initialCameraPos.clone()
    };
  };

  /**
   * Animate kamera pindah ke posisi target dalam durationMs.
   * Pakai easing cubic biar smooth.
   */
  function animateCameraTo(targetPos, durationMs = 800) {
    return new Promise((resolve) => {
      state.isCameraAnimating = true;
      const startPos = camera.position.clone();
      const start = performance.now();

      const tick = () => {
        const elapsed = performance.now() - start;
        const t = Math.min(1, elapsed / durationMs);
        // Cubic ease in-out
        const eased =
          t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        camera.position.lerpVectors(startPos, targetPos, eased);
        camera.lookAt(controls.target);

        if (t < 1) {
          requestAnimationFrame(tick);
        } else {
          state.isCameraAnimating = false;
          resolve();
        }
      };
      tick();
    });
  }

  return {
    scene,
    camera,
    renderer,
    root,
    controls,
    state,
    setView(preset) {
      const positions = presetPositions();
      const target = positions[preset];
      if (!target) return Promise.resolve();
      // Reset orbit target ke origin
      controls.target.set(0, 0, 0);
      return animateCameraTo(target, 700);
    },
    dispose() {
      cancelAnimationFrame(state.rafId);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      // Hapus geometri & material di dalam root
      root.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      if (renderer.domElement && renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    },
    snapshot(filename) {
      // Render dulu untuk pastiin frame terbaru
      renderer.render(scene, camera);
      const dataURL = renderer.domElement.toDataURL("image/png");
      const link = document.createElement("a");
      link.download = filename;
      link.href = dataURL;
      link.click();
    },
    /**
     * Record WebM video untuk durasi tertentu (detik).
     * Saat record, auto-rotate dipaksa nyala biar ada gerakan.
     */
    async record(durationSec, filename, onStatusChange) {
      if (state.isRecording) return;
      state.isRecording = true;

      const stream = renderer.domElement.captureStream(30); // 30 fps
      // Cari mime type yang didukung
      const mimeCandidates = [
        "video/webm;codecs=vp9",
        "video/webm;codecs=vp8",
        "video/webm"
      ];
      let mimeType = "";
      for (const m of mimeCandidates) {
        if (MediaRecorder.isTypeSupported(m)) {
          mimeType = m;
          break;
        }
      }
      if (!mimeType) {
        state.isRecording = false;
        throw new Error(
          "Browser ini tidak mendukung perekaman WebM. Coba pakai Chrome/Edge/Firefox terbaru."
        );
      }

      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 8_000_000
      });
      const chunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const wasAutoRotate = state.autoRotate;
      state.autoRotate = true; // pastikan ada gerakan

      const startTime = performance.now();
      const updateStatus = () => {
        if (!state.isRecording) return;
        const elapsed = (performance.now() - startTime) / 1000;
        const remaining = Math.max(0, durationSec - elapsed);
        onStatusChange &&
          onStatusChange(
            `<span class="recording-dot"></span>Merekam ${elapsed.toFixed(
              1
            )}s / ${durationSec}s · sisa ${remaining.toFixed(1)}s`
          );
        if (state.isRecording) {
          requestAnimationFrame(updateStatus);
        }
      };

      return new Promise((resolve, reject) => {
        recorder.onstop = () => {
          state.isRecording = false;
          state.autoRotate = wasAutoRotate;

          const blob = new Blob(chunks, { type: mimeType });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.download = filename;
          link.href = url;
          link.click();
          // Bersihkan URL setelah delay singkat
          setTimeout(() => URL.revokeObjectURL(url), 1000);

          const sizeMB = (blob.size / 1024 / 1024).toFixed(2);
          resolve({ size: sizeMB, mimeType });
        };
        recorder.onerror = (e) => {
          state.isRecording = false;
          state.autoRotate = wasAutoRotate;
          reject(e);
        };

        recorder.start();
        updateStatus();
        setTimeout(() => {
          if (recorder.state === "recording") recorder.stop();
        }, durationSec * 1000);
      });
    },
    /**
     * Cinematic Tour: rekam video sambil pindah kamera ke beberapa angle.
     * Default: front → iso → side → top → iso (kembali). Auto-rotate dimatikan
     * supaya gerakan kamera-nya yang jadi fokus.
     */
    async cinematicTour(durationSec, filename, onStatusChange) {
      if (state.isRecording) return;

      const positions = presetPositions();
      // Keyframe sequence — relatif terhadap durasi total
      const keyframes = [
        { pos: positions.front, label: "Tampak Depan" },
        { pos: positions.iso, label: "Tampak 3/4" },
        { pos: positions.side, label: "Tampak Samping" },
        { pos: positions.top, label: "Tampak Atas" },
        { pos: positions.iso, label: "Tampak 3/4" }
      ];
      const segmentMs = (durationSec * 1000) / (keyframes.length - 1);

      // Setup recording
      state.isRecording = true;
      const stream = renderer.domElement.captureStream(30);
      const mimeCandidates = [
        "video/webm;codecs=vp9",
        "video/webm;codecs=vp8",
        "video/webm"
      ];
      let mimeType = "";
      for (const m of mimeCandidates) {
        if (MediaRecorder.isTypeSupported(m)) {
          mimeType = m;
          break;
        }
      }
      if (!mimeType) {
        state.isRecording = false;
        throw new Error(
          "Browser ini tidak mendukung perekaman WebM. Coba pakai Chrome/Edge/Firefox terbaru."
        );
      }

      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 8_000_000
      });
      const chunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const wasAutoRotate = state.autoRotate;
      state.autoRotate = false; // gerakan kamera saja, biar smooth
      controls.target.set(0, 0, 0);

      // Mulai dari keyframe pertama
      camera.position.copy(keyframes[0].pos);
      camera.lookAt(controls.target);

      const recordingDone = new Promise((resolve, reject) => {
        recorder.onstop = () => {
          state.isRecording = false;
          state.autoRotate = wasAutoRotate;

          const blob = new Blob(chunks, { type: mimeType });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.download = filename;
          link.href = url;
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);

          const sizeMB = (blob.size / 1024 / 1024).toFixed(2);
          resolve({ size: sizeMB, mimeType });
        };
        recorder.onerror = (e) => {
          state.isRecording = false;
          state.autoRotate = wasAutoRotate;
          reject(e);
        };
      });

      recorder.start();
      const startTime = performance.now();

      // Animate antar keyframe satu per satu
      for (let i = 1; i < keyframes.length; i++) {
        const kf = keyframes[i];
        if (onStatusChange) {
          const elapsed = (performance.now() - startTime) / 1000;
          onStatusChange(
            `<span class="recording-dot"></span>Tour: ${kf.label} · ${elapsed.toFixed(
              1
            )}s / ${durationSec}s`
          );
        }
        await animateCameraTo(kf.pos, segmentMs);
      }

      // Stop recording
      if (recorder.state === "recording") recorder.stop();
      return recordingDone;
    }
  };
}

// =====================================================================
// DOUBLE HELIX SCENE
// =====================================================================

function createHelixViewer(container, seq) {
  return createBaseViewer(container, (root, camera) => {
    buildDoubleHelix(root, seq);

    // Auto-fit kamera berdasarkan panjang sequence
    const totalRise = seq.length * 1.7; // dipakai juga di buildDoubleHelix
    const distance = Math.max(60, totalRise * 0.9);
    camera.position.set(distance * 0.5, 0, distance);
    camera.lookAt(0, 0, 0);
    return distance; // sceneRadius untuk preset
  });
}

function buildDoubleHelix(group, seq) {
  // Parameter helix B-form (skala diperbesar untuk visibilitas)
  const radius = 8; // radius helix
  const rise = 1.7; // jarak vertikal antar bp (skala)
  const turnsPer10 = 10; // 10 bp per turn (Watson-Crick)
  const len = seq.length;
  const totalRise = len * rise;
  const yOffset = -totalRise / 2;

  // Compute posisi untuk tiap bp
  const positions1 = []; // strand 1 (5'→3')
  const positions2 = []; // strand 2 (3'→5')
  const baseData = []; // {p1, p2, base1, base2}

  for (let i = 0; i < len; i++) {
    const angle = (i / turnsPer10) * Math.PI * 2;
    const y = yOffset + i * rise;
    const x1 = Math.cos(angle) * radius;
    const z1 = Math.sin(angle) * radius;
    const x2 = Math.cos(angle + Math.PI) * radius;
    const z2 = Math.sin(angle + Math.PI) * radius;

    positions1.push(new THREE.Vector3(x1, y, z1));
    positions2.push(new THREE.Vector3(x2, y, z2));

    const base1 = seq[i];
    const base2 = complementBase3D(base1);
    baseData.push({
      p1: new THREE.Vector3(x1, y, z1),
      p2: new THREE.Vector3(x2, y, z2),
      base1,
      base2
    });
  }

  // Backbone strand 1 (biru) & strand 2 (ungu) — warna strand tetap solid biar
  // jelas mana yang sense vs antisense; basa-nya yang merepresentasikan sequence.
  group.add(buildBackboneTube(positions1, 0x6366f1));
  group.add(buildBackboneTube(positions2, 0xa855f7));

  // Basa pasangan + ikatan hidrogen
  const sphereGeom = new THREE.SphereGeometry(1.2, 16, 12);
  const cylinderGeom = new THREE.CylinderGeometry(0.18, 0.18, 1, 8);

  for (const bd of baseData) {
    // Sphere basa 1 — ukuran sedikit beda untuk purin (A,G besar) vs pirimidin (T,C kecil)
    const isPurine1 = bd.base1 === "A" || bd.base1 === "G";
    const sphereScale1 = isPurine1 ? 1.15 : 0.9;
    const mat1 = new THREE.MeshStandardMaterial({
      color: BASE_COLORS_3D[bd.base1] || BASE_COLORS_3D.N,
      roughness: 0.4,
      metalness: 0.1
    });
    const s1 = new THREE.Mesh(sphereGeom, mat1);
    s1.scale.setScalar(sphereScale1);
    // Posisi sphere sedikit ke arah center supaya ga overlap sama backbone
    const dir1 = bd.p2.clone().sub(bd.p1).normalize().multiplyScalar(1.5);
    s1.position.copy(bd.p1).add(dir1);
    group.add(s1);

    // Sphere basa 2 (juga purine/pyrimidine sized)
    const isPurine2 = bd.base2 === "A" || bd.base2 === "G";
    const sphereScale2 = isPurine2 ? 1.15 : 0.9;
    const mat2 = new THREE.MeshStandardMaterial({
      color: BASE_COLORS_3D[bd.base2] || BASE_COLORS_3D.N,
      roughness: 0.4,
      metalness: 0.1
    });
    const s2 = new THREE.Mesh(sphereGeom, mat2);
    s2.scale.setScalar(sphereScale2);
    const dir2 = bd.p1.clone().sub(bd.p2).normalize().multiplyScalar(1.5);
    s2.position.copy(bd.p2).add(dir2);
    group.add(s2);

    // Hydrogen bond (cylinder antar dua basa)
    const isGC = bd.base1 === "G" || bd.base1 === "C";
    const bondMat = new THREE.MeshStandardMaterial({
      color: isGC ? 0xcbd5e1 : 0x94a3b8,
      roughness: 0.6,
      metalness: 0.0,
      transparent: true,
      opacity: 0.85
    });
    const start = s1.position.clone();
    const end = s2.position.clone();
    const distance = start.distanceTo(end);
    const cylinder = new THREE.Mesh(cylinderGeom, bondMat);
    cylinder.scale.y = distance;
    // Posisi di tengah, rotasi mengarah ke end
    const midpoint = start.clone().add(end).multiplyScalar(0.5);
    cylinder.position.copy(midpoint);
    cylinder.lookAt(end);
    cylinder.rotateX(Math.PI / 2);
    group.add(cylinder);
  }

  // Stats sprite di samping helix
  const stats = computeSeqStats(seq);
  const statsSprite = makeStatsSprite(stats, "Double Helix · Watson-Crick", 30);
  // Posisi: di samping bawah helix, ngambang
  statsSprite.position.set(radius + 22, -totalRise / 2 - 4, 0);
  group.add(statsSprite);
}

function complementBase3D(b) {
  switch (b) {
    case "A":
      return "T";
    case "T":
      return "A";
    case "C":
      return "G";
    case "G":
      return "C";
    default:
      return "N";
  }
}

function buildBackboneTube(positions, color) {
  if (positions.length < 2) return new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(positions);
  const geom = new THREE.TubeGeometry(curve, positions.length * 4, 0.5, 8, false);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.3,
    metalness: 0.2
  });
  return new THREE.Mesh(geom, mat);
}

// =====================================================================
// NUCLEOSOME SCENE (DNA wrapping histone octamer)
// =====================================================================

function createNucleosomeViewer(container, seq) {
  return createBaseViewer(container, (root, camera) => {
    buildNucleosome(root, seq);
    camera.position.set(45, 25, 45);
    camera.lookAt(0, 0, 0);
    return 50; // sceneRadius untuk preset
  });
}

function buildNucleosome(group, seq) {
  // Histone octamer di tengah (8 protein dimer-pasangan)
  // H2A, H2B, H3, H4 — masing-masing ×2
  const histoneRadius = 8;
  const histoneCenters = buildHistoneOctamer(histoneRadius);
  const histoneColors = [
    0xfca5a5, // H2A pair 1
    0xfca5a5, // H2A pair 2
    0xfde68a, // H2B pair 1
    0xfde68a, // H2B pair 2
    0xa5f3fc, // H3 pair 1
    0xa5f3fc, // H3 pair 2
    0xc4b5fd, // H4 pair 1
    0xc4b5fd  // H4 pair 2
  ];

  const histoneGeom = new THREE.SphereGeometry(3.2, 24, 18);
  histoneCenters.forEach((center, i) => {
    const mat = new THREE.MeshStandardMaterial({
      color: histoneColors[i],
      roughness: 0.5,
      metalness: 0.1
    });
    const sphere = new THREE.Mesh(histoneGeom, mat);
    sphere.position.copy(center);
    group.add(sphere);
  });

  // DNA wrapping ~1.65 turns mengelilingi octamer (146 bp wrapped)
  // Pakai super-helix: helix kecil yang melilit di permukaan octamer.
  const wrapTurns = 1.65;
  const wrappedBP = Math.min(seq.length, 146);
  const linkerBP = Math.max(0, seq.length - wrappedBP);

  const wrapPoints = [];
  const baseData = [];

  // Wrapping path: spiral mengelilingi sumbu Y
  for (let i = 0; i < wrappedBP; i++) {
    const t = i / (wrappedBP - 1);
    const angle = t * wrapTurns * Math.PI * 2;
    // Tinggi naik linear sepanjang oktamer
    const y = (t - 0.5) * 11; // tinggi total 11 unit
    const r = histoneRadius + 1.5; // radius DNA path = histone + sedikit jarak
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    const p = new THREE.Vector3(x, y, z);
    wrapPoints.push(p);
    baseData.push({ pos: p, base: seq[i] });
  }

  // Linker DNA: lurus keluar dari kedua ujung
  if (linkerBP > 0) {
    // Bagi linker jadi 2 — sebelum & sesudah wrap
    const halfLinker = Math.floor(linkerBP / 2);
    const exitPoint = wrapPoints[wrapPoints.length - 1];
    const exitDir = exitPoint
      .clone()
      .sub(wrapPoints[wrapPoints.length - 2])
      .normalize();
    for (let i = 1; i <= halfLinker; i++) {
      const p = exitPoint.clone().add(exitDir.clone().multiplyScalar(i * 1.5));
      wrapPoints.push(p);
      baseData.push({ pos: p, base: seq[wrappedBP + i - 1] || "N" });
    }

    // Linker masuk (sebelum wrap)
    const entryPoint = wrapPoints[0];
    const entryDir = entryPoint
      .clone()
      .sub(wrapPoints[1])
      .normalize();
    for (let i = halfLinker; i < linkerBP; i++) {
      const p = entryPoint
        .clone()
        .add(entryDir.clone().multiplyScalar((i - halfLinker + 1) * 1.5));
      wrapPoints.unshift(p);
      baseData.unshift({ pos: p, base: seq[wrappedBP + i] || "N" });
    }
  }

  // Backbone tube DIWARNAI per-segment sesuai basa input — beda sequence,
  // beda corak warna pita DNA-nya.
  const tubeSeq = baseData.map((d) => d.base).join("");
  group.add(buildSequenceColoredTube(wrapPoints, tubeSeq, 0.7, 0.35));

  // Basa sebagai sphere kecil di sepanjang DNA path (sample tiap 3 bp biar gak terlalu rame)
  const sampleEvery = 3;
  const baseGeom = new THREE.SphereGeometry(0.9, 12, 10);
  baseData.forEach((bd, i) => {
    if (i % sampleEvery !== 0) return;
    const mat = new THREE.MeshStandardMaterial({
      color: BASE_COLORS_3D[bd.base] || BASE_COLORS_3D.N,
      roughness: 0.4,
      metalness: 0.1
    });
    const sphere = new THREE.Mesh(baseGeom, mat);
    sphere.position.copy(bd.pos);
    group.add(sphere);
  });

  // Stats sprite — gantikan label "Histone Octamer"
  const stats = computeSeqStats(seq);
  const statsSprite = makeStatsSprite(stats, "Nukleosom · DNA + Histon", 28);
  statsSprite.position.set(0, -16, 0);
  group.add(statsSprite);
}

function buildHistoneOctamer(r) {
  // 8 sphere disusun seperti oktamer — 2 lapis, masing-masing 4 sphere
  const positions = [];
  const layers = [
    { y: 2.5, count: 4 },
    { y: -2.5, count: 4 }
  ];
  for (const layer of layers) {
    for (let i = 0; i < layer.count; i++) {
      const angle = (i / layer.count) * Math.PI * 2 + (layer.y > 0 ? 0 : Math.PI / 4);
      const lr = r * 0.55;
      positions.push(
        new THREE.Vector3(Math.cos(angle) * lr, layer.y, Math.sin(angle) * lr)
      );
    }
  }
  return positions;
}

function makeLabelSprite(text, scale = 16) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "rgba(0,0,0,0)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = "bold 48px sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "rgba(0,0,0,0.7)";
  ctx.lineWidth = 6;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.strokeText(text, canvas.width / 2, canvas.height / 2);
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: texture, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale, scale / 4, 1);
  return sprite;
}

// =====================================================================
// CHROMOSOME METAPHASE SCENE
// =====================================================================
// Bentuk-X klasik: 2 sister chromatid bergabung di sentromer.
// Tiap chromatid dirender pakai banyak sphere overlap ("meta-blob") biar
// terlihat padat dan organik, bukan ellipsoid mulus.

function createChromosomeViewer(container, seq) {
  return createBaseViewer(container, (root, camera) => {
    buildChromosome(root, seq);
    camera.position.set(0, 0, 70);
    camera.lookAt(0, 0, 0);
    return 70;
  });
}

function buildChromosome(group, seq) {
  const stats = computeSeqStats(seq);
  const gcRatio = stats.gcPct / 100;

  // Skala arm proporsional ke panjang sequence:
  // <20 bp → arm pendek, ≥80 bp → arm penuh.
  const lenFactor = Math.min(1, Math.max(0.4, seq.length / 80));
  const armSizeX = 14 * lenFactor;
  const armSizeY = 22 * lenFactor;

  // Bangun 2 sister chromatid (kiri & kanan) — pola GC banding identik.
  buildChromatidArm(group, seq, -1, armSizeX, armSizeY); // kiri
  buildChromatidArm(group, seq, 1, armSizeX, armSizeY); // kanan

  // Sentromer: pinch di tengah
  const centromere = new THREE.Mesh(
    new THREE.SphereGeometry(2.2 * lenFactor, 32, 24),
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.3,
      metalness: 0.4,
      emissive: 0x0f172a,
      emissiveIntensity: 0.3
    })
  );
  group.add(centromere);

  // Stats sprite: full info bukan cuma GC%
  const statsSprite = makeStatsSprite(
    stats,
    `Kromosom Metafase · ${(gcRatio * 100).toFixed(1)}% GC`,
    32
  );
  statsSprite.position.set(0, -armSizeY - 10, 0);
  group.add(statsSprite);
}

/**
 * Bangun 2 lengan (atas & bawah) untuk satu chromatid.
 * GC banding diterapkan: tiap segment lengan diwarnai sesuai GC% lokal
 * di window sequence yang sesuai. Arm atas (p arm) lihat paruh PERTAMA
 * sequence (0..0.5), arm bawah (q arm) lihat paruh KEDUA (0.5..1).
 * Dua sister chromatid (kiri & kanan) punya pola identik.
 */
function buildChromatidArm(group, seq, direction, armSizeX, armSizeY) {
  const colorAT = new THREE.Color(0xec4899); // AT-rich → magenta
  const colorGC = new THREE.Color(0x6366f1); // GC-rich → biru
  const sphereGeom = new THREE.SphereGeometry(2.6, 16, 12);

  for (let armIdx = 0; armIdx < 2; armIdx++) {
    const ySign = armIdx === 0 ? 1 : -1;
    const tip = new THREE.Vector3(direction * armSizeX, ySign * armSizeY, 0);
    const segments = 18;
    // Mapping ke sequence: arm atas = paruh 1, arm bawah = paruh 2
    const seqStart = armIdx === 0 ? 0 : 0.5;

    for (let i = 0; i < segments; i++) {
      const t = i / (segments - 1);
      const x = tip.x * t;
      const y = tip.y * t;
      // Jitter dikurangi (1.2 → 0.7) biar pola GC banding-nya kelihatan jelas
      const jx = (Math.random() - 0.5) * 0.7;
      const jy = (Math.random() - 0.5) * 0.5;
      const jz = (Math.random() - 0.5) * 0.7;

      // GC ratio di window sequence yang sesuai dengan posisi sphere ini
      const startFrac = seqStart + (t * 0.5);
      const endFrac = seqStart + ((i + 1) / segments) * 0.5;
      const localGC = gcWindowRatio(seq, startFrac, endFrac);
      const color = colorAT.clone().lerp(colorGC, localGC);

      const sphere = new THREE.Mesh(
        sphereGeom,
        new THREE.MeshStandardMaterial({
          color,
          roughness: 0.55,
          metalness: 0.15
        })
      );
      sphere.position.set(x + jx, y + jy, jz);
      const taper = 1 - 0.4 * t;
      sphere.scale.setScalar(taper);
      group.add(sphere);
    }

    // Cap di ujung lengan — warnanya pakai GC ratio di tip
    const tipGC = gcWindowRatio(seq, seqStart + 0.45, seqStart + 0.5);
    const tipColor = colorAT.clone().lerp(colorGC, tipGC);
    const tipCap = new THREE.Mesh(
      new THREE.SphereGeometry(2.0, 24, 18),
      new THREE.MeshStandardMaterial({
        color: tipColor,
        roughness: 0.5,
        metalness: 0.15
      })
    );
    tipCap.position.copy(tip);
    group.add(tipCap);
  }
}

// =====================================================================
// COMPACTION PROGRESSIVE SCENE
// =====================================================================
// 4 tahap struktur DNA berjajar horizontal dengan label dan panah:
//   Helix → Nukleosom → Solenoid 30nm → Kromosom
// Skala dipilih supaya tiap stage terlihat jelas dalam frame yang sama.

function createCompactionViewer(container, seq) {
  return createBaseViewer(container, (root, camera) => {
    buildCompactionStages(root, seq);
    // Posisi kamera lebih tinggi & jauh karena scene-nya lebar
    camera.position.set(0, 25, 110);
    camera.lookAt(0, 0, 0);
    return 110;
  });
}

function buildCompactionStages(group, seq) {
  const stats = computeSeqStats(seq);

  // Stats sprite di atas scene
  const headerSprite = makeStatsSprite(
    stats,
    `Kompaksi DNA · ${stats.len} bp · GC ${stats.gcPct.toFixed(1)}%`,
    34
  );
  headerSprite.position.set(0, 28, 0);
  group.add(headerSprite);

  // Posisi X tiap stage (berjajar)
  const stageSpacing = 36;
  const stages = [
    { x: -stageSpacing * 1.5, label: "1. Double Helix", builder: buildMiniHelix },
    { x: -stageSpacing * 0.5, label: "2. Nukleosom", builder: buildMiniNucleosome },
    { x: stageSpacing * 0.5, label: "3. Serat 30 nm", builder: buildMiniSolenoid },
    { x: stageSpacing * 1.5, label: "4. Kromosom", builder: buildMiniChromosome }
  ];

  for (const stage of stages) {
    const stageGroup = new THREE.Group();
    stageGroup.position.x = stage.x;
    stage.builder(stageGroup, seq);
    group.add(stageGroup);

    // Label di bawah
    const label = makeLabelSprite(stage.label, 22);
    label.position.set(stage.x, -22, 0);
    group.add(label);
  }

  // Panah penghubung antar stage
  for (let i = 0; i < stages.length - 1; i++) {
    const startX = stages[i].x + 12;
    const endX = stages[i + 1].x - 12;
    const arrow = buildHorizontalArrow(startX, endX, 0xfbbf24);
    arrow.position.y = 0;
    group.add(arrow);
  }
}

/** Mini double helix (10 bp aja) untuk stage 1 */
function buildMiniHelix(group, seq) {
  const radius = 3;
  const rise = 0.9;
  const turnsPer10 = 10;
  const len = 12;
  const yOffset = -(len * rise) / 2;

  const positions1 = [];
  const positions2 = [];
  for (let i = 0; i < len; i++) {
    const angle = (i / turnsPer10) * Math.PI * 2;
    const y = yOffset + i * rise;
    positions1.push(
      new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
    );
    positions2.push(
      new THREE.Vector3(
        Math.cos(angle + Math.PI) * radius,
        y,
        Math.sin(angle + Math.PI) * radius
      )
    );
  }

  // Backbone
  group.add(buildMiniTube(positions1, 0x6366f1, 0.25));
  group.add(buildMiniTube(positions2, 0xa855f7, 0.25));

  // Basa kecil sebagai sphere
  const sphereGeom = new THREE.SphereGeometry(0.5, 12, 10);
  for (let i = 0; i < len; i++) {
    const base = seq[i % seq.length] || "N";
    const compl = complementBase3D(base);
    const m1 = new THREE.MeshStandardMaterial({
      color: BASE_COLORS_3D[base] || BASE_COLORS_3D.N,
      roughness: 0.4
    });
    const m2 = new THREE.MeshStandardMaterial({
      color: BASE_COLORS_3D[compl] || BASE_COLORS_3D.N,
      roughness: 0.4
    });
    const dir1 = positions2[i].clone().sub(positions1[i]).normalize().multiplyScalar(0.6);
    const s1 = new THREE.Mesh(sphereGeom, m1);
    s1.position.copy(positions1[i]).add(dir1);
    group.add(s1);
    const dir2 = positions1[i].clone().sub(positions2[i]).normalize().multiplyScalar(0.6);
    const s2 = new THREE.Mesh(sphereGeom, m2);
    s2.position.copy(positions2[i]).add(dir2);
    group.add(s2);
  }
}

/** Mini nukleosom — DNA wrap 1 octamer histon */
function buildMiniNucleosome(group, seq) {
  // Histone octamer (8 sphere)
  const histoneRadius = 3.2;
  const histoneGeom = new THREE.SphereGeometry(1.4, 18, 14);
  const colors = [0xfca5a5, 0xfde68a, 0xa5f3fc, 0xc4b5fd];
  const layers = [
    { y: 1.0, count: 4 },
    { y: -1.0, count: 4 }
  ];
  for (const layer of layers) {
    for (let i = 0; i < layer.count; i++) {
      const angle =
        (i / layer.count) * Math.PI * 2 + (layer.y > 0 ? 0 : Math.PI / 4);
      const lr = histoneRadius * 0.55;
      const sphere = new THREE.Mesh(
        histoneGeom,
        new THREE.MeshStandardMaterial({
          color: colors[i % 4],
          roughness: 0.5
        })
      );
      sphere.position.set(
        Math.cos(angle) * lr,
        layer.y,
        Math.sin(angle) * lr
      );
      group.add(sphere);
    }
  }

  // DNA wrap (super-helix) — diwarnai per-segment dari sequence input
  const wrapTurns = 1.65;
  const wrappedPoints = [];
  for (let i = 0; i < 80; i++) {
    const t = i / 79;
    const angle = t * wrapTurns * Math.PI * 2;
    const y = (t - 0.5) * 4.5;
    const r = histoneRadius + 0.8;
    wrappedPoints.push(
      new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r)
    );
  }
  // Pakai sequence-colored tube — beda input, beda corak warna
  group.add(buildSequenceColoredTube(wrappedPoints, seq || "N", 0.35, 0.4));
}

/** Mini solenoid — beberapa nukleosom ditumpuk dalam helix kedua */
function buildMiniSolenoid(group, seq) {
  const turns = 2;
  const beadsPerTurn = 6;
  const totalBeads = turns * beadsPerTurn;
  const helixR = 4.5;
  const helixHeight = 14;

  const beadGeom = new THREE.SphereGeometry(1.4, 18, 14);
  const colors = [0xfca5a5, 0xfde68a, 0xa5f3fc, 0xc4b5fd];

  // Path super-helix untuk DNA yang melilit semua nukleosom
  const dnaPath = [];

  for (let i = 0; i < totalBeads; i++) {
    const t = i / (totalBeads - 1);
    const angle = t * turns * Math.PI * 2;
    const x = Math.cos(angle) * helixR;
    const y = (t - 0.5) * helixHeight;
    const z = Math.sin(angle) * helixR;

    const bead = new THREE.Mesh(
      beadGeom,
      new THREE.MeshStandardMaterial({
        color: colors[i % 4],
        roughness: 0.5
      })
    );
    bead.position.set(x, y, z);
    group.add(bead);

    dnaPath.push(new THREE.Vector3(x, y, z));
  }

  // DNA tube melalui semua bead — diwarnai sesuai sequence input
  if (dnaPath.length >= 2) {
    group.add(buildSequenceColoredTube(dnaPath, seq || "N", 0.3, 0.4));
  }
}

/** Mini chromosome — bentuk-X compact dengan GC banding & ukuran proporsional */
function buildMiniChromosome(group, seq) {
  const colorAT = new THREE.Color(0xec4899);
  const colorGC = new THREE.Color(0x6366f1);

  // Skala proporsional (sequence pendek → kromosom lebih kecil)
  const lenFactor = Math.min(1, Math.max(0.5, seq.length / 80));
  const armX = 6 * lenFactor;
  const armY = 9 * lenFactor;

  const sphereGeom = new THREE.SphereGeometry(1.0, 16, 12);
  // 4 arm: top-left, top-right (atas = paruh 1 sequence)
  //         bottom-left, bottom-right (bawah = paruh 2 sequence)
  const arms = [
    { dx: -1, dy: 1, seqStart: 0 },
    { dx: 1, dy: 1, seqStart: 0 },
    { dx: -1, dy: -1, seqStart: 0.5 },
    { dx: 1, dy: -1, seqStart: 0.5 }
  ];
  for (const a of arms) {
    const tip = new THREE.Vector3(a.dx * armX, a.dy * armY, 0);
    const segments = 14;
    for (let i = 0; i < segments; i++) {
      const t = i / (segments - 1);
      const x = tip.x * t + (Math.random() - 0.5) * 0.4;
      const y = tip.y * t + (Math.random() - 0.5) * 0.3;
      const z = (Math.random() - 0.5) * 0.4;
      const taper = 1 - 0.35 * t;

      const startFrac = a.seqStart + t * 0.5;
      const endFrac = a.seqStart + ((i + 1) / segments) * 0.5;
      const localGC = gcWindowRatio(seq, startFrac, endFrac);
      const color = colorAT.clone().lerp(colorGC, localGC);

      const sphere = new THREE.Mesh(
        sphereGeom,
        new THREE.MeshStandardMaterial({
          color,
          roughness: 0.55
        })
      );
      sphere.position.set(x, y, z);
      sphere.scale.setScalar(taper);
      group.add(sphere);
    }
  }

  // Sentromer
  const centromere = new THREE.Mesh(
    new THREE.SphereGeometry(0.9 * lenFactor, 24, 18),
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.3,
      metalness: 0.4
    })
  );
  group.add(centromere);
}

function buildMiniTube(positions, color, radius) {
  if (positions.length < 2) return new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(positions);
  const geom = new THREE.TubeGeometry(curve, positions.length * 4, radius, 8, false);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.3,
    metalness: 0.2
  });
  return new THREE.Mesh(geom, mat);
}

/** Panah horizontal untuk antar stage */
function buildHorizontalArrow(x1, x2, color) {
  const group = new THREE.Group();
  const length = x2 - x1;
  if (length <= 0) return group;

  // Shaft
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.15, length - 1.5, 8),
    new THREE.MeshStandardMaterial({ color, roughness: 0.4 })
  );
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = x1 + (length - 1.5) / 2;
  group.add(shaft);

  // Arrow head
  const head = new THREE.Mesh(
    new THREE.ConeGeometry(0.5, 1.5, 12),
    new THREE.MeshStandardMaterial({ color, roughness: 0.4 })
  );
  head.rotation.z = -Math.PI / 2;
  head.position.x = x2;
  group.add(head);

  return group;
}

// =====================================================================
// VIEWER ACTIONS (snapshot, record, toggle rotate)
// =====================================================================

document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const action = btn.dataset.action;
  const target = btn.dataset.target;
  if (!target) return;
  const viewer = viewers[target];
  if (!viewer) return;

  if (action === "toggle-rotate") {
    viewer.state.autoRotate = !viewer.state.autoRotate;
    btn.textContent = viewer.state.autoRotate
      ? "⏸ Auto-rotate"
      : "▶ Auto-rotate";
    return;
  }

  if (action === "snapshot") {
    const filename = `struktur3d_${currentSciName}_${target}_${timestamp()}.png`;
    viewer.snapshot(filename);
    setStatus(target, `📸 PNG tersimpan: ${filename}`, "success");
    return;
  }

  if (action === "view-preset") {
    const preset = btn.dataset.preset;
    if (!preset) return;
    // Update active state pada button siblings
    const toolbar = btn.closest(".viewer-toolbar");
    if (toolbar) {
      toolbar.querySelectorAll(".btn-preset").forEach((b) =>
        b.classList.remove("active")
      );
      btn.classList.add("active");
    }
    // Matiin auto-rotate biar user lihat preset-nya
    viewer.state.autoRotate = false;
    const rotateBtn = document.querySelector(
      `[data-action="toggle-rotate"][data-target="${target}"]`
    );
    if (rotateBtn) rotateBtn.textContent = "▶ Auto-rotate";
    viewer.setView(preset);
    return;
  }

  if (action === "record") {
    handleRecord(viewer, target, btn);
    return;
  }

  if (action === "cinematic") {
    handleCinematic(viewer, target, btn);
    return;
  }
});

async function handleRecord(viewer, target, btn) {
  if (viewer.state.isRecording) return;
  const durationSelect = document.querySelector(
    `.viewer-duration[data-target="${target}"]`
  );
  const duration = parseInt(durationSelect.value, 10);
  const filename = `struktur3d_${currentSciName}_${target}_rotate_${duration}s_${timestamp()}.webm`;

  btn.disabled = true;
  const originalText = btn.textContent;
  btn.textContent = "⏺ Recording...";
  setStatus(target, `Memulai rekaman ${duration} detik...`, "recording");

  try {
    const result = await viewer.record(duration, filename, (msg) => {
      setStatus(target, msg, "recording");
    });
    setStatus(
      target,
      `✅ Video tersimpan: ${filename} (${result.size} MB, ${result.mimeType})`,
      "success"
    );
  } catch (err) {
    setStatus(target, `❌ Gagal merekam: ${err.message}`, "");
  } finally {
    btn.disabled = false;
    btn.textContent = originalText;
  }
}

async function handleCinematic(viewer, target, btn) {
  if (viewer.state.isRecording) return;
  const durationSelect = document.querySelector(
    `.viewer-duration[data-target="${target}"]`
  );
  const duration = parseInt(durationSelect.value, 10);
  const filename = `struktur3d_${currentSciName}_${target}_cinematic_${duration}s_${timestamp()}.webm`;

  btn.disabled = true;
  const originalText = btn.textContent;
  btn.textContent = "⏺ Tour...";
  setStatus(
    target,
    `Memulai cinematic tour (${duration}s) — kamera akan berpindah ke beberapa angle...`,
    "recording"
  );

  try {
    const result = await viewer.cinematicTour(duration, filename, (msg) => {
      setStatus(target, msg, "recording");
    });
    setStatus(
      target,
      `✅ Cinematic video tersimpan: ${filename} (${result.size} MB, ${result.mimeType})`,
      "success"
    );
  } catch (err) {
    setStatus(target, `❌ Gagal merekam: ${err.message}`, "");
  } finally {
    btn.disabled = false;
    btn.textContent = originalText;
  }
}

function setStatus(target, html, className) {
  const el = document.getElementById(`status-${target}`);
  if (!el) return;
  el.innerHTML = html;
  el.className = "viewer-status" + (className ? " " + className : "");
}

function timestamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return (
    d.getFullYear() +
    pad(d.getMonth() + 1) +
    pad(d.getDate()) +
    "_" +
    pad(d.getHours()) +
    pad(d.getMinutes()) +
    pad(d.getSeconds())
  );
}
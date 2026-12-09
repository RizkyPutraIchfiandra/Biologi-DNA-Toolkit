// =====================================================================
// 3Dmol.js Atomic-Level Viewer
// =====================================================================
// Loads real PDB structures dari RCSB (Protein Data Bank).
// =====================================================================

(function () {
  let viewer = null;
  let modelLoaded = false;
  let currentStyle = "cartoon";
  let currentColor = "chain";
  let currentPDB = "";
  let currentMode = "sequence"; // "sequence" | "pdb"
  let lastSequenceUsed = ""; // sequence yang terakhir di-render (buat snapshot filename)
  let isSpinning = false;
  let initAttempts = 0;

  function getContainer() {
    return document.getElementById("viewer-atomic");
  }

  function setStatus(html, kind = "") {
    const el = document.getElementById("status-atomic");
    if (!el) return;
    el.innerHTML = html;
    el.className = "viewer-status" + (kind ? " " + kind : "");
  }

  /**
   * Cek apakah 3Dmol library sudah ter-load.
   * 3Dmol expose ke window.$3Dmol.
   */
  function isReady() {
    return typeof window.$3Dmol !== "undefined" && window.$3Dmol.createViewer;
  }

  /**
   * Pastikan struct3dResults section visible — Atomic View bisa dipakai
   * standalone tanpa harus klik Generate Model 3D dulu.
   */
  function ensureResultsVisible() {
    const results = document.getElementById("struct3dResults");
    if (results && results.hidden) {
      results.hidden = false;
      // Set placeholder title kalau form belum di-submit
      const titleEl = document.getElementById("struct3dTitle");
      const subtitleEl = document.getElementById("struct3dSubtitle");
      if (titleEl && titleEl.textContent === "—") {
        titleEl.textContent = "Atomic View Standalone";
      }
      if (subtitleEl && subtitleEl.textContent === "—") {
        subtitleEl.textContent =
          "Memuat real PDB structure dari RCSB Protein Data Bank";
      }
    }
  }

  /**
   * Init viewer kalau belum ada. Container HARUS sudah punya size > 0.
   * Kalau belum visible, auto-show results section dulu, lalu retry dengan delay.
   */
  function ensureViewer() {
    if (!isReady()) {
      setStatus(
        "⏳ 3Dmol.js sedang loading dari CDN... (refresh kalau lebih dari 5 detik)"
      );
      return null;
    }
    const container = getContainer();
    if (!container) {
      setStatus("❌ Container viewer-atomic tidak ditemukan di DOM.");
      return null;
    }

    // Pastikan parent section visible
    ensureResultsVisible();

    if (container.clientWidth === 0 || container.clientHeight === 0) {
      // Container masih 0 setelah show — return null, caller akan retry
      return null;
    }

    if (viewer) {
      viewer.clear();
      return viewer;
    }

    try {
      viewer = window.$3Dmol.createViewer(container, {
        backgroundColor: 0x0b1020,
        antialias: true
      });
      // Resize handler
      const ro = new ResizeObserver(() => {
        if (viewer) {
          try {
            viewer.resize();
            viewer.render();
          } catch (e) {
            // ignore
          }
        }
      });
      ro.observe(container);
      return viewer;
    } catch (err) {
      setStatus(`❌ Gagal init viewer: ${err.message}`);
      return null;
    }
  }

  /**
   * Load DNA sequence sebagai PDB B-form (sequence-based mode).
   * Convert ATCG → atomic coordinates lewat dnaToPDB.js, lalu render di 3Dmol.
   */
  async function loadFromSequence() {
    ensureResultsVisible();

    const seq = window.currentStruct3DSequence;
    if (!seq || seq.length < 2) {
      setStatus(
        "⚠ Belum ada sequence. Isi form di atas dan klik Generate Model 3D dulu."
      );
      return;
    }
    if (typeof window.DNAtoPDB === "undefined") {
      setStatus("❌ Generator PDB belum loaded. Refresh halaman.");
      return;
    }

    // Wait for viewer ready
    let attempts = 0;
    let v = ensureViewer();
    while (!v && attempts < 5) {
      setStatus(`⏳ Menyiapkan viewer... (${attempts + 1}/5)`);
      await new Promise((r) => setTimeout(r, 100));
      attempts++;
      v = ensureViewer();
    }
    if (!v) {
      setStatus("❌ Container 3D belum siap. Coba refresh halaman.");
      return;
    }

    setStatus(
      `🧬 Generating B-form atomic coordinates dari sequence (${seq.length} bp)...`
    );
    try {
      const sciName = window.currentStruct3DSciName || "User DNA";
      const pdbStr = window.DNAtoPDB.buildBFormDNAPDB(seq, {
        maxBP: 80,
        title: sciName + " sequence"
      });

      viewer.clear();
      viewer.addModel(pdbStr, "pdb");
      modelLoaded = true;
      currentPDB = "USER_SEQ";
      // Helix DNA memanjang di sumbu z; putar agar terlihat dari samping, bukan ujungnya.
      const nucleic = preferStickForNucleic();
      if (nucleic) viewer.rotate(90, "x");
      lastSequenceUsed = seq.substring(0, 80);

      const m = viewer.getModel();
      const atomCount = m ? m.selectedAtoms({}).length : 0;
      const chains = m
        ? [...new Set(m.selectedAtoms({}).map((a) => a.chain))]
        : [];
      console.log(
        `[3Dmol/sequence] ${seq.length} bp → ${atomCount} atoms, chains: ${chains.join(",")}`
      );

      applyAll();
      viewer.zoomTo();
      // Helix panjang jadi garis tipis kalau di-zoom ke seluruh panjang; dekati beberapa lilitan.
      if (nucleic) viewer.zoom(1.6);
      viewer.render();

      const c = getContainer();
      if (c && c.scrollIntoView) {
        c.scrollIntoView({ behavior: "smooth", block: "center" });
      }

      setStatus(
        `✅ Sequence dirender: ${seq.length} bp (${atomCount} atom, 2 untai antiparalel) · pakai Style/Pewarnaan untuk eksplorasi`,
        "success"
      );
    } catch (err) {
      modelLoaded = false;
      setStatus(`❌ Gagal generate: ${err.message}`);
      console.error(err);
    }
  }

  /**
   * Load PDB ID dari RCSB. Otomatis show parent section + retry kalau
   * container belum ke-layout (size 0).
   */
  async function loadPDB(pdbId) {
    // Show results section dulu kalau belum
    ensureResultsVisible();

    // Kasih waktu browser nge-layout, max 5 retry @ 100ms
    let attempts = 0;
    let v = ensureViewer();
    while (!v && attempts < 5) {
      setStatus(
        `⏳ Menyiapkan viewer... (${attempts + 1}/5)`,
        ""
      );
      await new Promise((r) => setTimeout(r, 100));
      attempts++;
      v = ensureViewer();
    }

    if (!v) {
      const c = getContainer();
      const w = c ? c.clientWidth : "?";
      const h = c ? c.clientHeight : "?";
      setStatus(
        `❌ Container masih size 0 setelah ${attempts} retry (w=${w}, h=${h}). " +
         "Pastikan kamu di tab '🎬 Struktur 3D' dan section results-nya sudah scroll ke view.`
      );
      return;
    }

    setStatus(`📥 Mengambil ${pdbId} dari RCSB Protein Data Bank...`);

    try {
      const url = `https://files.rcsb.org/view/${pdbId}.pdb`;
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(
          `Gagal fetch ${pdbId} (HTTP ${response.status}). Cek koneksi internet & ID PDB.`
        );
      }
      const pdbData = await response.text();

      viewer.clear();
      viewer.addModel(pdbData, "pdb");
      modelLoaded = true;
      currentPDB = pdbId;
      // Helix DNA memanjang di sumbu z; putar agar terlihat dari samping, bukan ujungnya.
      const nucleic = preferStickForNucleic();
      if (nucleic) viewer.rotate(90, "x");

      // Hitung jumlah atom & chain untuk debugging info
      const m = viewer.getModel();
      const atomCount = m ? m.selectedAtoms({}).length : 0;
      const chains = m
        ? [...new Set(m.selectedAtoms({}).map((a) => a.chain))]
        : [];
      console.log(
        `[3Dmol] ${pdbId}: ${atomCount} atoms, chains: ${chains.join(",")}`
      );

      applyAll();
      viewer.zoomTo();
      if (nucleic) viewer.zoom(2);
      viewer.render();

      // Scroll viewer ke view biar user lihat hasilnya
      const c = getContainer();
      if (c && c.scrollIntoView) {
        c.scrollIntoView({ behavior: "smooth", block: "center" });
      }

      setStatus(
        `✅ ${pdbId} loaded · ${getPDBDescription(pdbId)} · ${(pdbData.length / 1024).toFixed(1)} KB`,
        "success"
      );
    } catch (err) {
      modelLoaded = false;
      setStatus(`❌ ${err.message}`);
    }
  }

  function getPDBDescription(id) {
    const map = {
      // === PRIMER (Level 1) ===
      "1L2Y":
        "Trp-cage miniprotein (20 aa) — sekuens primer paling pendek di PDB",
      "1CRN":
        "Crambin (46 aa) — protein kecil dari Crambe abyssinica, struktur primer terbaca jelas",
      // === SEKUNDER (Level 2) ===
      "1VII":
        "Villin Headpiece — α-helix bundle klasik, contoh sekunder murni",
      "2GB1":
        "Protein G B1 domain — α-helix + β-sheet, contoh sekunder lengkap",
      "1A0M":
        "Coiled-coil dimer — α-helix paralel berpilin",
      // === TERSIER (Level 3) ===
      "1MBN":
        "Myoglobin (sperm whale) — 1 chain, contoh tersier paling klasik di buku biologi",
      "1UBQ":
        "Ubiquitin (76 aa) — fold tersier kompak (β-grasp fold)",
      "1LYZ":
        "Lysozyme — enzim, fold tersier dengan β-barrel",
      "1GFL":
        "Green Fluorescent Protein (GFP) — β-barrel klasik, contoh tersier paling indah",
      // === KUARTENER (Level 4): Octopus ===
      "2Z73":
        "Octopus Rhodopsin (Octopus vulgaris) — struktur kuartener pigmen visual",
      "1JS8":
        "Octopus Hemocyanin Functional Unit — protein pengangkut O₂ pada cephalopod",
      "1OXY":
        "Octopus Oxyhemocyanin — bentuk teroksigenasi hemocyanin",
      // === KUARTENER (Level 4): Klasik ===
      "4HHB":
        "Hemoglobin manusia (HbA) — 4 subunit (α₂β₂), contoh kuartener paling klasik",
      "2HHB":
        "Deoxyhemoglobin — Hb tanpa O₂, struktur T-state",
      "1OEL":
        "GroEL Chaperonin — 14 subunit dalam 2 ring heptamerik (E. coli)",
      "1IGT":
        "Antibodi IgG — bentuk Y, 4 chain (2 heavy + 2 light) dengan disulfide bonds",
      // === DNA ===
      "1BNA":
        "B-form DNA Dodecamer (Drew-Dickerson) — struktur klasik double helix 12 bp",
      "1D89":
        "A-form DNA — bentuk DNA pada kondisi dehidrasi",
      "1AOI":
        "Nucleosome Core Particle (Xenopus laevis) — DNA wrap 8 protein histon",
      "1KX5":
        "Nucleosome resolusi tinggi (1.94 Å) — struktur kuartener DNA-histon",
      "6ESF":
        "Tetranukleosom array — 4 nukleosom berurutan dalam serat 30 nm"
    };
    return map[id] || "PDB structure dari RCSB";
  }

  /**
   * Apply style + color ke model. Logic:
   * 1. Reset semua
   * 2. Apply style DEFAULT ke SEMUA atom (kritis untuk struktur protein-only
   *    seperti 4HHB, 2Z73 dll — kalau cuma DNA selector, protein kosong)
   * 3. Override DNA dengan per-base coloring kalau dipilih
   * 4. Override histon abu-abu kalau struktur nukleosom
   * 5. Tambah surface kalau dipilih
   */
  function applyAll() {
    if (!viewer || !modelLoaded) return;

    // Reset
    viewer.setStyle({}, {});
    viewer.removeAllSurfaces();

    // STEP 1: Default style untuk SEMUA atom — protein, DNA, ligand, semua
    const defaultColor = colorSpec(currentColor);
    viewer.setStyle({}, buildStyleSpec(defaultColor));

    // STEP 2: Per-base coloring untuk DNA kalau dipilih
    if (currentColor === "residue") {
      const baseColors = {
        DA: "#22c55e",
        A: "#22c55e",
        DT: "#ef4444",
        T: "#ef4444",
        U: "#ef4444",
        DU: "#ef4444",
        DC: "#3b82f6",
        C: "#3b82f6",
        DG: "#f59e0b",
        G: "#f59e0b"
      };
      Object.entries(baseColors).forEach(([resn, color]) => {
        viewer.setStyle({ resn }, buildStyleSpec(color));
      });
    }

    // STEP 3: Override histon abu-abu untuk struktur nukleosom (DNA tetap berwarna)
    if (["1AOI", "1KX5", "6ESF"].includes(currentPDB)) {
      // Tapi kalau user pilih per-base, biarkan histon dengan default
      // Hanya override kalau bukan per-base (chain coloring jadi semi-conflict)
      if (currentColor !== "residue") {
        viewer.setStyle(
          { chain: ["A", "B", "C", "D", "E", "F", "G", "H"] },
          { cartoon: { color: "#94a3b8" } }
        );
      }
    }

    // STEP 4: Surface kalau dipilih
    if (currentStyle === "surface") {
      try {
        viewer.addSurface(window.$3Dmol.SurfaceType.VDW, {
          opacity: 0.55,
          color: "white"
        });
      } catch (e) {
        console.warn("Surface gagal:", e);
      }
    }

    viewer.render();
  }

  /**
   * Bangun style spec object berdasarkan currentStyle & color.
   */
  function buildStyleSpec(color) {
    switch (currentStyle) {
      case "cartoon":
      case "surface":
        return { cartoon: { color: typeof color === "string" ? color : color || "chain" } };
      case "stick":
        return color === "chain" || color === "spectrum"
          ? { stick: { radius: 0.2, colorscheme: color === "spectrum" ? "chainHetatm" : undefined, color: color === "chain" ? undefined : undefined } }
          : { stick: { radius: 0.2, color } };
      case "sphere":
        return color === "chain" || color === "spectrum"
          ? { sphere: { scale: 0.4 } }
          : { sphere: { scale: 0.4, color } };
      case "stick-sphere":
        return color === "chain" || color === "spectrum"
          ? {
              stick: { radius: 0.15 },
              sphere: { scale: 0.25 }
            }
          : {
              stick: { radius: 0.15, color },
              sphere: { scale: 0.25, color }
            };
      default:
        return { cartoon: { color: "chain" } };
    }
  }

  /**
   * Cartoon 3Dmol tidak menggambar DNA murni, jadi model nucleic acid
   * otomatis pakai stick supaya hasilnya tidak terlihat kosong.
   */
  function preferStickForNucleic() {
    const m = viewer && viewer.getModel();
    if (!m) return false;
    const atoms = m.selectedAtoms({});
    if (!atoms.length) return false;
    if (!atoms.every((a) => /^(?:D?[ACGTU]|RA)$/.test(a.resn || ""))) return false;
    if (currentStyle === "cartoon") {
      currentStyle = "stick";
      document
        .querySelectorAll("[data-action='atomic-style']")
        .forEach((b) => b.classList.toggle("active", b.dataset.style === "stick"));
    }
    return true;
  }

  /**
   * Map dari nama warna kita ke 3Dmol color value.
   */
  function colorSpec(name) {
    switch (name) {
      case "chain":
        return "chain";
      case "spectrum":
        return "spectrum";
      case "element":
        return undefined; // 3Dmol default = element/CPK
      default:
        return "chain";
    }
  }

  function snapshot() {
    if (!viewer || !modelLoaded) {
      setStatus("❌ Belum ada struktur. Pilih PDB dan klik 📥 Load Structure dulu.");
      return;
    }
    try {
      const dataURL = viewer.pngURI();
      const link = document.createElement("a");
      const ts = timestamp();
      link.download = `atomic_${currentPDB}_${currentStyle}_${currentColor}_${ts}.png`;
      link.href = dataURL;
      link.click();
      setStatus(`📸 PNG tersimpan: ${link.download}`, "success");
    } catch (err) {
      setStatus(`❌ Snapshot gagal: ${err.message}`);
    }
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

  function toggleSpin() {
    if (!viewer || !modelLoaded) {
      setStatus("❌ Load struktur dulu sebelum spin.");
      return;
    }
    isSpinning = !isSpinning;
    if (isSpinning) {
      viewer.spin("y", 1);
      setStatus("🔄 Auto-spin aktif — drag untuk berhenti");
    } else {
      viewer.spin(false);
      setStatus("⏸ Auto-spin off");
    }
  }

  // =====================================================================
  // EVENT HANDLERS
  // =====================================================================

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;

    if (action === "atomic-mode") {
      const mode = btn.dataset.mode;
      if (!mode) return;
      currentMode = mode;
      // Toggle active state
      const toolbar = btn.closest(".viewer-toolbar");
      if (toolbar) {
        toolbar
          .querySelectorAll("[data-action='atomic-mode']")
          .forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
      }
      // Show/hide toolbar yang sesuai
      const tbSeq = document.getElementById("atomic-toolbar-sequence");
      const tbPDB = document.getElementById("atomic-toolbar-pdb");
      if (tbSeq) tbSeq.hidden = mode !== "sequence";
      if (tbPDB) tbPDB.hidden = mode !== "pdb";

      if (mode === "sequence") {
        if (window.currentStruct3DSequence) {
          setStatus(
            `Mode: Sequence-based · ${window.currentStruct3DSequence.length} bp siap di-render. Klik 🧬 Render dari Sequence.`
          );
        } else {
          setStatus(
            "Mode: Sequence-based · isi form di atas & Generate Model 3D dulu untuk dapat sequence."
          );
        }
      } else {
        setStatus(
          "Mode: PDB Database · pilih struktur dari dropdown atau ketik PDB ID custom."
        );
      }
      return;
    }

    if (action === "atomic-load-sequence") {
      loadFromSequence();
      return;
    }

    if (action === "atomic-load") {
      // Prioritas: custom input kalau diisi, kalau kosong pakai dropdown
      const customInput = document.getElementById("atomic-pdb-custom");
      const customVal = customInput ? customInput.value.trim().toUpperCase() : "";
      if (customVal) {
        if (!/^[A-Z0-9]{4}$/.test(customVal)) {
          setStatus(
            `❌ PDB ID harus 4 huruf/angka (contoh: 1BNA, 4HHB, 2Z73). Input '${customVal}' tidak valid.`
          );
          return;
        }
        loadPDB(customVal);
        return;
      }
      const select = document.getElementById("atomic-pdb");
      if (select) {
        const opt = select.options[select.selectedIndex];
        const pdbId = (opt && opt.dataset.pdb) || select.value;
        loadPDB(pdbId);
      }
      return;
    }

    if (action === "atomic-style") {
      const style = btn.dataset.style;
      if (!style) return;
      currentStyle = style;
      const toolbar = btn.closest(".viewer-toolbar");
      if (toolbar) {
        toolbar
          .querySelectorAll("[data-action='atomic-style']")
          .forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
      }
      if (modelLoaded) applyAll();
      return;
    }

    if (action === "atomic-color") {
      const color = btn.dataset.color;
      if (!color) return;
      currentColor = color;
      const toolbar = btn.closest(".viewer-toolbar");
      if (toolbar) {
        toolbar
          .querySelectorAll("[data-action='atomic-color']")
          .forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
      }
      if (modelLoaded) applyAll();
      return;
    }

    if (action === "atomic-view") {
      if (!viewer || !modelLoaded) {
        setStatus("❌ Load struktur dulu.");
        return;
      }
      const preset = btn.dataset.preset;
      if (preset === "reset") {
        viewer.zoomTo();
        viewer.render();
      } else if (preset === "spin") {
        toggleSpin();
      }
      return;
    }

    if (action === "atomic-snapshot") {
      snapshot();
      return;
    }
  });

  // PDB selector change → update label, plus clear custom input
  document.addEventListener("change", (e) => {
    if (e.target && e.target.id === "atomic-pdb") {
      const customInput = document.getElementById("atomic-pdb-custom");
      if (customInput) customInput.value = "";
      // Resolve actual PDB ID dari data-pdb attribute kalau ada
      const opt = e.target.options[e.target.selectedIndex];
      const pdbId = (opt && opt.dataset.pdb) || e.target.value;
      const desc = getPDBDescription(pdbId);
      setStatus(`Struktur dipilih: ${pdbId} — ${desc}. Klik 📥 Load untuk fetch.`);
    }
  });

  // Submit custom PDB input dengan Enter
  document.addEventListener("keydown", (e) => {
    if (e.target && e.target.id === "atomic-pdb-custom" && e.key === "Enter") {
      e.preventDefault();
      const val = e.target.value.trim().toUpperCase();
      if (val) {
        if (!/^[A-Z0-9]{4}$/.test(val)) {
          setStatus(
            `❌ PDB ID harus 4 huruf/angka (contoh: 1BNA, 4HHB, 2Z73).`
          );
          return;
        }
        loadPDB(val);
      }
    }
  });

  // === Auto-render saat sequence baru di-generate ===
  document.addEventListener("struct3d:sequence-updated", (e) => {
    if (currentMode === "sequence" && isReady()) {
      // Auto-render dengan delay biar viewer-viewer Three.js lain selesai dulu
      setTimeout(() => loadFromSequence(), 300);
    } else {
      const seq = e.detail && e.detail.seq;
      if (seq) {
        setStatus(
          `Sequence baru: ${seq.length} bp siap. Klik 🧬 Render dari Sequence.`
        );
      }
    }
  });

  // === Status awal saat halaman load ===
  function checkLibraryLoaded() {
    initAttempts++;
    if (isReady()) {
      setStatus(
        "✅ 3Dmol.js siap. Mode: Sequence-based aktif. Generate Model 3D dulu lalu klik 🧬 Render.",
        "success"
      );
      return;
    }
    if (initAttempts > 30) {
      setStatus(
        "❌ 3Dmol.js gagal loading dari CDN. Cek koneksi internet, lalu refresh halaman."
      );
      return;
    }
    setTimeout(checkLibraryLoaded, 200);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", checkLibraryLoaded);
  } else {
    checkLibraryLoaded();
  }
})();

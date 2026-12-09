// =====================================================================
// DNA Sequence → PDB Atomic Coordinates Generator (B-form)
// =====================================================================
// Konversi sequence ATCG ke string PDB dengan koordinat atom B-form DNA.
// Output bisa langsung di-load di 3Dmol.js / py3Dmol seperti file PDB asli.
//
// Geometri B-form (Watson-Crick):
//   - Rise per bp: 3.38 Å
//   - Twist per bp: 36° (10 bp per turn)
//   - Helix radius (P atom): ~9.4 Å
//   - Antiparalel: strand B 3'→5' berlawanan dengan strand A 5'→3'
// =====================================================================

(function () {
  const RISE = 3.38;
  const TWIST_DEG = 36;
  const TWIST_RAD = (TWIST_DEG * Math.PI) / 180;

  /**
   * Template atom relatif untuk 1 nukleotida.
   * Format: [atomName, radius (Å), angleOffset (deg), zOffset (Å), element]
   * Posisinya di-rotate by baseAngle dan di-translate by z untuk tiap residue.
   * Nilai-nilai sudah disesuaikan supaya cartoon trace 3Dmol smooth.
   */
  const BACKBONE_ATOMS = [
    ["P", 9.4, 0, 0, "P"],
    ["OP1", 9.9, -8, 0.8, "O"],
    ["OP2", 9.9, 8, -0.8, "O"],
    ["O5'", 8.6, 6, 0.3, "O"],
    ["C5'", 7.7, 12, 0.6, "C"],
    ["C4'", 6.8, 18, 0.4, "C"],
    ["O4'", 6.0, 22, 0.2, "O"],
    ["C3'", 6.5, 14, -0.6, "C"],
    ["O3'", 7.2, 8, -1.0, "O"],
    ["C2'", 5.5, 16, -0.4, "C"],
    ["C1'", 5.9, 24, 0.0, "C"]
  ];

  // Atom basa: purin (A, G) punya cincin double, pirimidin (T, C) cincin single.
  const PURINE_ATOMS = [
    ["N9", 5.0, 28, 0.0, "N"],
    ["C8", 4.5, 34, 0.1, "C"],
    ["N7", 3.6, 30, 0.0, "N"],
    ["C5", 3.3, 24, -0.1, "C"],
    ["C6", 2.4, 20, 0.0, "C"],
    ["N1", 1.8, 26, 0.0, "N"],
    ["C2", 2.2, 32, 0.1, "C"],
    ["N3", 3.0, 36, 0.1, "N"],
    ["C4", 3.8, 32, 0.1, "C"]
  ];

  const PYRIMIDINE_ATOMS = [
    ["N1", 5.0, 28, 0.0, "N"],
    ["C2", 4.5, 34, 0.1, "C"],
    ["N3", 3.6, 30, 0.0, "N"],
    ["C4", 2.8, 24, -0.1, "C"],
    ["C5", 2.5, 18, 0.0, "C"],
    ["C6", 3.4, 22, 0.0, "C"]
  ];

  // Atom-atom khas untuk tiap basa (functional groups dasar)
  function getBaseAtoms(base) {
    if (base === "A" || base === "G") return PURINE_ATOMS;
    if (base === "T" || base === "C") return PYRIMIDINE_ATOMS;
    return [];
  }

  function complement(b) {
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

  /**
   * Format satu ATOM record sesuai spec PDB (kolom 1-78).
   * Kolom kritis:
   *   - 13-16: atom name (4 chars, special alignment)
   *   - 18-20: residue name
   *   - 22:    chain ID
   *   - 23-26: residue number
   *   - 31-54: x, y, z (each 8.3f)
   *   - 77-78: element
   */
  function formatATOM(serial, name, resName, chainId, resNum, x, y, z, element) {
    // Atom name harus right-justified ke kolom 13-16 untuk single-letter element
    let atomName;
    if (name.length >= 4) atomName = name.substring(0, 4);
    else if (name.length === 3) atomName = " " + name; // " C1'"
    else if (name.length === 2) atomName = " " + name + " ";
    else atomName = " " + name + "  "; // " P  "

    return (
      "ATOM  " +
      String(serial).padStart(5) +
      " " +
      atomName +
      " " +
      resName.padStart(3) +
      " " +
      chainId +
      String(resNum).padStart(4) +
      "    " +
      x.toFixed(3).padStart(8) +
      y.toFixed(3).padStart(8) +
      z.toFixed(3).padStart(8) +
      "  1.00" +
      "  0.00" +
      "          " +
      element.padStart(2)
    );
  }

  /**
   * Tempatkan satu set template atom di posisi residue (rotate + translate).
   * angleOffset (rad) = baseAngle utama untuk residue ini
   * zOffset (Å) = ketinggian z residue ini
   * Returns array of PDB ATOM lines.
   */
  function placeAtoms(
    template,
    baseAngle,
    zCenter,
    serialStart,
    resName,
    chainId,
    resNum
  ) {
    const lines = [];
    let serial = serialStart;
    for (const [name, radius, angDeg, zOff, elem] of template) {
      const ang = baseAngle + (angDeg * Math.PI) / 180;
      const x = radius * Math.cos(ang);
      const y = radius * Math.sin(ang);
      const z = zCenter + zOff;
      lines.push(formatATOM(serial++, name, resName, chainId, resNum, x, y, z, elem));
    }
    return { lines, nextSerial: serial };
  }

  /**
   * Generate string PDB B-form DNA dari sequence ATCG.
   * @param {string} seq - sequence string (uppercase, only ATCGN)
   * @param {object} opts - { maxBP: int (default 80), title: string }
   * @returns {string} PDB content
   */
  function buildBFormDNAPDB(seq, opts = {}) {
    const maxBP = opts.maxBP || 80;
    const title = opts.title || "USER DNA SEQUENCE";

    // Sanitize
    const cleaned = (seq || "").toUpperCase().replace(/[^ATCG]/g, "");
    const N = Math.min(cleaned.length, maxBP);
    if (N < 2) {
      throw new Error("Sequence terlalu pendek (minimal 2 bp).");
    }

    const lines = [];
    lines.push("HEADER    USER-GENERATED B-FORM DNA              " + new Date().toISOString().slice(0, 10).toUpperCase());
    const titleClean = title.replace(/[^A-Z0-9 ._-]/gi, "").substring(0, 60);
    lines.push("TITLE     " + titleClean.toUpperCase());
    lines.push(
      "REMARK    SEQUENCE: " +
        cleaned.substring(0, N).match(/.{1,50}/g).join("\nREMARK    " + " ".repeat(10))
    );
    lines.push(`REMARK    LENGTH: ${N} BP - B-FORM DOUBLE HELIX (WATSON-CRICK)`);
    lines.push(
      `REMARK    GEOMETRY: RISE=${RISE} A, TWIST=${TWIST_DEG} DEG, RADIUS=9.4 A`
    );
    lines.push("REMARK    GENERATED BY DNA TOOLKIT (atomic coordinates)");

    let serial = 1;

    // ===== Strand A (chain A): 5' di z=0, 3' di z=N*RISE =====
    // Residue 1..N, sequence dari index 0..N-1
    for (let i = 0; i < N; i++) {
      const base = cleaned[i];
      const baseAngle = i * TWIST_RAD;
      const zCenter = i * RISE;
      const resName = "D" + base; // DA, DT, DC, DG
      const resNum = i + 1;

      // Backbone
      const bb = placeAtoms(
        BACKBONE_ATOMS,
        baseAngle,
        zCenter,
        serial,
        resName,
        "A",
        resNum
      );
      lines.push(...bb.lines);
      serial = bb.nextSerial;

      // Base
      const baseTpl = getBaseAtoms(base);
      const ba = placeAtoms(
        baseTpl,
        baseAngle,
        zCenter,
        serial,
        resName,
        "A",
        resNum
      );
      lines.push(...ba.lines);
      serial = ba.nextSerial;
    }
    lines.push(`TER   ${String(serial++).padStart(5)}      ${("D" + cleaned[N - 1]).padStart(3)} A${String(N).padStart(4)}`);

    // ===== Strand B (chain B): antiparalel, complementary =====
    // Residue B[j+1] (j=0..N-1) paired with residue A[N-j]
    // Posisi: di angle partner + 180°, z partner
    for (let j = 0; j < N; j++) {
      const partnerI = N - 1 - j;
      const baseA = cleaned[partnerI];
      const baseB = complement(baseA);
      const baseAngle = partnerI * TWIST_RAD + Math.PI; // 180° offset
      const zCenter = partnerI * RISE;
      const resName = "D" + baseB;
      const resNum = j + 1;

      const bb = placeAtoms(
        BACKBONE_ATOMS,
        baseAngle,
        zCenter,
        serial,
        resName,
        "B",
        resNum
      );
      lines.push(...bb.lines);
      serial = bb.nextSerial;

      const baseTpl = getBaseAtoms(baseB);
      const ba = placeAtoms(
        baseTpl,
        baseAngle,
        zCenter,
        serial,
        resName,
        "B",
        resNum
      );
      lines.push(...ba.lines);
      serial = ba.nextSerial;
    }
    lines.push(`TER   ${String(serial++).padStart(5)}      ${("D" + complement(cleaned[0])).padStart(3)} B${String(N).padStart(4)}`);

    lines.push("END");
    return lines.join("\n");
  }

  // Expose ke window biar bisa dipanggil dari viewer3dmol.js (yang juga global)
  window.DNAtoPDB = {
    buildBFormDNAPDB,
    complement
  };
})();

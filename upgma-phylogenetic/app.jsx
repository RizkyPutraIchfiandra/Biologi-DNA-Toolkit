// =============================================================
// UPGMA Phylogenetic Dashboard - React App
// =============================================================
const { useState, useEffect, useRef, useMemo, useCallback } = React;

const DEFAULT_SEQUENCES = [
  { name: "A", seq: "ATGCCTACT" },
  { name: "B", seq: "ATGCTCACT" },
  { name: "C", seq: "ATGCCTCAC" },
  { name: "D", seq: "AGCCCTTAA" },
  { name: "E", seq: "AGCGCTTTA" },
  { name: "F", seq: "ATGGCTAAT" },
];
const SPECIES_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function nextSpeciesName(existing) {
  const used = new Set(existing.map((s) => (s.name || "").toUpperCase()));
  for (const ch of SPECIES_LETTERS) if (!used.has(ch)) return ch;
  let n = 1;
  while (used.has("S" + n)) n++;
  return "S" + n;
}
function validateDna(seq) { return /^[ACGTU]+$/i.test(seq); }
function cleanSeq(raw) {
  // Remove FASTA headers, numbers, spaces, line breaks
  return raw.split(/\r?\n/).filter(l => !l.startsWith(">")).join("").replace(/[^ATCGUN]/gi, "").toUpperCase();
}
function fmt(n) { return window.UPGMA.fmt(n); }

function buildPhases(iterations, merges) {
  const phases = [];
  phases.push({ group: "seq", kind: "sequences", narration: "Memuat sekuens DNA dari semua spesies dan menampilkannya." });
  phases.push({ group: "matrix0", kind: "matrix0", narration: "Menghitung matriks jarak Hamming antar pasangan spesies." });
  for (let i = 1; i < iterations.length; i++) {
    phases.push({ group: "iter-" + i, kind: "iter-detect", iterIdx: i, narration: "Iterasi " + i + ": mencari pasangan dengan jarak terkecil di matriks saat ini." });
    phases.push({ group: "iter-" + i, kind: "iter-height", iterIdx: i, narration: "Iterasi " + i + ": menghitung tinggi node baru = jarak / 2." });
    phases.push({ group: "iter-" + i, kind: "iter-newdist", iterIdx: i, narration: "Iterasi " + i + ": menghitung jarak cluster baru ke cluster lain (rumus rata-rata berbobot)." });
    phases.push({ group: "iter-" + i, kind: "iter-newmat", iterIdx: i, narration: "Iterasi " + i + ": menyusun matriks jarak yang baru." });
  }
  phases.push({ group: "summary", kind: "summary", narration: "Menyusun ringkasan urutan penggabungan cluster." });
  for (let m = 0; m < merges.length; m++) {
    phases.push({ group: "tree", kind: "tree-draw", mergeIdx: m, narration: "Menggambar cabang pohon untuk penggabungan langkah " + (m + 1) + " pada tinggi " + fmt(merges[m].height) + "." });
  }
  phases.push({ group: "conclusion", kind: "conclusion", narration: "Menarik kesimpulan akhir dari pohon filogenetik." });
  return phases;
}

// Compute group boundaries (inclusive end index per group)
function computeGroupEnds(phases) {
  const ends = []; let curGroup = null; let curEnd = 0;
  for (let i = 0; i < phases.length; i++) {
    if (phases[i].group !== curGroup) {
      if (curGroup !== null) ends.push(curEnd);
      curGroup = phases[i].group;
    }
    curEnd = i;
  }
  ends.push(curEnd);
  return ends;
}

// =============================================================
// Sub-components
// =============================================================
function Sidebar({ activeView, setActiveView, hasResult, runState, progress }) {
  const items = [
    { id: "input", num: "1", label: "Input Sekuens", icon: "🧬" },
    { id: "steps", num: "2", label: "Langkah Perhitungan", icon: "📊", needs: true },
    { id: "tree", num: "3", label: "Pohon Filogenetik", icon: "🌳", needs: true },
    { id: "download", num: "4", label: "Download Hasil", icon: "⬇️", needs: true },
  ];
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-logo">🧬</div>
        <div>
          <div className="brand-name">UPGMA Lab</div>
          <div className="brand-sub">Phylogenetic Dashboard</div>
        </div>
      </div>
      <div className="sidebar-title">Navigasi</div>
      <nav className="nav">
        {items.map((it) => (
          <div key={it.id}
            className={"nav-item " + (activeView === it.id ? "active" : "") + (it.needs && !hasResult ? " disabled" : "")}
            onClick={() => (!it.needs || hasResult) && setActiveView(it.id)}>
            <div className="nav-num">{it.num}</div>
            <div>{it.icon} {it.label}</div>
          </div>
        ))}
      </nav>
      <div className="sidebar-section">
        <div className="sidebar-title">Status</div>
        <div style={{ padding: "4px 12px" }}>
          <div className="chip"><span className="dot" style={{ background: runState === "running" ? "#ffb547" : runState === "done" ? "#4ade80" : "#9aa3b8" }}></span>
            {runState === "running" ? "Berjalan" : runState === "done" ? "Selesai" : "Idle"}
          </div>
          {(runState === "running" || runState === "done") && (
            <div style={{ marginTop: 10 }}>
              <div className="progress-bar"><div className="progress-fill" style={{ width: progress + "%" }}></div></div>
              <div className="muted" style={{ fontSize: "0.78rem", marginTop: 4 }}>{Math.round(progress)}%</div>
            </div>
          )}
        </div>
      </div>
      <div className="sidebar-section">
        <div className="sidebar-title">Tentang</div>
        <div className="muted" style={{ padding: "4px 12px", fontSize: "0.82rem" }}>
          UPGMA: Unweighted Pair Group Method with Arithmetic Mean. Metode klasik untuk membangun pohon filogenetik berdasarkan matriks jarak.
        </div>
      </div>
    </aside>
  );
}

function SpeciesEditor({ species, setSpecies, errors }) {
  const updateName = (i, v) => { const c = species.slice(); c[i] = { ...c[i], name: v.toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, 30) }; setSpecies(c); };
  const updateSeq = (i, v) => { const c = species.slice(); c[i] = { ...c[i], seq: v }; setSpecies(c); };
  const addRow = () => { setSpecies([...species, { name: nextSpeciesName(species), seq: "" }]); };
  const removeRow = (i) => { if (species.length <= 2) return; const c = species.slice(); c.splice(i, 1); setSpecies(c); };
  const resetDefault = () => setSpecies(DEFAULT_SEQUENCES.slice());
  return (
    <div className="card">
      <h2><span className="section-badge">Input</span> Daftar Spesies &amp; Sekuens DNA</h2>
      <p className="muted">Tambah atau hapus spesies sesuai kebutuhan. Semua sekuens harus memiliki panjang yang sama dan hanya berisi karakter A/C/G/T/U. Textarea akan scroll otomatis untuk sequence panjang (support sampai 22k bp).</p>
      <div className="species-list" style={{ marginTop: 12 }}>
        {species.map((sp, i) => (
          <div key={i} className="species-row">
            <div className="species-name">
              <label>Nama DNA:</label>
              <input value={sp.name} onChange={(e) => updateName(i, e.target.value)} placeholder="contoh: DNA A, DNA Manusia, mtDNA Octopus" />
              <button className="icon-btn" onClick={() => removeRow(i)} disabled={species.length <= 2} title="Hapus" style={{ position: "absolute", top: 8, right: 8 }}>✕</button>
            </div>
            <div className="species-seq">
              <label>Sequence DNA ({cleanSeq(sp.seq).length.toLocaleString()} bp cleaned):</label>
              <textarea value={sp.seq} onChange={(e) => updateSeq(i, e.target.value)} placeholder="Paste sequence DNA di sini (A/T/C/G/U). Spasi & line break akan diabaikan saat kalkulasi. Support sampai 22.000 bp." spellCheck={false} rows={4} />
            </div>
          </div>
        ))}
      </div>
      {errors && errors.length > 0 && (
        <div style={{ marginTop: 12, padding: "10px 14px", background: "rgba(255,107,138,0.12)", border: "1px solid rgba(255,107,138,0.4)", borderRadius: 10, color: "#ffd6df" }}>
          <strong>Periksa input:</strong>
          <ul style={{ marginLeft: 18, marginTop: 4 }}>{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
        </div>
      )}
      <div className="actions" style={{ marginTop: 14 }}>
        <button className="btn" onClick={addRow}>+ Tambah Spesies</button>
        <button className="btn btn-ghost" onClick={resetDefault}>↺ Reset ke Default (6 spesies)</button>
      </div>
    </div>
  );
}

function Stats({ species, sequenceLength, numMerges, rootHeight }) {
  return (
    <div className="stats">
      <div className="stat"><div className="label">Jumlah Spesies</div><div className="value">{species.length}</div><div className="desc">akan dibandingkan</div></div>
      <div className="stat"><div className="label">Panjang Sekuens</div><div className="value">{sequenceLength}</div><div className="desc">nukleotida per spesies</div></div>
      <div className="stat"><div className="label">Total Pasangan</div><div className="value">{(species.length * (species.length - 1)) / 2}</div><div className="desc">dihitung di matriks</div></div>
      <div className="stat"><div className="label">Tinggi Akar</div><div className="value">{rootHeight !== null ? fmt(rootHeight) : "-"}</div><div className="desc">{numMerges ? numMerges + " iterasi UPGMA" : "belum dihitung"}</div></div>
    </div>
  );
}

function MatrixTable({ labels, matrix, minIndex, isPrev, animate }) {
  const animClass = animate ? " anim" : "";
  return (
    <div className={"matrix-wrap" + animClass}>
      <table className={"matrix" + animClass}><tbody>
        <tr><th></th>{labels.map((l) => <th key={l}>{l}</th>)}</tr>
        {labels.map((rl, i) => (
          <tr key={rl}><th>{rl}</th>
            {labels.map((cl, j) => {
              let cls = "";
              if (i === j) cls = "diag";
              else if (minIndex && ((i === minIndex[0] && j === minIndex[1]) || (i === minIndex[1] && j === minIndex[0]))) cls = "min-cell";
              else if (!isPrev && (i === 0 || j === 0) && !(i === 0 && j === 0)) cls = "new-cell";
              return <td key={cl} className={cls}>{i === j ? "-" : fmt(matrix[i][j])}</td>;
            })}
          </tr>
        ))}
      </tbody></table>
    </div>
  );
}


function TableDlButton({ filename }) {
  const onClick = async (e) => {
    e.stopPropagation();
    const btn = e.currentTarget;
    const card = btn.closest(".card");
    if (!card) return;
    btn.style.visibility = "hidden";
    try {
      const canvas = await html2canvas(card, { backgroundColor: "#0b1020", scale: 2, useCORS: true, logging: false });
      const link = document.createElement("a");
      link.download = filename; link.href = canvas.toDataURL("image/png"); link.click();
    } catch (err) { console.error(err); }
    finally { btn.style.visibility = ""; }
  };
  return (
    <button className="table-dl-btn" onClick={onClick} title="Download tabel ini sebagai PNG">
      <span style={{ fontSize: "0.85em" }}>⬇️</span> PNG
    </button>
  );
}

function Step0Sequences({ species }) {
  return (
    <div className="card">
      <h2><span className="section-badge">Langkah 0</span> Sekuens DNA Input</h2>
      <p className="muted">Berikut sekuens DNA yang dibandingkan, dikelompokkan per 3 nukleotida untuk kemudahan baca.</p>
      <div className="species-list" style={{ marginTop: 12 }}>
        {species.map((sp) => (
          <div key={sp.name} className="species-row" style={{ gridTemplateColumns: "80px 1fr" }}>
            <div style={{ fontWeight: 700, textAlign: "center", padding: "6px 8px", background: "linear-gradient(135deg, var(--primary), var(--accent))", borderRadius: 8 }}>{sp.name}</div>
            <div style={{ fontFamily: "JetBrains Mono, monospace", letterSpacing: 2, padding: "6px 10px" }}>{(sp.seq.match(/.{1,3}/g) || []).join(" ")}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Step1DistanceMatrix({ labels, matrix, sample }) {
  const ex = sample;
  return (
    <div className="card">
      <h2><span className="section-badge">Langkah 1</span> Matriks Jarak (Hamming Distance)<TableDlButton filename="upgma-matriks-jarak-awal.png" /></h2>
      <div className="explanation">
        <p><strong>Apa itu Hamming Distance?</strong></p>
        <p>Hamming distance menghitung <em>jumlah posisi di mana dua sekuens berbeda</em>. Posisi yang sama dilewati, posisi yang berbeda dihitung 1.</p>
        {ex && (
          <div className="example-box">
            <div>Contoh perbandingan {ex.a} vs {ex.b}:</div>
            <div style={{ marginTop: 6 }}>{ex.a} = {ex.aFmt}</div>
            <div>{ex.b} = {ex.bFmt}</div>
            <div style={{ marginTop: 6 }}>Jumlah perbedaan = <strong>{ex.d}</strong> &nbsp; → &nbsp; d({ex.a}, {ex.b}) = {ex.d}</div>
          </div>
        )}
        <p>Hitung untuk semua pasangan, hasilnya:</p>
      </div>
      <MatrixTable labels={labels} matrix={matrix} minIndex={null} isPrev={true} />
    </div>
  );
}

function IterationBlock({ it, idx, phaseKind }) {
  const showDetect = true;
  const showHeight = phaseKind !== "iter-detect";
  const showNewDist = phaseKind !== "iter-detect" && phaseKind !== "iter-height";
  const showNewMat = phaseKind === "iter-newmat" || phaseKind === "done";
  return (
    <div className="card slide-in">
      <h2><span className="section-badge">Iterasi {idx}</span> {it.note}<TableDlButton filename={"upgma-iterasi-" + idx + ".png"} /></h2>
      <div className="iter-step"><strong>(a) Cari jarak minimum di matriks sebelumnya.</strong><br />Pasangan terdekat: <strong style={{ color: "#ffb547" }}>{it.minPair[0]} &amp; {it.minPair[1]}</strong>, jarak = <strong>{fmt(it.minValue)}</strong>.</div>
      <MatrixTable labels={it.prevLabels} matrix={it.prevMatrix} minIndex={it.minIndex} isPrev={true} animate={true} />
      {showHeight && (
        <div className="iter-step"><strong>(b) Hitung tinggi node baru:</strong><div className="formula anim">height = jarak / 2 = {fmt(it.minValue)} / 2 = <strong>{fmt(it.newHeight)}</strong></div></div>
      )}
      {showNewDist && it.newDistances && it.newDistances.length > 0 && (
        <div className="iter-step"><strong>(c) Hitung jarak cluster baru {it.newClusterLabel} ke cluster lain.</strong><br />
          <small>Ukuran: |{it.minPair[0]}| = {it.sizes[0]}, |{it.minPair[1]}| = {it.sizes[1]}</small>
          {it.newDistances.map((nd, k) => (
            <div key={k} className="formula anim">d({it.newClusterLabel}, {nd.otherLabel}) = {nd.formula}</div>
          ))}
        </div>
      )}
      {showNewMat && (
        <div className="iter-step"><strong>(d) Matriks baru:</strong><MatrixTable labels={it.labels} matrix={it.matrix} minIndex={null} isPrev={false} animate={true} /></div>
      )}
      {showNewMat && it.mergedClusterTree && (
        <div className="iter-step"><strong>(e) Sub-pohon yang terbentuk pada iterasi ini:</strong>
          <div className="tree-container mini-tree">
            <TreeSVG root={it.mergedClusterTree} merges={[]} visibleMerges={9999} svgRef={null} />
          </div>
        </div>
      )}
    </div>
  );
}

function MergeSummary({ merges, visibleCount }) {
  return (
    <div className="card">
      <h2><span className="section-badge">Ringkasan</span> Urutan Penggabungan Cluster<TableDlButton filename="upgma-ringkasan-penggabungan.png" /></h2>
      <div className="matrix-wrap">
        <table className="merge-table"><thead>
          <tr><th>Step</th><th>Cluster Digabung</th><th>Jarak (d)</th><th>Tinggi Node (d/2)</th><th>Cluster Baru</th></tr>
        </thead><tbody>
          {merges.slice(0, visibleCount).map((m) => (
            <tr key={m.step} className="fly-in" style={{ animationDelay: (m.step * 0.08) + "s" }}><td>{m.step}</td><td>{m.pair[0]} + {m.pair[1]}</td><td>{fmt(m.distance)}</td><td>{fmt(m.height)}</td><td>{m.newClusterLabel}</td></tr>
          ))}
        </tbody></table>
      </div>
    </div>
  );
}
// Tree SVG drawn progressively (visibleMerges = how many merges to draw)
function TreeSVG({ root, merges, visibleMerges, svgRef }) {
  if (!root) return null;
  const leaves = []; window.UPGMA.collectLeaves(root, leaves);
  const leafSpacing = Math.max(70, Math.min(110, 700 / Math.max(1, leaves.length)));
  const marginLeft = 70, marginRight = 50, marginTop = 50, marginBottom = 100;
  const heightArea = 380;
  const W = marginLeft + marginRight + leafSpacing * Math.max(1, leaves.length - 1) + 60;
  const H = marginTop + heightArea + marginBottom;
  const maxHeight = root.height || 1;
  const yScale = (h) => marginTop + heightArea * (1 - h / maxHeight);
  const xLeaf = (idx) => marginLeft + idx * leafSpacing + 30;

  function assign(node) {
    if (!node.left && !node.right) {
      const idx = leaves.indexOf(node);
      node._x = xLeaf(idx); node._y = yScale(0); return;
    }
    assign(node.left); assign(node.right);
    node._x = (node.left._x + node.right._x) / 2;
    node._y = yScale(node.height);
  }
  assign(root);

  // Map each internal node to its merge step (post-order)
  const stepOf = new Map();
  function order(node) {
    if (!node.left) return;
    order(node.left); order(node.right);
    stepOf.set(node, stepOf.size + 1);
  }
  order(root);

  const tickHeights = [0]; (function gather(n){ if(!n.left) return; tickHeights.push(n.height); gather(n.left); gather(n.right); })(root);
  const ticks = Array.from(new Set(tickHeights.map((h) => +h.toFixed(4)))).sort((a, b) => a - b);
  const axisX = marginLeft - 30;

  const branches = [];
  function drawNode(node) {
    if (!node.left) return;
    const step = stepOf.get(node);
    const visible = step <= visibleMerges;
    const opacity = visible ? 1 : 0;
    branches.push(
      <g key={node.label} style={{ opacity, transition: "opacity 0.4s ease" }}>
        <line x1={node.left._x} y1={node._y} x2={node.right._x} y2={node._y} stroke="#1f3a26" strokeWidth="2.5" />
        <line x1={node.left._x} y1={node._y} x2={node.left._x} y2={node.left._y} stroke="#1f3a26" strokeWidth="2.5" />
        <line x1={node.right._x} y1={node._y} x2={node.right._x} y2={node.right._y} stroke="#1f3a26" strokeWidth="2.5" />
        <text x={node._x} y={node._y - 8} textAnchor="middle" fontSize="11" fill="#1f6a40" fontWeight="700" fontFamily="JetBrains Mono, monospace">h={fmt(node.height)}</text>
      </g>
    );
    drawNode(node.left); drawNode(node.right);
  }
  drawNode(root);

  return (
    <svg ref={svgRef} width={W} height={H} viewBox={"0 0 " + W + " " + H} style={{ background: "white" }}>
      <defs><linearGradient id="leafGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#3fa46a" /><stop offset="100%" stopColor="#1f6a40" /></linearGradient></defs>
      <line x1={axisX} y1={yScale(0)} x2={axisX} y2={yScale(maxHeight)} stroke="#a0aec0" />
      {ticks.map((h) => (
        <g key={h}>
          <line x1={axisX - 5} y1={yScale(h)} x2={axisX} y2={yScale(h)} stroke="#a0aec0" />
          <text x={axisX - 8} y={yScale(h) + 4} textAnchor="end" fontSize="11" fill="#4a5568" fontFamily="JetBrains Mono, monospace">{fmt(h)}</text>
        </g>
      ))}
      <text x={axisX - 32} y={marginTop + heightArea / 2} textAnchor="middle" fontSize="12" fill="#4a5568" fontWeight="600" transform={"rotate(-90 " + (axisX - 32) + " " + (marginTop + heightArea / 2) + ")"}>Height (jarak evolusioner)</text>
      {branches}
      {leaves.map((leaf) => (
        <g key={leaf.label}>
          <rect x={leaf._x - 18} y={leaf._y + 10} width="36" height="32" rx="7" fill="url(#leafGrad)" stroke="#1f6a40" />
          <text x={leaf._x} y={leaf._y + 31} textAnchor="middle" fontSize="15" fontWeight="700" fill="white" fontFamily="Inter, Arial, sans-serif">{leaf.label}</text>
        </g>
      ))}
    </svg>
  );
}

function Conclusion({ merges }) {
  if (!merges || merges.length === 0) return null;
  const first = merges[0], last = merges[merges.length - 1];
  return (
    <div className="card">
      <h2><span className="section-badge">Kesimpulan</span> Interpretasi Pohon Filogenetik</h2>
      <div className="conclusion-box">
        <p>Pohon filogenetik UPGMA telah berhasil dibangun. Berikut interpretasi hasilnya:</p>
        <ul>
          <li><strong>Pasangan paling mirip:</strong> <em>{first.pair[0]}</em> dan <em>{first.pair[1]}</em> dengan jarak hanya {fmt(first.distance)}, bergabung di tinggi {fmt(first.height)}.</li>
          <li><strong>Total {merges.length} penggabungan</strong> dilakukan untuk membentuk pohon dari {merges.length + 1} spesies.</li>
          <li><strong>Akar pohon</strong> berada di tinggi {fmt(last.height)}, menunjukkan jarak evolusioner terbesar dalam kelompok.</li>
          <li><strong>Asumsi UPGMA:</strong> laju evolusi konstan (molecular clock), sehingga semua daun berada pada level yang sama (ultrametrik).</li>
          <li><strong>Interpretasi:</strong> Spesies yang bergabung di tinggi rendah lebih berkerabat dekat. Semakin tinggi titik penggabungan, semakin jauh hubungan kekerabatan.</li>
        </ul>
      </div>
    </div>
  );
}

// =============================================================
// DOCX Report Generator - Indonesian academic report style
// Times New Roman 12pt, line spacing 1.5 (before/after 0),
// BAB centered (with blank lines), sub-headings left,
// paragraphs justified with first-line indent.
// =============================================================
async function generateDocxReport({ species, distance, result, treeSvgEl, groupInfo, logoData }) {
  const D = window.docx;
  if (!D) throw new Error("Library docx belum termuat");
  const {
    Document, Packer, Paragraph, TextRun, AlignmentType, HeadingLevel,
    Table, TableRow, TableCell, WidthType, BorderStyle, ShadingType,
    LevelFormat, ImageRun, PageBreak, Footer, PageNumber, NumberFormat,
    convertInchesToTwip, TabStopType, TabStopPosition, LineRuleType,
  } = D;

  // Helpers ----------------------------------------------------------------
  const FONT = "Times New Roman";
  const FONT_SIZE = 24;       // 12pt = 24 half-points
  const FONT_SIZE_TITLE = 28; // 14pt
  // line spacing 1.5 = 360 twentieths-of-a-point with rule auto
  const SPACING_15 = { before: 0, after: 0, line: 360, lineRule: LineRuleType.AUTO };
  const SPACING_TITLE = { before: 240, after: 240, line: 360, lineRule: LineRuleType.AUTO }; // blank line before/after

  function tr(text, opts) {
    opts = opts || {};
    return new TextRun({
      text, font: FONT, size: opts.size || FONT_SIZE,
      bold: !!opts.bold, italics: !!opts.italics,
    });
  }
  function P(opts) {
    return new Paragraph({
      alignment: opts.align || AlignmentType.JUSTIFIED,
      spacing: opts.spacing || SPACING_15,
      indent: opts.indent,
      children: opts.children,
    });
  }
  function emptyP() {
    return new Paragraph({ spacing: SPACING_15, children: [tr("")] });
  }
  function babHeading(num, text) {
    // BAB I (centered, bold) then PENDAHULUAN (centered, bold)
    return [
      new Paragraph({
        alignment: AlignmentType.CENTER, spacing: SPACING_TITLE,
        children: [tr(num, { bold: true, size: FONT_SIZE_TITLE })],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER, spacing: SPACING_TITLE,
        children: [tr(text, { bold: true, size: FONT_SIZE_TITLE })],
      }),
      emptyP(),
    ];
  }
  function subHeading(num, text) {
    return new Paragraph({
      alignment: AlignmentType.LEFT, spacing: SPACING_15,
      children: [tr(num + " " + text, { bold: true })],
    });
  }
  function subSubHeading(num, text) {
    return new Paragraph({
      alignment: AlignmentType.LEFT, spacing: SPACING_15,
      children: [tr(num + " " + text, { bold: true, italics: true })],
    });
  }
  function paragraph(text, opts) {
    opts = opts || {};
    return new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      spacing: SPACING_15,
      indent: opts.noIndent ? undefined : { firstLine: convertInchesToTwip(0.5) },
      children: [tr(text)],
    });
  }
  function centerText(text, opts) {
    opts = opts || {};
    return new Paragraph({
      alignment: AlignmentType.CENTER, spacing: SPACING_15,
      children: [tr(text, opts)],
    });
  }
  function captionText(text) {
    return new Paragraph({
      alignment: AlignmentType.CENTER, spacing: SPACING_15,
      children: [tr(text, { italics: true, size: 22 })],
    });
  }
  function numberedList(items) {
    // Use built-in numbering reference
    return items.map((t) => new Paragraph({
      alignment: AlignmentType.JUSTIFIED, spacing: SPACING_15,
      numbering: { reference: "num-list", level: 0 },
      children: [tr(t)],
    }));
  }
  function letterList(items) {
    return items.map((t) => new Paragraph({
      alignment: AlignmentType.JUSTIFIED, spacing: SPACING_15,
      numbering: { reference: "letter-list", level: 0 },
      children: [tr(t)],
    }));
  }
  function buildMatrixTable(labels, matrix) {
    const headerRow = new TableRow({
      tableHeader: true,
      children: [""].concat(labels).map((h) => new TableCell({
        shading: { type: ShadingType.SOLID, color: "E6E6F5", fill: "E6E6F5" },
        children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: SPACING_15, children: [tr(h, { bold: true })] })],
      })),
    });
    const bodyRows = labels.map((rl, i) => new TableRow({
      children: [
        new TableCell({
          shading: { type: ShadingType.SOLID, color: "E6E6F5", fill: "E6E6F5" },
          children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: SPACING_15, children: [tr(rl, { bold: true })] })],
        }),
        ...labels.map((cl, j) => new TableCell({
          shading: i === j ? { type: ShadingType.SOLID, color: "F8F8FC", fill: "F8F8FC" } : undefined,
          children: [new Paragraph({
            alignment: AlignmentType.CENTER, spacing: SPACING_15,
            children: [tr(i === j ? "-" : fmt(matrix[i][j]), { italics: i === j })],
          })],
        })),
      ],
    }));
    return new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [headerRow, ...bodyRows],
    });
  }
  function buildSummaryTable(merges) {
    const head = ["Step", "Cluster Digabung", "Jarak (d)", "Tinggi (d/2)", "Cluster Baru"];
    const headerRow = new TableRow({
      tableHeader: true,
      children: head.map((h) => new TableCell({
        shading: { type: ShadingType.SOLID, color: "E6E6F5", fill: "E6E6F5" },
        children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: SPACING_15, children: [tr(h, { bold: true })] })],
      })),
    });
    const rows = merges.map((m) => new TableRow({
      children: [
        String(m.step), m.pair[0] + " + " + m.pair[1], fmt(m.distance), fmt(m.height), m.newClusterLabel,
      ].map((v) => new TableCell({
        children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: SPACING_15, children: [tr(v)] })],
      })),
    }));
    return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [headerRow, ...rows] });
  }
  function buildSpeciesTable(species) {
    const headerRow = new TableRow({
      tableHeader: true,
      children: ["Spesies", "Sekuens DNA"].map((h) => new TableCell({
        shading: { type: ShadingType.SOLID, color: "E6E6F5", fill: "E6E6F5" },
        children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: SPACING_15, children: [tr(h, { bold: true })] })],
      })),
    });
    const rows = species.map((s) => new TableRow({
      children: [
        new TableCell({ width: { size: 22, type: WidthType.PERCENTAGE }, children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: SPACING_15, children: [tr(s.name, { bold: true })] })] }),
        new TableCell({ children: [new Paragraph({ alignment: AlignmentType.LEFT, spacing: SPACING_15, children: [new TextRun({ text: (s.seq.match(/.{1,3}/g) || []).join(" "), font: "Courier New", size: FONT_SIZE })] })] }),
      ],
    }));
    return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [headerRow, ...rows] });
  }

  // Convert SVG tree to PNG buffer (for ImageRun)
  async function svgToPngBuffer(svgEl) {
    if (!svgEl) return null;
    const xml = new XMLSerializer().serializeToString(svgEl);
    const dataUri = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(xml)));
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = dataUri; });
    const canvas = document.createElement("canvas");
    const scale = 2;
    canvas.width = img.width * scale; canvas.height = img.height * scale;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
    const arrayBuffer = await blob.arrayBuffer();
    return { buffer: new Uint8Array(arrayBuffer), w: img.width, h: img.height };
  }
  const treeImg = await svgToPngBuffer(treeSvgEl);

  // Build document children -----------------------------------------------
  const today = new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });

  // Cover page
  const cover = [];
  cover.push(emptyP(), emptyP());
  cover.push(centerText("LAPORAN PRAKTIKUM", { bold: true, size: FONT_SIZE_TITLE }));
  cover.push(centerText("PEMBUATAN POHON FILOGENETIK DENGAN METODE UPGMA", { bold: true, size: FONT_SIZE_TITLE }));
  cover.push(centerText("(Unweighted Pair Group Method with Arithmetic Mean)", { italics: true }));
  cover.push(emptyP(), emptyP());
  if (logoData && logoData.buffer) {
    const ratio = logoData.h / logoData.w;
    let logoW = 180; let logoH = Math.round(logoW * ratio);
    if (logoH > 180) { logoH = 180; logoW = Math.round(logoH / ratio); }
    cover.push(new Paragraph({
      alignment: AlignmentType.CENTER, spacing: SPACING_15,
      children: [new ImageRun({ data: logoData.buffer, transformation: { width: logoW, height: logoH } })],
    }));
  } else {
    cover.push(centerText("UPGMA", { bold: true, size: 56 }));
  }
  cover.push(emptyP(), emptyP(), emptyP());
  if (groupInfo && (groupInfo.groupName || (groupInfo.members && groupInfo.members.length))) {
    cover.push(centerText("Disusun oleh:", { bold: true }));
    if (groupInfo.groupName) cover.push(centerText(groupInfo.groupName, { bold: true, size: 26 }));
    if (groupInfo.members && groupInfo.members.length) {
      const list = groupInfo.members.filter((m) => m.name && m.name.trim());
      list.forEach((m, idx) => {
        cover.push(centerText((idx + 1) + ". " + m.name + (m.nim ? "  (" + m.nim + ")" : "")));
      });
    }
    cover.push(emptyP());
  }
  cover.push(emptyP(), emptyP(), emptyP());
  if (groupInfo && groupInfo.className) cover.push(centerText("Kelas: " + groupInfo.className));
  if (groupInfo && groupInfo.course) cover.push(centerText("Mata Kuliah: " + groupInfo.course));
  if (groupInfo && groupInfo.lecturer) cover.push(centerText("Dosen Pengampu: " + groupInfo.lecturer));
  if (groupInfo && groupInfo.institution) cover.push(centerText(groupInfo.institution.toUpperCase(), { bold: true }));
  cover.push(centerText(today));
  cover.push(new Paragraph({ children: [new PageBreak()] }));

  // BAB I
  const bab1 = [];
  bab1.push(...babHeading("BAB I", "PENDAHULUAN"));
  bab1.push(subHeading("1.1", "Latar Belakang"));
  bab1.push(paragraph("Pohon filogenetik merupakan representasi grafis hubungan kekerabatan evolusioner antar organisme yang sangat berguna untuk memahami sejarah evolusi suatu kelompok spesies. Salah satu metode klasik untuk membangun pohon filogenetik berdasarkan matriks jarak adalah UPGMA, singkatan dari Unweighted Pair Group Method with Arithmetic Mean. Metode ini bekerja secara aglomeratif dengan menggabungkan pasangan cluster yang memiliki jarak terkecil pada setiap iterasi."));
  bab1.push(paragraph("UPGMA mengasumsikan bahwa laju evolusi adalah konstan, atau yang dikenal sebagai molecular clock hypothesis. Dengan asumsi tersebut, pohon yang dihasilkan bersifat ultrametrik, artinya semua daun atau leaf berada pada level yang sama jika diukur dari akar. Pendekatan ini banyak digunakan sebagai pengantar untuk memahami metode-metode rekonstruksi filogenetik yang lebih kompleks."));
  bab1.push(subHeading("1.2", "Tujuan Praktikum"));
  bab1.push(paragraph("Praktikum ini dilakukan dengan tujuan sebagai berikut:"));
  bab1.push(...letterList([
    "Menghitung matriks jarak antar sekuens DNA menggunakan Hamming distance.",
    "Membangun pohon filogenetik secara bertahap menggunakan metode UPGMA.",
    "Menginterpretasi hubungan kekerabatan antar spesies berdasarkan pohon yang dihasilkan.",
  ]));
  bab1.push(subHeading("1.3", "Data Sekuens"));
  bab1.push(paragraph("Data yang digunakan dalam praktikum ini adalah " + species.length + " sekuens DNA dari spesies hipotetik dengan panjang " + species[0].seq.length + " nukleotida. Sekuens-sekuens tersebut disajikan pada tabel berikut."));
  bab1.push(buildSpeciesTable(species));
  bab1.push(captionText("Tabel 1.1 Daftar sekuens DNA yang dianalisis"));
  bab1.push(new Paragraph({ children: [new PageBreak()] }));

  // BAB II
  const bab2 = [];
  bab2.push(...babHeading("BAB II", "DASAR TEORI"));
  bab2.push(subHeading("2.1", "Hamming Distance"));
  bab2.push(paragraph("Hamming distance antara dua sekuens dengan panjang yang sama didefinisikan sebagai jumlah posisi di mana kedua sekuens memiliki simbol yang berbeda. Pada konteks bioinformatika, Hamming distance digunakan sebagai ukuran sederhana ketidaksamaan dua sekuens DNA. Sebagai contoh, jika sekuens A adalah ATGCCTACT dan sekuens B adalah ATGCTCACT, maka kedua sekuens berbeda pada posisi keempat dan kelima, sehingga Hamming distance bernilai 2."));
  bab2.push(subHeading("2.2", "Algoritma UPGMA"));
  bab2.push(paragraph("Algoritma UPGMA bekerja dengan tahapan-tahapan berikut:"));
  bab2.push(...numberedList([
    "Hitung matriks jarak awal antar semua pasangan sekuens.",
    "Cari pasangan cluster dengan jarak terkecil pada matriks.",
    "Gabungkan kedua cluster tersebut menjadi sebuah cluster baru. Tinggi dari node baru ditetapkan sebesar setengah dari nilai jarak yang digabungkan.",
    "Hitung jarak antara cluster baru dengan setiap cluster lainnya menggunakan rumus rata-rata berbobot, yaitu d(U, X) = (|i| · d(i, X) + |j| · d(j, X)) / (|i| + |j|), dengan |i| dan |j| menyatakan jumlah anggota dari cluster i dan j.",
    "Ulangi langkah kedua sampai keempat hingga seluruh cluster bergabung menjadi satu pohon utuh.",
  ]));
  bab2.push(new Paragraph({ children: [new PageBreak()] }));

  // BAB III
  const bab3 = [];
  bab3.push(...babHeading("BAB III", "HASIL DAN PEMBAHASAN"));
  bab3.push(subHeading("3.1", "Matriks Jarak Awal"));
  bab3.push(paragraph("Matriks jarak Hamming dihitung untuk setiap pasangan spesies. Hasilnya disajikan pada Tabel 3.1 berikut."));
  bab3.push(buildMatrixTable(distance.labels, distance.matrix));
  bab3.push(captionText("Tabel 3.1 Matriks jarak Hamming awal"));
  bab3.push(emptyP());
  bab3.push(subHeading("3.2", "Iterasi UPGMA"));
  bab3.push(paragraph("Berikut disajikan rincian setiap iterasi penggabungan cluster. Pada setiap iterasi ditunjukkan pasangan dengan jarak minimum, perhitungan tinggi node, perhitungan jarak baru, serta matriks jarak yang baru."));
  for (let i = 1; i < result.iterations.length; i++) {
    const it = result.iterations[i];
    bab3.push(subSubHeading("3.2." + i, "Iterasi ke-" + i));
    bab3.push(paragraph("Pada iterasi ini, pasangan dengan jarak terkecil adalah " + it.minPair[0] + " dan " + it.minPair[1] + " dengan nilai jarak " + fmt(it.minValue) + ". Tinggi node baru dihitung sebagai " + fmt(it.minValue) + " / 2 = " + fmt(it.newHeight) + ". Cluster baru yang terbentuk dinotasikan sebagai " + it.newClusterLabel + "."));
    if (it.newDistances && it.newDistances.length > 0) {
      bab3.push(paragraph("Selanjutnya dihitung jarak cluster baru " + it.newClusterLabel + " terhadap cluster-cluster yang lain dengan menggunakan rumus rata-rata berbobot. Ukuran cluster yang digabung adalah |" + it.minPair[0] + "| = " + it.sizes[0] + " dan |" + it.minPair[1] + "| = " + it.sizes[1] + ". Hasil perhitungannya adalah sebagai berikut:"));
      bab3.push(...letterList(it.newDistances.map((nd) => "d(" + it.newClusterLabel + ", " + nd.otherLabel + ") = " + nd.formula)));
    } else {
      bab3.push(paragraph("Pada iterasi ini hanya tersisa satu cluster, sehingga tidak ada perhitungan jarak lanjutan."));
    }
    bab3.push(paragraph("Matriks jarak setelah penggabungan disajikan pada tabel di bawah ini."));
    bab3.push(buildMatrixTable(it.labels, it.matrix));
    bab3.push(emptyP());
  }
  bab3.push(subHeading("3.3", "Ringkasan Penggabungan"));
  bab3.push(paragraph("Tabel berikut merangkum urutan penggabungan cluster beserta tinggi setiap node internal pada pohon filogenetik."));
  bab3.push(buildSummaryTable(result.merges));
  bab3.push(captionText("Tabel 3.2 Ringkasan urutan penggabungan cluster"));
  bab3.push(emptyP());
  bab3.push(subHeading("3.4", "Pohon Filogenetik UPGMA"));
  bab3.push(paragraph("Pohon filogenetik hasil dari metode UPGMA disajikan pada Gambar 3.1. Sumbu vertikal menunjukkan tinggi atau jarak evolusioner. Daun atau leaf berada pada bagian bawah pohon, sedangkan akar berada pada bagian atas. Pada setiap node internal diberi label tinggi penggabungan."));
  if (treeImg) {
    // Fit the image to a comfortable width (e.g. 5.5 inch)
    const maxW = 480; // px in document units
    const ratio = treeImg.h / treeImg.w;
    let w = Math.min(maxW, treeImg.w);
    let h = w * ratio;
    if (h > 360) { h = 360; w = h / ratio; }
    bab3.push(new Paragraph({
      alignment: AlignmentType.CENTER, spacing: SPACING_15,
      children: [new ImageRun({ data: treeImg.buffer, transformation: { width: Math.round(w), height: Math.round(h) } })],
    }));
    bab3.push(captionText("Gambar 3.1 Pohon Filogenetik UPGMA"));
  }
  bab3.push(paragraph("Format Newick dari pohon yang dihasilkan adalah sebagai berikut: " + window.UPGMA.toNewick(result.tree) + ";"));
  bab3.push(new Paragraph({ children: [new PageBreak()] }));

  // BAB IV
  const bab4 = [];
  bab4.push(...babHeading("BAB IV", "KESIMPULAN"));
  const first = result.merges[0], last = result.merges[result.merges.length - 1];
  bab4.push(paragraph("Berdasarkan hasil analisis UPGMA terhadap " + species.length + " spesies yang dianalisis, dapat ditarik beberapa kesimpulan sebagai berikut:"));
  bab4.push(...numberedList([
    "Pasangan spesies dengan kekerabatan paling dekat adalah " + first.pair[0] + " dan " + first.pair[1] + " dengan jarak Hamming terkecil sebesar " + fmt(first.distance) + ", yang bergabung pada tinggi " + fmt(first.height) + ".",
    "Pembentukan pohon filogenetik dilakukan melalui " + result.merges.length + " iterasi penggabungan cluster.",
    "Akar pohon berada pada tinggi " + fmt(last.height) + " yang menunjukkan jarak evolusioner terbesar dalam kelompok yang dianalisis.",
    "Asumsi UPGMA berupa laju evolusi konstan menghasilkan pohon yang bersifat ultrametrik, yaitu pohon dengan seluruh daun berada pada level yang sama.",
    "Spesies yang bergabung pada tinggi rendah memiliki kekerabatan yang lebih dekat, sebaliknya yang bergabung pada tinggi besar memiliki kekerabatan yang lebih jauh.",
  ]));

  // Build the document
  const doc = new Document({
    creator: "UPGMA Lab",
    title: "Laporan UPGMA",
    styles: {
      default: {
        document: { run: { font: FONT, size: FONT_SIZE } },
      },
    },
    numbering: {
      config: [
        {
          reference: "num-list",
          levels: [{
            level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.START,
            style: { paragraph: { indent: { left: convertInchesToTwip(0.5), hanging: convertInchesToTwip(0.25) } } },
          }],
        },
        {
          reference: "letter-list",
          levels: [{
            level: 0, format: LevelFormat.LOWER_LETTER, text: "%1.", alignment: AlignmentType.START,
            style: { paragraph: { indent: { left: convertInchesToTwip(0.5), hanging: convertInchesToTwip(0.25) } } },
          }],
        },
      ],
    },
    sections: [{
      properties: {
        page: {
          margin: {
            top: convertInchesToTwip(1.18),    // 3 cm
            right: convertInchesToTwip(1.18),
            bottom: convertInchesToTwip(1.18),
            left: convertInchesToTwip(1.57),   // 4 cm
          },
        },
      },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            alignment: AlignmentType.RIGHT, spacing: SPACING_15,
            children: [new TextRun({ font: FONT, size: 20, children: [PageNumber.CURRENT] })],
          })],
        }),
      },
      children: [...cover, ...bab1, ...bab2, ...bab3, ...bab4],
    }],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "Laporan-UPGMA-" + new Date().toISOString().slice(0, 10) + ".docx";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// =============================================================
// PDF Report Generator - Indonesian academic report style
// Times New Roman, 1.5 line spacing, before/after 0,
// titles centered with extra blank line, sub-headings left,
// paragraphs justified with first-line indent.
// =============================================================
async function generatePdfReport({ species, distance, result, treeSvgEl, groupInfo, logoData }) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  doc.setFont("times", "normal");

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginL = 30, marginR = 25, marginT = 30, marginB = 25; // 4-3-3-3 ish
  const contentW = pageW - marginL - marginR;

  // Line height for 12pt Times with 1.5 spacing => 12pt * 1.5 = 18pt = 6.35mm
  const lh = 6.35;
  const lhTitle = 7.5;       // for 14pt bold title (1.5 spacing)
  const indent = 12;          // first-line indent ~ 1.27 cm
  let y = marginT;
  let pageNumber = 0;

  function addPageNumber() {
    pageNumber++;
    if (pageNumber === 1) return; // cover has no number, but we'll number from page 2
    doc.setFont("times", "normal"); doc.setFontSize(11);
    doc.text(String(pageNumber - 1), pageW - marginR, pageH - 12, { align: "right" });
  }
  function newPage() { doc.addPage(); y = marginT; addPageNumber(); }
  function ensureSpace(needed) { if (y + needed > pageH - marginB) newPage(); }
  function blankLine() { y += lh; }

  // Centered bold heading (BAB) - with blank line before and after
  function addBabHeading(num, text) {
    if (y > marginT + 2) blankLine();
    ensureSpace(lhTitle * 3);
    doc.setFont("times", "bold"); doc.setFontSize(14);
    doc.text(num, pageW / 2, y, { align: "center" }); y += lhTitle;
    const lines = doc.splitTextToSize(text, contentW);
    lines.forEach((ln) => { doc.text(ln, pageW / 2, y, { align: "center" }); y += lhTitle; });
    blankLine();
  }
  // Left-aligned sub heading (1.1, 1.2, etc) - bold
  function addSubHeading(num, text) {
    ensureSpace(lh * 2);
    doc.setFont("times", "bold"); doc.setFontSize(12);
    doc.text(num + " " + text, marginL, y); y += lh;
  }
  // Sub-sub heading (1.1.1) italic bold
  function addSubSubHeading(num, text) {
    ensureSpace(lh * 2);
    doc.setFont("times", "bolditalic"); doc.setFontSize(12);
    doc.text(num + " " + text, marginL, y); y += lh;
  }
  // Justified paragraph with first-line indent
  function addParagraph(text, opts) {
    opts = opts || {};
    const useIndent = opts.indent !== false;
    doc.setFont("times", "normal"); doc.setFontSize(12);
    // wrap manually by width to allow justification
    const words = text.replace(/\s+/g, " ").trim().split(" ");
    const lines = [];
    let cur = "";
    let firstLineWidth = useIndent ? contentW - indent : contentW;
    let widthFor = (lineIdx) => (lineIdx === 0 && useIndent) ? firstLineWidth : contentW;
    for (const w of words) {
      const test = cur ? cur + " " + w : w;
      if (doc.getTextWidth(test) > widthFor(lines.length)) { lines.push(cur); cur = w; } else cur = test;
    }
    if (cur) lines.push(cur);
    for (let i = 0; i < lines.length; i++) {
      ensureSpace(lh);
      const isLast = i === lines.length - 1;
      const ln = lines[i];
      const xStart = (i === 0 && useIndent) ? marginL + indent : marginL;
      const wAvail = (i === 0 && useIndent) ? contentW - indent : contentW;
      const parts = ln.split(" ");
      if (!isLast && parts.length > 1) {
        const wordsW = parts.reduce((s, p) => s + doc.getTextWidth(p), 0);
        const gapW = (wAvail - wordsW) / (parts.length - 1);
        let x = xStart;
        for (const p of parts) { doc.text(p, x, y); x += doc.getTextWidth(p) + gapW; }
      } else {
        doc.text(ln, xStart, y);
      }
      y += lh;
    }
  }
  function addNumberedList(items) {
    doc.setFont("times", "normal"); doc.setFontSize(12);
    items.forEach((it, idx) => {
      const prefix = (idx + 1) + ". ";
      const prefixW = doc.getTextWidth(prefix);
      const text = it.replace(/\s+/g, " ").trim();
      // wrap manually with hanging indent
      const words = text.split(" ");
      const lines = []; let cur = ""; const avail = contentW - prefixW;
      for (const w of words) {
        const test = cur ? cur + " " + w : w;
        if (doc.getTextWidth(test) > avail) { lines.push(cur); cur = w; } else cur = test;
      }
      if (cur) lines.push(cur);
      for (let i = 0; i < lines.length; i++) {
        ensureSpace(lh);
        if (i === 0) doc.text(prefix, marginL, y);
        const xStart = marginL + prefixW;
        const isLast = i === lines.length - 1;
        const parts = lines[i].split(" ");
        if (!isLast && parts.length > 1) {
          const wordsW = parts.reduce((s, p) => s + doc.getTextWidth(p), 0);
          const gapW = (avail - wordsW) / (parts.length - 1);
          let x = xStart;
          for (const p of parts) { doc.text(p, x, y); x += doc.getTextWidth(p) + gapW; }
        } else { doc.text(lines[i], xStart, y); }
        y += lh;
      }
    });
  }
  function addLetterList(items) {
    // a. b. c. ...
    const letters = "abcdefghijklmnopqrstuvwxyz";
    doc.setFont("times", "normal"); doc.setFontSize(12);
    items.forEach((it, idx) => {
      const prefix = letters[idx] + ". ";
      const prefixW = doc.getTextWidth(prefix);
      const words = it.replace(/\s+/g, " ").trim().split(" ");
      const lines = []; let cur = ""; const avail = contentW - prefixW - indent;
      for (const w of words) {
        const test = cur ? cur + " " + w : w;
        if (doc.getTextWidth(test) > avail) { lines.push(cur); cur = w; } else cur = test;
      }
      if (cur) lines.push(cur);
      for (let i = 0; i < lines.length; i++) {
        ensureSpace(lh);
        if (i === 0) doc.text(prefix, marginL + indent, y);
        const xStart = marginL + indent + prefixW;
        const isLast = i === lines.length - 1;
        const parts = lines[i].split(" ");
        if (!isLast && parts.length > 1) {
          const wordsW = parts.reduce((s, p) => s + doc.getTextWidth(p), 0);
          const gapW = (avail - wordsW) / (parts.length - 1);
          let x = xStart;
          for (const p of parts) { doc.text(p, x, y); x += doc.getTextWidth(p) + gapW; }
        } else { doc.text(lines[i], xStart, y); }
        y += lh;
      }
    });
  }
  function addCenterText(text, font, size) {
    doc.setFont("times", font || "normal"); doc.setFontSize(size || 12);
    const lines = doc.splitTextToSize(text, contentW);
    lines.forEach((ln) => { ensureSpace(lh); doc.text(ln, pageW / 2, y, { align: "center" }); y += lh; });
  }
  function addMatrixTable(labels, matrix) {
    const head = [[""].concat(labels)];
    const body = labels.map((rl, i) => [rl].concat(labels.map((cl, j) => i === j ? "-" : fmt(matrix[i][j]))));
    ensureSpace(20);
    doc.autoTable({
      head, body, startY: y, theme: "grid",
      styles: { font: "times", fontSize: 11, halign: "center", cellPadding: 1.6, lineColor: [80,80,80], lineWidth: 0.2 },
      headStyles: { fillColor: [230, 230, 245], textColor: [30,30,30], fontStyle: "bold" },
      didParseCell: (data) => {
        if (data.section === "body") {
          const r = data.row.index, c = data.column.index;
          if (c === 0) { data.cell.styles.fillColor = [230, 230, 245]; data.cell.styles.fontStyle = "bold"; }
          if (r === c - 1) { data.cell.styles.fillColor = [248, 248, 252]; data.cell.styles.textColor = [150, 150, 150]; }
        }
      },
      margin: { left: marginL, right: marginR },
    });
    y = doc.lastAutoTable.finalY + lh * 0.5;
  }
  async function addTreeImage() {
    if (!treeSvgEl) return;
    const xml = new XMLSerializer().serializeToString(treeSvgEl);
    const svg64 = btoa(unescape(encodeURIComponent(xml)));
    const dataUri = "data:image/svg+xml;base64," + svg64;
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = dataUri; });
    const canvas = document.createElement("canvas");
    const scale = 2;
    canvas.width = img.width * scale; canvas.height = img.height * scale;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const png = canvas.toDataURL("image/png");
    const ratio = img.height / img.width;
    let w = contentW * 0.85; let h = w * ratio;
    if (h > 130) { h = 130; w = h / ratio; }
    ensureSpace(h + lh);
    const x = marginL + (contentW - w) / 2;
    doc.addImage(png, "PNG", x, y, w, h);
    y += h + lh * 0.5;
    // caption
    doc.setFont("times", "italic"); doc.setFontSize(11);
    ensureSpace(lh);
    doc.text("Gambar 3.1 Pohon Filogenetik UPGMA", pageW / 2, y, { align: "center" });
    y += lh;
  }

  // ============================== COVER PAGE ==============================
  pageNumber = 1; // cover
  const today = new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
  y = marginT + 6;
  addCenterText("LAPORAN PRAKTIKUM", "bold", 14);
  addCenterText("PEMBUATAN POHON FILOGENETIK DENGAN METODE UPGMA", "bold", 14);
  addCenterText("(Unweighted Pair Group Method with Arithmetic Mean)", "italic", 12);

  // Logo BINUS (jika tersedia)
  y += lh * 2;
  if (logoData && logoData.dataUrl) {
    const ratio = logoData.h / logoData.w;
    let logoW = 50; let logoH = logoW * ratio;
    if (logoH > 50) { logoH = 50; logoW = logoH / ratio; }
    ensureSpace(logoH + 4);
    const lx = (pageW - logoW) / 2;
    doc.addImage(logoData.dataUrl, "PNG", lx, y, logoW, logoH);
    y += logoH + 6;
  } else {
    ensureSpace(50);
    doc.setDrawColor(80, 80, 160); doc.setFillColor(245, 240, 255);
    doc.circle(pageW / 2, y + 22, 22, "FD");
    doc.setFont("times", "bold"); doc.setFontSize(28); doc.setTextColor(80, 80, 160);
    doc.text("UPGMA", pageW / 2, y + 26, { align: "center" });
    doc.setTextColor(0, 0, 0);
    y += 50;
  }

  // Group info block
  if (groupInfo && (groupInfo.groupName || groupInfo.members?.length)) {
    y += lh;
    addCenterText("Disusun oleh:", "bold", 12);
    if (groupInfo.groupName) addCenterText(groupInfo.groupName, "bold", 13);
    y += lh * 0.4;
    if (groupInfo.members && groupInfo.members.length) {
      doc.setFont("times", "normal"); doc.setFontSize(12);
      // two-column layout for member list, centered as a block
      const list = groupInfo.members.filter((m) => m.name && m.name.trim());
      if (list.length) {
        // measure max width
        const labels = list.map((m, i) => (i + 1) + ". " + m.name + (m.nim ? "  (" + m.nim + ")" : ""));
        const maxW = Math.max(...labels.map((t) => doc.getTextWidth(t)));
        const xStart = (pageW - maxW) / 2;
        for (const t of labels) { ensureSpace(lh); doc.text(t, xStart, y); y += lh; }
      }
    }
  }

  // Bottom info
  y = pageH - marginB - lh * 6;
  if (groupInfo && groupInfo.className) addCenterText("Kelas: " + groupInfo.className, "normal", 12);
  if (groupInfo && groupInfo.course) addCenterText("Mata Kuliah: " + groupInfo.course, "normal", 12);
  if (groupInfo && groupInfo.lecturer) addCenterText("Dosen Pengampu: " + groupInfo.lecturer, "normal", 12);
  if (groupInfo && groupInfo.institution) { addCenterText(groupInfo.institution.toUpperCase(), "bold", 12); }
  addCenterText(today, "normal", 12);

  // ============================== BAB I ==============================
  newPage();
  addBabHeading("BAB I", "PENDAHULUAN");
  addSubHeading("1.1", "Latar Belakang");
  addParagraph("Pohon filogenetik merupakan representasi grafis hubungan kekerabatan evolusioner antar organisme yang sangat berguna untuk memahami sejarah evolusi suatu kelompok spesies. Salah satu metode klasik untuk membangun pohon filogenetik berdasarkan matriks jarak adalah UPGMA, singkatan dari Unweighted Pair Group Method with Arithmetic Mean. Metode ini bekerja secara aglomeratif dengan menggabungkan pasangan cluster yang memiliki jarak terkecil pada setiap iterasi.");
  addParagraph("UPGMA mengasumsikan bahwa laju evolusi adalah konstan, atau yang dikenal sebagai molecular clock hypothesis. Dengan asumsi tersebut, pohon yang dihasilkan bersifat ultrametrik, artinya semua daun atau leaf berada pada level yang sama jika diukur dari akar. Pendekatan ini banyak digunakan sebagai pengantar untuk memahami metode-metode rekonstruksi filogenetik yang lebih kompleks.");
  addSubHeading("1.2", "Tujuan Praktikum");
  addParagraph("Praktikum ini dilakukan dengan tujuan sebagai berikut:");
  addLetterList([
    "Menghitung matriks jarak antar sekuens DNA menggunakan Hamming distance.",
    "Membangun pohon filogenetik secara bertahap menggunakan metode UPGMA.",
    "Menginterpretasi hubungan kekerabatan antar spesies berdasarkan pohon yang dihasilkan.",
  ]);
  addSubHeading("1.3", "Data Sekuens");
  addParagraph("Data yang digunakan dalam praktikum ini adalah " + species.length + " sekuens DNA dari spesies hipotetik dengan panjang " + species[0].seq.length + " nukleotida. Sekuens-sekuens tersebut disajikan pada tabel berikut.");
  ensureSpace(20);
  doc.autoTable({
    head: [["Spesies", "Sekuens DNA"]],
    body: species.map((s) => [s.name, (s.seq.match(/.{1,3}/g) || []).join(" ")]),
    startY: y, theme: "grid",
    styles: { font: "times", fontSize: 11, cellPadding: 1.8, lineColor: [80,80,80], lineWidth: 0.2 },
    headStyles: { fillColor: [230, 230, 245], textColor: [30,30,30], fontStyle: "bold", halign: "center" },
    columnStyles: { 0: { halign: "center", cellWidth: 28 }, 1: { halign: "left", font: "courier" } },
    margin: { left: marginL, right: marginR },
  });
  y = doc.lastAutoTable.finalY + lh * 0.4;
  doc.setFont("times", "italic"); doc.setFontSize(11);
  ensureSpace(lh); doc.text("Tabel 1.1 Daftar sekuens DNA yang dianalisis", pageW / 2, y, { align: "center" }); y += lh;

  // ============================== BAB II ==============================
  newPage();
  addBabHeading("BAB II", "DASAR TEORI");
  addSubHeading("2.1", "Hamming Distance");
  addParagraph("Hamming distance antara dua sekuens dengan panjang yang sama didefinisikan sebagai jumlah posisi di mana kedua sekuens memiliki simbol yang berbeda. Pada konteks bioinformatika, Hamming distance digunakan sebagai ukuran sederhana ketidaksamaan dua sekuens DNA. Sebagai contoh, jika sekuens A adalah ATGCCTACT dan sekuens B adalah ATGCTCACT, maka kedua sekuens berbeda pada posisi keempat dan kelima, sehingga Hamming distance bernilai 2.");
  addSubHeading("2.2", "Algoritma UPGMA");
  addParagraph("Algoritma UPGMA bekerja dengan tahapan-tahapan berikut:");
  addNumberedList([
    "Hitung matriks jarak awal antar semua pasangan sekuens.",
    "Cari pasangan cluster dengan jarak terkecil pada matriks.",
    "Gabungkan kedua cluster tersebut menjadi sebuah cluster baru. Tinggi dari node baru ditetapkan sebesar setengah dari nilai jarak yang digabungkan.",
    "Hitung jarak antara cluster baru dengan setiap cluster lainnya menggunakan rumus rata-rata berbobot, yaitu d(U, X) = (|i| · d(i, X) + |j| · d(j, X)) / (|i| + |j|), dengan |i| dan |j| menyatakan jumlah anggota dari cluster i dan j.",
    "Ulangi langkah kedua sampai keempat hingga seluruh cluster bergabung menjadi satu pohon utuh.",
  ]);

  // ============================== BAB III ==============================
  newPage();
  addBabHeading("BAB III", "HASIL DAN PEMBAHASAN");
  addSubHeading("3.1", "Matriks Jarak Awal");
  addParagraph("Matriks jarak Hamming dihitung untuk setiap pasangan spesies. Hasilnya disajikan pada Tabel 3.1 berikut.");
  addMatrixTable(distance.labels, distance.matrix, null);
  doc.setFont("times", "italic"); doc.setFontSize(11);
  ensureSpace(lh); doc.text("Tabel 3.1 Matriks jarak Hamming awal", pageW / 2, y, { align: "center" }); y += lh;

  addSubHeading("3.2", "Iterasi UPGMA");
  addParagraph("Berikut disajikan rincian setiap iterasi penggabungan cluster. Pada setiap iterasi ditunjukkan pasangan dengan jarak minimum, perhitungan tinggi node, perhitungan jarak baru, serta matriks jarak yang baru.");
  for (let i = 1; i < result.iterations.length; i++) {
    const it = result.iterations[i];
    addSubSubHeading("3.2." + i, "Iterasi ke-" + i);
    addParagraph("Pada iterasi ini, pasangan dengan jarak terkecil adalah " + it.minPair[0] + " dan " + it.minPair[1] + " dengan nilai jarak " + fmt(it.minValue) + ". Tinggi node baru dihitung sebagai " + fmt(it.minValue) + " / 2 = " + fmt(it.newHeight) + ". Cluster baru yang terbentuk dinotasikan sebagai " + it.newClusterLabel + ".");
    if (it.newDistances && it.newDistances.length > 0) {
      addParagraph("Selanjutnya dihitung jarak cluster baru " + it.newClusterLabel + " terhadap cluster-cluster yang lain dengan menggunakan rumus rata-rata berbobot. Ukuran cluster yang digabung adalah |" + it.minPair[0] + "| = " + it.sizes[0] + " dan |" + it.minPair[1] + "| = " + it.sizes[1] + ". Hasil perhitungannya adalah sebagai berikut:");
      addLetterList(it.newDistances.map((nd) => "d(" + it.newClusterLabel + ", " + nd.otherLabel + ") = " + nd.formula));
    } else {
      addParagraph("Pada iterasi ini hanya tersisa satu cluster, sehingga tidak ada perhitungan jarak lanjutan.");
    }
    addParagraph("Matriks jarak setelah penggabungan disajikan pada tabel di bawah ini.");
    addMatrixTable(it.labels, it.matrix, null);
  }

  addSubHeading("3.3", "Ringkasan Penggabungan");
  addParagraph("Tabel berikut merangkum urutan penggabungan cluster beserta tinggi setiap node internal pada pohon filogenetik.");
  ensureSpace(20);
  doc.autoTable({
    head: [["Step", "Cluster Digabung", "Jarak (d)", "Tinggi (d/2)", "Cluster Baru"]],
    body: result.merges.map((m) => [m.step, m.pair[0] + " + " + m.pair[1], fmt(m.distance), fmt(m.height), m.newClusterLabel]),
    startY: y, theme: "grid",
    styles: { font: "times", fontSize: 11, halign: "center", cellPadding: 1.8, lineColor: [80,80,80], lineWidth: 0.2 },
    headStyles: { fillColor: [230, 230, 245], textColor: [30,30,30], fontStyle: "bold" },
    margin: { left: marginL, right: marginR },
  });
  y = doc.lastAutoTable.finalY + lh * 0.4;
  doc.setFont("times", "italic"); doc.setFontSize(11);
  ensureSpace(lh); doc.text("Tabel 3.2 Ringkasan urutan penggabungan cluster", pageW / 2, y, { align: "center" }); y += lh;

  addSubHeading("3.4", "Pohon Filogenetik UPGMA");
  addParagraph("Pohon filogenetik hasil dari metode UPGMA disajikan pada Gambar 3.1. Sumbu vertikal menunjukkan tinggi atau jarak evolusioner. Daun atau leaf berada pada bagian bawah pohon, sedangkan akar berada pada bagian atas. Pada setiap node internal diberi label tinggi penggabungan.");
  await addTreeImage();
  addParagraph("Format Newick dari pohon yang dihasilkan adalah sebagai berikut: " + window.UPGMA.toNewick(result.tree) + ";");

  // ============================== BAB IV ==============================
  newPage();
  addBabHeading("BAB IV", "KESIMPULAN");
  const first = result.merges[0], last = result.merges[result.merges.length - 1];
  addParagraph("Berdasarkan hasil analisis UPGMA terhadap " + species.length + " spesies yang dianalisis, dapat ditarik beberapa kesimpulan sebagai berikut:");
  addNumberedList([
    "Pasangan spesies dengan kekerabatan paling dekat adalah " + first.pair[0] + " dan " + first.pair[1] + " dengan jarak Hamming terkecil sebesar " + fmt(first.distance) + ", yang bergabung pada tinggi " + fmt(first.height) + ".",
    "Pembentukan pohon filogenetik dilakukan melalui " + result.merges.length + " iterasi penggabungan cluster.",
    "Akar pohon berada pada tinggi " + fmt(last.height) + " yang menunjukkan jarak evolusioner terbesar dalam kelompok yang dianalisis.",
    "Asumsi UPGMA berupa laju evolusi konstan menghasilkan pohon yang bersifat ultrametrik, yaitu pohon dengan seluruh daun berada pada level yang sama.",
    "Spesies yang bergabung pada tinggi rendah memiliki kekerabatan yang lebih dekat, sebaliknya yang bergabung pada tinggi besar memiliki kekerabatan yang lebih jauh.",
  ]);

  doc.save("Laporan-UPGMA-" + new Date().toISOString().slice(0, 10) + ".pdf");
}

// =============================================================
// Main App
// =============================================================
function GroupInfoModal({ initial, onCancel, onSubmit }) {
  const [groupName, setGroupName] = useState(initial.groupName || "");
  const [className, setClassName] = useState(initial.className || "");
  const [course, setCourse] = useState(initial.course || "Bioinformatika");
  const [lecturer, setLecturer] = useState(initial.lecturer || "");
  const [institution, setInstitution] = useState(initial.institution || "");
  const [members, setMembers] = useState(initial.members && initial.members.length ? initial.members : [{ name: "", nim: "" }]);
  const update = (i, k, v) => { const c = members.slice(); c[i] = { ...c[i], [k]: v }; setMembers(c); };
  const addM = () => setMembers([...members, { name: "", nim: "" }]);
  const rmM = (i) => { if (members.length <= 1) return; const c = members.slice(); c.splice(i, 1); setMembers(c); };
  const submit = () => onSubmit({ groupName, className, course, lecturer, institution, members: members.filter((m) => m.name.trim()) });
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{initial.format === "docx" ? "📝" : "📄"} Info Kelompok untuk Laporan</h2>
        <p className="modal-sub">Isi data berikut sebelum mengunduh laporan {initial.format === "docx" ? "Word" : "PDF"}. Kosongkan jika tidak relevan, semuanya opsional.</p>
        <div className="field"><label>Nama Kelompok</label><input value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="contoh: Kelompok 5" /></div>
        <div className="field"><label>Kelas</label><input value={className} onChange={(e) => setClassName(e.target.value)} placeholder="contoh: Bioinformatika - A" /></div>
        <div className="field"><label>Mata Kuliah</label><input value={course} onChange={(e) => setCourse(e.target.value)} /></div>
        <div className="field"><label>Dosen Pengampu</label><input value={lecturer} onChange={(e) => setLecturer(e.target.value)} placeholder="contoh: Dr. ..." /></div>
        <div className="field"><label>Institusi / Universitas</label><input value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="contoh: Universitas ..." /></div>
        <div className="field">
          <label>Anggota Kelompok</label>
          {members.map((m, i) => (
            <div className="member-row" key={i}>
              <div className="num">{i + 1}.</div>
              <input value={m.name} onChange={(e) => update(i, "name", e.target.value)} placeholder="Nama lengkap" />
              <input value={m.nim} onChange={(e) => update(i, "nim", e.target.value)} placeholder="NIM / NPM (opsional)" />
              <button className="icon-btn" onClick={() => rmM(i)} disabled={members.length <= 1} title="Hapus">✕</button>
            </div>
          ))}
          <button className="btn" style={{ marginTop: 6 }} onClick={addM}>+ Tambah Anggota</button>
        </div>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onCancel}>Batal</button>
          <button className="btn" onClick={() => onSubmit(null)}>Lewati &amp; Buat Tanpa Info</button>
          <button className="btn btn-primary" onClick={submit}>{initial.format === "docx" ? "📝 Buat Laporan Word" : "📄 Buat Laporan PDF"}</button>
        </div>
      </div>
    </div>
  );
}
function App() {
  const [species, setSpecies] = useState(DEFAULT_SEQUENCES.slice());
  const [activeView, setActiveView] = useState("input");
  const [errors, setErrors] = useState([]);
  const [result, setResult] = useState(null);
  const [phaseIdx, setPhaseIdx] = useState(-1);
  const [runState, setRunState] = useState("idle"); // idle | running | paused | done
  const [speed, setSpeed] = useState(1500);
  const [downloading, setDownloading] = useState("");
  const [toast, setToast] = useState(null);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [pendingFormat, setPendingFormat] = useState("pdf");
  const [logoData, setLogoData] = useState(null);
  const [groupInfo, setGroupInfo] = useState({ groupName: "", className: "", course: "Bioinformatika", lecturer: "", institution: "", members: [{ name: "", nim: "" }] });
  const [loadingState, setLoadingState] = useState({ show: false, step: "", progress: 0 });
  const captureRef = useRef(null);
  const treeSvgRef = useRef(null);
  const phaseTimer = useRef(null);

  const phases = useMemo(() => result ? buildPhases(result.iterations, result.merges) : [], [result]);
  const groupEnds = useMemo(() => phases.length ? computeGroupEnds(phases) : [], [phases]);


  // Load BINUS logo for reports
  useEffect(() => {
    const img = new Image();
    img.onload = async () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
        canvas.getContext("2d").drawImage(img, 0, 0);
        const dataUrl = canvas.toDataURL("image/png");
        const blob = await (await fetch(dataUrl)).blob();
        const buffer = new Uint8Array(await blob.arrayBuffer());
        setLogoData({ dataUrl, buffer, w: img.naturalWidth, h: img.naturalHeight });
      } catch (e) { console.warn("Logo load failed:", e); }
    };
    img.onerror = () => console.warn("logobinus.png tidak ditemukan");
    img.src = "logobinus.png";
  }, []);

  function showToast(msg, type) { setToast({ msg, type }); setTimeout(() => setToast(null), 2500); }

  function validate() {
    const errs = [];
    if (species.length < 2) errs.push("Minimal 2 spesies diperlukan.");
    const names = species.map((s) => s.name.trim()).filter(Boolean);
    if (new Set(names).size !== names.length) errs.push("Nama spesies tidak boleh duplikat.");
    
    // Clean sequences first
    const cleaned = species.map(s => ({ name: s.name, seq: cleanSeq(s.seq) }));
    
    cleaned.forEach((s, i) => {
      if (!s.name.trim()) errs.push("Spesies #" + (i + 1) + ": nama kosong.");
      if (!s.seq) errs.push("Spesies " + (s.name || "#" + (i + 1)) + ": sekuens kosong setelah cleaning.");
      else if (!validateDna(s.seq)) errs.push("Spesies " + s.name + ": sekuens mengandung karakter tidak valid setelah cleaning. Hanya A/C/G/T/U yang diperbolehkan.");
    });
    
    return errs;
  }

  async function startCalculation() {
    const errs = validate();
    setErrors(errs);
    if (errs.length) return;
    
    setLoadingState({ show: true, step: "🧬 Membersihkan FASTA headers dan karakter non-DNA...", progress: 10 });
    await new Promise(r => setTimeout(r, 100));
    
    const cleaned = species.map(s => ({ name: s.name, seq: cleanSeq(s.seq) }));
    
    setLoadingState({ show: true, step: "📏 Memeriksa panjang sequence...", progress: 20 });
    await new Promise(r => setTimeout(r, 50));
    
    const lengths = cleaned.map(s => s.seq.length);
    const minLen = Math.min(...lengths);
    const maxLen = Math.max(...lengths);
    
    let finalSeqs = cleaned;
    let trimWarning = null;
    if (minLen !== maxLen) {
      setLoadingState({ show: true, step: `✂️ Auto-trimming ke ${minLen} bp (panjang terpendek)...`, progress: 30 });
      await new Promise(r => setTimeout(r, 100));
      finalSeqs = cleaned.map(s => ({ name: s.name, seq: s.seq.substring(0, minLen) }));
      trimWarning = `⚠ Sequence memiliki panjang berbeda (${minLen} - ${maxLen} bp). Semua sequence otomatis dipotong ke ${minLen} bp (panjang terpendek) untuk analisis UPGMA. Hanya ${minLen} bp pertama dari tiap sequence yang digunakan.`;
    }
    
    const seqsObj = {};
    finalSeqs.forEach((s) => { seqsObj[s.name] = s.seq; });
    
    const totalPairs = (species.length * (species.length - 1)) / 2;
    setLoadingState({ show: true, step: `📊 Menghitung Hamming distance (${totalPairs} pasangan × ${minLen} bp)...`, progress: 40 });
    await new Promise(r => setTimeout(r, 100));
    
    const { labels, matrix } = window.UPGMA.buildDistanceMatrix(seqsObj);
    
    setLoadingState({ show: true, step: `🌳 Menjalankan algoritma UPGMA (${species.length - 1} iterasi)...`, progress: 70 });
    await new Promise(r => setTimeout(r, 100));
    
    const r = window.UPGMA.upgma(labels, matrix);
    
    setLoadingState({ show: true, step: "✅ Menyiapkan visualisasi...", progress: 95 });
    await new Promise(res => setTimeout(res, 200));
    
    setResult({ ...r, distance: { labels, matrix }, trimWarning, originalLengths: lengths, trimmedLength: minLen });
    setPhaseIdx(-1); setRunState("running");
    setActiveView("steps");
    setLoadingState({ show: false, step: "", progress: 0 });
  }

  // Auto-advance phases
  useEffect(() => {
    if (runState !== "running" || !result) return;
    if (phaseIdx >= phases.length - 1) { setRunState("done"); return; }
    phaseTimer.current = setTimeout(() => setPhaseIdx((p) => p + 1), speed);
    return () => clearTimeout(phaseTimer.current);
  }, [phaseIdx, runState, phases.length, speed, result]);

  function pause() { setRunState("paused"); clearTimeout(phaseTimer.current); }
  function resume() { setRunState("running"); }
  function skipStep() {
    if (!result) return;
    const next = groupEnds.find((e) => e > phaseIdx);
    if (next !== undefined) setPhaseIdx(next);
  }
  function skipAll() {
    if (!result) return;
    clearTimeout(phaseTimer.current);
    setPhaseIdx(phases.length - 1); setRunState("done");
  }
  function restart() {
    if (!result) return;
    clearTimeout(phaseTimer.current);
    setPhaseIdx(-1); setRunState("running");
  }

  const progress = phases.length > 0 ? ((phaseIdx + 1) / phases.length) * 100 : 0;
  const currentNarration = phaseIdx >= 0 && phaseIdx < phases.length ? phases[phaseIdx].narration : "";
  const showSeq = phaseIdx >= 0 && phases.findIndex((p) => p.kind === "sequences") <= phaseIdx;
  const showMatrix0 = phaseIdx >= 0 && phases.findIndex((p) => p.kind === "matrix0") <= phaseIdx;
  const visibleIters = useMemo(() => {
    if (!result) return [];
    const map = new Map();
    for (let i = 0; i <= phaseIdx; i++) {
      const p = phases[i]; if (!p || !p.iterIdx) continue;
      const cur = map.get(p.iterIdx); const order = ["iter-detect", "iter-height", "iter-newdist", "iter-newmat"];
      const rank = order.indexOf(p.kind);
      if (cur === undefined || rank > cur) map.set(p.iterIdx, rank);
    }
    if (runState === "done") {
      for (let k = 1; k < result.iterations.length; k++) map.set(k, 3);
    }
    return map;
  }, [phaseIdx, phases, result, runState]);
  const showSummary = result && (runState === "done" || phases.findIndex((p) => p.kind === "summary") <= phaseIdx);
  const visibleMerges = useMemo(() => {
    if (!result) return 0;
    if (runState === "done") return result.merges.length;
    let c = 0;
    for (let i = 0; i <= phaseIdx; i++) { if (phases[i] && phases[i].kind === "tree-draw") c = phases[i].mergeIdx + 1; }
    return c;
  }, [phaseIdx, phases, result, runState]);
  const showConclusion = result && (runState === "done" || (phases[phaseIdx] && phases[phaseIdx].kind === "conclusion"));

  // PNG download
  async function downloadPng(targetId, filename) {
    setDownloading(targetId);
    try {
      let target = document.getElementById(targetId);
      if (!target) target = captureRef.current;
      const canvas = await html2canvas(target, { backgroundColor: "#0b1020", scale: 2, useCORS: true, logging: false });
      const link = document.createElement("a");
      link.download = filename; link.href = canvas.toDataURL("image/png"); link.click();
      showToast("PNG berhasil diunduh", "success");
    } catch (e) { showToast("Gagal: " + e.message, "error"); }
    setDownloading("");
  }
  function openReportModal(format) {
    if (!result) return;
    setPendingFormat(format);
    setShowGroupModal(true);
  }
  async function runReportWith(info) {
    setShowGroupModal(false);
    if (info) setGroupInfo(info);
    const f = pendingFormat;
    setDownloading(f);
    try {
      if (f === "docx") {
        await generateDocxReport({ species, distance: result.distance, result, treeSvgEl: treeSvgRef.current, groupInfo: info, logoData });
        showToast("Laporan Word berhasil diunduh", "success");
      } else {
        await generatePdfReport({ species, distance: result.distance, result, treeSvgEl: treeSvgRef.current, groupInfo: info, logoData });
        showToast("Laporan PDF berhasil diunduh", "success");
      }
    } catch (e) { showToast("Gagal: " + e.message, "error"); console.error(e); }
    setDownloading("");
  }

  // sample for hamming explanation
  const sample = useMemo(() => {
    if (!result || species.length < 2) return null;
    const a = species[0], b = species[1];
    const aFmt = a.seq.split("").map((ch, i) => ch === b.seq[i] ? ch : "[" + ch + "]").join(" ");
    const bFmt = b.seq.split("").map((ch, i) => ch === a.seq[i] ? ch : "[" + ch + "]").join(" ");
    const d = window.UPGMA.hammingDistance(a.seq, b.seq);
    return { a: a.name, b: b.name, aFmt, bFmt, d };
  }, [result, species]);

  return (
    <div className="app">
      <Sidebar activeView={activeView} setActiveView={setActiveView} hasResult={!!result} runState={runState} progress={progress} />
      <main className="main">
        <div className="topbar">
          <div>
            <h1>Dashboard UPGMA</h1>
            <div className="sub">Pohon filogenetik dari sekuens DNA dengan visualisasi step-by-step.</div>
          </div>
          <div className="chip"><span className="dot"></span>{species.length} spesies dimuat</div>
        </div>

        {activeView === "input" && (
          <>
            <Stats species={species} sequenceLength={species[0] ? cleanSeq(species[0].seq).length : 0} numMerges={result ? result.merges.length : 0} rootHeight={result ? result.tree.height : null} />
            <SpeciesEditor species={species} setSpecies={setSpecies} errors={errors} />
            <div className="actions" style={{ marginTop: 4 }}>
              <button className="btn btn-primary" onClick={startCalculation}>▶ Hitung UPGMA &amp; Mulai Animasi</button>
            </div>
          </>
        )}

        {activeView === "steps" && result && (
          <>
            {result.trimWarning && (
              <div style={{ background: "linear-gradient(135deg, rgba(199,159,59,0.15), rgba(212,167,56,0.10))", border: "1px solid rgba(199,159,59,0.4)", borderRadius: 12, padding: "14px 18px", marginBottom: 16, color: "#7a5800" }}>
                <strong>📏 Auto-Trimming:</strong> {result.trimWarning}
                <div style={{ marginTop: 6, fontSize: "0.88em", opacity: 0.9 }}>Panjang asli: {result.originalLengths.join(", ")} bp → Digunakan: {result.trimmedLength} bp</div>
              </div>
            )}
            <div className="controls-bar">
              <div className="controls-left">
                {runState === "running" ? (
                  <button className="btn" onClick={pause}>⏸ Pause</button>
                ) : runState === "paused" ? (
                  <button className="btn btn-primary" onClick={resume}>▶ Resume</button>
                ) : null}
                <button className="btn" onClick={skipStep} disabled={runState === "done"}>⏭ Skip Step</button>
                <button className="btn btn-warning" onClick={skipAll} disabled={runState === "done"}>⏩ Skip Semua</button>
                <button className="btn btn-ghost" onClick={restart}>↺ Restart</button>
                <div className="speed-control"><span>Kecepatan</span>
                  <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                    <option value="500">Cepat</option><option value="1500">Normal</option><option value="2800">Lambat</option>
                  </select>
                </div>
              </div>
              <div className="progress-bar"><div className="progress-fill" style={{ width: progress + "%" }}></div></div>
            </div>
            {currentNarration && (
              <div className="iter-narration"><strong>📝 Sedang dikerjakan: </strong>{currentNarration}</div>
            )}

            <div ref={captureRef} id="captureArea">
              {showSeq && <Step0Sequences species={species} />}
              {showMatrix0 && <Step1DistanceMatrix labels={result.distance.labels} matrix={result.distance.matrix} sample={sample} />}
              {result.iterations.slice(1).map((it, k) => {
                const idx = k + 1;
                if (!visibleIters.has(idx)) return null;
                const rank = visibleIters.get(idx);
                const kindMap = ["iter-detect", "iter-height", "iter-newdist", "iter-newmat"];
                return <IterationBlock key={idx} it={it} idx={idx} phaseKind={kindMap[rank]} />;
              })}
              {showSummary && <MergeSummary merges={result.merges} visibleCount={result.merges.length} />}
              {visibleMerges > 0 && (
                <div className="card">
                  <h2><span className="section-badge">Pohon</span> Pohon Filogenetik UPGMA (live)</h2>
                  <div className="tree-container" id="treeContainer">
                    <TreeSVG root={result.tree} merges={result.merges} visibleMerges={visibleMerges} svgRef={null} />
                  </div>
                  <div className="tree-legend"><strong>Newick:</strong> <code>{window.UPGMA.toNewick(result.tree)};</code></div>
                </div>
              )}
              {showConclusion && <Conclusion merges={result.merges} />}
            </div>
          </>
        )}

        {activeView === "tree" && result && (
          <div className="card">
            <h2><span className="section-badge">Pohon</span> Pohon Filogenetik Final</h2>
            <div className="tree-container" id="treeContainerFinal">
              <TreeSVG root={result.tree} merges={result.merges} visibleMerges={result.merges.length} svgRef={null} />
            </div>
            <div className="tree-legend"><strong>Newick:</strong> <code>{window.UPGMA.toNewick(result.tree)};</code></div>
            <Conclusion merges={result.merges} />
          </div>
        )}

        {activeView === "download" && result && (
          <div className="card">
            <h2><span className="section-badge">Download</span> Ekspor Hasil</h2>
            <p className="muted">{runState === "done" ? "Animasi selesai. Silakan unduh hasilnya." : "Tip: tekan ⏩ Skip Semua di tab Langkah Perhitungan untuk menyelesaikan semua step terlebih dulu."} <br/><span style={{ fontSize: "0.85em", opacity: 0.85 }}>Untuk download tabel per item (matriks awal, tiap iterasi, ringkasan), gunakan tombol <strong>⬇️ PNG</strong> yang tersedia di header masing-masing tabel di tab Langkah Perhitungan.</span></p>
            <div className="download-grid" style={{ marginTop: 14 }}>
              <div className="dl-tile" onClick={() => downloadPng("captureAreaFull", "upgma-hasil-lengkap.png")}>
                <div className="icon">🖼️</div><div className="title">PNG - Hasil Lengkap</div>
                <div className="desc">Seluruh langkah dan pohon dalam satu gambar</div>
                {downloading === "captureAreaFull" && <div className="muted" style={{ marginTop: 4 }}><span className="spinner"></span> memproses...</div>}
              </div>
              <div className="dl-tile" onClick={() => downloadPng("treeContainerFull", "upgma-pohon.png")}>
                <div className="icon">🌳</div><div className="title">PNG - Pohon Saja</div>
                <div className="desc">Hanya gambar pohon filogenetik</div>
                {downloading === "treeContainerFull" && <div className="muted" style={{ marginTop: 4 }}><span className="spinner"></span> memproses...</div>}
              </div>
              <div className="dl-tile" onClick={() => openReportModal("pdf")}>
                <div className="icon">📄</div><div className="title">PDF - Laporan Lengkap</div>
                <div className="desc">Times New Roman, 1.5 spasi, rata kanan-kiri, format laporan akademik</div>
                {downloading === "pdf" && <div className="muted" style={{ marginTop: 4 }}><span className="spinner"></span> memproses...</div>}
              </div>
              <div className="dl-tile" onClick={() => openReportModal("docx")}>
                <div className="icon">📝</div><div className="title">Word (.docx) - Laporan Lengkap</div>
                <div className="desc">Bisa diedit di Microsoft Word / Google Docs. Format sama dengan PDF.</div>
                {downloading === "docx" && <div className="muted" style={{ marginTop: 4 }}><span className="spinner"></span> memproses...</div>}
              </div>
            </div>
          </div>
        )}

        {result && (
          <div id="captureAreaFull" className="hidden-capture">
            <Step0Sequences species={species} />
            <div id="calculationTablesFull">
              <Step1DistanceMatrix labels={result.distance.labels} matrix={result.distance.matrix} sample={sample} />
              {result.iterations.slice(1).map((it, k) => (
                <IterationBlock key={k+1} it={it} idx={k+1} phaseKind="done" />
              ))}
              <MergeSummary merges={result.merges} visibleCount={result.merges.length} />
            </div>
            <div className="card">
              <h2><span className="section-badge">Pohon</span> Pohon Filogenetik UPGMA</h2>
              <div className="tree-container" id="treeContainerFull">
                <TreeSVG root={result.tree} merges={result.merges} visibleMerges={result.merges.length} svgRef={treeSvgRef} />
              </div>
              <div className="tree-legend"><strong>Newick:</strong> <code>{window.UPGMA.toNewick(result.tree)};</code></div>
            </div>
            <Conclusion merges={result.merges} />
          </div>
        )}
        {showGroupModal && (
          <GroupInfoModal initial={Object.assign({}, groupInfo, { format: pendingFormat })} onCancel={() => setShowGroupModal(false)} onSubmit={runReportWith} />
        )}
        {toast && <div className={"toast " + (toast.type || "")}>{toast.msg}</div>}
        {loadingState.show && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(15, 40, 28, 0.85)", backdropFilter: "blur(8px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999 }}>
            <div style={{ background: "var(--panel)", border: "1px solid var(--border-2)", borderRadius: 18, padding: 32, maxWidth: 500, width: "90%", boxShadow: "var(--shadow-lg)" }}>
              <div style={{ textAlign: "center", marginBottom: 20 }}>
                <div className="spinner" style={{ width: 60, height: 60, margin: "0 auto 16px", border: "4px solid rgba(46,139,87,0.2)", borderTopColor: "var(--primary)", borderRadius: "50%", animation: "spin 0.8s linear infinite" }}></div>
                <div style={{ fontSize: "1.8rem", marginBottom: 8 }}>🧬</div>
                <h3 style={{ fontSize: "1.3rem", fontWeight: 700, color: "var(--text)", marginBottom: 8 }}>Memproses Data...</h3>
                <p style={{ color: "var(--muted)", fontSize: "0.95rem" }}>{loadingState.step}</p>
              </div>
              <div style={{ background: "var(--panel-soft)", borderRadius: 999, height: 12, overflow: "hidden", border: "1px solid var(--border)" }}>
                <div style={{ height: "100%", background: "linear-gradient(90deg, var(--primary), var(--accent))", width: loadingState.progress + "%", transition: "width 0.3s ease" }}></div>
              </div>
              <div style={{ textAlign: "center", marginTop: 12, fontSize: "0.85rem", color: "var(--muted)", fontFamily: "JetBrains Mono, monospace" }}>{loadingState.progress}%</div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);

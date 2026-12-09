// DNA Viewer - User Input Mode

const BASE_COLORS = {
  A: "#22c55e",
  T: "#ef4444",
  C: "#3b82f6",
  G: "#f59e0b",
  N: "#9ca3af"
};

const form = document.getElementById("dnaForm");
const resultsSection = document.getElementById("results");
const partsContainer = document.getElementById("parts");
const metaContainer = document.getElementById("meta");
const speciesTitle = document.getElementById("speciesTitle");
const speciesCommon = document.getElementById("speciesCommon");
const speciesDesc = document.getElementById("speciesDesc");
const downloadAllBtn = document.getElementById("downloadAll");
const clearBtn = document.getElementById("clearBtn");
const exampleBtn = document.getElementById("exampleBtn");
const errorBox = document.getElementById("errorBox");

let generatedParts = [];
let currentSpecies = "sequence";

form.addEventListener("submit", (e) => {
  e.preventDefault();
  generate();
});

clearBtn.addEventListener("click", () => {
  form.reset();
  resultsSection.hidden = true;
  errorBox.hidden = true;
  partsContainer.innerHTML = "";
  generatedParts = [];
});

exampleBtn.addEventListener("click", () => {
  document.getElementById("scientificName").value = "Ornithorhynchus anatinus";
  document.getElementById("commonName").value = "Platypus";
  document.getElementById("accession").value = "NC_000891.1";
  document.getElementById("description").value =
    "Mitochondrion, complete genome (contoh data dari NCBI RefSeq).";
  document.getElementById("sequence").value =
    "GCACTCGTAGCTTAAACTCTTAAAGCAATACACTGAAAATGTTTAGATGATTCGTAACTGAACCCGAGCG" +
    "CATAAAGGTTTGGTCCTAGCCTTACTGTTAGATTTGATTAGATTTATACATGCAAGTATCCGCAACCCAG" +
    "TGAGAATACCCTAAAAACTCTTAACAAGTTAGAAGGAGTAGATATCAGGCACACTAAAGTAGCCCACAAC" +
    "ATCTTGCCCTAGCCACACCCCCACGGGACACAGCAGTAATAGAAATTAGTCAATAAACGCAAGTTTGAAC" +
    "AAGTCATAATCAATAAGAGTCGGTAAATTTCGTGCCAGCCACCGCGGTCATACGATTGACTCAACCTAAC";
});

downloadAllBtn.addEventListener("click", async () => {
  for (let i = 0; i < generatedParts.length; i++) {
    downloadPart(i);
    // small delay biar browser gak ngeblock multi-download
    await new Promise((r) => setTimeout(r, 250));
  }
});

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.hidden = false;
}

function generate() {
  errorBox.hidden = true;

  const scientificName = document.getElementById("scientificName").value.trim();
  const commonName = document.getElementById("commonName").value.trim();
  const accession = document.getElementById("accession").value.trim();
  const description = document.getElementById("description").value.trim();
  const rawSeq = document.getElementById("sequence").value;
  const partSize = parseInt(document.getElementById("partSize").value, 10);
  const basesPerRow = parseInt(document.getElementById("basesPerRow").value, 10);

  // Bersihkan FASTA header & whitespace
  const cleaned = rawSeq
    .split(/\r?\n/)
    .filter((line) => !line.startsWith(">"))
    .join("")
    .replace(/\s+/g, "")
    .toUpperCase();

  if (!cleaned) {
    showError("Sequence DNA kosong. Tempel sequence-nya dulu ya.");
    return;
  }

  if (!/^[ATCGN]+$/.test(cleaned)) {
    const invalid = [...new Set(cleaned.replace(/[ATCGN]/g, ""))].join(", ");
    showError(
      `Sequence mengandung karakter tidak valid: ${invalid}. Hanya A, T, C, G, N yang diterima.`
    );
    return;
  }

  if (!scientificName) {
    showError("Nama spesies (scientific name) wajib diisi.");
    return;
  }

  currentSpecies = scientificName.replace(/\s+/g, "_");

  // Update header info
  speciesTitle.textContent = scientificName;
  speciesCommon.textContent = commonName || "—";
  speciesDesc.textContent = description || "";
  speciesDesc.hidden = !description;

  // Stats
  const total = cleaned.length;
  const counts = { A: 0, T: 0, C: 0, G: 0, N: 0 };
  for (const ch of cleaned) counts[ch]++;
  const gc = (((counts.G + counts.C) / total) * 100).toFixed(2);

  metaContainer.innerHTML = `
    <div class="meta-item"><span class="meta-label">Accession</span><span class="meta-value">${
      accession || "—"
    }</span></div>
    <div class="meta-item"><span class="meta-label">Total Length</span><span class="meta-value">${total.toLocaleString()} bp</span></div>
    <div class="meta-item"><span class="meta-label">GC Content</span><span class="meta-value">${gc}%</span></div>
    <div class="meta-item"><span class="meta-label">A</span><span class="meta-value">${counts.A.toLocaleString()}</span></div>
    <div class="meta-item"><span class="meta-label">T</span><span class="meta-value">${counts.T.toLocaleString()}</span></div>
    <div class="meta-item"><span class="meta-label">C</span><span class="meta-value">${counts.C.toLocaleString()}</span></div>
    <div class="meta-item"><span class="meta-label">G</span><span class="meta-value">${counts.G.toLocaleString()}</span></div>
    ${counts.N ? `<div class="meta-item"><span class="meta-label">N</span><span class="meta-value">${counts.N.toLocaleString()}</span></div>` : ""}
  `;

  // Split jadi parts
  const parts = [];
  for (let i = 0; i < cleaned.length; i += partSize) {
    parts.push({
      start: i + 1,
      end: Math.min(i + partSize, cleaned.length),
      seq: cleaned.slice(i, i + partSize)
    });
  }

  generatedParts = parts.map((p, idx) => ({
    ...p,
    index: idx + 1,
    total: parts.length,
    basesPerRow
  }));

  partsContainer.innerHTML = "";
  generatedParts.forEach((part, idx) => {
    const card = renderPartCard(part, idx, scientificName, accession);
    partsContainer.appendChild(card);
  });

  resultsSection.hidden = false;
  resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderPartCard(part, idx, scientificName, accession) {
  const card = document.createElement("div");
  card.className = "part-card";

  const header = document.createElement("div");
  header.className = "part-header";
  header.innerHTML = `
    <div class="part-title-wrap">
      <span class="part-title">Part ${part.index} of ${part.total}</span>
      <span class="part-range">basa ${part.start.toLocaleString()} – ${part.end.toLocaleString()} (${part.seq.length} bp)</span>
    </div>
    <button class="btn btn-primary" data-idx="${idx}">Download PNG</button>
  `;

  const wrap = document.createElement("div");
  wrap.className = "part-canvas-wrap";
  const canvas = document.createElement("canvas");
  canvas.id = `canvas-${idx}`;
  wrap.appendChild(canvas);

  card.appendChild(header);
  card.appendChild(wrap);

  drawPart(canvas, part, scientificName, accession);

  header.querySelector("button").addEventListener("click", () => downloadPart(idx));

  return card;
}

function drawPart(canvas, part, scientificName, accession) {
  const ctx = canvas.getContext("2d");
  const dpr = 2; // HD scaling

  const cellW = 22;
  const cellH = 28;
  const padX = 40;
  const padTop = 110;
  const padBottom = 60;
  const labelW = 90;
  const rowGap = 8;

  const basesPerRow = part.basesPerRow;
  const rows = Math.ceil(part.seq.length / basesPerRow);

  const cssWidth = padX * 2 + labelW + cellW * basesPerRow;
  const cssHeight = padTop + padBottom + rows * (cellH + rowGap);

  canvas.width = cssWidth * dpr;
  canvas.height = cssHeight * dpr;
  canvas.style.width = cssWidth + "px";
  canvas.style.height = cssHeight + "px";
  ctx.scale(dpr, dpr);

  // Background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  // Title bar
  const grad = ctx.createLinearGradient(0, 0, cssWidth, 0);
  grad.addColorStop(0, "#1a1f3a");
  grad.addColorStop(1, "#2d1b4e");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cssWidth, 70);

  ctx.fillStyle = "#ffffff";
  ctx.font = "italic bold 22px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText(scientificName, padX, 28);

  ctx.font = "13px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillStyle = "#c7d2fe";
  const subtitle =
    `Part ${part.index} / ${part.total}` +
    (accession ? ` · ${accession}` : "") +
    ` · ${part.start.toLocaleString()}–${part.end.toLocaleString()} bp`;
  ctx.fillText(subtitle, padX, 52);

  // Legend (top right of title bar)
  const legendItems = [
    ["A", BASE_COLORS.A],
    ["T", BASE_COLORS.T],
    ["C", BASE_COLORS.C],
    ["G", BASE_COLORS.G]
  ];
  let lx = cssWidth - padX;
  ctx.textBaseline = "middle";
  ctx.font = "bold 13px -apple-system, Segoe UI, Roboto, sans-serif";
  for (let i = legendItems.length - 1; i >= 0; i--) {
    const [base, color] = legendItems[i];
    const w = 32;
    lx -= w + 6;
    ctx.fillStyle = color;
    ctx.fillRect(lx, 28 - 9, 18, 18);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(base, lx + 22, 28);
  }

  // Section header
  ctx.fillStyle = "#475569";
  ctx.font = "12px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(
    `${part.seq.length.toLocaleString()} bp · ${basesPerRow} bases per row`,
    padX,
    padTop - 20
  );

  // Draw bases
  ctx.font = "bold 14px 'SF Mono', Menlo, Consolas, monospace";
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";

  for (let r = 0; r < rows; r++) {
    const y = padTop + r * (cellH + rowGap);
    const rowStart = part.start + r * basesPerRow;

    // Row label (position number)
    ctx.fillStyle = "#94a3b8";
    ctx.font = "11px 'SF Mono', Menlo, Consolas, monospace";
    ctx.textAlign = "right";
    ctx.fillText(rowStart.toLocaleString(), padX + labelW - 12, y + cellH / 2);

    ctx.font = "bold 14px 'SF Mono', Menlo, Consolas, monospace";
    ctx.textAlign = "center";

    for (let c = 0; c < basesPerRow; c++) {
      const idx = r * basesPerRow + c;
      if (idx >= part.seq.length) break;
      const base = part.seq[idx];
      const x = padX + labelW + c * cellW;
      const color = BASE_COLORS[base] || BASE_COLORS.N;

      // Cell background
      ctx.fillStyle = color;
      roundRect(ctx, x + 1, y + 1, cellW - 2, cellH - 2, 4);
      ctx.fill();

      // Letter
      ctx.fillStyle = "#ffffff";
      ctx.fillText(base, x + cellW / 2, y + cellH / 2 + 1);
    }
  }

  // Footer
  ctx.textAlign = "left";
  ctx.fillStyle = "#94a3b8";
  ctx.font = "11px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillText(
    `Generated by DNA Viewer · A=${BASE_COLORS.A}  T=${BASE_COLORS.T}  C=${BASE_COLORS.C}  G=${BASE_COLORS.G}`,
    padX,
    cssHeight - 25
  );
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function downloadPart(idx) {
  const canvas = document.getElementById(`canvas-${idx}`);
  if (!canvas) return;
  const part = generatedParts[idx];
  const link = document.createElement("a");
  link.download = `${currentSpecies}_part${part.index}_of_${part.total}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

// =====================================================================
// ============   TAB NAVIGATION   ====================================
// =====================================================================

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.tab;
    document.querySelectorAll(".tab").forEach((b) => {
      const active = b.dataset.tab === target;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `tab-${target}`);
    });
  });
});

// =====================================================================
// ============   DNA ALIGNMENT (Needleman-Wunsch)   ===================
// =====================================================================

const alignForm = document.getElementById("alignForm");
const alignErrorBox = document.getElementById("alignErrorBox");
const alignResults = document.getElementById("alignResults");
const alignPartsContainer = document.getElementById("alignParts");
const alignMeta = document.getElementById("alignMeta");
const alignTitle = document.getElementById("alignTitle");
const alignSubtitle = document.getElementById("alignSubtitle");
const alignRangeInfo = document.getElementById("alignRangeInfo");
const downloadAllAlignBtn = document.getElementById("downloadAllAlignBtn");
const alignExampleBtn = document.getElementById("alignExampleBtn");
const alignClearBtn = document.getElementById("alignClearBtn");

let currentAlignFilename = "alignment";
// Daftar canvas yang dihasilkan (summary + parts), masing-masing { id, filename }
let alignmentCanvases = [];

alignForm.addEventListener("submit", (e) => {
  e.preventDefault();
  runAlignment();
});

alignClearBtn.addEventListener("click", () => {
  alignForm.reset();
  document.getElementById("labelA").value = "Sequence A";
  document.getElementById("labelB").value = "Sequence B";
  document.getElementById("matchScore").value = 2;
  document.getElementById("mismatchScore").value = -1;
  document.getElementById("gapScore").value = -2;
  document.getElementById("alignMode").value = "local";
  document.getElementById("alignBasesPerRow").value = "60";
  document.getElementById("alignRowsPerPart").value = "10";
  document.getElementById("hideEmptyBlocks").checked = true;
  alignResults.hidden = true;
  alignErrorBox.hidden = true;
  alignPartsContainer.innerHTML = "";
  alignmentCanvases = [];
});

alignExampleBtn.addEventListener("click", () => {
  document.getElementById("labelA").value = "Human (sample)";
  document.getElementById("labelB").value = "Mouse (sample)";
  document.getElementById("seqA").value =
    "ATGGCTAGCTAGCTAGCTACGTAGCTAGCATCGATCGATCGTAGCTAGCATCG";
  document.getElementById("seqB").value =
    "ATGGCTAGCTAGCAGCTACGTAGGTAGCATCGATCGATGCGTAGCTAGCATCG";
});

downloadAllAlignBtn.addEventListener("click", async () => {
  for (let i = 0; i < alignmentCanvases.length; i++) {
    downloadAlignmentCanvas(i);
    await new Promise((r) => setTimeout(r, 250));
  }
});

function downloadAlignmentCanvas(idx) {
  const item = alignmentCanvases[idx];
  if (!item) return;
  const canvas = document.getElementById(item.id);
  if (!canvas) return;
  const link = document.createElement("a");
  link.download = `${item.filename}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

function showAlignError(msg) {
  alignErrorBox.textContent = msg;
  alignErrorBox.hidden = false;
}

function cleanSeq(raw) {
  return raw
    .split(/\r?\n/)
    .filter((line) => !line.startsWith(">"))
    .join("")
    .replace(/\s+/g, "")
    .toUpperCase();
}

function runAlignment() {
  alignErrorBox.hidden = true;

  const labelA = document.getElementById("labelA").value.trim() || "Sequence A";
  const labelB = document.getElementById("labelB").value.trim() || "Sequence B";
  const seqA = cleanSeq(document.getElementById("seqA").value);
  const seqB = cleanSeq(document.getElementById("seqB").value);
  const match = parseInt(document.getElementById("matchScore").value, 10);
  const mismatch = parseInt(document.getElementById("mismatchScore").value, 10);
  const gap = parseInt(document.getElementById("gapScore").value, 10);
  const mode = document.getElementById("alignMode").value; // "local" | "global"
  const hideEmpty = document.getElementById("hideEmptyBlocks").checked;
  const basesPerRow = parseInt(
    document.getElementById("alignBasesPerRow").value,
    10
  );
  const rowsPerPart = parseInt(
    document.getElementById("alignRowsPerPart").value,
    10
  ); // 0 = semua dalam 1 gambar

  if (!seqA || !seqB) {
    showAlignError("Kedua sequence wajib diisi.");
    return;
  }
  if (!/^[ATCGN]+$/.test(seqA) || !/^[ATCGN]+$/.test(seqB)) {
    showAlignError("Sequence hanya boleh berisi karakter A, T, C, G, N.");
    return;
  }
  if (Number.isNaN(match) || Number.isNaN(mismatch) || Number.isNaN(gap)) {
    showAlignError("Parameter scoring harus berupa angka.");
    return;
  }

  // Guard memori. Tiap cell pakai 1 byte (Uint8 trace) + 4 byte (Int32 score) ≈ 5 byte/cell.
  // Kita pakai sliding rows untuk score → cuma 2 baris × m × 4 byte. Trace tetap full → m*n bytes.
  // 50M cells ≈ 50 MB → masih aman di browser modern.
  const cells = seqA.length * seqB.length;
  const MAX_CELLS = 50_000_000;
  if (cells > MAX_CELLS) {
    showAlignError(
      `Sequence terlalu panjang (${seqA.length.toLocaleString()} × ${seqB.length.toLocaleString()} = ${cells.toLocaleString()} cells). ` +
        `Maksimum ${MAX_CELLS.toLocaleString()} cells (kira-kira ~50 MB memori). ` +
        `Coba potong sequence yang lebih pendek dulu.`
    );
    return;
  }

  const t0 = performance.now();
  let result;
  try {
    result =
      mode === "local"
        ? smithWaterman(seqA, seqB, { match, mismatch, gap })
        : needlemanWunsch(seqA, seqB, { match, mismatch, gap });
  } catch (err) {
    showAlignError(
      `Gagal menjalankan alignment: ${err.message}. Coba gunakan sequence yang lebih pendek.`
    );
    return;
  }
  const elapsed = (performance.now() - t0).toFixed(1);

  // Stats
  let matches = 0,
    mismatches = 0,
    gaps = 0;
  for (let i = 0; i < result.alignedA.length; i++) {
    const a = result.alignedA[i];
    const b = result.alignedB[i];
    if (a === "-" || b === "-") gaps++;
    else if (a === b) matches++;
    else mismatches++;
  }
  const alnLen = result.alignedA.length;
  const identity = alnLen ? ((matches / alnLen) * 100).toFixed(2) : "0.00";

  const algoName =
    mode === "local" ? "Smith-Waterman (local)" : "Needleman-Wunsch (global)";

  alignTitle.textContent = `${labelA}  vs  ${labelB}`;
  alignSubtitle.textContent = `${algoName} · match=${match}, mismatch=${mismatch}, gap=${gap} · ${elapsed} ms`;

  let rangeText = `panjang alignment: ${alnLen.toLocaleString()} kolom`;
  if (mode === "local") {
    rangeText +=
      ` · A: ${result.startA}–${result.endA} (dari ${seqA.length.toLocaleString()})` +
      ` · B: ${result.startB}–${result.endB} (dari ${seqB.length.toLocaleString()})`;
  }
  alignRangeInfo.textContent = rangeText;

  let metaHtml = `
    <div class="meta-item"><span class="meta-label">Mode</span><span class="meta-value">${mode === "local" ? "Local" : "Global"}</span></div>
    <div class="meta-item"><span class="meta-label">Score</span><span class="meta-value">${result.score}</span></div>
    <div class="meta-item"><span class="meta-label">Length A</span><span class="meta-value">${seqA.length.toLocaleString()} bp</span></div>
    <div class="meta-item"><span class="meta-label">Length B</span><span class="meta-value">${seqB.length.toLocaleString()} bp</span></div>
    <div class="meta-item"><span class="meta-label">Alignment Length</span><span class="meta-value">${alnLen.toLocaleString()}</span></div>
    <div class="meta-item"><span class="meta-label">Identity</span><span class="meta-value">${identity}%</span></div>
    <div class="meta-item"><span class="meta-label">Matches</span><span class="meta-value">${matches.toLocaleString()}</span></div>
    <div class="meta-item"><span class="meta-label">Mismatches</span><span class="meta-value">${mismatches.toLocaleString()}</span></div>
    <div class="meta-item"><span class="meta-label">Gaps</span><span class="meta-value">${gaps.toLocaleString()}</span></div>
  `;
  if (mode === "local") {
    metaHtml += `
      <div class="meta-item"><span class="meta-label">Region A</span><span class="meta-value">${result.startA}–${result.endA}</span></div>
      <div class="meta-item"><span class="meta-label">Region B</span><span class="meta-value">${result.startB}–${result.endB}</span></div>
    `;
  }
  alignMeta.innerHTML = metaHtml;

  currentAlignFilename = `alignment_${mode}_${labelA.replace(/\s+/g, "_")}_vs_${labelB.replace(/\s+/g, "_")}`;

  renderAlignmentParts({
    labelA,
    labelB,
    alignedA: result.alignedA,
    alignedB: result.alignedB,
    score: result.score,
    identity,
    matches,
    mismatches,
    gaps,
    basesPerRow,
    rowsPerPart,
    mode,
    algoName,
    hideEmpty,
    offsetA: mode === "local" ? result.startA - 1 : 0,
    offsetB: mode === "local" ? result.startB - 1 : 0,
    params: { match, mismatch, gap }
  });

  alignResults.hidden = false;
  alignResults.scrollIntoView({ behavior: "smooth", block: "start" });
}

/**
 * Bagi entries (block + separator) jadi beberapa part berdasarkan rowsPerPart,
 * lalu render satu canvas per part dengan card + tombol download.
 */
function renderAlignmentParts(data) {
  alignPartsContainer.innerHTML = "";
  alignmentCanvases = [];

  // 1. Bangun blockInfo & entries
  const { entries, blockInfo, totalBlocks, shownBlocks, skippedBlocks } =
    buildAlignmentEntries(data);

  // 2. Chunk entries jadi parts (rowsPerPart hitung BLOK, bukan separator)
  const parts = [];
  if (data.rowsPerPart === 0 || entries.length === 0) {
    parts.push(entries);
  } else {
    let currentChunk = [];
    let blockCountInChunk = 0;
    for (const e of entries) {
      currentChunk.push(e);
      if (e.type === "block") blockCountInChunk++;
      if (blockCountInChunk >= data.rowsPerPart) {
        parts.push(currentChunk);
        currentChunk = [];
        blockCountInChunk = 0;
      }
    }
    if (currentChunk.length > 0) parts.push(currentChunk);
    if (parts.length === 0) parts.push([]);
  }

  // === SUMMARY CARD (card pertama) ===
  // Berisi rangkuman lengkap supaya dosen bisa baca info-nya tanpa harus
  // melihat semua part. Bisa di-download terpisah.
  const summaryCard = document.createElement("div");
  summaryCard.className = "part-card";
  const summaryHeader = document.createElement("div");
  summaryHeader.className = "part-header";
  summaryHeader.innerHTML = `
    <div class="part-title-wrap">
      <span class="part-title">📋 Ringkasan Hasil</span>
      <span class="part-range">parameter, statistik, dan catatan metode</span>
    </div>
    <button class="btn btn-primary" data-summary="1">Download PNG</button>
  `;
  const summaryWrap = document.createElement("div");
  summaryWrap.className = "part-canvas-wrap";
  const summaryCanvas = document.createElement("canvas");
  summaryCanvas.id = "align-canvas-summary";
  summaryWrap.appendChild(summaryCanvas);
  summaryCard.appendChild(summaryHeader);
  summaryCard.appendChild(summaryWrap);
  alignPartsContainer.appendChild(summaryCard);

  drawAlignmentSummary(summaryCanvas, {
    ...data,
    totalBlocks,
    shownBlocks,
    skippedBlocks,
    partTotal: parts.length
  });

  alignmentCanvases.push({
    id: "align-canvas-summary",
    filename: `${currentAlignFilename}_summary`
  });
  summaryHeader.querySelector("button").addEventListener("click", () =>
    downloadAlignmentCanvas(0)
  );

  // 3. Render tiap part
  parts.forEach((partEntries, partIdx) => {
    const card = document.createElement("div");
    card.className = "part-card";

    let rangeLabel = "—";
    const blocksInPart = partEntries.filter((e) => e.type === "block");
    if (blocksInPart.length > 0) {
      const firstBlk = blockInfo[blocksInPart[0].blk];
      const lastBlk = blockInfo[blocksInPart[blocksInPart.length - 1].blk];
      rangeLabel =
        `kolom ${(firstBlk.start + 1).toLocaleString()}–${lastBlk.end.toLocaleString()} · ` +
        `${blocksInPart.length} baris · ` +
        `A: ${firstBlk.startA}–${lastBlk.endA} · B: ${firstBlk.startB}–${lastBlk.endB}`;
    } else {
      rangeLabel = "tidak ada baris dengan match";
    }

    const header = document.createElement("div");
    header.className = "part-header";
    header.innerHTML = `
      <div class="part-title-wrap">
        <span class="part-title">Part ${partIdx + 1} of ${parts.length}</span>
        <span class="part-range">${rangeLabel}</span>
      </div>
      <button class="btn btn-primary">Download PNG</button>
    `;

    const wrap = document.createElement("div");
    wrap.className = "part-canvas-wrap";
    const canvas = document.createElement("canvas");
    const canvasId = `align-canvas-${partIdx}`;
    canvas.id = canvasId;
    wrap.appendChild(canvas);

    card.appendChild(header);
    card.appendChild(wrap);
    alignPartsContainer.appendChild(card);

    drawAlignmentPart(canvas, {
      ...data,
      entries: partEntries,
      blockInfo,
      partIndex: partIdx + 1,
      partTotal: parts.length,
      totalBlocks,
      shownBlocks,
      skippedBlocks
    });

    const partLabel =
      parts.length > 1 ? `_part${partIdx + 1}_of_${parts.length}` : "";
    const canvasIndex = alignmentCanvases.length;
    alignmentCanvases.push({
      id: canvasId,
      filename: `${currentAlignFilename}${partLabel}`
    });
    header
      .querySelector("button")
      .addEventListener("click", () => downloadAlignmentCanvas(canvasIndex));
  });
}

/**
 * Render gambar ringkasan: berisi judul, parameter, statistik, dan
 * penjelasan kenapa baris ada yang disembunyikan (kalau hideEmpty aktif).
 * Cocok buat dilampirkan ke laporan / presentasi.
 *
 * Layout pakai 2-pass: pass 1 hitung tinggi tiap section, pass 2 render.
 */
function drawAlignmentSummary(canvas, data) {
  const ctx = canvas.getContext("2d");
  const dpr = 2;

  const padX = 32;
  const cssWidth = 1100;

  // Layout constants
  const titleBarH = 60;
  const lineH = 18;
  const sectionTitleH = 24; // judul + underline + gap kecil
  const sectionGap = 14;
  const statRowH = 36; // label kecil + value besar + sedikit gap

  // Notes: filter empty strings (cuma jadi spacing) dan ganti jadi gap kecil
  const noteLines = buildSummaryNotes(data).filter((l) => l !== "");

  // Pre-compute heights tiap section (akurat)
  const sec1H = sectionTitleH + lineH * 2 + 4; // Sequences: 2 baris
  const sec2H = sectionTitleH + lineH + 4; // Parameters: 1 baris
  const cols = 4;
  const stats = buildStatsList(data);
  const statsRows = Math.ceil(stats.length / cols);
  const sec3H = sectionTitleH + statsRows * statRowH + 4; // Statistics
  const sec4H = sectionTitleH + noteLines.length * lineH + 4; // Notes

  const contentH =
    sec1H + sectionGap + sec2H + sectionGap + sec3H + sectionGap + sec4H;
  const cssHeight = titleBarH + 18 + contentH + 28; // titlebar + top gap + content + footer

  canvas.width = cssWidth * dpr;
  canvas.height = cssHeight * dpr;
  canvas.style.width = cssWidth + "px";
  canvas.style.height = cssHeight + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  // Title bar
  const grad = ctx.createLinearGradient(0, 0, cssWidth, 0);
  grad.addColorStop(0, "#1a1f3a");
  grad.addColorStop(1, "#2d1b4e");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cssWidth, titleBarH);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 19px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("📋 Ringkasan Hasil DNA Alignment", padX, 22);

  ctx.font = "12px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillStyle = "#c7d2fe";
  ctx.fillText(
    `${data.algoName} · ${new Date().toLocaleString("id-ID")}`,
    padX,
    44
  );

  let y = titleBarH + 18;
  ctx.textBaseline = "alphabetic";

  // === SECTION: Sequences ===
  drawSectionHeader(ctx, padX, cssWidth, y, "🧬 Sequences");
  let cy = y + sectionTitleH;
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 12px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(
    `A: ${data.labelA}  (${data.alignedA.replace(/-/g, "").length.toLocaleString()} bp asli)`,
    padX + 14,
    cy + 12
  );
  ctx.fillText(
    `B: ${data.labelB}  (${data.alignedB.replace(/-/g, "").length.toLocaleString()} bp asli)`,
    padX + 14,
    cy + 12 + lineH
  );
  y += sec1H + sectionGap;

  // === SECTION: Parameters ===
  drawSectionHeader(ctx, padX, cssWidth, y, "⚙️ Parameter Alignment");
  cy = y + sectionTitleH;
  ctx.fillStyle = "#0f172a";
  ctx.font = "12px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillText(
    `Algoritma: ${data.algoName}   ·   Match: +${data.params.match}   ·   ` +
      `Mismatch: ${data.params.mismatch}   ·   Gap: ${data.params.gap}`,
    padX + 14,
    cy + 12
  );
  y += sec2H + sectionGap;

  // === SECTION: Statistics ===
  drawSectionHeader(ctx, padX, cssWidth, y, "📊 Statistik");
  cy = y + sectionTitleH;
  const colW = (cssWidth - padX * 2 - 28) / cols;
  stats.forEach((s, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = padX + 14 + col * colW;
    const yPos = cy + row * statRowH;

    ctx.fillStyle = "#94a3b8";
    ctx.font = "9px -apple-system, Segoe UI, Roboto, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(s[0].toUpperCase(), x, yPos + 10);

    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 13px 'SF Mono', Menlo, Consolas, monospace";
    ctx.fillText(s[1], x, yPos + 28);
  });
  y += sec3H + sectionGap;

  // === SECTION: Catatan Metode ===
  drawSectionHeader(ctx, padX, cssWidth, y, "📝 Catatan Metode");
  cy = y + sectionTitleH;
  ctx.fillStyle = "#334155";
  ctx.font = "11.5px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textAlign = "left";
  noteLines.forEach((line, i) => {
    const yLine = cy + 12 + i * lineH;
    if (line.startsWith("- ")) {
      ctx.fillStyle = "#6366f1";
      ctx.fillText("•", padX + 18, yLine);
      ctx.fillStyle = "#334155";
      ctx.fillText(line.slice(2), padX + 30, yLine);
    } else {
      ctx.fillStyle = "#334155";
      ctx.fillText(line, padX + 14, yLine);
    }
  });
  y += sec4H;

  // Footer
  ctx.fillStyle = "#94a3b8";
  ctx.font = "10.5px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(
    `Generated by DNA Toolkit · Lihat gambar Part berikutnya untuk visualisasi alignment per baris.`,
    padX,
    cssHeight - 12
  );
}

/**
 * Bangun list statistik untuk summary, tergantung mode.
 */
function buildStatsList(data) {
  const stats = [
    ["Score", String(data.score)],
    ["Alignment Length", `${data.alignedA.length.toLocaleString()} kolom`],
    ["Identity", `${data.identity}%`],
    ["Matches", data.matches.toLocaleString()],
    ["Mismatches", data.mismatches.toLocaleString()],
    ["Gaps", data.gaps.toLocaleString()]
  ];
  if (data.mode === "local") {
    stats.push([
      "Region A",
      `${data.offsetA + 1}–${data.offsetA + data.alignedA.replace(/-/g, "").length}`
    ]);
    stats.push([
      "Region B",
      `${data.offsetB + 1}–${data.offsetB + data.alignedB.replace(/-/g, "").length}`
    ]);
  }
  return stats;
}

/**
 * Helper: gambar section header (judul + garis bawah). Section title height
 * dianggap konstan = 24px (judul 14px + garis + gap 4px).
 */
function drawSectionHeader(ctx, padX, cssWidth, y, title) {
  ctx.fillStyle = "#6366f1";
  ctx.font = "bold 13px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(title, padX, y + 12);

  ctx.strokeStyle = "#e0e7ff";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, y + 18);
  ctx.lineTo(cssWidth - padX, y + 18);
  ctx.stroke();
}

/**
 * Bangun catatan metode (multi-line) tergantung mode dan apakah hideEmpty aktif.
 */
function buildSummaryNotes(data) {
  const lines = [];

  if (data.mode === "global") {
    lines.push(
      "Global alignment (Needleman-Wunsch) menyejajarkan kedua sequence dari ujung ke ujung."
    );
    lines.push(
      "Setiap basa di sequence A dan B HARUS punya pasangan (basa lain atau gap '-')."
    );
  } else {
    lines.push(
      "Local alignment (Smith-Waterman) mencari sub-region terbaik dengan kemiripan tertinggi."
    );
    lines.push(
      "Bagian sequence di luar region terbaik tidak ikut ditampilkan karena bukan area yang homolog."
    );
  }
  lines.push("");

  if (data.hideEmpty && data.skippedBlocks > 0) {
    lines.push(
      `Filter "Sembunyikan baris tanpa match" aktif: ${data.skippedBlocks} baris (dari ${data.totalBlocks}) disembunyikan.`
    );
    lines.push(
      "- Baris yang disembunyikan adalah baris yang isinya 100% gap atau mismatch (0 match)."
    );
    lines.push(
      "- Baris seperti ini tidak informatif untuk analisis kemiripan, jadi dipotong dari tampilan."
    );
    lines.push(
      "- Region yang dilewati ditandai dengan pita abu-abu yang menunjukkan rentang kolom & posisi."
    );
    lines.push(
      "- Score, identity, dan statistik di atas DIHITUNG DARI ALIGNMENT PENUH (bukan hanya yang ditampilkan)."
    );
  } else if (data.hideEmpty) {
    lines.push(
      "Filter \"Sembunyikan baris tanpa match\" aktif, tapi semua baris punya minimal 1 match."
    );
  } else {
    lines.push(
      "Filter \"Sembunyikan baris tanpa match\" tidak aktif: semua baris ditampilkan apa adanya."
    );
  }
  lines.push("");

  if (data.partTotal > 1) {
    lines.push(
      `Hasil dibagi menjadi ${data.partTotal} gambar (Part 1..${data.partTotal}) supaya muat dicetak/dilampirkan.`
    );
  }
  lines.push(
    "Warna: hijau = match, merah = mismatch, abu-abu = gap. Simbol: '|' = match, '·' = mismatch."
  );

  return lines;
}

/**
 * Hitung blockInfo + entries (block + separator) berdasarkan hideEmpty.
 */
function buildAlignmentEntries(data) {
  const aA = data.alignedA;
  const aB = data.alignedB;
  const len = aA.length;
  const bpr = data.basesPerRow;
  const totalBlocks = Math.ceil(len / bpr);

  let posA = data.offsetA || 0;
  let posB = data.offsetB || 0;
  const blockInfo = new Array(totalBlocks);

  for (let blk = 0; blk < totalBlocks; blk++) {
    const start = blk * bpr;
    const end = Math.min(start + bpr, len);
    let consumedA = 0;
    let consumedB = 0;
    let matchCount = 0;
    for (let k = start; k < end; k++) {
      const a = aA[k];
      const b = aB[k];
      if (a !== "-") consumedA++;
      if (b !== "-") consumedB++;
      if (a !== "-" && b !== "-" && a === b) matchCount++;
    }
    const startA = consumedA === 0 ? posA : posA + 1;
    const startB = consumedB === 0 ? posB : posB + 1;
    posA += consumedA;
    posB += consumedB;
    blockInfo[blk] = {
      start,
      end,
      startA,
      endA: posA,
      startB,
      endB: posB,
      matchCount
    };
  }

  const entries = [];
  let skipped = [];
  const flushSkipped = () => {
    if (skipped.length === 0) return;
    const first = blockInfo[skipped[0]];
    const last = blockInfo[skipped[skipped.length - 1]];
    entries.push({
      type: "separator",
      blockCount: skipped.length,
      colCount: last.end - first.start,
      colStart: first.start + 1,
      colEnd: last.end,
      aStart: first.startA,
      aEnd: last.endA,
      bStart: first.startB,
      bEnd: last.endB
    });
    skipped = [];
  };
  for (let blk = 0; blk < totalBlocks; blk++) {
    const keep = !data.hideEmpty || blockInfo[blk].matchCount > 0;
    if (keep) {
      flushSkipped();
      entries.push({ type: "block", blk });
    } else {
      skipped.push(blk);
    }
  }
  flushSkipped();

  const shownBlocks = entries.filter((e) => e.type === "block").length;
  const skippedBlocks = totalBlocks - shownBlocks;

  return { entries, blockInfo, totalBlocks, shownBlocks, skippedBlocks };
}

/**
 * Smith-Waterman local alignment.
 * Mengembalikan region terbaik di sequence A dan B.
 * Menggunakan sliding rows untuk score (hemat memori) dan trace matrix penuh
 * (1 byte/cell) untuk traceback.
 *
 * Trace direction: 0=stop, 1=diag, 2=up (gap di B), 3=left (gap di A).
 */
function smithWaterman(a, b, { match, mismatch, gap }) {
  const n = a.length;
  const m = b.length;
  const W = m + 1;

  // Trace matrix penuh (n+1) x (m+1), 1 byte per cell
  const trace = new Uint8Array((n + 1) * W);

  // Sliding score rows
  let prev = new Int32Array(W);
  let curr = new Int32Array(W);

  let bestScore = 0;
  let bestI = 0;
  let bestJ = 0;

  for (let i = 1; i <= n; i++) {
    const ai = a.charCodeAt(i - 1);
    const rowBase = i * W;
    curr[0] = 0;
    for (let j = 1; j <= m; j++) {
      const bj = b.charCodeAt(j - 1);
      const diag = prev[j - 1] + (ai === bj ? match : mismatch);
      const up = prev[j] + gap;
      const left = curr[j - 1] + gap;

      let best = 0;
      let dir = 0;
      if (diag > best) {
        best = diag;
        dir = 1;
      }
      if (up > best) {
        best = up;
        dir = 2;
      }
      if (left > best) {
        best = left;
        dir = 3;
      }
      curr[j] = best;
      trace[rowBase + j] = dir;

      if (best > bestScore) {
        bestScore = best;
        bestI = i;
        bestJ = j;
      }
    }
    // Swap rows
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  if (bestScore === 0) {
    return {
      alignedA: "",
      alignedB: "",
      score: 0,
      startA: 0,
      endA: 0,
      startB: 0,
      endB: 0
    };
  }

  // Traceback dari bestI, bestJ sampai cell dengan dir=0
  let i = bestI;
  let j = bestJ;
  const endA = i;
  const endB = j;
  const aOut = [];
  const bOut = [];
  while (i > 0 && j > 0) {
    const dir = trace[i * W + j];
    if (dir === 0) break;
    if (dir === 1) {
      aOut.push(a[i - 1]);
      bOut.push(b[j - 1]);
      i--;
      j--;
    } else if (dir === 2) {
      aOut.push(a[i - 1]);
      bOut.push("-");
      i--;
    } else {
      aOut.push("-");
      bOut.push(b[j - 1]);
      j--;
    }
  }
  aOut.reverse();
  bOut.reverse();

  return {
    alignedA: aOut.join(""),
    alignedB: bOut.join(""),
    score: bestScore,
    startA: i + 1,
    endA,
    startB: j + 1,
    endB
  };
}

/**
 * Needleman-Wunsch global alignment.
 * Memakai Int32Array supaya hemat memori, dan traceback matrix berisi
 * 0=diag, 1=up (gap di B), 2=left (gap di A).
 */
function needlemanWunsch(a, b, { match, mismatch, gap }) {
  const n = a.length;
  const m = b.length;
  const W = m + 1;

  const score = new Int32Array((n + 1) * W);
  const trace = new Uint8Array((n + 1) * W);

  // Inisialisasi tepi
  for (let j = 0; j <= m; j++) {
    score[j] = j * gap;
    trace[j] = 2; // left
  }
  for (let i = 0; i <= n; i++) {
    score[i * W] = i * gap;
    trace[i * W] = 1; // up
  }
  trace[0] = 0;

  for (let i = 1; i <= n; i++) {
    const ai = a.charCodeAt(i - 1);
    const rowBase = i * W;
    const prevRowBase = (i - 1) * W;
    for (let j = 1; j <= m; j++) {
      const bj = b.charCodeAt(j - 1);
      const diagScore =
        score[prevRowBase + j - 1] + (ai === bj ? match : mismatch);
      const upScore = score[prevRowBase + j] + gap;
      const leftScore = score[rowBase + j - 1] + gap;

      let best = diagScore;
      let dir = 0;
      if (upScore > best) {
        best = upScore;
        dir = 1;
      }
      if (leftScore > best) {
        best = leftScore;
        dir = 2;
      }
      score[rowBase + j] = best;
      trace[rowBase + j] = dir;
    }
  }

  // Traceback
  let i = n,
    j = m;
  const alignedA = [];
  const alignedB = [];
  while (i > 0 || j > 0) {
    const dir = trace[i * W + j];
    if (i > 0 && j > 0 && dir === 0) {
      alignedA.push(a[i - 1]);
      alignedB.push(b[j - 1]);
      i--;
      j--;
    } else if (i > 0 && dir === 1) {
      alignedA.push(a[i - 1]);
      alignedB.push("-");
      i--;
    } else {
      alignedA.push("-");
      alignedB.push(b[j - 1]);
      j--;
    }
  }
  alignedA.reverse();
  alignedB.reverse();

  return {
    alignedA: alignedA.join(""),
    alignedB: alignedB.join(""),
    score: score[n * W + m]
  };
}

/**
 * Render satu part alignment ke canvas. Menerima `entries` & `blockInfo` yang
 * sudah dihitung di buildAlignmentEntries(), plus info `partIndex/partTotal`
 * untuk title bar.
 */
function drawAlignmentPart(canvas, data) {
  const ctx = canvas.getContext("2d");
  const dpr = 2;

  const cellW = 18;
  const cellH = 24;
  const rowGroupGap = 18;
  const separatorHeight = 38; // tinggi indikator "X kolom dilewati"
  const padX = 40;
  // Kalau hideEmpty aktif, sisain ruang ekstra untuk banner penjelasan
  const padTop = 110;
  const padBottom = 60;
  const labelW = 130;
  const bannerExtraSpace = data.hideEmpty && data.skippedBlocks > 0 ? 44 : 0;

  const aA = data.alignedA;
  const aB = data.alignedB;
  const len = aA.length;
  const bpr = data.basesPerRow;
  const totalBlocks = data.totalBlocks;
  const shownBlocks = data.shownBlocks;
  const skippedBlocks = data.skippedBlocks;
  const blockInfo = data.blockInfo;
  const entries = data.entries;

  // === Hitung tinggi canvas ===
  const blockHeight = cellH * 3 + 6;
  const cssWidth = padX * 2 + labelW + cellW * bpr;
  let totalContentHeight = 0;
  for (const e of entries) {
    if (e.type === "block") totalContentHeight += blockHeight + rowGroupGap;
    else totalContentHeight += separatorHeight + rowGroupGap;
  }
  // Kalau semua blok di-hide (no matches sama sekali), kasih placeholder
  if (entries.length === 0) {
    totalContentHeight = blockHeight + rowGroupGap;
  }
  const cssHeight = padTop + bannerExtraSpace + padBottom + totalContentHeight;

  canvas.width = cssWidth * dpr;
  canvas.height = cssHeight * dpr;
  canvas.style.width = cssWidth + "px";
  canvas.style.height = cssHeight + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  // Title bar
  const grad = ctx.createLinearGradient(0, 0, cssWidth, 0);
  grad.addColorStop(0, "#1a1f3a");
  grad.addColorStop(1, "#2d1b4e");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cssWidth, 70);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 20px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  let titleText = `${data.labelA}  vs  ${data.labelB}`;
  if (data.partTotal > 1) {
    titleText += `   ·   Part ${data.partIndex} / ${data.partTotal}`;
  }
  ctx.fillText(titleText, padX, 26);

  ctx.font = "13px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillStyle = "#c7d2fe";
  const algo = data.algoName || "Alignment";
  const subtitle =
    `${algo} · score=${data.score} · identity=${data.identity}% · ` +
    `matches=${data.matches}, mismatches=${data.mismatches}, gaps=${data.gaps} · ` +
    `match=${data.params.match}, mismatch=${data.params.mismatch}, gap=${data.params.gap}`;
  ctx.fillText(subtitle, padX, 52);

  // Section header
  ctx.fillStyle = "#475569";
  ctx.font = "12px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textBaseline = "alphabetic";
  let headerText = `${len.toLocaleString()} kolom total · ${bpr} basa per baris · ${totalBlocks} blok`;
  if (data.hideEmpty && skippedBlocks > 0) {
    headerText += ` · ${shownBlocks} blok ditampilkan (${skippedBlocks} blok tanpa match disembunyikan)`;
  }
  if (data.partTotal > 1) {
    const partBlockCount = entries.filter((e) => e.type === "block").length;
    headerText += ` · Part ini: ${partBlockCount} baris`;
  }
  ctx.fillText(headerText, padX, padTop - 20);

  // === Banner penjelasan filter (kalau hideEmpty aktif & ada yg di-skip) ===
  if (data.hideEmpty && skippedBlocks > 0) {
    drawFilterBanner(ctx, padX, padTop - 8, cssWidth - padX * 2);
  }

  // === Render entries ===
  ctx.textBaseline = "middle";
  let y = padTop + bannerExtraSpace;

  // Empty state
  if (entries.length === 0) {
    ctx.fillStyle = "#94a3b8";
    ctx.font = "italic 14px -apple-system, Segoe UI, Roboto, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      "Tidak ada baris dengan match. Coba matikan opsi 'Sembunyikan baris tanpa match'.",
      cssWidth / 2,
      y + 30
    );
  }

  for (const e of entries) {
    if (e.type === "separator") {
      drawSeparator(ctx, e, y, cssWidth, padX, separatorHeight);
      y += separatorHeight + rowGroupGap;
      continue;
    }

    const blk = e.blk;
    const info = blockInfo[blk];
    const start = info.start;
    const end = info.end;
    const yA = y;
    const yMid = y + cellH + 3;
    const yB = y + (cellH + 3) * 2;

    // Row labels
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 11px -apple-system, Segoe UI, Roboto, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(truncate(data.labelA, 14), padX, yA + cellH / 2);
    ctx.fillText(truncate(data.labelB, 14), padX, yB + cellH / 2);

    // Position numbers (kiri)
    ctx.fillStyle = "#94a3b8";
    ctx.font = "10px 'SF Mono', Menlo, Consolas, monospace";
    ctx.textAlign = "right";
    ctx.fillText(String(info.startA), padX + labelW - 8, yA + cellH / 2);
    ctx.fillText(String(info.startB), padX + labelW - 8, yB + cellH / 2);

    ctx.textAlign = "center";
    ctx.font = "bold 13px 'SF Mono', Menlo, Consolas, monospace";

    for (let k = start; k < end; k++) {
      const idx = k - start;
      const x = padX + labelW + idx * cellW;
      const a = aA[k];
      const b = aB[k];

      const isGap = a === "-" || b === "-";
      const isMatch = !isGap && a === b;
      const cellColor = isGap ? "#9ca3af" : isMatch ? "#22c55e" : "#ef4444";

      // A cell
      ctx.fillStyle = a === "-" ? "#9ca3af" : cellColor;
      roundRect(ctx, x + 1, yA + 1, cellW - 2, cellH - 2, 3);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.fillText(a, x + cellW / 2, yA + cellH / 2 + 1);

      // Match line
      ctx.fillStyle = isMatch ? "#16a34a" : "#cbd5e1";
      ctx.fillText(
        isMatch ? "|" : isGap ? " " : "·",
        x + cellW / 2,
        yMid + cellH / 2 + 1
      );

      // B cell
      ctx.fillStyle = b === "-" ? "#9ca3af" : cellColor;
      roundRect(ctx, x + 1, yB + 1, cellW - 2, cellH - 2, 3);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.fillText(b, x + cellW / 2, yB + cellH / 2 + 1);
    }

    // End position labels (kanan)
    ctx.fillStyle = "#94a3b8";
    ctx.font = "10px 'SF Mono', Menlo, Consolas, monospace";
    ctx.textAlign = "left";
    const rightX = padX + labelW + (end - start) * cellW + 6;
    ctx.fillText(String(info.endA), rightX, yA + cellH / 2);
    ctx.fillText(String(info.endB), rightX, yB + cellH / 2);

    y += blockHeight + rowGroupGap;
  }

  // Footer
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#94a3b8";
  ctx.font = "11px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillText(
    `Generated by DNA Toolkit · | = match · · = mismatch · — = gap`,
    padX,
    cssHeight - 25
  );
}

function drawSeparator(ctx, sep, y, cssWidth, padX, height) {
  const cy = y + height / 2;

  // Garis putus-putus tipis
  ctx.save();
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(padX, cy);
  ctx.lineTo(cssWidth - padX, cy);
  ctx.stroke();
  ctx.restore();

  // Pill di tengah dengan teks lebih jelas
  const text =
    `⋯ ${sep.blockCount} baris tanpa match disembunyikan ` +
    `(${sep.colCount.toLocaleString()} kolom: ` +
    `A ${sep.aStart}–${sep.aEnd}, B ${sep.bStart}–${sep.bEnd}) ⋯`;

  ctx.font = "11px -apple-system, Segoe UI, Roboto, sans-serif";
  const textW = ctx.measureText(text).width;
  const pillW = textW + 24;
  const pillH = 22;
  const pillX = (cssWidth - pillW) / 2;
  const pillY = cy - pillH / 2;

  ctx.fillStyle = "#fef3c7";
  roundRect(ctx, pillX, pillY, pillW, pillH, 11);
  ctx.fill();
  ctx.strokeStyle = "#fbbf24";
  ctx.lineWidth = 1;
  roundRect(ctx, pillX, pillY, pillW, pillH, 11);
  ctx.stroke();

  ctx.fillStyle = "#92400e";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, cssWidth / 2, cy + 1);
}

/**
 * Banner di atas tiap part yang menjelaskan kenapa beberapa baris
 * disembunyikan. Membuat gambar self-explanatory buat presentasi/laporan.
 */
function drawFilterBanner(ctx, x, y, w) {
  const bannerH = 36;
  ctx.save();
  ctx.fillStyle = "#fef3c7";
  roundRect(ctx, x, y, w, bannerH, 6);
  ctx.fill();
  ctx.strokeStyle = "#fbbf24";
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, bannerH, 6);
  ctx.stroke();

  ctx.fillStyle = "#92400e";
  ctx.font = "bold 11px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("⚠  CATATAN:", x + 12, y + bannerH / 2);

  ctx.font = "11px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillText(
    "Hanya baris yang punya minimal 1 match yang ditampilkan. Baris berisi gap/mismatch saja disembunyikan agar fokus ke region homolog. Statistik di atas tetap dihitung dari alignment penuh.",
    x + 90,
    y + bannerH / 2
  );
  ctx.restore();
}

function truncate(s, n) {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

// =====================================================================
// ============   STRUKTUR DNA (4 LEVEL)   =============================
// =====================================================================

const structForm = document.getElementById("structureForm");
const structErrorBox = document.getElementById("structErrorBox");
const structResults = document.getElementById("structResults");
const structPartsContainer = document.getElementById("structParts");
const structTitleEl = document.getElementById("structTitle");
const structCommonEl = document.getElementById("structCommon");
const structSubtitleEl = document.getElementById("structSubtitle");
const downloadAllStructBtn = document.getElementById("downloadAllStructBtn");
const structExampleBtn = document.getElementById("structExampleBtn");
const structClearBtn = document.getElementById("structClearBtn");
const structGenomeSelect = document.getElementById("structGenomeSize");
const customGenomeField = document.getElementById("customGenomeField");

let currentStructFilename = "struktur_dna";
let structureCanvases = [];

// Toggle custom genome field
structGenomeSelect.addEventListener("change", () => {
  customGenomeField.hidden = structGenomeSelect.value !== "custom";
});

structForm.addEventListener("submit", (e) => {
  e.preventDefault();
  generateStructure();
});

structClearBtn.addEventListener("click", () => {
  structForm.reset();
  structGenomeSelect.value = "3000000000";
  customGenomeField.hidden = true;
  structResults.hidden = true;
  structErrorBox.hidden = true;
  structPartsContainer.innerHTML = "";
  structureCanvases = [];
});

structExampleBtn.addEventListener("click", () => {
  document.getElementById("structScientificName").value = "Homo sapiens";
  document.getElementById("structCommonName").value = "Manusia";
  document.getElementById("structSequence").value =
    "ATCGATCGTAGCTAGCATCGATCGTAGCTAGCATCGATCGTAGCTAGC";
  structGenomeSelect.value = "3000000000";
  customGenomeField.hidden = true;
});

downloadAllStructBtn.addEventListener("click", async () => {
  for (let i = 0; i < structureCanvases.length; i++) {
    downloadStructureCanvas(i);
    await new Promise((r) => setTimeout(r, 250));
  }
});

function downloadStructureCanvas(idx) {
  const item = structureCanvases[idx];
  if (!item) return;
  const canvas = document.getElementById(item.id);
  if (!canvas) return;
  const link = document.createElement("a");
  link.download = `${item.filename}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

function showStructError(msg) {
  structErrorBox.textContent = msg;
  structErrorBox.hidden = false;
}

function complementBase(b) {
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

function generateStructure() {
  structErrorBox.hidden = true;

  const sciName = document
    .getElementById("structScientificName")
    .value.trim();
  const commonName = document
    .getElementById("structCommonName")
    .value.trim();
  const rawSeq = document.getElementById("structSequence").value;

  let genomeSize;
  if (structGenomeSelect.value === "custom") {
    genomeSize = parseInt(
      document.getElementById("structCustomGenome").value,
      10
    );
    if (Number.isNaN(genomeSize) || genomeSize < 1000) {
      showStructError("Custom genome size minimal 1.000 bp.");
      return;
    }
  } else {
    genomeSize = parseInt(structGenomeSelect.value, 10);
  }

  const cleaned = cleanSeq(rawSeq);

  if (!sciName) {
    showStructError("Nama ilmiah wajib diisi.");
    return;
  }
  if (!cleaned) {
    showStructError("Sequence DNA kosong.");
    return;
  }
  if (!/^[ATCGN]+$/.test(cleaned)) {
    showStructError(
      "Sequence hanya boleh berisi karakter A, T, C, G, N."
    );
    return;
  }

  // Untuk visualisasi struktur, potong ke max 60 bp supaya gambar terbaca
  const VIS_LIMIT = 60;
  const seqForVis = cleaned.slice(0, VIS_LIMIT);
  const truncated = cleaned.length > VIS_LIMIT;

  currentStructFilename = `struktur_dna_${sciName.replace(/\s+/g, "_")}`;

  // Update header
  structTitleEl.textContent = sciName;
  structCommonEl.textContent = commonName || "—";
  structSubtitleEl.textContent =
    `Sequence ditampilkan: ${seqForVis.length} bp` +
    (truncated ? ` (dipotong dari ${cleaned.length.toLocaleString()} bp)` : "") +
    ` · Genome size: ${formatBp(genomeSize)}`;

  // Render 4 level
  structPartsContainer.innerHTML = "";
  structureCanvases = [];

  const levels = [
    {
      key: "primer",
      title: "Level 1 — Struktur Primer",
      subtitle: "Urutan basa & ikatan fosfodiester",
      drawer: drawStructurePrimer
    },
    {
      key: "sekunder",
      title: "Level 2 — Struktur Sekunder",
      subtitle: "Double helix Watson-Crick (pasangan basa A-T, G-C)",
      drawer: drawStructureSecondary
    },
    {
      key: "tersier",
      title: "Level 3 — Struktur Tersier",
      subtitle: "Supercoiling (DNA terpilin lebih jauh)",
      drawer: drawStructureTertiary
    },
    {
      key: "kuartener",
      title: "Level 4 — Struktur Kuartener",
      subtitle: "DNA + protein histon → nukleosom → kromatin → kromosom",
      drawer: drawStructureQuaternary
    }
  ];

  levels.forEach((level, idx) => {
    const card = document.createElement("div");
    card.className = "part-card";

    const header = document.createElement("div");
    header.className = "part-header";
    header.innerHTML = `
      <div class="part-title-wrap">
        <span class="part-title">${level.title}</span>
        <span class="part-range">${level.subtitle}</span>
      </div>
      <button class="btn btn-primary">Download PNG</button>
    `;

    const wrap = document.createElement("div");
    wrap.className = "part-canvas-wrap";
    const canvas = document.createElement("canvas");
    const canvasId = `struct-canvas-${level.key}`;
    canvas.id = canvasId;
    wrap.appendChild(canvas);

    card.appendChild(header);
    card.appendChild(wrap);
    structPartsContainer.appendChild(card);

    level.drawer(canvas, {
      sciName,
      commonName,
      seq: seqForVis,
      fullLength: cleaned.length,
      truncated,
      genomeSize
    });

    structureCanvases.push({
      id: canvasId,
      filename: `${currentStructFilename}_${level.key}`
    });
    header
      .querySelector("button")
      .addEventListener("click", () => downloadStructureCanvas(idx));
  });

  structResults.hidden = false;
  structResults.scrollIntoView({ behavior: "smooth", block: "start" });
}

function formatBp(n) {
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1) + " Gb";
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + " Mb";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + " kb";
  return n + " bp";
}

/**
 * Helper: gambar header banner standar untuk semua level struktur.
 * Return Y position untuk konten di bawah banner.
 */
function drawStructureHeader(ctx, cssWidth, sciName, commonName, levelTitle) {
  // Title bar
  const grad = ctx.createLinearGradient(0, 0, cssWidth, 0);
  grad.addColorStop(0, "#1a1f3a");
  grad.addColorStop(1, "#2d1b4e");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cssWidth, 70);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 20px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(levelTitle, 32, 26);

  ctx.font = "italic 14px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillStyle = "#c7d2fe";
  const subtitle = commonName ? `${sciName} (${commonName})` : sciName;
  ctx.fillText(subtitle, 32, 50);

  return 90;
}

function drawStructureFooter(ctx, cssWidth, cssHeight, note) {
  ctx.fillStyle = "#94a3b8";
  ctx.font = "11px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillText(note, 32, cssHeight - 14);
}

/**
 * Helper: Info box dengan title + bullet list. Konsisten dipakai di semua
 * level struktur supaya format penjelasannya rapi.
 * Return tinggi yang dipakai (supaya caller bisa lanjut posisi).
 */
function drawInfoBox(ctx, x, y, w, title, bullets) {
  const padInside = 14;
  const titleH = 22;
  const lineH = 18;
  const boxH = padInside * 2 + titleH + bullets.length * lineH;

  // Background
  ctx.fillStyle = "#f5f3ff";
  roundRect(ctx, x, y, w, boxH, 8);
  ctx.fill();
  ctx.strokeStyle = "#c4b5fd";
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, boxH, 8);
  ctx.stroke();

  // Title
  ctx.fillStyle = "#5b21b6";
  ctx.font = "bold 13px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillText(title, x + padInside, y + padInside + 12);

  // Bullets
  ctx.font = "12px -apple-system, Segoe UI, Roboto, sans-serif";
  bullets.forEach((b, i) => {
    const ly = y + padInside + titleH + i * lineH + 4;
    ctx.fillStyle = "#8b5cf6";
    ctx.fillText("•", x + padInside, ly);
    ctx.fillStyle = "#334155";
    ctx.fillText(b, x + padInside + 14, ly);
  });

  return boxH;
}

/**
 * Hitung jumlah baris yang akan dipakai wrapText tanpa render.
 */
function measureWrapLines(ctx, text, maxWidth) {
  const words = text.split(" ");
  let line = "";
  let lines = 0;
  for (const word of words) {
    const test = line + word + " ";
    if (ctx.measureText(test).width > maxWidth && line) {
      lines++;
      line = word + " ";
    } else {
      line = test;
    }
  }
  if (line.trim()) lines++;
  return lines;
}

// ============== LEVEL 1: STRUKTUR PRIMER ==============
function drawStructurePrimer(canvas, data) {
  const ctx = canvas.getContext("2d");
  const dpr = 2;
  const cssWidth = 1100;

  const seq = data.seq;
  const cellW = 28;
  const padX = 32;
  const headerH = 90;
  const diagramH = 220;
  // seqRowH harus muat: backbone(24) + connector(18) + basa(22) + nomor posisi(12) + gap antar baris
  const seqRowH = 100;
  const seqSectionTitleH = 30; // jarak title "Sequence (...)" ke baris pertama
  const seqExtraBottom = 16; // ruang ekstra di bawah baris terakhir agar nomor posisi tidak nyentuh footer
  const footerH = 40;

  // Hitung berapa baris (basa dipisah jadi multiple lines kalau panjang)
  const maxPerRow = Math.floor((cssWidth - padX * 2 - 60) / cellW);
  const rows = Math.ceil(seq.length / maxPerRow);
  // infoBoxH dihitung dinamis: 14*2 padding + 22 title + 3 bullets * 18 = 96
  const infoBoxH = 14 * 2 + 22 + 3 * 18;
  const cssHeight =
    headerH +
    8 +
    infoBoxH +
    16 +
    diagramH +
    20 +
    seqSectionTitleH +
    rows * seqRowH +
    seqExtraBottom +
    footerH;

  canvas.width = cssWidth * dpr;
  canvas.height = cssHeight * dpr;
  canvas.style.width = cssWidth + "px";
  canvas.style.height = cssHeight + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  drawStructureHeader(
    ctx,
    cssWidth,
    data.sciName,
    data.commonName,
    "Level 1 — Struktur Primer DNA"
  );

  // Penjelasan dalam info box konsisten
  const infoH = drawInfoBox(
    ctx,
    padX,
    headerH + 8,
    cssWidth - padX * 2,
    "Tentang Struktur Primer",
    [
      "Urutan linear nukleotida — tiap nukleotida = basa nitrogen + gula deoksiribosa + gugus fosfat.",
      "Dihubungkan oleh ikatan fosfodiester antara karbon 3' dan 5' dari gula tetangga.",
      "Arah baca selalu 5' → 3'. Inilah yang dicatat di file FASTA / database NCBI."
    ]
  );

  // Diagram nukleotida (sketsa skematik 1 nukleotida)
  const dy = headerH + 8 + infoH + 16;
  drawNucleotideDiagram(ctx, padX, dy, cssWidth - padX * 2, diagramH);

  // Tampilkan sequence dengan tanda 5' dan 3'
  let sy = headerH + 8 + infoH + 16 + diagramH + 20;
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 13px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillText(
    `Sequence (${seq.length} bp pertama, arah 5' → 3'):`,
    padX,
    sy + 18
  );

  for (let r = 0; r < rows; r++) {
    const rowY = sy + seqSectionTitleH + r * seqRowH;
    const start = r * maxPerRow;
    const end = Math.min(start + maxPerRow, seq.length);

    // 5' label di awal baris pertama
    ctx.fillStyle = "#6366f1";
    ctx.font = "bold 12px 'SF Mono', Menlo, Consolas, monospace";
    ctx.textAlign = "right";
    ctx.fillText(r === 0 ? "5'" : "·", padX + 18, rowY + 24);

    // Phosphate-Sugar backbone (garis horizontal)
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(padX + 30, rowY + 24);
    ctx.lineTo(padX + 30 + (end - start) * cellW, rowY + 24);
    ctx.stroke();

    // Phosphate dots di antara cell
    for (let i = 0; i <= end - start; i++) {
      const x = padX + 30 + i * cellW;
      ctx.fillStyle = "#fbbf24";
      ctx.beginPath();
      ctx.arc(x, rowY + 24, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Basa
    ctx.font = "bold 14px 'SF Mono', Menlo, Consolas, monospace";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    for (let i = start; i < end; i++) {
      const base = seq[i];
      const x = padX + 30 + (i - start) * cellW + cellW / 2;

      // Connector dari backbone ke basa
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, rowY + 24);
      ctx.lineTo(x, rowY + 42);
      ctx.stroke();

      // Cell basa
      ctx.fillStyle = BASE_COLORS[base] || BASE_COLORS.N;
      roundRect(ctx, x - 11, rowY + 42, 22, 22, 3);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.fillText(base, x, rowY + 53 + 1);

      // Position number tiap 10
      if ((i + 1) % 10 === 0 || i === seq.length - 1) {
        ctx.fillStyle = "#94a3b8";
        ctx.font = "9px 'SF Mono', Menlo, Consolas, monospace";
        ctx.fillText(String(i + 1), x, rowY + 76);
        ctx.font = "bold 14px 'SF Mono', Menlo, Consolas, monospace";
      }
    }

    // 3' label di akhir baris terakhir
    if (r === rows - 1) {
      ctx.fillStyle = "#6366f1";
      ctx.font = "bold 12px 'SF Mono', Menlo, Consolas, monospace";
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";
      ctx.fillText("3'", padX + 30 + (end - start) * cellW + 6, rowY + 28);
    }
  }

  drawStructureFooter(
    ctx,
    cssWidth,
    cssHeight,
    "Lingkaran kuning = gugus fosfat · garis abu = backbone gula-fosfat · kotak warna = basa nitrogen"
  );
}

function drawNucleotideDiagram(ctx, x, y, w, h) {
  // Sketsa skematik 1 nukleotida: Phosphate - Sugar - Base
  const cy = y + h / 2;
  const labelFont = "bold 13px -apple-system, Segoe UI, Roboto, sans-serif";
  const subFont = "11px -apple-system, Segoe UI, Roboto, sans-serif";

  // Title
  ctx.fillStyle = "#475569";
  ctx.font = "bold 12px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillText("Anatomi 1 nukleotida:", x, y + 16);

  const startX = x + 60;
  const gap = (w - 120) / 3;

  // Phosphate (kuning lingkaran)
  const px = startX;
  ctx.fillStyle = "#fbbf24";
  ctx.beginPath();
  ctx.arc(px, cy, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 14px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("P", px, cy);
  ctx.fillStyle = "#475569";
  ctx.font = labelFont;
  ctx.fillText("Fosfat", px, cy + 50);
  ctx.font = subFont;
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("(PO₄³⁻)", px, cy + 66);

  // Connector
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(px + 28, cy);
  ctx.lineTo(px + gap - 28, cy);
  ctx.stroke();

  // Sugar (pentagon)
  const sx = px + gap;
  ctx.fillStyle = "#a7f3d0";
  drawPentagon(ctx, sx, cy, 30);
  ctx.fill();
  ctx.strokeStyle = "#10b981";
  ctx.lineWidth = 2;
  drawPentagon(ctx, sx, cy, 30);
  ctx.stroke();
  ctx.fillStyle = "#065f46";
  ctx.font = "bold 12px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillText("5C", sx, cy);
  ctx.fillStyle = "#475569";
  ctx.font = labelFont;
  ctx.fillText("Gula deoksiribosa", sx, cy + 50);
  ctx.font = subFont;
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("(2-deoksi-D-ribosa)", sx, cy + 66);

  // Connector ke base
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(sx + 30, cy);
  ctx.lineTo(sx + gap - 28, cy);
  ctx.stroke();

  // Base (kotak warna campuran)
  const bx = sx + gap;
  const grd = ctx.createLinearGradient(bx - 28, cy - 20, bx + 28, cy + 20);
  grd.addColorStop(0, BASE_COLORS.A);
  grd.addColorStop(0.33, BASE_COLORS.T);
  grd.addColorStop(0.66, BASE_COLORS.C);
  grd.addColorStop(1, BASE_COLORS.G);
  ctx.fillStyle = grd;
  roundRect(ctx, bx - 28, cy - 20, 56, 40, 6);
  ctx.fill();
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 2;
  roundRect(ctx, bx - 28, cy - 20, 56, 40, 6);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 11px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillText("A T C G", bx, cy);
  ctx.fillStyle = "#475569";
  ctx.font = labelFont;
  ctx.fillText("Basa nitrogen", bx, cy + 50);
  ctx.font = subFont;
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("(purin: A,G · pirimidin: T,C)", bx, cy + 66);
}

function drawPentagon(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

// ============== LEVEL 2: STRUKTUR SEKUNDER (DOUBLE HELIX) ==============
function drawStructureSecondary(canvas, data) {
  const ctx = canvas.getContext("2d");
  const dpr = 2;
  const cssWidth = 1100;

  const seq = data.seq;
  const padX = 32;
  const headerH = 90;
  const helixH = 320;
  const factsH = 110;
  const footerH = 36;
  // info box: 14*2 padding + 22 title + 3 bullets * 18 = 96
  const infoBoxH = 14 * 2 + 22 + 3 * 18;
  const cssHeight = headerH + 8 + infoBoxH + 16 + helixH + factsH + footerH;

  canvas.width = cssWidth * dpr;
  canvas.height = cssHeight * dpr;
  canvas.style.width = cssWidth + "px";
  canvas.style.height = cssHeight + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  drawStructureHeader(
    ctx,
    cssWidth,
    data.sciName,
    data.commonName,
    "Level 2 — Struktur Sekunder DNA (Double Helix)"
  );

  // Penjelasan dalam info box konsisten
  const infoH = drawInfoBox(
    ctx,
    padX,
    headerH + 8,
    cssWidth - padX * 2,
    "Tentang Double Helix (Watson & Crick, 1953)",
    [
      "Dua untai DNA antiparalel (5'→3' dan 3'→5') saling berpilin membentuk heliks ganda.",
      "Pasangan basa Watson-Crick: A = T (2 ikatan hidrogen), G ≡ C (3 ikatan hidrogen).",
      "Diameter heliks ~2 nm; 1 putaran lengkap = 10 bp = 3,4 nm (jarak antar basa 0,34 nm)."
    ]
  );

  // Double helix visualization
  const hy = headerH + 8 + infoH + 16;
  drawDoubleHelix(ctx, padX, hy, cssWidth - padX * 2, helixH, seq);

  // Facts box
  const fy = hy + helixH;
  drawSecondaryFacts(ctx, padX, fy, cssWidth - padX * 2, factsH, seq);

  drawStructureFooter(
    ctx,
    cssWidth,
    cssHeight,
    "Garis vertikal di tengah = ikatan hidrogen antar pasangan basa · sine wave = pilinan helix"
  );
}

function drawDoubleHelix(ctx, x, y, w, h, seq) {
  const cellW = Math.min(28, (w - 80) / Math.max(seq.length, 1));
  const startX = x + 40;
  const cy = y + h / 2;
  const amplitude = 50;
  const period = 10; // 1 putaran tiap 10 bp
  const len = seq.length;

  // Backbone bawah & atas (sine waves yang phase berbeda 180°)
  ctx.lineWidth = 4;
  for (let strand = 0; strand < 2; strand++) {
    const phase = strand === 0 ? 0 : Math.PI;
    ctx.strokeStyle = strand === 0 ? "#6366f1" : "#a855f7";
    ctx.beginPath();
    for (let i = 0; i <= len * 4; i++) {
      const t = i / 4;
      const px = startX + t * cellW;
      const angle = (t / period) * 2 * Math.PI + phase;
      const py = cy + Math.sin(angle) * amplitude;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Strand labels
  ctx.fillStyle = "#6366f1";
  ctx.font = "bold 11px 'SF Mono', Menlo, Consolas, monospace";
  ctx.textBaseline = "middle";
  ctx.textAlign = "right";
  ctx.fillText("5' →", startX - 6, cy - amplitude - 14);
  ctx.fillStyle = "#a855f7";
  ctx.fillText("← 3'", startX - 6, cy + amplitude + 14);
  ctx.fillStyle = "#6366f1";
  ctx.textAlign = "left";
  ctx.fillText("3'", startX + len * cellW + 6, cy - amplitude - 14);
  ctx.fillStyle = "#a855f7";
  ctx.fillText("5'", startX + len * cellW + 6, cy + amplitude + 14);

  // Tiap basa: gambar pasangan
  for (let i = 0; i < len; i++) {
    const t = i + 0.5;
    const px = startX + t * cellW;
    const angle1 = (t / period) * 2 * Math.PI;
    const angle2 = angle1 + Math.PI;
    const py1 = cy + Math.sin(angle1) * amplitude;
    const py2 = cy + Math.sin(angle2) * amplitude;

    const base1 = seq[i];
    const base2 = complementBase(base1);

    // Hydrogen bond line
    ctx.strokeStyle =
      base1 === "G" || base1 === "C" ? "#94a3b8" : "#cbd5e1";
    ctx.lineWidth = base1 === "G" || base1 === "C" ? 2 : 1.5;
    ctx.setLineDash(base1 === "G" || base1 === "C" ? [3, 2] : [2, 3]);
    ctx.beginPath();
    ctx.moveTo(px, py1);
    ctx.lineTo(px, py2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Basa atas
    ctx.fillStyle = BASE_COLORS[base1] || BASE_COLORS.N;
    roundRect(ctx, px - cellW / 2 + 1, py1 - 9, cellW - 2, 18, 3);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 11px 'SF Mono', Menlo, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(base1, px, py1);

    // Basa bawah
    ctx.fillStyle = BASE_COLORS[base2] || BASE_COLORS.N;
    roundRect(ctx, px - cellW / 2 + 1, py2 - 9, cellW - 2, 18, 3);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(base2, px, py2);
  }
}

function drawSecondaryFacts(ctx, x, y, w, h, seq) {
  ctx.fillStyle = "#f8fafc";
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 8);
  ctx.stroke();

  // Hitung GC content & jumlah ikatan H
  let gc = 0;
  for (const b of seq) if (b === "G" || b === "C") gc++;
  const at = seq.length - gc;
  const totalHBonds = gc * 3 + at * 2;
  const helixTurns = (seq.length / 10).toFixed(1);
  const helixLength = (seq.length * 0.34).toFixed(1);

  const facts = [
    ["Panjang sequence", `${seq.length} bp`],
    ["Pasangan G≡C", `${gc} (3 ikatan H)`],
    ["Pasangan A=T", `${at} (2 ikatan H)`],
    ["Total ikatan H", `${totalHBonds}`],
    ["Jumlah putaran helix", `${helixTurns} turn`],
    ["Panjang fisik helix", `${helixLength} nm`]
  ];

  const cols = 3;
  const colW = (w - 32) / cols;
  facts.forEach((f, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const fx = x + 16 + col * colW;
    const fy = y + 18 + row * 44;

    ctx.fillStyle = "#94a3b8";
    ctx.font = "10px -apple-system, Segoe UI, Roboto, sans-serif";
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillText(f[0].toUpperCase(), fx, fy);

    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 13px 'SF Mono', Menlo, Consolas, monospace";
    ctx.fillText(f[1], fx, fy + 18);
  });
}

// ============== LEVEL 3: STRUKTUR TERSIER (SUPERCOILING) ==============
function drawStructureTertiary(canvas, data) {
  const ctx = canvas.getContext("2d");
  const dpr = 2;
  const cssWidth = 1100;
  // info box: 14*2 padding + 22 title + 4 bullets * 18 = 122
  const infoBoxH = 14 * 2 + 22 + 4 * 18;
  const cssHeight = 98 + infoBoxH + 16 + 320 + 36;

  canvas.width = cssWidth * dpr;
  canvas.height = cssHeight * dpr;
  canvas.style.width = cssWidth + "px";
  canvas.style.height = cssHeight + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  drawStructureHeader(
    ctx,
    cssWidth,
    data.sciName,
    data.commonName,
    "Level 3 — Struktur Tersier DNA (Supercoiling)"
  );

  // Penjelasan dalam info box konsisten
  const infoH = drawInfoBox(
    ctx,
    32,
    98,
    cssWidth - 32 * 2,
    "Tentang Supercoiling",
    [
      "Double helix yang sudah terbentuk dipilin lebih lanjut menjadi superkoil (supercoil).",
      "Negative supercoil (underwound): umum di DNA in vivo, memudahkan unwinding untuk replikasi.",
      "Positive supercoil (overwound): terjadi di depan replication fork, harus dilepas oleh enzim.",
      "Diatur oleh topoisomerase I (relaksasi) dan topoisomerase II / DNA gyrase (induksi)."
    ]
  );

  // Tiga panel: relaxed, negative supercoil, positive supercoil
  const py = 98 + infoH + 16;
  const panelW = (cssWidth - 32 * 2 - 40) / 3;
  const panelH = 320;

  drawSupercoilPanel(ctx, 32, py, panelW, panelH, "relaxed", "DNA Relaks", "normal helix tanpa torsi tambahan");
  drawSupercoilPanel(ctx, 32 + panelW + 20, py, panelW, panelH, "negative", "Negative Supercoil", "underwound · umumnya pada DNA in vivo");
  drawSupercoilPanel(ctx, 32 + (panelW + 20) * 2, py, panelW, panelH, "positive", "Positive Supercoil", "overwound · terjadi di depan replication fork");

  drawStructureFooter(
    ctx,
    cssWidth,
    cssHeight,
    "Negative supercoiling memudahkan unwinding DNA untuk replikasi & transkripsi · garis = sumbu helix"
  );
}

function drawSupercoilPanel(ctx, x, y, w, h, kind, title, sub) {
  // Background
  ctx.fillStyle = "#f8fafc";
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();

  // Title
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 14px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(title, x + w / 2, y + 24);
  ctx.fillStyle = "#64748b";
  ctx.font = "11px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillText(sub, x + w / 2, y + 42);

  // Drawing area
  const cx = x + w / 2;
  const cy = y + h / 2 + 20;

  ctx.lineWidth = 2.5;
  if (kind === "relaxed") {
    // Lingkaran biasa (plasmid relaks)
    ctx.strokeStyle = "#6366f1";
    ctx.beginPath();
    ctx.ellipse(cx, cy, w * 0.32, h * 0.28, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Helix bumps di atas garis
    drawHelixBumps(ctx, cx, cy, w * 0.32, h * 0.28, 24, "#a5b4fc");
  } else if (kind === "negative") {
    // Lingkaran yang ngepres jadi figure-8 negatif
    ctx.strokeStyle = "#10b981";
    drawSupercoilShape(ctx, cx, cy, w * 0.34, h * 0.30, -1);
  } else {
    // Positive: figure-8 ke arah berlawanan
    ctx.strokeStyle = "#ef4444";
    drawSupercoilShape(ctx, cx, cy, w * 0.34, h * 0.30, 1);
  }
}

function drawHelixBumps(ctx, cx, cy, rx, ry, count, color) {
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const x = cx + Math.cos(angle) * rx;
    const y = cy + Math.sin(angle) * ry;
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSupercoilShape(ctx, cx, cy, rx, ry, sign) {
  // Twisted figure-8 untuk supercoiling
  ctx.save();
  ctx.beginPath();
  const steps = 200;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    // Lemniscate-like curve dengan extra twist
    const r = rx * Math.cos(2 * t);
    const x = cx + r * Math.cos(t + sign * 0.3);
    const y = cy + r * Math.sin(t + sign * 0.3) * (ry / rx);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Twist crossings
  ctx.fillStyle = sign < 0 ? "#10b981" : "#ef4444";
  for (let i = 0; i < 4; i++) {
    const t = (i / 4) * Math.PI * 2 + Math.PI / 8;
    const r = rx * Math.cos(2 * t);
    const x = cx + r * Math.cos(t + sign * 0.3);
    const y = cy + r * Math.sin(t + sign * 0.3) * (ry / rx);
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ============== LEVEL 4: STRUKTUR KUARTENER ==============
function drawStructureQuaternary(canvas, data) {
  const ctx = canvas.getContext("2d");
  const dpr = 2;
  const cssWidth = 1100;

  // ===== PRE-PASS: hitung tinggi tiap stage berdasarkan jumlah baris desc =====
  const stages = buildQuaternaryStages(data.genomeSize);
  const stageX = 60;
  const stageW = cssWidth - 120;
  const visualW = 200;
  const textPadX = 24;
  const textW = stageW - visualW - textPadX - 16;
  const arrowH = 22;

  // Pakai temporary context buat ukur (font harus diset dulu)
  ctx.font = "12px -apple-system, Segoe UI, Roboto, sans-serif";
  const stageHeights = stages.map((stage) => {
    const descLines = measureWrapLines(ctx, stage.desc, textW);
    // Layout: title(28) + gap(4) + desc(lines*17) + gap(12) + pills(20) + bottomPad(16)
    const h = 28 + 8 + descLines * 17 + 14 + 20 + 16;
    return Math.max(h, 110); // minimum agar visual area cukup
  });

  // Info box height: 4 bullets
  const infoBoxH = 14 * 2 + 22 + 4 * 18;
  const headerEnd = 90;
  const infoY = headerEnd + 8;
  const stagesStartY = infoY + infoBoxH + 16;
  const stagesTotalH =
    stageHeights.reduce((sum, h) => sum + h, 0) +
    (stages.length - 1) * (arrowH + 8);
  const cssHeight = stagesStartY + stagesTotalH + 36;

  canvas.width = cssWidth * dpr;
  canvas.height = cssHeight * dpr;
  canvas.style.width = cssWidth + "px";
  canvas.style.height = cssHeight + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  drawStructureHeader(
    ctx,
    cssWidth,
    data.sciName,
    data.commonName,
    "Level 4 — Struktur Kuartener DNA"
  );

  // Penjelasan dalam info box konsisten
  drawInfoBox(
    ctx,
    32,
    infoY,
    cssWidth - 32 * 2,
    "Tentang Struktur Kuartener",
    [
      "Pengemasan DNA dengan protein histon menjadi nukleosom, kromatin, hingga kromosom.",
      "Kompaksi total ~10.000× lipat: dari double helix linear (~2 nm) ke kromosom termampatkan (~1.400 nm).",
      "Catatan: struktur ini berlaku untuk DNA inti eukariot. mtDNA & DNA prokariot tidak punya histon.",
      `Dasar perhitungan: 1 nukleosom = ~200 bp (146 wrapped + 54 linker), genome ${formatBp(data.genomeSize)}.`
    ]
  );

  // Render stages dengan tinggi dinamis
  let y = stagesStartY;
  stages.forEach((stage, idx) => {
    const h = stageHeights[idx];
    drawQuaternaryStage(ctx, stageX, y, stageW, h, stage, idx);
    y += h;
    if (idx < stages.length - 1) {
      drawArrowDown(ctx, cssWidth / 2, y, arrowH);
      y += arrowH + 8;
    }
  });

  drawStructureFooter(
    ctx,
    cssWidth,
    cssHeight,
    "Diameter, panjang & kompaksi adalah perkiraan biologi standar · jumlah nukleosom dihitung dari ukuran genom"
  );
}

function buildQuaternaryStages(genomeSize) {
  // Estimasi: 1 nukleosom = ~200 bp (147 wrapped + ~53 linker)
  const nucleosomes = Math.round(genomeSize / 200);

  return [
    {
      title: "1. Double Helix DNA",
      diameter: "2 nm",
      desc: "Untai DNA terpilin (Watson-Crick). Inilah yang akan dipaketkan.",
      compaction: "1×",
      color: "#6366f1"
    },
    {
      title: "2. Nukleosom (Beads on a String)",
      diameter: "~10 nm",
      desc: `DNA (146 bp) melilit oktamer histon (H2A,H2B,H3,H4 ×2). Tampak seperti manik-manik.`,
      compaction: "~7×",
      extra: `Total nukleosom estimasi: ${nucleosomes.toLocaleString("id-ID")} unit`,
      color: "#8b5cf6"
    },
    {
      title: "3. Serat Kromatin 30 nm (Solenoid)",
      diameter: "30 nm",
      desc: "Nukleosom melilit lebih rapat membentuk solenoid · histon H1 menstabilkan struktur.",
      compaction: "~40×",
      color: "#ec4899"
    },
    {
      title: "4. Loop Domain Kromatin",
      diameter: "~300 nm",
      desc: "Serat 30 nm membentuk loop yang menempel ke scaffold protein non-histon.",
      compaction: "~1.000×",
      color: "#f59e0b"
    },
    {
      title: "5. Kromatid Kondensasi",
      diameter: "~700 nm",
      desc: "Loop domain dipadatkan lagi membentuk kromatid (saat profase mitosis).",
      compaction: "~10.000×",
      color: "#10b981"
    },
    {
      title: "6. Kromosom Metafase",
      diameter: "~1.400 nm",
      desc: "Dua kromatid bersaudara berikatan di sentromer · bentuk paling padat saat pembelahan sel.",
      compaction: "~10.000×",
      color: "#0ea5e9"
    }
  ];
}

function drawQuaternaryStage(ctx, x, y, w, h, stage, idx) {
  // Background card
  ctx.fillStyle = "#f8fafc";
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();

  // Left: visual (full height card)
  const visualW = 200;
  drawQuaternaryVisual(ctx, x + 8, y + 8, visualW, h - 16, idx, stage.color);

  // Right: text content
  const textX = x + visualW + 24;
  const textW = w - visualW - 32 - 16;

  // Title
  ctx.fillStyle = stage.color;
  ctx.font = "bold 16px -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillText(stage.title, textX, y + 24);

  // Description (wrap, dapat memakan beberapa baris)
  ctx.fillStyle = "#334155";
  ctx.font = "12px -apple-system, Segoe UI, Roboto, sans-serif";
  const descEndY = wrapText(ctx, stage.desc, textX, y + 24 + 22, textW, 17);

  // Bottom row: stats pills — diposisikan di bawah desc + gap, BUKAN absolut dari bawah card
  const statsY = descEndY + 6;
  let pillX = textX;
  pillX = drawStatsPill(
    ctx,
    pillX,
    statsY,
    "Diameter",
    stage.diameter,
    "#6366f1"
  );
  pillX = drawStatsPill(
    ctx,
    pillX + 8,
    statsY,
    "Kompaksi",
    stage.compaction,
    "#10b981"
  );
  if (stage.extra) {
    drawStatsPill(ctx, pillX + 8, statsY, "", stage.extra, "#f59e0b");
  }
}

function drawQuaternaryVisual(ctx, x, y, w, h, idx, color) {
  const cx = x + w / 2;
  const cy = y + h / 2;

  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;

  switch (idx) {
    case 0: {
      // Double helix straight line
      const startX = x + 20;
      const endX = x + w - 20;
      const amp = 18;
      ctx.beginPath();
      for (let px = startX; px <= endX; px += 2) {
        const t = (px - startX) / 12;
        const py = cy + Math.sin(t) * amp;
        if (px === startX) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.beginPath();
      for (let px = startX; px <= endX; px += 2) {
        const t = (px - startX) / 12;
        const py = cy + Math.sin(t + Math.PI) * amp;
        if (px === startX) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = "#a855f7";
      ctx.stroke();
      break;
    }
    case 1: {
      // Nucleosomes: beads on a string
      const beadR = 14;
      const count = 4;
      const spacing = (w - 40) / (count - 1);
      // String
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 20, cy);
      ctx.lineTo(x + w - 20, cy);
      ctx.stroke();
      // Beads (histone octamers wrapped with DNA)
      for (let i = 0; i < count; i++) {
        const bx = x + 20 + i * spacing;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(bx, cy, beadR, 0, Math.PI * 2);
        ctx.fill();
        // DNA wrap (lighter outline)
        ctx.strokeStyle = "#fbbf24";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, cy, beadR + 2, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 2: {
      // 30 nm fiber: stacked nucleosomes in solenoid
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      const turns = 4;
      const amp = 28;
      for (let i = 0; i < turns; i++) {
        const fx = x + 20 + (i * (w - 40)) / turns;
        ctx.beginPath();
        ctx.ellipse(fx + 12, cy, 14, amp, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.3;
        ctx.beginPath();
        ctx.ellipse(fx + 12, cy, 14, amp, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      break;
    }
    case 3: {
      // Looped chromatin
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      const loops = 5;
      for (let i = 0; i < loops; i++) {
        const angle = (i / loops) * Math.PI * 2;
        const lx = cx + Math.cos(angle) * 15;
        const ly = cy + Math.sin(angle) * 15;
        ctx.beginPath();
        ctx.ellipse(lx, ly, 26, 14, angle, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Scaffold core
      ctx.fillStyle = "#475569";
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 4: {
      // Condensed chromatid (irregular blob)
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.3;
      ctx.beginPath();
      ctx.ellipse(cx, cy, w * 0.35, h * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, w * 0.35, h * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Texture lines
      for (let i = 0; i < 8; i++) {
        const t = i / 8;
        const angle = t * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(
          cx + Math.cos(angle) * w * 0.2,
          cy + Math.sin(angle) * h * 0.18
        );
        ctx.lineTo(
          cx + Math.cos(angle) * w * 0.32,
          cy + Math.sin(angle) * h * 0.28
        );
        ctx.stroke();
      }
      break;
    }
    case 5: {
      // Chromosome (X shape - 2 chromatids joined at centromere)
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.3;
      // Left chromatid
      drawChromatidShape(ctx, cx - 14, cy, 14, h * 0.35);
      ctx.fill();
      // Right chromatid
      drawChromatidShape(ctx, cx + 14, cy, 14, h * 0.35);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      drawChromatidShape(ctx, cx - 14, cy, 14, h * 0.35);
      ctx.stroke();
      drawChromatidShape(ctx, cx + 14, cy, 14, h * 0.35);
      ctx.stroke();
      // Centromere
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

function drawChromatidShape(ctx, cx, cy, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(cx, cy - ry / 2, rx, ry / 2, 0, 0, Math.PI * 2);
  ctx.ellipse(cx, cy + ry / 2, rx, ry / 2, 0, 0, Math.PI * 2);
}

function drawStatsPill(ctx, x, y, label, value, color) {
  ctx.font = "bold 11px -apple-system, Segoe UI, Roboto, sans-serif";
  const text = label ? `${label}: ${value}` : value;
  const tw = ctx.measureText(text).width;
  const pillW = tw + 18;
  const pillH = 20;

  ctx.fillStyle = color + "22"; // ~13% opacity hex
  roundRect(ctx, x, y - 2, pillW, pillH, 10);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  roundRect(ctx, x, y - 2, pillW, pillH, 10);
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(text, x + 9, y + 8);
  return x + pillW;
}

function drawArrowDown(ctx, cx, y, h) {
  ctx.save();
  ctx.strokeStyle = "#94a3b8";
  ctx.fillStyle = "#94a3b8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, y);
  ctx.lineTo(cx, y + h - 8);
  ctx.stroke();
  // Arrowhead
  ctx.beginPath();
  ctx.moveTo(cx, y + h);
  ctx.lineTo(cx - 6, y + h - 10);
  ctx.lineTo(cx + 6, y + h - 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let yy = y;
  for (const word of words) {
    const test = line + word + " ";
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line.trim(), x, yy);
      line = word + " ";
      yy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line.trim()) {
    ctx.fillText(line.trim(), x, yy);
    return yy;
  }
  return yy - lineHeight;
}

// Tinggi iframe UPGMA mengikuti isinya, supaya tidak ada scrollbar ganda.
(function () {
  var frame = document.getElementById("upgmaFrame");
  if (!frame) return;

  function fit() {
    try {
      var doc = frame.contentDocument;
      if (!doc || !doc.body) return;
      var h = Math.max(doc.body.scrollHeight, doc.documentElement.scrollHeight);
      if (h > 200 && Math.abs(h - frame.clientHeight) > 4) frame.style.height = h + "px";
    } catch (err) {}
  }

  frame.addEventListener("load", function () {
    fit();
    try {
      new ResizeObserver(fit).observe(frame.contentDocument.body);
    } catch (err) {}
  });
})();

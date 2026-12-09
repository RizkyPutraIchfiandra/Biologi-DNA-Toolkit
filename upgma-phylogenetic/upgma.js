// ============================================================
// UPGMA Algorithm - pure logic
// ============================================================
(function (global) {
  function hammingDistance(s1, s2) {
    if (s1.length !== s2.length) {
      throw new Error("Sekuens harus sama panjang: " + s1.length + " vs " + s2.length);
    }
    let d = 0;
    for (let i = 0; i < s1.length; i++) if (s1[i] !== s2[i]) d++;
    return d;
  }

  function buildDistanceMatrix(sequences) {
    const labels = Object.keys(sequences);
    const n = labels.length;
    const matrix = [];
    for (let i = 0; i < n; i++) {
      matrix.push([]);
      for (let j = 0; j < n; j++) {
        if (i === j) matrix[i].push(0);
        else matrix[i].push(hammingDistance(sequences[labels[i]], sequences[labels[j]]));
      }
    }
    return { labels: labels.slice(), matrix };
  }

  function fmt(n) {
    if (n === null || n === undefined) return "";
    if (Number.isInteger(n)) return n.toString();
    return Number(n.toFixed(3)).toString();
  }

  function upgma(initialLabels, initialMatrix) {
    let clusters = initialLabels.map((lab) => ({
      id: lab, label: lab, size: 1, height: 0, left: null, right: null,
    }));
    let matrix = initialMatrix.map((row) => row.slice());

    const iterations = [];
    const merges = [];

    iterations.push({
      iter: 0,
      labels: clusters.map((c) => c.label),
      matrix: matrix.map((r) => r.slice()),
      minPair: null, minValue: null, minIndex: null,
      newClusterLabel: null, newDistances: null,
      note: "Matriks jarak awal",
    });

    while (clusters.length > 1) {
      let minVal = Infinity, minI = -1, minJ = -1;
      for (let i = 0; i < clusters.length; i++) {
        for (let j = i + 1; j < clusters.length; j++) {
          if (matrix[i][j] < minVal) { minVal = matrix[i][j]; minI = i; minJ = j; }
        }
      }
      const ci = clusters[minI], cj = clusters[minJ];
      const newHeight = minVal / 2;
      const newLabel = "(" + ci.label + "," + cj.label + ")";
      const newCluster = {
        id: newLabel, label: newLabel, size: ci.size + cj.size,
        height: newHeight, left: ci, right: cj,
        leftBranch: newHeight - ci.height, rightBranch: newHeight - cj.height,
      };

      merges.push({
        step: merges.length + 1,
        pair: [ci.label, cj.label],
        distance: minVal,
        height: newHeight,
        newClusterLabel: newLabel,
        sizes: [ci.size, cj.size],
      });

      const newDistanceDetail = [];
      for (let k = 0; k < clusters.length; k++) {
        if (k === minI || k === minJ) continue;
        const dik = matrix[minI][k], djk = matrix[minJ][k];
        const newD = (ci.size * dik + cj.size * djk) / (ci.size + cj.size);
        newDistanceDetail.push({
          otherLabel: clusters[k].label,
          dik, djk,
          formula: "(" + ci.size + "·" + fmt(dik) + " + " + cj.size + "·" + fmt(djk) +
                   ") / (" + ci.size + "+" + cj.size + ") = " + fmt(newD),
          value: newD,
        });
      }

      const keepIdx = [];
      for (let k = 0; k < clusters.length; k++) {
        if (k !== minI && k !== minJ) keepIdx.push(k);
      }
      // Cluster baru hasil merge ditaruh PALING DEPAN (index 0)
      const newClusters = [newCluster].concat(keepIdx.map((k) => clusters[k]));

      const N = newClusters.length;
      const newMatrix = [];
      for (let r = 0; r < N; r++) newMatrix.push(new Array(N).fill(0));
      // Copy distance lama ke index 1..N-1
      for (let a = 0; a < keepIdx.length; a++) {
        for (let b = 0; b < keepIdx.length; b++) {
          newMatrix[a + 1][b + 1] = matrix[keepIdx[a]][keepIdx[b]];
        }
      }
      // Isi row/col 0 dengan jarak ke cluster baru
      for (let a = 0; a < keepIdx.length; a++) {
        const otherLabel = clusters[keepIdx[a]].label;
        const found = newDistanceDetail.find((nd) => nd.otherLabel === otherLabel);
        const v = found ? found.value : 0;
        newMatrix[0][a + 1] = v;
        newMatrix[a + 1][0] = v;
      }

      iterations.push({
        iter: iterations.length,
        labels: newClusters.map((c) => c.label),
        matrix: newMatrix.map((r) => r.slice()),
        minPair: [ci.label, cj.label],
        minIndex: [minI, minJ],
        prevLabels: clusters.map((c) => c.label),
        prevMatrix: matrix.map((r) => r.slice()),
        minValue: minVal,
        newClusterLabel: newLabel,
        newDistances: newDistanceDetail,
        newHeight: newHeight,
        sizes: [ci.size, cj.size],
        note: "Setelah menggabungkan " + ci.label + " dan " + cj.label,
        mergedClusterTree: newCluster,
      });

      clusters = newClusters;
      matrix = newMatrix;
    }

    return { tree: clusters[0], iterations, merges };
  }

  function toNewick(node) {
    if (!node.left && !node.right) return node.label;
    const lb = (node.height - node.left.height).toFixed(2);
    const rb = (node.height - node.right.height).toFixed(2);
    return "(" + toNewick(node.left) + ":" + lb + "," + toNewick(node.right) + ":" + rb + ")";
  }

  function collectLeaves(node, arr) {
    if (!node.left && !node.right) { arr.push(node); return; }
    collectLeaves(node.left, arr); collectLeaves(node.right, arr);
  }

  global.UPGMA = { hammingDistance, buildDistanceMatrix, upgma, fmt, toNewick, collectLeaves };
})(window);

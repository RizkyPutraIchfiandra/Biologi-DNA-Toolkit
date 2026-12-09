<div align="center">

<img src="docs/media/banner.svg" alt="Biologi — DNA Toolkit" width="100%" />

# Biologi

**Lima alat DNA dalam satu halaman. Tanpa install, tanpa akun.**

Visualisasikan sekuens menjadi gambar HD, jalinkan alignment, telusuri empat level
struktur DNA, putar model 3D interaktif, dan bangun pohon filogenetik UPGMA —
semuanya di browser.

</div>

<p align="center">
  <img src="https://img.shields.io/badge/JavaScript-ES2020-007ACC?logo=javascript&logoColor=white" alt="JavaScript" />
  <img src="https://img.shields.io/badge/Three.js-0.160-000000?logo=three.js&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black" alt="React" />
  <img src="https://img.shields.io/badge/License-MIT-yellow" alt="License" />
</p>

---

## Yang bisa kamu lakukan

- **Visualizer** — tempel FASTA atau sekuens mentah, dapatkan gambar sekuens HD lengkap dengan penanda basa, lalu unduh semua bagian sekaligus sebagai PNG.
- **Alignment** — pairwise alignment Needleman-Wunsch (global) atau Smith-Waterman (lokal), dengan skor match/mismatch/gap yang bisa diatur. Hasilnya ringkasan, matriks, dan baris alignment berwarna.
- **Struktur DNA** — empat level struktur digambar terpisah: primer, sekunder (double helix Watson-Crick), tersier (supercoiling), dan kuartener (histon → nukleosom → kromatin → kromosom).
- **Struktur 3D** — double helix, nukleosom, kromatin, sampai kromosom metafase. Bisa auto-rotate, snapshot HD, rekam video, dan cinematic tour. Mode atomik memuat sequence sendiri atau struktur dari PDB (mis. `1BNA`).
- **UPGMA Phylogenetic** — matriks jarak Hamming, langkah penggabungan cluster, pohon filogenetik, dan interpretasi. Laporan bisa diunduh sebagai DOCX atau PDF.

## Galeri

| Visualizer | Alignment |
| :---: | :---: |
| ![Visualizer](docs/media/shot-visualizer.png) | ![Alignment](docs/media/shot-alignment.png) |

| Struktur DNA | Struktur 3D |
| :---: | :---: |
| ![Struktur DNA](docs/media/shot-struktur.png) | ![Struktur 3D](docs/media/shot-3d.png) |

<div align="center">

![UPGMA](docs/media/shot-upgma.png)

</div>

## Jalankan sendiri

Tidak ada build step. Cukup sajikan foldernya sebagai file statis:

```bash
python -m http.server 8020
```

Lalu buka <http://127.0.0.1:8020/index.html>.

> Membuka `index.html` langsung lewat `file://` tidak disarankan: iframe UPGMA dan
> beberapa library CDN butuh origin HTTP.

## Isi repo

| Path | Fungsi |
| :--- | :--- |
| `index.html` | Shell utama: lima tab, form input, dan embed UPGMA |
| `script.js` | Visualizer, alignment, struktur DNA, unduhan PNG |
| `structure3d.js` | Scene three.js: helix, nukleosom, kromatin, kromosom, snapshot & rekaman |
| `viewer3dmol.js` | Viewer molekul 3Dmol.js untuk sequence dan PDB |
| `dnaToPDB.js` | Generator PDB B-form dari sequence |
| `style.css` | Tema dan tata letak |
| `upgma-phylogenetic/` | Aplikasi React UPGMA (Babel in-browser, ekspor DOCX/PDF) |
| `docs/media/` | Banner dan tangkapan layar |

## Catatan teknis

Semua pengolahan sekuens berjalan di browser; tidak ada server dan tidak ada data
yang dikirim keluar. Visualizer memecah sequence panjang menjadi beberapa bagian
agar tetap terbaca, dan alignment memakai matriks dinamis dengan batas panjang
praktis untuk menjaga halaman tetap responsif.

UPGMA di-embed sebagai iframe dan dimuat dengan React UMD + Babel 7 (bukan build
step). Tinggi iframe mengikuti konten lewat `ResizeObserver`.

## Lisensi

MIT.

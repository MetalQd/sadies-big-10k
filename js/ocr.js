// Reads a step count out of a screenshot (Samsung Health, Google Fit, Apple Health, Fitbit...)
// using Tesseract.js, which runs entirely in the browser — free, nothing uploaded anywhere.

const TESSERACT_URL = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
let loading;

function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = TESSERACT_URL;
    s.onload = () => resolve(window.Tesseract);
    s.onerror = () => { loading = null; reject(new Error("Could not load the screenshot reader (are you offline?)")); };
    document.head.appendChild(s);
  });
  return loading;
}

/** Returns { candidates: number[], text } — candidates ordered best-guess first. */
export async function readSteps(file, onProgress = () => {}) {
  const Tesseract = await loadTesseract();
  const { data } = await Tesseract.recognize(file, "eng", {
    logger: (m) => { if (m.status === "recognizing text") onProgress(m.progress); },
  });
  return { candidates: pickCandidates(data.text || ""), text: data.text };
}

export function pickCandidates(text) {
  const lines = text.split(/\n+/);
  const scored = new Map();
  const add = (n, score) => {
    if (!Number.isFinite(n) || n < 50 || n > 150000) return;
    scored.set(n, Math.max(scored.get(n) ?? -Infinity, score));
  };
  lines.forEach((line, i) => {
    const re = /(^|[^\d/])(\d{1,3}(?:[,.\s]\d{3})+|\d{2,6})(?![\d])/g;
    let m;
    while ((m = re.exec(line))) {
      const raw = m[2];
      const n = parseInt(raw.replace(/[,.\s]/g, ""), 10);
      let score = Math.log10(Math.max(n, 1)); // bigger numbers slightly preferred
      const near = `${lines[i - 1] || ""} ${line} ${lines[i + 1] || ""}`.toLowerCase();
      if (/step|schritt|pas|pasos|passi|걸음|歩/.test(near)) score += 3;
      if (/kcal|cal|km|mi\b|min|bpm|%|:\d/.test(line.toLowerCase())) score -= 2;
      if (/^\s*\/|goal|target|목표/.test(line.slice(Math.max(0, m.index - 2)).toLowerCase())) score -= 3;
      if (/[,.\s]\d{3}/.test(raw)) score += 1; // formatted like 8,432
      if (/^(19|20)\d\d$/.test(raw)) score -= 4; // years
      add(n, score);
    }
  });
  return [...scored.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n).slice(0, 6);
}

const STOPWORDS = new Set([
  "the", "and", "for", "that", "with", "this", "from", "have", "will", "your", "into", "when", "what", "which", "their", "there", "about", "they", "them", "then", "than", "were", "been", "being", "also", "each", "more", "most", "some", "such", "only", "over", "very", "can", "may", "not", "but", "are", "was", "has", "had", "its", "our", "you", "all", "any", "one", "two", "use", "used", "using", "how", "why", "who", "where", "these", "those", "because", "while", "after", "before", "between", "through", "other", "many", "much", "make", "made", "like", "just", "should", "would", "could", "does", "did", "get", "got", "out", "off", "own", "same", "too", "now", "new", "way", "part", "well"
]);

function cleanLine(line) {
  return line
    .replace(/^\s*#{1,6}\s*/, "")
    .replace(/^\s*(?:[-*•–]|\d+[.)])\s*/, "")
    .replace(/^\s*\[[ xX]\]\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanCell(value) {
  return String(value || "")
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function splitLine(line, delimiter) {
  if (delimiter === "tab") return line.split("\t");
  if (delimiter === "comma") return line.split(",");
  if (delimiter === "semicolon") return line.split(";");
  if (line.includes("\t")) return line.split("\t");
  if (line.includes(";")) return line.split(";");
  if (line.includes(" - ")) return line.split(" - ");
  if (line.includes(" – ")) return line.split(" – ");
  if (line.includes("=")) return line.split("=");
  if (line.includes(":")) return line.split(":");
  if (line.includes(",")) return line.split(",");
  return [line];
}

export function parsePairs(text, options = {}) {
  const delimiter = options.delimiter || "auto";
  const swap = Boolean(options.swap);
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  const seen = new Set();
  const pairs = [];
  for (const rawLine of lines) {
    const line = cleanLine(rawLine);
    if (!line) continue;
    const parts = splitLine(line, delimiter).map(cleanCell).filter(Boolean);
    if (parts.length < 2) continue;
    let term = parts[0];
    let definition = parts.slice(1).join(", ");
    if (swap) [term, definition] = [definition, term];
    if (!term || !definition) continue;
    if (term.length > 160 || definition.length > 320) continue;
    const key = `${term.toLowerCase()}::${definition.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pairs.push({ term, definition });
  }
  return pairs;
}

function extractDefinitions(text) {
  const sentences = String(text || "")
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((item) => item.trim())
    .filter(Boolean);
  const out = [];
  const pattern = /^(.{2,70}?)\s+(?:is|are|means|refers to|describes|stands for)\s+(.{4,240}?)[.!?]?$/i;
  for (const sentence of sentences) {
    const match = sentence.match(pattern);
    if (!match) continue;
    const term = cleanCell(match[1]).replace(/^(a|an|the)\s+/i, "");
    const definition = cleanCell(match[2]);
    if (term.split(" ").length > 8) continue;
    out.push({ term, definition });
  }
  return out;
}

export function generateTermsFromText(text) {
  const pairs = parsePairs(text);
  if (pairs.length >= 2) return pairs.slice(0, 40);
  const defs = extractDefinitions(text);
  if (defs.length) return defs.slice(0, 40);
  const sentences = String(text || "")
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((item) => item.trim())
    .filter((item) => item.length > 30)
    .slice(0, 8);
  return sentences.map((sentence, index) => ({
    term: `Key idea ${index + 1}`,
    definition: sentence.length > 220 ? `${sentence.slice(0, 217)}…` : sentence
  }));
}

export function summarizeText(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return { summary: "", keywords: [], sentences: [] };
  const sentences = clean.split(/(?<=[.!?])\s+/).map((item) => item.trim()).filter((item) => item.length > 12);
  const summary = sentences.slice(0, 3).join(" ");
  const counts = new Map();
  clean.toLowerCase().replace(/[^a-zà-ÿ' -]/gi, " ").split(/\s+/).forEach((word) => {
    const value = word.replace(/^[-']+|[-']+$/g, "");
    if (value.length < 4 || STOPWORDS.has(value)) return;
    counts.set(value, (counts.get(value) || 0) + 1);
  });
  const keywords = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 7)
    .map(([word]) => word);
  return { summary, keywords, sentences: sentences.slice(0, 6) };
}

function isHeading(line) {
  const value = cleanLine(line);
  if (!value) return false;
  if (/^#{1,6}\s+/.test(line.trim())) return true;
  if (value.length > 62) return false;
  if (/[.!?]$/.test(value)) return false;
  if (/^[A-Z0-9 ,&/'-]+$/.test(value) && value.length > 3) return true;
  return /:$/.test(value);
}

export function generateStudyGuide(text, providedTerms = null) {
  const terms = (providedTerms && providedTerms.length) ? providedTerms : generateTermsFromText(text);
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  const sections = [];
  let current = null;
  lines.forEach((line) => {
    const value = cleanLine(line);
    if (!value) return;
    if (isHeading(line)) {
      current = { heading: value.replace(/:$/, ""), points: [] };
      sections.push(current);
      return;
    }
    if (!current) {
      current = { heading: "Overview", points: [] };
      sections.push(current);
    }
    if (current.points.length < 5) current.points.push(value);
  });
  const filled = sections.filter((section) => section.points.length);
  if (filled.length < 2) {
    filled.length = 0;
    filled.push({ heading: "Overview", points: summarizeText(text).sentences.slice(0, 4) });
    filled.push({ heading: "Key terms", points: terms.slice(0, 6).map((term) => `${term.term}: ${term.definition}`) });
    filled.push({ heading: "Check yourself", points: terms.slice(0, 5).map((term) => `Explain "${term.term}" in your own words.`) });
  }
  const questions = terms.slice(0, 8).map((term, index) => ({
    id: `q${index}`,
    question: `What does "${term.term}" mean?`,
    answer: term.definition
  }));
  return {
    title: filled[0] && filled[0].heading !== "Overview" ? filled[0].heading : "Study guide",
    outline: filled,
    terms,
    questions,
    summary: summarizeText(text)
  };
}

export function buildPracticeTest(text, providedTerms = null, count = 8) {
  const terms = (providedTerms && providedTerms.length) ? providedTerms : generateTermsFromText(text);
  const list = terms.slice(0, Math.max(1, count));
  return list.map((term, index) => ({
    id: `pt${index}`,
    type: index % 3 === 0 ? "multiple-choice" : index % 3 === 1 ? "written" : "true-false",
    question: index % 2 === 0 ? `What does "${term.term}" mean?` : `Which term matches "${term.definition}"?`,
    answer: index % 2 === 0 ? term.definition : term.term,
    options: index % 3 === 0
      ? [term.definition, ...terms.filter((item) => item.term !== term.term).slice(0, 3).map((item) => item.definition)]
      : null
  }));
}

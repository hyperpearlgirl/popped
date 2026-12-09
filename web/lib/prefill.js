// Fills the "Input it yourself" form from OCR text of a Wikipedia infobox or a
// Rotten Tomatoes page screenshot. The user checks everything before saving.

const LABELS = /^(directed by|written by|screenplay by|story by|based on|produced by|starring|cinematography|edited by|music by|production compan(?:y|ies)|distributed by|release dates?|running time|countries|country|language|budget|box office)\b/i;

function block(lines, label) {
  const i = lines.findIndex((l) => new RegExp(`^${label}\\b`, 'i').test(l));
  if (i === -1) return [];
  const first = lines[i].replace(new RegExp(`^${label}\\s*:?\\s*`, 'i'), '').trim();
  const out = first ? [first] : [];
  for (let j = i + 1; j < lines.length && !LABELS.test(lines[j]); j++) out.push(lines[j].trim());
  return out.flatMap((s) => s.split(/\s*[,;•]\s*/)).map((s) => s.replace(/\[\d+\]/g, '').trim()).filter((s) => s.length > 1);
}

export function prefillFromText(lines) {
  const text = lines.join('\n');
  const out = {};
  const rt = text.match(/running time\s*:?\s*(\d{2,3})\s*min/i) ?? text.match(/\b(\d)\s*h\s*(\d{1,2})\s*m\b/i);
  if (rt) out.runtime = rt[2] ? Number(rt[1]) * 60 + Number(rt[2]) : Number(rt[1]);
  const d = block(lines, 'directed by');
  if (d.length) out.directors = d.slice(0, 3);
  const s = block(lines, 'starring');
  if (s.length) out.cast = s.slice(0, 10);
  const companies = [...block(lines, 'production compan(?:y|ies)'), ...block(lines, 'distributed by')];
  if (companies.length) out.companies = [...new Set(companies)];
  const tomato = text.match(/(\d{1,3})\s*%\s*(?:\n|\s)*(?:tomatometer)/i);
  if (tomato) out.tomatometer = Number(tomato[1]);
  const audience = text.match(/(\d{1,3})\s*%\s*(?:\n|\s)*(?:popcornmeter|audience score)/i);
  if (audience) out.audienceScore = Number(audience[1]);
  const release = text.match(/release dates?\s*:?\s*([A-Z][a-z]+ \d{1,2},? \d{4})[^\n]*(?:united states|\(us\))?/i);
  if (release) out.releaseText = release[1];
  return out;
}

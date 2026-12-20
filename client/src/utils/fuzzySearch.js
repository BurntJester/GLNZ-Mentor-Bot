// Fuzzy matching helper for searchable Lodge and Royal Arch Chapter dropdowns.

function normalizeForSearch(raw) {
  return String(raw ?? '')
    .toLowerCase()
    .replace(/\bno\.\s*(\d+)/g, 'no.$1')
    .replace(/['’]/g, '')
    .replace(/[-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getTokens(normalized) {
  return normalized
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function levenshteinBounded(a, b, maxDist) {
  if (a === b) return 0;
  const alen = a.length;
  const blen = b.length;
  if (Math.abs(alen - blen) > maxDist) return maxDist + 1;

  let prev = new Array(blen + 1);
  let curr = new Array(blen + 1);
  for (let j = 0; j <= blen; j++) prev[j] = j;

  for (let i = 1; i <= alen; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= blen; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[blen];
}

function scoreSubsequence(haystack, needle) {
  if (needle.length < 2) return 0;
  let hi = 0;
  let firstMatch = -1;
  let lastMatch = -1;
  let consecutiveBonus = 0;
  let prevMatchIdx = -2;

  for (let ni = 0; ni < needle.length; ni++) {
    const ch = needle[ni];
    const found = haystack.indexOf(ch, hi);
    if (found === -1) return 0;
    if (firstMatch === -1) firstMatch = found;
    if (found === prevMatchIdx + 1) consecutiveBonus += 6;
    prevMatchIdx = found;
    lastMatch = found;
    hi = found + 1;
  }

  const span = lastMatch - firstMatch + 1;
  const density = needle.length / span;
  // Require a reasonably compact ordered subsequence so unrelated strings do not flood results
  if (density < 0.35 && needle.length >= 4) return 0;
  if (density < 0.45 && needle.length < 4) return 0;

  return 400 + Math.round(density * 60) + Math.min(consecutiveBonus, 40) - Math.min(firstMatch, 20);
}

function scoreCandidate(option, normQuery, queryTokens) {
  const normOpt = normalizeForSearch(option);
  if (!normOpt) return 0;

  if (normOpt === normQuery) return 1000;
  if (normOpt.startsWith(normQuery)) return 900 - Math.min(normOpt.length - normQuery.length, 40);

  const optTokens = getTokens(normOpt);
  if (queryTokens.length > 0) {
    // 1. All query tokens match the start of some candidate word
    const allWordStarts = queryTokens.every(qt =>
      optTokens.some(ot => ot.startsWith(qt))
    );
    if (allWordStarts) {
      const bonus = normOpt.includes(normQuery) ? 35 : 0;
      return 820 + bonus - Math.min(normOpt.length, 30);
    }

    // 2. All query tokens appear as substrings inside the candidate
    const allSubstrings = queryTokens.every(qt => normOpt.includes(qt));
    if (allSubstrings) {
      const idx = normOpt.indexOf(queryTokens[0]);
      return 720 - Math.min(idx >= 0 ? idx : 20, 25);
    }

    // 3. Typo-tolerant token matching via bounded Levenshtein distance
    let totalEdits = 0;
    let allFuzzyMatched = true;
    for (const qt of queryTokens) {
      if (optTokens.some(ot => ot.startsWith(qt) || ot.includes(qt))) continue;
      if (qt.length < 3) {
        allFuzzyMatched = false;
        break;
      }
      const maxDist = qt.length >= 6 ? 2 : 1;
      let bestDist = maxDist + 1;
      for (const ot of optTokens) {
        const dFull = levenshteinBounded(qt, ot, maxDist);
        if (dFull < bestDist) bestDist = dFull;
        if (ot.length > qt.length) {
          const dPrefix = levenshteinBounded(qt, ot.slice(0, qt.length), maxDist);
          if (dPrefix < bestDist) bestDist = dPrefix;
        }
        if (bestDist === 0) break;
      }
      if (bestDist > maxDist) {
        allFuzzyMatched = false;
        break;
      }
      totalEdits += bestDist;
    }
    if (allFuzzyMatched) {
      return 580 - totalEdits * 40;
    }
  }

  // 4. Compact ordered subsequence fallback
  const compactHay = normOpt.replace(/[^a-z0-9]/g, '');
  const compactNeedle = normQuery.replace(/[^a-z0-9]/g, '');
  return scoreSubsequence(compactHay, compactNeedle);
}

export function filterFuzzyOptions(options, query) {
  const list = Array.isArray(options) ? options : [];
  const normQuery = normalizeForSearch(query);
  if (!normQuery) return list;

  const queryTokens = getTokens(normQuery);
  const scored = [];
  for (let i = 0; i < list.length; i++) {
    const opt = list[i];
    const score = scoreCandidate(opt, normQuery, queryTokens);
    if (score > 0) {
      scored.push({ opt, score, idx: i });
    }
  }

  scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.idx - b.idx));
  return scored.map(item => item.opt);
}

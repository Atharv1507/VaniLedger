/**
 * String similarity tuned for Indian names and Hinglish spellings.
 * canon()       – collapses spelling variants (aa/a, ee/i, z/j, w/v, doubled letters)
 * phoneticKey() – a consonant skeleton that ignores voicing/aspiration, so
 *                 "traders" ≈ "tredars", "gowda" ≈ "kauta" (Tamil script), "primer" ≈ "praimar"
 */

export function canon(word) {
  return String(word || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/ph/g, 'f')
    .replace(/aa/g, 'a')
    .replace(/(ee|ii)/g, 'i')
    .replace(/(oo|uu)/g, 'u')
    .replace(/(ow|ou)/g, 'au')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/q/g, 'k')
    .replace(/ck/g, 'k')
    .replace(/([a-z])\1+/g, '$1');
}

export function phoneticKey(word) {
  const c = canon(word);
  if (!c) return '';
  const first = c[0];
  const rest = c
    .slice(1)
    .replace(/sh/g, 's')
    .replace(/ch/g, 'c')
    .replace(/([kgcjtdpb])h/g, '$1')
    .replace(/g/g, 'k')
    .replace(/j/g, 'c')
    .replace(/d/g, 't')
    .replace(/b/g, 'p')
    .replace(/[aeiouyh]/g, '');
  const head = first.replace(/[g]/, 'k').replace(/[d]/, 't').replace(/[b]/, 'p').replace(/j/, 'c');
  return (head + rest).replace(/([a-z])\1+/g, '$1');
}

export function jaroWinkler(a, b) {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const aMatch = new Array(a.length).fill(false);
  const bMatch = new Array(b.length).fill(false);
  let matches = 0;
  for (let i = 0; i < a.length; i += 1) {
    const lo = Math.max(0, i - range);
    const hi = Math.min(i + range + 1, b.length);
    for (let j = lo; j < hi; j += 1) {
      if (!bMatch[j] && a[i] === b[j]) {
        aMatch[i] = true;
        bMatch[j] = true;
        matches += 1;
        break;
      }
    }
  }
  if (!matches) return 0;
  let t = 0;
  let k = 0;
  for (let i = 0; i < a.length; i += 1) {
    if (!aMatch[i]) continue;
    while (!bMatch[k]) k += 1;
    if (a[i] !== b[k]) t += 1;
    k += 1;
  }
  const jaro = (matches / a.length + matches / b.length + (matches - t / 2) / matches) / 3;
  let prefix = 0;
  while (prefix < 4 && a[prefix] === b[prefix]) prefix += 1;
  return jaro + prefix * 0.1 * (1 - jaro);
}

/**
 * Similarity of a spoken token to a known word, 0..1.
 * Handles case suffixes glued on in Tamil/Kannada ("rameshukku" → ramesh).
 */
export function wordSimilarity(token, word) {
  const a = canon(token);
  const b = canon(word);
  if (!a || !b) return 0;
  if (a === b) return 1;
  let score = jaroWinkler(a, b);
  const suffixed = b.length >= 4 && a.startsWith(b) && a.length - b.length <= 4; // "rameshukku" → ramesh
  // A shared opening isn't enough when lengths differ a lot ("sand" ≠ "sandpaper").
  if (!suffixed && Math.abs(a.length - b.length) / Math.max(a.length, b.length) > 0.4) score = Math.min(score, 0.8);
  if (suffixed) score = Math.max(score, 0.92);
  // Same sound skeleton counts only when the spelling is also close ("tredars" ≈ "traders"),
  // so short words don't collide ("sand" ≠ "Shinde").
  if (a.length >= 4 && phoneticKey(a) === phoneticKey(b) && phoneticKey(b).length >= 3 && score >= 0.75
    && (Math.min(a.length, b.length) >= 5 || Math.abs(a.length - b.length) <= 1)) {
    score = Math.max(score, 0.9);
  }
  // Very short words must match exactly – "do" must not match "dr".
  if (b.length <= 3 && a !== b) score = Math.min(score, 0.7);
  // …and a very short spoken token ("go") can't stand in for a longer word ("gond").
  if (a.length <= 3 && a !== b) score = Math.min(score, 0.7);
  return score;
}

/**
 * Offset-based Indic → Roman transliterator.
 *
 * Devanagari (Hindi/Marathi), Gujarati, Tamil and Kannada Unicode blocks share the
 * ISCII-derived layout: the same letter sits at the same offset inside each block.
 * So one table keyed by offset romanises all four scripts. Output is "Hinglish-style"
 * Roman (रमेश → ramesh, பத்து → pattu, ಹತ್ತು → hattu) so the parser can use one
 * vocabulary and fuzzy-match names across scripts.
 */

const BLOCKS = [
  { base: 0x0900, name: 'devanagari', schwa: true },
  { base: 0x0a80, name: 'gujarati', schwa: true },
  { base: 0x0b80, name: 'tamil', schwa: false },
  { base: 0x0c80, name: 'kannada', schwa: false },
];

const CONSONANTS = {
  0x15: 'k', 0x16: 'kh', 0x17: 'g', 0x18: 'gh', 0x19: 'n',
  0x1a: 'ch', 0x1b: 'chh', 0x1c: 'j', 0x1d: 'jh', 0x1e: 'n',
  0x1f: 't', 0x20: 'th', 0x21: 'd', 0x22: 'dh', 0x23: 'n',
  0x24: 't', 0x25: 'th', 0x26: 'd', 0x27: 'dh', 0x28: 'n', 0x29: 'n',
  0x2a: 'p', 0x2b: 'ph', 0x2c: 'b', 0x2d: 'bh', 0x2e: 'm',
  0x2f: 'y', 0x30: 'r', 0x31: 'r', 0x32: 'l', 0x33: 'l', 0x34: 'zh', 0x35: 'v',
  0x36: 'sh', 0x37: 'sh', 0x38: 's', 0x39: 'h',
  // Devanagari nukta letters (क़ ख़ ग़ ज़ ड़ ढ़ फ़ य़)
  0x58: 'q', 0x59: 'kh', 0x5a: 'g', 0x5b: 'z', 0x5c: 'r', 0x5d: 'rh', 0x5e: 'f', 0x5f: 'y',
};

const INDEPENDENT_VOWELS = {
  0x05: 'a', 0x06: 'aa', 0x07: 'i', 0x08: 'ii', 0x09: 'u', 0x0a: 'uu', 0x0b: 'ri', 0x0c: 'li',
  0x0d: 'e', 0x0e: 'e', 0x0f: 'e', 0x10: 'ai', 0x11: 'o', 0x12: 'o', 0x13: 'o', 0x14: 'au',
  0x60: 'rii', 0x50: 'om',
};

const VOWEL_SIGNS = {
  0x3e: 'aa', 0x3f: 'i', 0x40: 'ii', 0x41: 'u', 0x42: 'uu', 0x43: 'ri', 0x44: 'rii',
  0x45: 'e', 0x46: 'e', 0x47: 'e', 0x48: 'ai', 0x49: 'o', 0x4a: 'o', 0x4b: 'o', 0x4c: 'au',
  0x62: 'li', 0x63: 'lii',
};

const VIRAMA = 0x4d;
const NASALS = new Set([0x01, 0x02]); // chandrabindu, anusvara
const VISARGA = 0x03;
const IGNORED = new Set([0x3c, 0x3d, 0x57, 0x55, 0x56]); // nukta, avagraha, length marks
const DIGIT_START = 0x66;

function blockOf(code) {
  for (const b of BLOCKS) if (code >= b.base && code < b.base + 0x80) return b;
  return null;
}

/**
 * Hindi-style schwa deletion: drop the inherent "a" at the end of a word and
 * between VC_CV (भेजना → bhejnaa, not bhejanaa).
 */
function renderSyllables(syls, applySchwa) {
  if (applySchwa) {
    for (let i = 1; i < syls.length - 1; i += 1) {
      const prev = syls[i - 1];
      const next = syls[i + 1];
      if (syls[i].inherent && prev.vowel !== '' && next.cons && next.vowel !== '' && !next.inherent) {
        syls[i].vowel = '';
        syls[i].inherent = false;
      }
    }
    const last = syls[syls.length - 1];
    if (syls.length > 1 && last && last.inherent && last.cons) {
      last.vowel = '';
      last.inherent = false;
    }
  }
  return syls.map((s) => s.cons + s.vowel + s.tail).join('');
}

export function hasIndicScript(text) {
  return /[ऀ-ॿ઀-૿஀-௿ಀ-೿]/.test(text);
}

export function transliterate(text) {
  if (!text || !hasIndicScript(text)) return text || '';
  let out = '';
  let syls = [];
  let wordBlock = null;

  const flushWord = () => {
    if (syls.length) out += renderSyllables(syls, Boolean(wordBlock && wordBlock.schwa));
    syls = [];
    wordBlock = null;
  };

  for (const ch of text) {
    const code = ch.codePointAt(0);
    const block = blockOf(code);
    if (!block) {
      flushWord();
      out += ch;
      continue;
    }
    if (wordBlock && wordBlock !== block) flushWord();
    wordBlock = block;
    const off = code - block.base;
    const last = syls[syls.length - 1];

    if (off >= DIGIT_START && off <= DIGIT_START + 9) {
      flushWord();
      out += String(off - DIGIT_START);
    } else if (CONSONANTS[off]) {
      syls.push({ cons: CONSONANTS[off], vowel: 'a', inherent: true, tail: '' });
    } else if (VOWEL_SIGNS[off] && last) {
      last.vowel = VOWEL_SIGNS[off];
      last.inherent = false;
    } else if (off === VIRAMA && last) {
      last.vowel = '';
      last.inherent = false;
    } else if (NASALS.has(off) && last) {
      last.tail += 'n';
      last.inherent = false;
    } else if (off === VISARGA && last) {
      last.tail += 'h';
    } else if (INDEPENDENT_VOWELS[off]) {
      syls.push({ cons: '', vowel: INDEPENDENT_VOWELS[off], inherent: false, tail: '' });
    } else if (off === 0x64 || off === 0x65) {
      flushWord();
      out += ' ';
    } else if (IGNORED.has(off)) {
      // skip
    } else {
      flushWord();
    }
  }
  flushWord();
  return out;
}

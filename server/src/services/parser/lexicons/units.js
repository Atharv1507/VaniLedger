/**
 * Units of quantity.
 * Canonical units follow India's GST Unique Quantity Codes (UQC), the codes printed on every
 * GST invoice (BAG, BOX, CTN, BDL, DOZ, PRS, SET, ROL, PAC, PCS, BKT, TIN, CAN, DRM, BTL, QTL,
 * TON, MTR, FT, GRS…). Each one lists the words merchants actually say for it, across Hindi,
 * Marathi, Gujarati, Tamil, Kannada and common mis-hearings from speech-to-text.
 */
export const UNITS = {
  bag: { uqc: 'BAG', words: ['bag', 'bags', 'bora', 'bore', 'bori', 'boriya', 'boriyan', 'katta', 'katte', 'kattha', 'kattaa', 'thaila', 'thaili', 'thela', 'theli', 'thelo', 'goni', 'gooni', 'guni', 'gunny', 'sack', 'sacks', 'pishvi', 'poti', 'pote', 'kothlo', 'chila', 'cheela', 'muute', 'mutai', 'moottai', 'muttai', 'pai',
    // how speech engines write a fast "bag" in Hinglish ("bis bad river sand")
    'bad', 'baig', 'beg', 'bage'] },
  box: { uqc: 'BOX', words: ['box', 'boxes', 'boks', 'baks', 'baaks', 'dabba', 'dabbe', 'dabbo', 'dibba', 'dibbi', 'peti', 'petti', 'petiya', 'petya', 'pettige', 'khoka', 'khoke', 'tappa', 'baksa', 'pack box',
    // speech-engine spellings of "dabba"
    'daba', 'dabae', 'dabay', 'dabbae', 'dibbe'] },
  carton: { uqc: 'CTN', words: ['carton', 'cartons', 'cartoon', 'kartan', 'kartoon', 'ctn', 'master'] },
  bundle: { uqc: 'BDL', words: ['bundle', 'bundles', 'bandal', 'bandl', 'gaddi', 'gaddhi', 'gaddiyan', 'gatthar', 'gattha', 'gathri', 'gathari', 'poola', 'pula', 'pulla', 'kattu', 'bhara'] },
  dozen: { uqc: 'DOZ', words: ['dozen', 'dozens', 'darjan', 'darzan', 'darjen', 'dazan', 'dajan', 'doz'] },
  pair: { uqc: 'PRS', words: ['pair', 'pairs', 'jodi', 'joda', 'jode', 'jodu', 'jod'] },
  set: { uqc: 'SET', words: ['set', 'sets'] },
  roll: { uqc: 'ROL', words: ['roll', 'rolls', 'rol', 'thaan', 'than', 'theli roll'] },
  packet: { uqc: 'PAC', words: ['packet', 'packets', 'paket', 'pakit', 'pack', 'packs', 'pudiya', 'puda', 'pouch', 'pauch', 'sachet'] },
  piece: { uqc: 'PCS', words: ['piece', 'pieces', 'pis', 'pees', 'pc', 'pcs', 'nos', 'nag', 'nang', 'adad', 'ennam', 'tunda', 'unit', 'units'] },
  bucket: { uqc: 'BKT', words: ['bucket', 'buckets', 'baket', 'bakket', 'balti', 'baalti', 'baadli', 'badli', 'baldi', 'dol', 'vaali', 'vaalli'] },
  tin: { uqc: 'TIN', words: ['tin', 'tins', 'teen dabba', 'kanastar', 'kanaster'] },
  can: { uqc: 'CAN', words: ['can', 'cans', 'kain', 'jerrycan', 'carboy', 'carba'] },
  drum: { uqc: 'DRM', words: ['drum', 'drums', 'dram', 'peepa', 'pipa', 'piipa', 'barrel'] },
  bottle: { uqc: 'BTL', words: ['bottle', 'bottles', 'botal', 'bottal', 'batli', 'baatli', 'kuppi', 'seesa', 'shishi'] },
  coil: { uqc: 'COIL', words: ['coil', 'coils', 'kundli', 'goli'] },
  sheet: { uqc: 'SHEET', words: ['sheet', 'sheets', 'patra', 'patre', 'chadar', 'takhta', 'phalak', 'board'] },
  quintal: { uqc: 'QTL', words: ['quintal', 'quintals', 'kuntal', 'kwintal', 'kintal', 'qtl'] },
  tonne: { uqc: 'TON', words: ['ton', 'tons', 'tonne', 'tonnes', 'tan', 'tun'] },
  metre: { uqc: 'MTR', words: ['metre', 'metres', 'meter', 'meters', 'mtr', 'mitar'] },
  feet: { uqc: 'FT', words: ['feet', 'foot', 'ft', 'fut', 'fit', 'running feet', 'rft'] },
  yard: { uqc: 'YDS', words: ['yard', 'yards', 'gaj', 'gaz'] },
  gross: { uqc: 'GRS', words: ['gross'] },
  load: { uqc: 'OTH', words: ['load', 'trolley', 'trali', 'tempo', 'truck', 'tipper', 'brass'] },
};

/** Every unit above counts things (vs. kg / litre / inch, which usually describe a pack size). */
export const COUNT_UNITS = Object.keys(UNITS);

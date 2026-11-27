// Hindi in Devanagari arrives transliterated (हज़ार → hajaar), so most of it is
// covered by hinglish.js. These are the extra transliterated spellings.
export default {
  code: 'hi',
  numbers: { tiin: 3, paanch: 5, chah: 6, aath: 8, nau: 9, pandrah: 15, biis: 20, pachchiis: 25, tiis: 30, pachaas: 50 },
  multipliers: { hajaar: 1000, saikda: 100 },
  units: { box: ['boks', 'baaks', 'dibbaa', 'dabbaa'], bag: ['borii', 'kattaa', 'thailaa'], bucket: ['baaltii', 'baketa'], piece: ['piis'] },
  today: ['aaj'],
  tomorrow: ['kal'],
  dayAfter: ['parson'],
  nextWeek: [['agle', 'saptaah'], ['agle', 'haphte']],
  weekdays: { 0: ['ravivaar', 'itvaar'], 1: ['somvaar'], 2: ['mangalvaar'], 3: ['budhvaar'], 4: ['guruvaar'], 5: ['shukravaar'], 6: ['shanivaar'] },
  months: {},
  dayOfMonth: ['taariikh', 'tithi'],
  inDays: ['din', 'dinon'],
  intents: { dispatch: ['bhejnaa', 'bhejo', 'bhej', 'bhijvaa', 'pahunchaa'], collect: ['vasuulii', 'lenaa'], followup: ['phon', 'kol', 'yaad'], quote: ['bhaav', 'reet', 'kiimat'] },
  pending: ['baakii', 'udhaar', 'bakaayaa', 'pending'],
  received: ['milaa', 'jamaa', 'diyaa', 'aayaa'],
  currency: ['rupaye', 'rupaya'],
  honorifics: ['bhaaii', 'jii', 'seth', 'saahab'],
  stopwords: ['ko', 'kaa', 'kii', 'ke', 'ne', 'se', 'men', 'hai', 'hain', 'tak', 'aur', 'bhii', 'yaa', 'vaalaa', 'vaale', 'kar', 'karo', 'karnaa', 'denaa', 'hogaa', 'liye', 'liie', 'thaa'],
  fields: { qty: ['maatraa', 'sankhyaa'], date: ['taariikh', 'din'], amount: ['rakam', 'baakii'], product: ['maal', 'saamaan'], customer: ['graahak', 'paartii', 'naam'] },
  correction: ['karo', 'badlo', 'badal', 'kar', 'do'],
};

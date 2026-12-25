/** A land is told to somebody else as three plain words. 32 of each: any seed from 0 to 32767. */
const WORDS = {
  en: [
    'slow quiet young old bright soft cool warm late early little long tall round green white blue red brown gold misty windy rainy sunny shy brave glad still wild sweet deep new',
    'goat crow heron cow hare frog crab deer bee ant fox owl crane duck fish moth snail otter mouse swan camel hen lamb calf kite parrot peacock turtle buffalo squirrel sparrow elephant',
    'morning evening noon night monsoon winter spring summer harvest dawn dusk rain cloud mist frost moon sun star breeze storm shade well field grove hill stone reed grass lamp path door song',
  ],
  hi: [
    'धीमा चुप नन्हा बूढ़ा उजला नरम ठंडा गुनगुना पिछला अगला छोटा लंबा ऊँचा गोल हरा सफ़ेद नीला लाल भूरा सुनहरा धुंधला हवादार भीगा धूपिया शरमीला निडर मगन शांत जंगली मीठा गहरा नया',
    'बकरा कौआ बगुला बैल खरगोश मेंढक केकड़ा हिरन भौंरा चींटा सियार उल्लू सारस बत्तख पतंगा घोंघा ऊदबिलाव चूहा हंस ऊँट मुर्ग़ा मेमना बछड़ा तोता मोर कछुआ भैंसा गिलहरा गौरा हाथी बंदर भालू',
    'सवेरा शाम दोपहर रात सावन जाड़ा वसंत जेठ फ़सल भोर साँझ पानी बादल कोहरा पाला चाँद सूरज तारा झोंका तूफ़ान साया कुआँ खेत बाग़ टीला पत्थर सरकंडा घास दीया रास्ता द्वार गीत',
  ],
} as const;

const list = (lang: 'en' | 'hi', k: number) => WORDS[lang][k]!.split(' ');

export function seedWords(seed: number, lang: 'en' | 'hi'): string {
  return [(seed >> 10) & 31, (seed >> 5) & 31, seed & 31].map((i, k) => list(lang, k)[i]!).join(' ');
}

/** A seed from a link: a number, or three words in either language joined by spaces or dashes. */
export function readSeed(text: string): number | null {
  if (/^\d+$/.test(text)) return Number(text) % 32768;
  const words = text.normalize('NFC').trim().toLowerCase().split(/[\s-]+/);
  if (words.length !== 3) return null;
  for (const lang of ['en', 'hi'] as const) {
    const at = words.map((w, k) => list(lang, k).indexOf(w));
    if (at.every((i) => i >= 0)) return (at[0]! << 10) | (at[1]! << 5) | at[2]!;
  }
  return null;
}

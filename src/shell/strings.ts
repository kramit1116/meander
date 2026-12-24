/** Every word on the screen, Hindi and English side by side. */
export const STRINGS = {
  title: { en: 'Meander', hi: 'नदी हूँ' },
  begin: { en: 'Begin', hi: 'शुरू करें' },
  youAre: { en: 'You are the river.', hi: 'तुम नदी हो।' },
  hintLean: { en: 'Hold the left or right side to lean.', hi: 'झुकने के लिए बाईं या दाईं ओर दबाए रखें।' },
  hintPace: { en: 'Hold the top to rush, the bottom to rest.', hi: 'तेज़ बहने के लिए ऊपर, ठहरने के लिए नीचे दबाए रखें।' },
  year: { en: 'year', hi: 'साल' },
  left: { en: 'Lean left', hi: 'बाईं ओर झुको' },
  right: { en: 'Lean right', hi: 'दाईं ओर झुको' },
  rush: { en: 'Rush', hi: 'तेज़ बहो' },
  rest: { en: 'Rest', hi: 'ठहरो' },
  lookBack: { en: 'Look back', hi: 'पीछे देखो' },
  goOn: { en: 'Go on', hi: 'आगे चलो' },
  atSea: { en: 'You have reached the sea.', hi: 'तुम सागर तक पहुँच गईं।' },
  another: { en: 'Another valley', hi: 'एक और घाटी' },
  why_rest: { en: 'A village, from year {n}, when you rested here.', hi: 'साल {n} में तुम यहाँ ठहरीं, तब से एक गाँव।' },
  why_rush: { en: 'A village, from year {n}, when you hurried by here.', hi: 'साल {n} में तुम यहाँ से तेज़ बहीं, तब से एक गाँव।' },
  why_left: { en: 'A village, from year {n}, when you leaned left here.', hi: 'साल {n} में तुम यहाँ बाईं ओर झुकीं, तब से एक गाँव।' },
  why_right: { en: 'A village, from year {n}, when you leaned right here.', hi: 'साल {n} में तुम यहाँ दाईं ओर झुकीं, तब से एक गाँव।' },
  why_flow: { en: 'A village, from year {n}, when you came this way.', hi: 'साल {n} में तुम इधर आईं, तब से एक गाँव।' },
  soundOn: { en: 'Sound on', hi: 'आवाज़ चालू' },
  soundOff: { en: 'Sound off', hi: 'आवाज़ बंद' },
  language: { en: 'हिन्दी', hi: 'English' },
} as const;

export type Word = keyof typeof STRINGS;
export type Lang = 'en' | 'hi';

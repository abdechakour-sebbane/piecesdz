// Makes French, English and Arabic text comparable: no accents, no Arabic
// diacritics, no tatweel, one form of alef/ya, lowercase.
export function normalize(text) {
  return String(text ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/\u0640/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .trim();
}

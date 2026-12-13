// Letters that NFD does not split into a base letter and a diacritic.
const FOLDED_LETTERS: Record<string, string> = {
	æ: 'ae',
	đ: 'd',
	ð: 'd',
	ħ: 'h',
	ı: 'i',
	ł: 'l',
	ø: 'o',
	œ: 'oe',
	ß: 'ss',
	þ: 'th',
};

/**
 * Lower-cases text and removes diacritics, so search treats "Poké" and "poke" as equal.
 * Fuzzy search compares these strings character by character, so both sides need the same form.
 */
export function normalizeSearchText(value: string): string {
	return value
		.toLowerCase()
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.replace(/[æđðħıłøœßþ]/g, (letter) => FOLDED_LETTERS[letter] ?? letter);
}

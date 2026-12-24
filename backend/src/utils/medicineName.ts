/** Tên thuốc đã kèm hàm lượng thì không ghi hàm lượng lần nữa ("Acetylcystein 200 mg 200 mg"). */
export const withoutRepeatedStrength = (text: string) => text.replace(/(\d[\d.,]*\s?[\p{L}%]+)(\s+\1)+(?![\p{L}\d/])/giu, "$1");

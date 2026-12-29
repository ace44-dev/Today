const en = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/**
 * Raqamni "1 250 000" ko'rinishida yozadi (bo'sh joy bilan, kasr — vergul).
 * `uz-UZ` ni har brauzer bir xil bilmaydi: ba'zisida "1,250,000" chiqib qoladi, shuning uchun o'zimiz guruhlaymiz.
 */
export const uzNum = {
  format: (value: number) => en.format(value).replace(/,/g, "\u00a0").replace(".", ","),
};

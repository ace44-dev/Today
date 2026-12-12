/**
 * Xorazm viloyati: mahallalardagi ko'chalar (tuman → mahalla → ko'chalar).
 * Manba: rasmiy "Xorazm manzillar" ro'yxati (Xorazm_manzillar.pdf), takroriy yozuvlar va ortiqcha
 * «ko'chasi» so'zlari tozalangan. Ro'yxat katta (~100 KB), shuning uchun alohida faylda va kerak bo'lganda yuklanadi.
 * Ro'yxatda ko'chasi ko'rsatilmagan mahallalarda ko'cha qo'lda yoziladi.
 */
export type StreetMap = Record<string, Record<string, string[]>>;

let cache: Promise<StreetMap> | null = null;

export function loadStreets(): Promise<StreetMap> {
	cache ??= import("./data/khorezm-streets.json").then(module => module.default as StreetMap);
	return cache;
}

export const streetsIn = (map: StreetMap | null, district: string, mahalla: string): string[] => map?.[district]?.[mahalla] ?? [];

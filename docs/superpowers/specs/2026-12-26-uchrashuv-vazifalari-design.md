# 25.12 uchrashuv vazifalari: dizayn

To'liq bandlar ro'yxati (82 band, matn qismlari va holati bilan): `goyalar/27-uchrashuv-2026-12-25.md`.

## Maqsad
Yanvar startidan oldin uchrashuvda aytilgan hamma narsani tizimga kiritish. Asosiy sabab: markazda pul behuda ketyapti, qo'l ishi va "kelishib olish" (yolg'on tasdiq) ko'p. Tizim aldashga chidamli, yangi xodim tushuntirishsiz tushunadigan bo'lishi kerak.

## Maqsad emas
- Kamera bilan darsni kuzatish (keyinga).
- Serverga joylash (Azizbek qiladi).

## Yondashuv
Variantlar: (a) hammasini bitta katta o'zgarish qilish; (b) bloklarga bo'lib, har blok tugagach commit; (c) faqat startga kerakli qismni qilish. Tanlandi **(b)**: egasi "hammasi bugun" dedi, lekin sifat uchun bloklar ketma-ket, har biri o'zi ishlaydigan holatda yakunlanadi. Ulgurmaganlari ro'yxatda qoladi.

## Bloklar tartibi
1. Start: sana `kun.oy.yil`, majburiy `*`, oylik ekrani (rolga mos qatorlar, moliyachida KPI), jarima nomlari + jarima xabari, kassa zanjiri qat'iy (moliyachi → bosh moliyachi → egasi), saqlab qolish formulasi, "Yoshulli" nomi.
2. Sotuv: "Kelishildi, gaplashilmadi" holati (avtomatik + jarima), "Markazga keldi" bosqichi, voronka, qo'shimcha telefon, hamkorlik bo'limlari va hamkor KPI.
3. O'qituvchi darsi: boshladim/tugatdim (10 daqiqa oldin ochiladi, kechikish jarimasi, joylashuv), ketma-ket darslar 10 daqiqa, dars hisoboti rasm bilan.
4. HR: "Demo kunlik pul", "Sinov tugaganlar", sinov testi mavzulardan, oy o'rtasidagi oylik.
5. KPI: HR (qabul, staj, umumiy davomat), bosh menejer (guruh, to'ldirish, kutilayotgan guruh).
6. Testlar: Namuna / Yuklash / Tekshirish, ommaviy yuklash.
7. Sifat va support: o'quvchi bahosi (Ha/Yo'q/Ha 2x, menejerga ham), haftalik so'rovnoma, AI xulosasi → "Qo'shimcha topshiriqlar", support slotlari.

## Egasi tasdiqlagan qarorlar (26.12)
1. Tanaffus: bitta "Tanaffusdan qaytdim" tugmasi; tanaffus smenadagi vaqtida boshlanadi; kech qaytsa jarima.
2. Yo'riqnoma darslari doim ochiq va jarimasiz; jarima va minimal foiz faqat e'lon qilingan imtihonda.
3. Login bir xil ko'rinishda (`filial.familiya`), parol har kimniki.
4. Menejer saqlab qolish: 80%+ bo'lsa, keyingi oyning 10-sanasigacha to'langan summadan 0,5%.
5. Bosh menejer saqlab qolish: menejerlar o'rtachasidan 0,5%.

## Cheklovlar
- Pul summalari faqat superadmin sozlamasida; HR oylikni faqat ko'radi.
- Migratsiya oldidan baza zaxirasi. `npm run` ishlatilmaydi.
- Har blok: server tsc + vitest, klient tsc + eslint + build.

## Quruvchiga qoldirilgan
Ekran joylashuvi, maydon nomlari (sodda o'zbekcha), mavjud modullardan qayta foydalanish.

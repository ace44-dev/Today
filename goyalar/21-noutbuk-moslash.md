# Noutbuk (1280–1440 px) uchun moslash

**Holat:** 1-bosqich qurildi (2026-12-15). Foydalanuvchi: "dizayn katta ekranlar uchun moslangan".

## Qilingan
- `manager-glass.css` oxirida noutbuk bloki (1101–1440 px kenglik yoki 820 px dan past balandlik): yon panel 236 px, yuqori qator 52 px, band balandligi 36 px, sahifa bo'shliqlari kichik, sarlavha 21 px, keng jadval kataklari (`px-5`, `py-4`) ixchamroq. Hamma `mg-t-glass` panellar (superadmin, menejer, buxgalter, muallif, imtihonchi, o'qituvchi, filial, ombor, nashriyot...) olgan.
- Yon menyu guruhlari yig'iladi (`components/NavGroup.tsx`): superadmin va menejer menyusi 1280×720 da scrollsiz sig'adi, ochiq/yopiq holat xotirada, faol sahifa guruhi o'zi ochiladi.
- Moliya qarzdorlar jadvali `min-w` 1100 dan 960 ga.

## Tekshiruv
Hamma 11 panelning menyu sahifalari 1366×768 va 1280×720 da sahifa bo'yicha gorizontal scrollsiz (ma'lumot yo'q holatda). Faqat o'qituvchi jurnali jadvali ichki scroll qiladi (haqiqatan keng jadval).

## Qolgan
- Haqiqiy ma'lumot bilan jadvallarni ko'rib chiqish (parollar yo'q, shuning uchun mock bilan faqat KPI sahifasi ko'rilgan).
- Qolgan `min-w-[850..950px]` jadvallar 1280 da ~1000 px kontentga sig'adi, lekin ustunlari qisilmasdan ko'rilmagan.

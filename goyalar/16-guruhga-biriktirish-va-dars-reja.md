# Guruhga biriktirish, dars rejasi (kurikulum) va birinchi oy hisobi

Holat: g'oya, qurilmagan. Sana: 2026-12-14. Bog'liq: [15](15-qabul-zanjiri-kelishuv.md), [18](18-support-qoldirilgan-dars.md).

## Bugungi holat (kodda)
- `groupSuggestions` (students.service.ts) faqat fan va daraja (1-4) bir xil, bo'sh joyi bor guruhni topadi.
- `lesson_plans` kunlik jurnal (sana, mavzu, uy vazifasi), **kurs rejasi emas**. Tartiblangan mavzular ro'yxati yo'q.
- Anketada `preferred_times` bor, guruhda `schedule` bor, lekin tavsiya ularni hisobga olmaydi.
- `groups.monthly_fee` bor. Moliyachining kelishuvi (`deal_*`) narxni alohida maydonda saqlamaydi.

## Qarorlar (foydalanuvchi aytdi)
1. **Dars rejasi to'liq yuklanadi, bo'linmaydi.** O'qituvchi butun kurs rejasini bir marta yuklaydi (Excel, Word, PDF). Tizim (AI yordamida) uni tartiblangan mavzular ro'yxatiga aylantiradi.
2. **Guruh jarayoni** o'tilgan darslardan hisoblanadi: "12 mavzudan 8 tasi o'tilgan".
3. **Mos guruh yo'q bo'lsa:** shu darajadagi **eng yaqin guruhlar** chiqadi, jarayoni bo'yicha tartiblangan. Masalan, 10-unitdagi va 8-unitdagi guruh bo'lsa, 8-unitdagisi yuqorida turadi (o'quvchi yangi, kamroq o'tilgani qulay).
4. **Boshlang'ich daraja ham jarayonga qaraydi:** "beginner" bo'lsa ham guruh 5 unit o'tgan bo'lsa, o'quvchi yetib olishi qiyin bo'lishi mumkin. Tizim buni ko'rsatadi.
5. **Hisob tizimda, AI emas.** Ball: daraja, jarayon, bo'sh joy, qulay vaqt. AI faqat reja faylini o'qiydi va tavsiya izohini yozadi.
6. **O'qituvchiga** yangi o'quvchi qo'shilganda u qaysi mavzudan kelgani aytiladi.

## Moliya: birinchi oy
- O'quvchi **birinchi darsga kelgan kundan** hisoblanadi. Misol: Ingliz tili 450 000 so'm, haftada 3 marta. Bir kunlik dars narxi shundan hisoblanadi.
- **Moliyachi birinchi oy summasini qo'lda kiritadi** (tizim hisoblab taklif qilishi mumkin, qaror moliyachida).
- **Ikkinchi oydan boshlab** avtomatik to'liq kurs narxi.

## Ochiq savollar
- Reja har guruhgami yoki kursga (fan va daraja) bittami?
- Kech qo'shilish chegarasi qat'iy blokmi yoki ogohlantirish va menejer qarori? (Tavsiya: ogohlantirish.)
- Kelishilgan narx alohida maydon bo'lsinmi, guruh narxidan farq qilsa nima?
- Kurs nomi ("SAT Math") bilan guruh fani ("Matematika") moslashtirish jadvali.
- Daraja nomlari (Beginner, Elementary...) uchun 1-4 raqamni nomga aylantirish.
- Imtihon natijasi necha oydan keyin eskiradi? Mos guruh yo'q bo'lsa kutish ro'yxati va "yangi guruh och" hisoboti kerakmi?
- Guruhga qo'yilganda ota-onaga SMS (`sms-provider` bor).

## Javoblar (2026-12-14, keyingi suhbat)
- **Reja kursga bitta**, har guruhga emas: har fan uchun bitta kurs rejasi (masalan Ingliz tili), hamma guruh undan foydalanadi. Reja baribir to'liq yuklanadi.
- Shartnoma hozircha kutadi ([17](17-shartnoma-elektron-imzo.md)).

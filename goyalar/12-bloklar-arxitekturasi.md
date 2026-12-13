# Tizimni bloklarga bo'lish (har blok o'z ichida yopiq)
**Holat:** Qaror (foydalanuvchi taklifi, qo'llab-quvvatlandi) · **Sana:** 2026-12-13

**Foydalanuvchi g'oyasi:** butun backendni bitta katta qayta yozish o'rniga tizimni bloklarga bo'lamiz. Har blok o'z panellari bilan yopiq: tashqaridan faqat bir-ikki ma'lumot kiradi, qolgani blok ichida aylanadi. Bloklar bir-birining ishiga aralashmaydi, faqat superadminga statistika uchun ma'lumot boradi. Blok tugagach to'liq test qilinadi va yopiladi.

**Namuna:** kitoblar bloki (filial, ombor, nashriyot). Tashqaridan faqat katalog keladi. 95% tayyor.

## Bloklar
| Blok | Panellar | Tashqaridan nima keladi | Chiqishi |
|---|---|---|---|
| Kitoblar | filial, ombor, nashriyot | katalog (kitob va narx) | statistika |
| Qabul | menejer, imtihonchi, moliyachi | hech narsa | tayyor o'quvchi |
| O'qitish | o'qituvchi, support, davomat | guruh/jadval, o'quvchi ro'yxati | statistika, KPI faktlari |
| Superadmin | statistika | hamma blokdan faqat o'qish | |

**Qabul oqimi (foydalanuvchi aytgan):** menejer qabul qiladi (anketa) → imtihonchi imtihonga qo'yadi → natija chiqqach moliyachi suhbatlashib kurs narxlari bilan tanishtiradi.

## Qoidalar
- Umumiy ma'lumotning (foydalanuvchi, o'quvchi, guruh, jadval) **bitta egasi blok** bo'ladi; boshqalar faqat ID orqali o'qiydi, o'zgartirmaydi.
- Bloklar orasida kam, aniq topshirish nuqtalari bo'ladi (masalan, qabul tugaganda o'quvchi o'qitish blokiga bitta funksiya orqali o'tadi).
- KPI hamma bloklarning chiqargan faktlariga tayanadi, ularning jadvallariga emas.
- Guruh va jadvalning egasi: **O'qitish bloki**. Davomat 15 daqiqasi shu jadvalga tayanadi (hozir jadval `groups`, `school_groups`, `course_schedules` da takrorlangan).

## Tartib
1. Kitoblar blokini yopish: kengaytma bilan to'liq test (`docs/TEST-REJA.md`).
2. Qabul blokini yig'ish.
3. O'qitish blokini tartibga solish (jadval takrorlarini yo'qotish).
4. Superadmin statistikasi.
Har blok uchun avval bir sahifalik "blok shartnomasi" (nima egalik qiladi, nima kiradi, nima chiqadi, qaysi rollar), keyin kod, keyin to'liq test reja.

## Ochiq savol
Moliyachi bilan suhbatdan keyin o'quvchi qaysi guruhga tushadi va uni kim biriktiradi?

## Keyingi qadam
Kitoblar blokining oxirgi testi, so'ng qabul bloki shartnomasi.

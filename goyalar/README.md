# G'oyalar

Loyiha g'oyalari, qarorlari va rejalari shu papkada. Har g'oya **alohida faylda**, shunda hujjatlar (`docs/`) bilan aralashmaydi.

**Yangi suhbat boshida shu faylni o'qing.** Yangi g'oya bo'lsa: yangi fayl oching (`NN-qisqa-nom.md`), pastdagi jadvalga qator qo'shing.

**Holatlar:** `G'oya` (muhokamada) · `Qaror` (kelishilgan, hali qilinmagan) · `Jarayonda` · `Bajarildi` · `Rad etildi`

## Ro'yxat

| № | G'oya | Holat | Sana |
|---|---|---|---|
| 01 | [Har panel o'z aksenti va zichligi bilan](01-panel-aksent-va-zichlik.md) | Qaror | 2026-12-13 |
| 02 | [Har rolning "kunlik ishi" bo'yicha birinchi ekran](02-rol-kunlik-ish.md) | Qaror | 2026-12-13 |
| 03 | [Kengaytma bilan test](03-kengaytma-test.md) | 1-davra bajarildi, qayta tekshirish kutilmoqda | 2026-12-13 |
| 04 | [Qabulda kamomad](04-qabulda-kamomad.md) | Bajarildi | 2026-12-13 |
| 05 | [O'quvchi kesimida jami qarz](05-oquvchi-jami-qarz.md) | G'oya | 2026-12-13 |
| 06 | [Nashriyot to'lovni tasdiqlashi](06-nashriyot-tasdigi.md) | G'oya | 2026-12-13 |
| 07 | [Ombor ↔ nashriyot hisobi tipografiya buyurtmasiga ko'chdi](07-buyurtma-jadvallari.md) | Bajarildi | 2026-12-13 |
| 10 | [Qabul anketasi: kurslar, ko'p telefon, chala saqlash](10-qabul-anketasi.md) | Bajarildi | 2026-12-13 |
| 11 | [Davomat: 15 daqiqa ichida, keyin menejer oladi](11-davomat-15-daqiqa.md) | Bajarildi | 2026-12-13 |
| 12 | [Tizimni bloklarga bo'lish (kitoblar, qabul, o'qitish)](12-bloklar-arxitekturasi.md) | Qaror | 2026-12-13 |
| 13 | [Qabul bloki: imtihon turlari, 3×15 test](13-qabul-bloki-imtihon.md) | Jarayonda | 2026-12-13 |
| 14 | [Guruh imtihoni: oraliq, yakuniy, mock (1-qadam test)](14-moslashuvchan-imtihon.md) | Qurildi, sinaldi | 2026-12-13 |
| 08 | [Nashriyot hisobi buxgalter Excelga](08-buxgalter-excel.md) | G'oya | 2026-12-13 |
| 09 | [Kim nimani bosadi (rol qoidalari)](09-rol-qoidalari.md) | Bajarildi | 2026-12-13 |
| 15 | [Qabul zanjiri: kelishuv va guruh](15-qabul-zanjiri-kelishuv.md) | Qurildi, real sinov kutilmoqda | 2026-12-14 |
| 16 | [Guruhga biriktirish, dars rejasi, birinchi oy hisobi](16-guruhga-biriktirish-va-dars-reja.md) | G'oya, qarorlar yozildi | 2026-12-14 |
| 17 | [Shartnoma va elektron imzo](17-shartnoma-elektron-imzo.md) | G'oya, qilinishi noma'lum | 2026-12-14 |
| 18 | [Support: qoldirilgan dars, to'lov, KPI](18-support-qoldirilgan-dars.md) | G'oya, qisman kodda | 2026-12-14 |
| 20 | [KPI tizimi: qoidalar, yozuvlar, sahifa](20-kpi-tizimi.md) | Qurildi | 2026-12-15 |
| 21 | [Noutbuk uchun moslash](21-noutbuk-moslash.md) | 1–4-bosqichlar qurildi | 2026-12-15 |
| 22 | [O‘quvchi birinchi oydan keyin](22-oquvchi-keyingi-oylar.md) | Qisman qurildi | 2026-12-15 |
| 23 | [Imtihon qismlari va savol turlari](23-imtihon-qismlari-va-savol-turlari.md) | 1–4-bosqichlar qurildi | 2026-12-15 |
| 24 | [Qabul imtihoni: oddiy test va CEFR/IELTS skill varağı](24-qabul-imtihoni-skill.md) | Qurildi | 2026-12-17 |
| 25 | [Ko'p filialli tizim (Urganch, Shovot)](25-filiallar.md) | Qurildi, 7-bosqich va sinov qoldi | 2026-12-17 |
| 26 | [Qolgan ishlar va muammolar ro'yxati (to'liq audit)](26-qolgan-ishlar-royxati.md) | Jonli ro'yxat | 2026-12-17 |
| 27 | [Uchrashuv 25.12: to'liq vazifalar ro'yxati (82 band)](27-uchrashuv-2026-12-25.md) | Qaror kutilmoqda | 2026-12-26 |

## Mayda ishlar (alohida fayl kerak emas)

- Filial "So'rovlar" va "Mavjud kitoblar" sahifalaridagi takrorlarni (Jarayon + Holat, holat filtri) tozalash. Ombor va nashriyotda tozalangan.
- Katalog: "Maktab yilnomasi (maxsus nashr)" narxi 0, test kitob "ddd".
- Productionda migratsiyalar: `npm run migration:run:prod` (kitob oqimi: `1800900000000`–`1801200000000`, anketa: `1800800000000`).
- Barcha o'zgarishlar commit qilinmagan; foydalanuvchi so'raganda commit qilinadi.

## Fayl shabloni

```
# Nomi
**Holat:** G'oya · **Sana:** YYYY-MM-DD

Nima va nima uchun. Kim aytdi yoki qaror qildi.

## Keyingi qadam
```
| 28 | [Uchrashuv 2026-12-26: loyihalar (2+6), sotuv bazasi, davomat nazorati](28-uchrashuv-2026-12-26.md) | Qaror | 2026-12-27 |

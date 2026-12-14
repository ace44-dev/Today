# Qabul zanjiri: imtihondan keyin kelishuv va guruh

Holat: qurildi (2026-12-14), real hisob bilan sinalmagan.

## Qaror
Imtihondan o'tgan o'quvchi bilan **moliyachi (`accountant`)** kurs narxlari haqida kelishadi. **Menejer** faqat kelishilganlarni guruhga qo'yadi. Moliyachi guruh tanlay olmaydi.

## Zanjir
1. Imtihon tugaydi, o'quvchi `tested` bo'ladi, kelishuv `pending`. Moliyachilarga bir marta bildirishnoma (`deal_pending`).
2. Moliyachi paneli, "Suhbat": **Kelishildi** (izoh ixtiyoriy) yoki **Rad etdi** (sabab majburiy). Rad etilgan keyin qayta ko'rib chiqilishi mumkin.
3. Kelishilganda menejerlarga bildirishnoma (`deal_agreed`). Menejer panelida "Guruh kutayotganlar" sahifasi, "Guruhga qo'yish" tugmasi mavjud guruh oynasini ochadi.
4. Kelishuvsiz guruhga qo'yish **bloklanmaydi**, oynada ogohlantirish chiqadi (mavjud ish tartibi buzilmasligi uchun). Qattiq blok kerak bo'lsa, `groups.service.ts addMember` da bitta tekshiruv qo'shiladi.

## Texnik
- Migratsiya `1802000000000-StudentDeal`: `student_intakes.deal_status/deal_note/deal_by/deal_at/deal_notified_at`. Guruhlangan 52 o'quvchi `agreed`, takroriy xabar bo'lmasligi uchun `tested` larda `deal_notified_at` to'ldirilgan. `status` zanjiri o'zgarmagan.
- API: `GET /students/deals?deal=pending|agreed|declined`, `GET /students/deals/counts` (superadmin, manager, accountant), `POST /students/:id/deal` (superadmin, accountant). Qaror faqat `tested` o'quvchiga, guruhlanganga 409.
- Mantiq: `students/deal-logic.ts` (+ spec). Xabar `notifyDealPending` orqali, `deal_notified_at` bilan bir martalik.
- Klient: `admin/DealsPage.tsx` (`mode` accountant yoki manager), moliyachi menyusida "Suhbat", menejerda "Guruh kutayotganlar", o'quvchilar ro'yxatida kelishuv belgisi.

## Hali yo'q
- Bildirishnomadan sahifaga o'tish havolasi (hozir faqat matn).
- Kelishilgan narxni alohida maydon qilish (hozir izohda).
- Real HTTP sinov: moliyachi hisobi paroli kerak.

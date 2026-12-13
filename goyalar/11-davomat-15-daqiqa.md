# Davomat: dars boshlanganidan 15 daqiqa ichida, keyin menejer oladi
**Holat:** Bajarildi (foydalanuvchi tasdig'i kutilmoqda) · **Sana:** 2026-12-13

**Foydalanuvchi talabi:** o'qituvchi davomatni dars boshlanganidan keyin 15 daqiqa ichida olishi kerak, olmasa uni menejer oladi. Veb panelda ham, Telegram botda ham.

## Qoida (server, `attendance/attendance-window.ts`)
- Dars boshlanishi guruh jadvalidan olinadi (shu kundagi eng erta `start_time`, Toshkent vaqti). Muddat `attendance_settings.grace_minutes` (standart 15, superadmin o'zgartiradi).
- **open** — olinmagan, muddat o'tmagan: o'qituvchi oladi. **locked** — olinmagan, muddat o'tgan: o'qituvchi jurnalni saqlay olmaydi (409), menejer "Davomat olish" stolidan oladi. **taken** — o'qituvchi olgan: davomatni keyin ham tuzata oladi. **taken_by_staff** — menejer/superadmin olgan: o'qituvchi davomatni o'zgartira olmaydi (yuborganda server eski belgilarni saqlaydi), baho va vazifani to'ldira oladi.
- Eski darslar (migratsiya paytida `attendance_at` qo'yilgan, rol yo'q) `taken` hisoblanadi.
- Qulf `saveLessonJournal` ichida, shuning uchun veb jurnal ham, Telegram mini-ilova ham bir xil ishlaydi.

## Ko'rinish
- Veb jurnal (`TeacherGroupPage`) va Telegram ilova (`TelegramTeacherApp`): tepada banner ("Davomatni N daqiqa ichida oling (HH:MM gacha)" / "Davomat vaqti o'tdi, menejer oladi" / "Davomatni menejer oldi"). Muddat o'tganda sahifa yangilanmasdan ham yopiladi (har 15 soniyada tekshiriladi).
- Telegram bot xabarlari (`PushService.remindAttendance`): dars boshlanganda "N daqiqa ichida oling", muddat o'tganda "davomatni menejer oladi". Har dars uchun har xabar bir marta (`push_log`).
- Menejer tomoni oldindan bor edi: bildirishnoma va Davomat olish stoli (`AttendanceDeskService`).

## Eslatma
- 7 kundan eski, davomat olinmagan darslarni menejer stolidan ham olib bo'lmaydi (`MAX_BACK_DAYS`); ular yopiq qoladi.
- Dev demo (`teacherDemo.ts`): bugun — ochiq, kecha — yopiq, undan oldingi kun — menejer olgan.

## Keyingi qadam
Foydalanuvchi tasdig'i. Real o'qituvchi hisobi bilan haqiqiy server orqali sinash (hozir server qoidasi servis darajasida va demo ekranlarda tekshirilgan).

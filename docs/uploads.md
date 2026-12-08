# Fayl va rasm yuklash

`POST /api/uploads/image` (JPG/PNG/WEBP, 5 MB) va `POST /api/uploads/document` (PDF, 20 MB) — `multipart/form-data`, maydon nomi `file`.
Javob: `{ url: "/uploads/<nom>" }`. Fayl turi imzo (magic bytes) bo'yicha tekshiriladi, nomi tasodifiy.
Fayllar `UPLOAD_DIR` (standart `server/uploads/`) papkasida saqlanadi va `/api/uploads/<nom>` orqali beriladi.
Production'da papka doimiy diskda bo'lishi kerak (vaqtinchalik diskda qayta ishga tushganda yo'qoladi).

Yo'l (`url`) tegishli yozuvga saqlanadi; almashtirilsa yoki yozuv o'chsa, eski fayl diskdan o'chadi.

| Joy | Maydon | Kim |
|---|---|---|
| Sayt o'qituvchilari | `site_teachers.image_url` | superadmin |
| Sayt logotipi | `settings` `site.logoUrl` | superadmin |
| Sayt galereyasi | `site_gallery.image_url` | superadmin |
| Kitob muqovasi / PDF | `books.cover_image`, `books.file_url` | superadmin |
| Kurs rasmi | `courses.image_url` | superadmin |
| Xodim profil rasmi | `users.avatar_url` | superadmin; o'zi (`PATCH /users/me/avatar`) |
| To'lov / xarajat cheki | `payments.receipt_url`, `expenses.receipt_url` | superadmin, menejer |
| Dars materiali | `lesson_plans.material_url` | o'qituvchi (jurnalda) |
| Uy vazifasi fayli | `homework_submissions.file_url` | o'quvchi |
| Tadbir afishasi | `events.image_url` | superadmin, menejer |
| Yurist ish hujjatlari | `legal_attachments` | yurist, superadmin (menejer qo'sha oladi) |

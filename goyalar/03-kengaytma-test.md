# Kengaytma bilan test
**Holat:** Bajarildi (1-davra) · **Sana:** 2026-12-13

Kitob oqimi [docs/TEST-REJA.md](../docs/TEST-REJA.md) bo'yicha Claude brauzer kengaytmasida sinaldi (filial, ombor, nashriyot; menejer qismi sinalmadi).

## Natija
Asosiy oqim to'g'ri: so'rov, yuborish, tipografiya, qabul, o'quvchiga berish, FIFO to'lov taqsimoti, narx nusxasi, ikki pul oqimining ajratilgani, rol ruxsatlari (B2, E2) va server RBAC (401/403) ishladi.

## Topilgan va tuzatilgan
| Topilma | Og'irlik | Tuzatish |
|---|---|---|
| D6: ombor "Amallar" menyusi ochilmaydi (to'lovni bekor qilib bo'lmaydi) | Jiddiy | Sabab: shishasimon panel (`backdrop-filter`) ichida `position: fixed` menyu ekrandan tashqariga chiqib ketardi. Menyu endi panel tashqarisiga (portal) chiqariladi, o'ng chegara hisobga olinadi |
| Brauzerning ingliz tilidagi tekshiruv xabarlari (A3, C3, C6-C7, D3-D4) | O'rtacha | Hamma panelda o'zbekcha xabarlar (`uzValidation.ts`) |
| A2: bo'sh so'rovda tugma jim bloklanadi | O'rtacha | Tugma yonida "Kamida bitta kitob tanlab, sonini kiriting" |
| A9: yopilgan so'rovda "Bekor qilish" ko'rinadi | Kichik | Faqat yangi so'rovda ko'rinadi |
| C8 va boshqa tasdiqlashlarda brauzerning stilsiz `confirm()` oynasi | Kichik | Panel dizaynidagi tasdiqlash oynasi (`confirmStore.ts`, `confirm.tsx`): berishni bekor qilish, to'lovni bekor qilish/o'chirish, buyurtmani qabul qilish |

## Qolgan
- **Qayta hosil bo'lmadi:** filial panelida sidebar bosilganda sahifaning chapga siljishi. Avtomatik testda uchradi, qo'lda ko'rilmadi. Odam ko'rsa, qaysi sahifada va qanday bosganini yozsin.
- **Konsol "A listener indicated an asynchronous response":** brauzer kengaytmasi chiqaradi, ilova kodidan emas.
- **Sinalmadi:** D7 (muddati o'tgan yuborma ombor panelida; o'tgan sana ataylab bloklanadi), A8 (qo'sh bosish), E4-E8 (menejer), F1-F13 ning ko'pi, 390 px mobil ko'rinish, yuklanish va bo'sh holatlar.
- **Keyingi davra:** shu tuzatishlardan keyin kengaytma D6, A2, A3, A9, C8 ni qayta tekshirsin, shuningdek 390 px ko'rinishni.

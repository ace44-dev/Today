# Kitob oqimi: filial → ombor → tipografiya

Bu hujjat frontend (`client/src/bookflow/`) kutayotgan ma'lumot modeli va qoidalarni tavsiflaydi.
Hozir frontend `localStorage`dagi namuna (mock) ombori bilan ishlaydi: [store.ts](../client/src/bookflow/store.ts).
Backend tayyor bo'lgach faqat `store.ts` va `BookflowProvider.tsx` API chaqiruvlariga almashtiriladi, sahifalar o'zgarmaydi.

## Oqim

1. **Filial** ombor mudiridan kitob so'raydi (`BookRequest`).
2. **Ombor mudiri** so'rovni ko'radi:
   - omborda bor kitobni buyurtmasiz **yuboradi** (`Shipment`). Qisman yuborish mumkin;
   - yetmaganini **tipografiyaga buyurtma** qiladi (`PrintOrder`, so'rovga bog'lanadi). Bir nechta filial so'rovini birlashtirish shart emas: har so'rov alohida.
3. **Tipografiya** buyurtmani bajaradi (mavjud nashriyot portali: `new → preparing → ready → delivering → delivered`).
4. **Ombor mudiri** yetkazilgan kitoblarni omborga **qabul qiladi** (qoldiq oshadi), keyin qolganini filialga yuboradi.
5. **Filial** yuborilgan kitobni sanab **qabul qiladi** (filial qoldig'i oshadi). Qabul qilinmaguncha yuborma "yo'lda".
6. **Pul:** filial kitob pulini o'quvchilardan yig'ib, muddatigacha moliyachiga topshiradi. Ombor mudiri tasdiqlab **"to'landi"** belgilaydi. Muddat o'tsa filial va ombor panelida qizil bo'lib ko'rinadi.

## Rollar

| Rol | Izoh |
|---|---|
| `warehouse` | Ombor mudiri. Barcha filiallar qoldig'ini va to'lovlarini ko'radi. |
| `branch` | Filial xodimi. **Faqat o'z filiali** ma'lumotini ko'radi. Foydalanuvchi jadvaliga `branch_id` kerak (frontend `user.branchName` ni kutadi, login javobida qaytaring). |

`users.role` CHECK cheklovi yangilangan: `1797900000000-AddWarehouseBranchRoles`.
`ROLE_TARGETS` (`books.service.ts`) da `warehouse`/`branch` hozircha bo'sh: ombor mudiri tipografiya buyurtmasini yaratadigan bo'lgach ruxsatlarni shu yerda bering.

## Ma'lumot modeli

Tiplar: [types.ts](../client/src/bookflow/types.ts).

- **Branch** `{ id, name }`
- **BookRequest** `{ id, number (SO-YYYY-NNNN), branchId, createdAt, lines[{bookId, quantity}], note, cancelled, printOrderIds[] }`
- **Shipment (yuborma)** `{ id, number (YU-…), requestId, branchId, shippedAt, dueDate, lines[{bookId, quantity, unitPrice}], receivedAt|null, paidAt|null }`
  - `unitPrice` yuborilgan paytdagi katalog narxidan **nusxalanadi** (keyin narx o'zgarsa qarz o'zgarmaydi).
  - Qarz = `Σ quantity × unitPrice`, `paidAt = null` bo'lsa to'lanmagan.
- **PrintOrder** `{ id, number (TP-…), createdAt, status, lines, requestIds[], note, receivedAt|null }`
- **Stock** — joy bo'yicha qoldiq: `warehouse` yoki `branchId` × `bookId` → son.
- **Movement** — har bir o'zgarish yoziladi: `{ at, locationId, bookId, delta, kind, note }`,
  `kind`: `shipment_out | shipment_in | print_in | handed_out | adjust`.
  **Qoldiq har doim harakatlar yig'indisiga teng bo'lishi shart** (kitob izsiz yo'qolmasligi shu bilan ta'minlanadi). Qoldiqni to'g'ridan-to'g'ri o'zgartirmang, faqat harakat yozing (bitta tranzaksiyada).

### So'rov holati (saqlanmaydi, hisoblanadi)

| Holat | Qachon |
|---|---|
| `new` | Hech narsa yuborilmagan, tipografiyaga buyurtma yo'q |
| `ordered` | Yuborilmagan qism bor va unga tipografiyadan hali kelmagan buyurtma bor |
| `partial` | Qisman yuborilgan, kutilayotgan tipografiya buyurtmasi yo'q |
| `shipped` | Hammasi yuborilgan, lekin kamida bitta yuborma filial tomonidan qabul qilinmagan |
| `closed` | Hammasi yuborilgan va qabul qilingan |
| `cancelled` | Bekor qilingan (faqat hech narsa yuborilmagan bo'lsa mumkin) |

### To'lov holati (hisoblanadi)

`paid` (paidAt bor) · `overdue` (muddat o'tgan) · `due_soon` (3 kun ichida) · `open`.

## Taklif etilayotgan API

Hammasi JWT bilan; `branch` roli faqat o'z `branchId` si bo'yicha ishlaydi.

| Metod | Yo'l | Kim | Vazifa |
|---|---|---|---|
| GET | `/bookflow/state` | warehouse, branch | Katalog, qoldiqlar, so'rovlar, yuborma, tipografiya buyurtmalari, harakatlar (branch uchun o'z filialiga filtrlangan) |
| POST | `/bookflow/requests` | branch | `{ lines, note }` — yangi so'rov |
| POST | `/bookflow/requests/:id/cancel` | branch | Faqat yuborilmagan bo'lsa |
| POST | `/bookflow/requests/:id/ship` | warehouse | `{ lines, dueDate }` — omborda borini yuborish |
| POST | `/bookflow/print-orders` | warehouse | `{ lines, requestIds?, note }` |
| POST | `/bookflow/print-orders/:id/receive` | warehouse | Faqat `delivered` bo'lsa, bir marta |
| POST | `/bookflow/shipments/:id/receive` | branch | Filial qabul qiladi, bir marta |
| POST | `/bookflow/shipments/:id/paid` | warehouse | `{ paid: boolean }` |
| POST | `/bookflow/hand-out` | branch | `{ bookId, quantity, note }` — o'quvchiga berildi (filial qoldig'i kamayadi) |
| POST | `/bookflow/stock/adjust` | warehouse | `{ bookId, quantity, note }` — inventarizatsiya |
| PATCH | `/bookflow/settings` | warehouse | `{ paymentTermDays }` (1–120, yuborishdagi standart muddat) |

Tipografiya buyurtmasi bosqichlarini nashriyot portali o'zgartiradi (mavjud `/publisher/*`). `PrintOrder` shu buyurtma bilan **bitta** yozuv bo'lishi kerak (yoki bog'langan), shunda nashriyot `delivered` qilishi bilan ombor "qabul qilish"ni ko'radi.

## Tekshiriladigan qoidalar (frontendda mock bilan sinalgan)

- Yuborilayotgan son: so'ralgan qoldiqdan ko'p emas **va** ombor qoldig'idan ko'p emas.
- Bo'sh yoki noma'lum kitobli so'rov rad etiladi.
- `receive` (yuborma / tipografiya) ikki marta bajarilmaydi.
- Yuborilgan so'rovni bekor qilib bo'lmaydi.
- Filial o'z qoldig'idan ortiq "o'quvchiga berish" qila olmaydi.
- Qoldiq manfiy bo'lmaydi.

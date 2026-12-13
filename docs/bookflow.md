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
6. **O'quvchiga berish:** filial kitobni o'quvchiga beradi (`Sale`): o'quvchi (ro'yxatdan yoki erkin ism), narx katalogdan nusxalanadi, olingan pul yoziladi. Pul qisman bo'lishi mumkin; keyin "Pul olish" bilan to'ldiriladi.
7. **Pul topshirish:** filial qarzi = yuborilgan kitoblar narxi − topshirilgan pul. Pulni **faqat ombor mudiri** yozadi (`Payment`: summa, sana, izoh): filial shuncha pul topshirdi. Summa qarzdan oshmaydi. Pul **eng eski yubormadan boshlab** yopadi (FIFO); yuborma to'liq yopilganda `paidAt` — uni yopgan to'lov sanasi. Noto'g'ri to'lov bekor qilinadi (`voided_at`, `voided_by`; yozuv bazada qoladi). Muddat o'tib yopilmagan yuborma filial va ombor panelida qizil bo'ladi.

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
- **Shipment (yuborma)** `{ id, number (YU-…), requestId, branchId, shippedAt, dueDate, lines[{bookId, quantity, unitPrice}], receivedAt|null, paidAt|null, paidAmount }` (`paidAt`/`paidAmount` serverda to'lovlardan hisoblanadi)
  - `unitPrice` yuborilgan paytdagi katalog narxidan **nusxalanadi** (keyin narx o'zgarsa qarz o'zgarmaydi).
  - Yuborma narxi = `Σ quantity × unitPrice`; qolgan qarz = narx − `paidAmount`.
- **Sale** `{ …, paid, payments: [{ id, amount, at }] }` — bekor qilinganlari chiqmaydi, ro'yxat cheklanmagan.
- **Payment** `{ id, branchId, amount, paidOn (YYYY-MM-DD), note, createdAt, by }` — bekor qilinganlari (`voided_at`) chiqmaydi.
- **Sale** `{ id, branchId, studentId|null, studentName, bookId, quantity, unitPrice, paid, note, createdAt }` — `paid ≤ unitPrice × quantity`.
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
| POST | `/bookflow/print-orders/:id/receive` | warehouse | Faqat `delivered` bo'lsa, bir marta. Tana yuqoridagidek (`lines`, `note`): ombor sanab, kam kelsa sabab yozadi |
| POST | `/bookflow/shipments/:id/receive` | branch | Filial sanab qabul qiladi, bir marta. Tana ixtiyoriy: `{ lines?: [{ bookId, quantity }], note? }` — `lines` berilmasa hammasi to'liq keldi. Kam kelsa (kamomad) `note` (sabab) shart; yuborilgandan ko'p yozib bo'lmaydi |
| POST | `/bookflow/payments` | warehouse | `{ branchId, amount, paidOn?, note? }` — filial pul topshirdi (qarzdan oshmasin, kelajak sana yo'q) |
| POST | `/bookflow/payments/:id/void` | warehouse | To'lovni bekor qilish |
| GET | `/bookflow/students?q=` | warehouse, branch | O'quvchi qidirish (kamida 2 belgi; faqat ism va guruh) |
| POST | `/bookflow/sales/:id/collect` | branch | `{ amount }` — qisman to'lagan o'quvchidan yana pul (har safar `bf_sale_payments` ga alohida yoziladi) |
| POST | `/bookflow/sales/:id/void` | branch | Xato yozilgan berishni bekor qilish: kitob filial qoldig'iga qaytadi (`adjust` harakati), yozuv `voided_at/voided_by` bilan qoladi |
| POST | `/bookflow/hand-out` | branch | `{ branchId, bookId, quantity, studentName, studentId?, paid?, note? }` — o'quvchiga berildi (qoldiq kamayadi, sotuv yoziladi; `paid` berilmasa to'liq narx) |
| POST | `/bookflow/stock/adjust` | warehouse | `{ bookId, quantity, note }` — inventarizatsiya |
| PUT | `/bookflow/payment-term` | warehouse | `{ days }` (1–120, yuborishdagi standart muddat) |

Tipografiya buyurtmasi bosqichlarini (`POST /bookflow/print-orders/:id/advance`) **faqat nashriyot** (va superadmin) siljitadi; ombor mudiri bosqichni siljita olmaydi, u faqat qabul qiladi. `PrintOrder` shu buyurtma bilan **bitta** yozuv bo'lishi kerak (yoki bog'langan), shunda nashriyot `delivered` qilishi bilan ombor "qabul qilish"ni ko'radi.

## Tekshiriladigan qoidalar (frontendda mock bilan sinalgan)

- Yuborilayotgan son: so'ralgan qoldiqdan ko'p emas **va** ombor qoldig'idan ko'p emas.
- Bo'sh yoki noma'lum kitobli so'rov rad etiladi.
- `receive` (yuborma / tipografiya) ikki marta bajarilmaydi.
- Yuborilgan so'rovni bekor qilib bo'lmaydi.
- Filial o'z qoldig'idan ortiq "o'quvchiga berish" qila olmaydi.
- Qoldiq manfiy bo'lmaydi.
- Olingan pul kitob narxidan ko'p emas; topshirilgan pul qarzdan ko'p emas.

## Markaz ↔ nashriyot hisobi (kim nimani bosadi)

Prinsip: har bir fakt (kitob keldi, pul berildi) uni **qabul qilgan/to'lagan tomon** tomonidan yoziladi. Nashriyot "yetkazildi" yoki "pul oldim" deb o'zi o'zgartira olmaydi, chunki bu markaz foydasiga/zarariga dalil bo'ladi.

| Amal | Kim | Izoh |
|---|---|---|
| Tipografiya buyurtmasi: `new → preparing → ready → delivering → delivered` | nashriyot | `delivered` = "yetkazib berdim"; ombor bosqichni siljita olmaydi |
| Tipografiya buyurtmasini omborga qabul qilish (qoldiq oshadi) | ombor mudiri | Faqat `delivered` bo'lsa, bir marta |
| Nashriyotga to'lov yozish (`POST /bookflow/supplier/payments`) va bekor qilish (`/payments/:id/void`) | ombor mudiri, superadmin | **Nashriyot yoza olmaydi**, faqat ko'radi (nashriyot portali → Hisob-kitob). Bekor qilingan yozuv bazada qoladi, kim bekor qilgani yoziladi |
| Hisobni ko'rish (`GET /bookflow/supplier`) | ombor mudiri, nashriyot, superadmin | Bir xil ma'lumot ikkala tomonga ko'rinadi |

**Menejer kitob ishiga aralashmaydi.** Eski kitob buyurtmalari (`book_orders`, `/publisher/orders`, `/publisher/payments`) endi hisobda ishlatilmaydi.

### Nashriyot oldidagi qarz
- Narx: tipografiya buyurtmasi berilgan paytdagi katalog narxi (`bf_print_order_lines.unit_price`), keyin katalog narxi o'zgarsa ham saqlanadi.
- Buyurtma summasi: **ombor qabul qilgach** (`received_at`) kelgan son (`received_quantity`) × narx. Kamomad bo'lsa kelmagan kitob uchun qarz yo'q. Qabul qilinmagan buyurtma "Yo'lda" qiymati sifatida alohida ko'rinadi.
- To'lovlar eng eski buyurtmadan boshlab yopadi (FIFO, `allocation.ts`). Qarzdan ko'p to'lov, kelajak sanasi va bekor sanalar rad etiladi.
- Jadval: `bf_supplier_payments (amount, paid_on, note, created_by, voided_at, voided_by)`.

Ombor panelida: **Nashriyot hisobi** (`/supplier`): nashriyotga qarz, to'langan, yo'ldagi buyurtmalar, to'lovlar ro'yxati va to'lov yozish.

## Qabulda kamomad

Filial yuborilgan kitobni, ombor esa tipografiya yetkazganini **sanab** qabul qiladi (`ReceiveModal`). Hammasi kelsa bitta bosish; kam kelsa kamomad ko'rinadi va sabab yozilishi shart.

- `bf_shipment_lines.received_quantity`, `bf_print_order_lines.received_quantity` (NULL = hali qabul qilinmagan yoki to'liq), `receive_note` (sabab).
- Filial qoldig'i faqat **kelgan** songa oshadi (harakat izohida "kamomad N").
- **Qarz kelgan son bo'yicha hisoblanadi**: filial kelmagan kitob uchun qarz bo'lmaydi.
- `state` da yuborma qatorining `quantity` — haqiqatda kelgan son, `sentQuantity` — ombor yuborgan son; tipografiya qatorida `quantity` buyurtma, `receivedQuantity` kelgan son.
- Kam kelgan qism so'rovning "yuborilmagan qismi"ga qaytadi: ombor uni qayta yubora oladi. Ombor panelida "Diqqat talab qiladi"da kamomad ko'rinadi, so'rov to'liq yetkazilguncha turadi.
- Migratsiya: `1800600000000-BookflowShortage`.

# Ombor ↔ nashriyot hisobi tipografiya buyurtmasiga ko'chdi
**Holat:** Bajarildi (kengaytma qayta tekshirishi kutilmoqda) · **Sana:** 2026-12-13

**Foydalanuvchi:** menejer kitob ishiga umuman aralashmaydi. Ombor nashriyotga pul to'laydi, maqsad faqat raqamli kuzatuv (qayerda qancha to'lash kerak, kim qarz). To'lov tizimi ulanmaydi, tugmalar orqali "to'ladim" yoziladi.

## Nima qilindi
- Tipografiya buyurtma qatoriga narx nusxalanadi (`unit_price`), qarz = kelgan son × narx (kamomad qarzga kirmaydi).
- Yangi jadval `bf_supplier_payments`; `GET /bookflow/supplier`, `POST /supplier/payments`, `POST /supplier/payments/:id/void` (FIFO bilan yopish).
- Ombor: "Nashriyot hisobi" (to'lov yozish va bekor qilish); nashriyot: "Hisob-kitob" faqat ko'rish.
- Nashriyot menyusida eski "Buyurtmalar" (menejer) va "Hisobotlar" olib tashlandi, "Buyurtmalar" = tipografiya buyurtmalari, bosh sahifa shu ma'lumotdan.

## Eslatma
- Eski `OrdersPage`, `ReportsPage`, `OrderDetail`, `PaymentModal` fayllari ishlatilmaydi (keyin o'chirish mumkin).
- Productionda `npm run migration:run:prod` kerak.

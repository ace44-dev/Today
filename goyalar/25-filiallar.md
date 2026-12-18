# Ko'p filialli tizim (Urganch, Shovot)

**Holat:** Qurildi (0–6-bosqich), brauzerda sinash va 7-bosqich qoldi. **Sana:** 2026-12-17
**To'liq reja:** `docs/superpowers/plans/2026-12-17-filiallar.md`

## Qarorlar
- Chap chetda filial ustuni (`FilialRail`): superadmin va ko'p filialli yurist uchun; Hammasi, har filial belgisi (bosh harf va barqaror rang, ustida kutilayotgan ko'chirish soni), pastda "+" yangi filial uchun. Bitta filialdagi xodimga ustun chiqmaydi.
- Filiallar: **Urganch** (eski "Asosiy filial") va **Shovot**. Yangi filialni superadmin "Ro'yxatlar"da qo'shadi.
- Har xodim bitta filialda; faqat `yurist` bir nechtasiga biriktiriladi. Markaziy rollar (superadmin, ombor, nashriyot, muallif) filialga bog'lanmagan.
- Hamma o'z filialini ko'radi; superadmin "Barcha filiallar" yoki bittasini tanlaydi (`X-Filial` sarlavhasi). Analitikada filiallar solishtiruvi bor.
- O'quvchi boshqa filialga **so'rov bilan** ko'chadi: yuboruvchi menejer so'raydi, qabul qiluvchi tasdiqlaydi. Anketa, natija, jurnal va xaridlar o'tadi, guruhlardan chiqariladi; to'lov va tushum eski filialda qoladi.
- Kurslar katalogi umumiy (bazada): superadmin qo'shadi, o'chiradi, narx qo'yadi. Anketa shundan o'qiydi.
- Tadbirlar bitta filial yoki umumiy; sayt arizalari umumiy kelib, keyin filialga biriktiriladi.
- Kitob bo'limi filial kaliti (`filials.book_key`) bilan; ombor va nashriyot umumiy.
- Planshetlar: qabul planshetlari har filialda (5 tadan), imtihon planshetlari faqat imtihon o'tkazadigan filialda (Urganch). Imtihon uchun alohida login-parol.

- Superadmin bitta filialni tanlasa, xabarlar va kitob bo'limi ham faqat shu filial bo'yicha (Shovot'da hammasi 0). "Barcha filiallar" rejimida o'quvchilar, guruhlar, to'lovlar va xarajatlar qatorida kichik filial belgisi (U, Sh) chiqadi (`FilialTag`).

## Qilinmagan / ochiq
- Hisobotdagi "kitob tushumi" eski `book_payments`/`book_orders` jadvallarini o'qiydi (ular bo'sh, haqiqiy oqim `bf_*`da), shuning uchun u har doim 0 ko'rsatadi.
- **Standart qiymat:** majburiy `filial_id` ustunlaridagi vaqtinchalik `DEFAULT <Urganch>` olib tashlanmagan: seed skriptlari (`server/scripts/seed-demo.mjs`, `test-scenarios.sql`) va e2e testlar (`server/test/api.e2e-spec.ts`) shunga tayanadi. Himoya: `server/src/filials/filial-insert-guard.spec.ts` server kodidagi har INSERT filialni aniq berishini tekshiradi.
- Planshetga bir martalik ulash kodi va uzoq muddatli o'chiriladigan kalit qilinmagan.
- Telegram bo'limi filial bo'yicha cheklanmagan.
- Kitob tushumi hisobotlarda filial kesimida alohida chiqmaydi.
- Ko'chirilgan o'quvchining eski to'lovlari yangi filial menejeriga kartada ko'rinishi tekshirilmagan.
- Brauzerda superadmin va Shovot menejeri hisobi bilan izolyatsiya tekshirilmagan.

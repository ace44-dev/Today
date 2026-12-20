# Ko'p filialli tizim: bosh reja

**Sana:** 2026-12-17. **Holat:** 0–6-bosqichlar qurildi (2026-12-17); 7-bosqichdan `DEFAULT <Urganch>` ni olib tashlash seed skriptlari va e2e testlarga `filial_id` qo'shilgach qoladi. Ayrim qoldiqlar: `goyalar/25-filiallar.md`.

> Bu bosh reja. Har bosqich boshlanishidan oldin uning o'z batafsil vazifalar rejasi (fayllar, testlar, qadamlar) yoziladi.

## 1. Maqsad
1. Har xodim **faqat o'z filialining** ma'lumotini ko'radi va o'zgartiradi.
2. Superadmin (direktor) **hamma filialni birgalikda** ham, **har birini alohida** ham ko'radi.
3. Xodimga rol berilganda **qaysi filialda ishlashi** ko'rinadi va tanlanadi. Hamma joyda (ro'yxat, profil, sarlavha) xodim filiali chiqib turadi.
4. Yangi filial ochish: superadmin nom kiritadi, xodim biriktiradi, tayyor. Kod o'zgartirish kerak emas.
5. Imtihon planshetlari (20–30 dona, ikki filial) va qabul navbati filial bo'yicha ishlaydi.

**Maqsad emas:** filiallar orasida alohida narx, alohida kurs katalogi, alohida sayt. Kerak bo'lsa keyin.

## 2. Hozirgi holat (tekshirilgan)
- `filials` jadvali bor, lekin 1 qator ("Asosiy filial"). Haqiqatda ikki filial bor: **Urganch** va **Shovot**. "Asosiy filial" nomi Urganchga o'zgartiriladi (qayta nomlanadi, yangi qator ochilmaydi), Shovot yangi qo'shiladi. Guruh yaratilganda kod doim birinchi filialni oladi.
- `school_groups.filial_id` bor, boshqa asosiy jadvallarda yo'q: `student_intakes`, `school_students`, `groups`, `rooms`, `payments`, `expenses`, `exam_events`, `exam_tablets`, `kpi_entries`, `events`, `applications`, `legal_cases`.
- Kitob bo'limida filial **matn nomi** bilan ishlaydi: `users.branch_name = "Urganch filiali"`, `bf_*.branch_id` esa bog'lanmagan son.
- Token (JWT) faqat `sub`, `email`, `role` olib yuradi. Filial haqida hech narsa yo'q.
- Taxminan 25 ta servis fayli shu jadvallarga to'g'ridan-to'g'ri SQL yozadi (`attendance`, `groups`, `school`, `student`, `students`, `finance`, `reports`, `exam-events`, `exam-tablets`, `kpi`, `tasks`, `makeups`, `bookflow`, `books`, `legal`, `applications` va boshqalar).

## 3. Asosiy qarorlar

### 3.1 Rollar va filial
| Rol | Filialga bog'liqmi | Nimani ko'radi |
|---|---|---|
| `superadmin` | Markaziy | "Barcha filiallar" yoki bitta tanlangan filial |
| `manager`, `examiner`, `accountant`, `teacher`, `support_teacher`, `tablet` | Aynan 1 filial | Faqat o'z filiali |
| `branch` (kitob buyurtmachisi) | Aynan 1 filial | O'z filialining kitob buyurtmalari |
| `yurist` | 1 yoki bir nechta filial | Biriktirilgan filiallarning shikoyatlari |
| `warehouse`, `publisher`, `author` | Markaziy (filial yo'q) | Hamma filialning kitob so'rovlari / umumiy savollar bazasi |

**Xodim faqat bitta filialga bog'lanadi** (`users.filial_id`). Yagona istisno: **yurist**, uni bir nechta filialga biriktirish mumkin (jadval `user_filials`, faqat yurist uchun).

### 3.2 Filialni tanlash (sarlavhadagi tanlagich)
- Server **har so'rovda** foydalanuvchining ruxsat etilgan filiallarini bazadan oladi (qisqa kesh, taxminan 30 soniya). Token filialni saqlamaydi, shuning uchun xodimning filiali o'zgarsa yoki o'chirilsa, darrov kuchga kiradi.
- Brauzer har so'rovga `X-Filial: <id | all>` sarlavhasini qo'shadi. Server uni ruxsat etilgan ro'yxat bilan solishtiradi; ruxsat bo'lmasa 403.
- Bitta filialdagi xodim: tanlagich yo'q, sarlavhada filial nomi chip bo'lib turadi.
- Superadmin va bir nechta filialga biriktirilgan yurist: sarlavhada tanlagich (superadminda "Barcha filiallar" ham bor). Tanlov eslab qolinadi.

### 3.3 Ma'lumot kimniki
| Ma'lumot | Filial ustuni | Qanday aniqlanadi |
|---|---|---|
| O'quvchi (anketa) `student_intakes` | `filial_id` | Qabul qilgan menejerning filiali |
| Jurnal o'quvchisi `school_students` | `filial_id` | Anketadan |
| Guruh `groups`, `school_groups` | `filial_id` | Yaratgan xodimning filiali, ikkala jadval doim bir xil |
| Xona `rooms` | `filial_id` | Yaratgan filial |
| To'lov `payments`, do'kon `purchases` | `filial_id` | O'quvchining filiali |
| Xarajat `expenses` | `filial_id` | Kiritgan buxgalterning filiali |
| Imtihon yozuvi `exam_events`, planshet `exam_tablets` | `filial_id` | Imtihon yozuvi o'tkaziladigan filial; planshet o'z filialiga tegishli |
| Tadbir `events` | `filial_id` bo'sh bo'lishi mumkin | Bitta filial uchun yoki ikkala filial uchun umumiy (bir kunda yoki faqat bittasida) |
| Ariza (sayt) `applications` | `filial_id`, bo'sh bo'lishi mumkin | Bo'sh arizani superadmin filialga biriktiradi |
| Yuridik ish `legal_cases` | `filial_id` | Shikoyat tushgan filial |
| KPI yozuvi `kpi_entries` | `filial_id` | Xodimning o'sha paytdagi filiali |
| Kitob: so'rov, sotuv, yuborma, to'lov (`bf_*`) | `branch_id` -> `filials.id` | Haqiqiy bog'lanish, matn nomi o'rniga |
| Davomat, jurnal, qoldirilgan darslar | Alohida ustun yo'q | Guruh orqali |

**Markaziy (filialga bog'lanmaydi):** imtihon varaqlari va savol banki (`exam_papers`, `exam_questions`, `psych_questions`), kurslar katalogi va narxlari (hamma filialda bir xil, faqat superadmin belgilaydi), KPI qoidalari, to'lov usullari, sozlamalar, sayt ma'lumotlari, kitoblar katalogi, do'kon mahsulotlari, kurs rejalari.

### 3.4 Qoidalar
- Guruh a'zosi o'quvchi guruh bilan **bir filialda** bo'lishi shart (servis rad etadi).
- **O'quvchini filiallar orasida ko'chirish:** boshqa filial menejeri "Ko'chirish so'rovi" yuboradi; qabul qiluvchi filial menejeri tasdiqlasa, o'quvchi **hamma ma'lumoti bilan** (anketa, to'lovlar, davomat, natijalar, KPI izi) yangi filialga o'tadi. Rad etilsa hech narsa o'zgarmaydi. Eski guruhdan chiqariladi, yangi filialda guruhga qo'yilmagan holatda turadi. Jadval `student_transfers` (kim, qaysi filialdan/qaysi filialga, holat, sana).
- Yangi yozuv har doim faol filial bilan yaratiladi. "Barcha filiallar" tanlangan bo'lsa, yaratish oldidan filial so'raladi.
- Mavjud ma'lumotning hammasi **Urganch filialiga** o'tadi, hech narsa yo'qolmaydi.

### 3.5 Filial bo'yicha cheklash qanday amalga oshadi
Birinchi yo'l: **bitta umumiy yordamchi** (`FilialScope`). U so'rovdan ruxsat etilgan filial ro'yxatini oladi va SQL qismini tayyorlaydi (`AND x.filial_id = ANY($n)`). Har servis uni chaqiradi.
- Plus: har modul uchun "boshqa filial ma'lumotini ko'rmaydi" **sinovi** majburiy (3.6 ga qarang).
- Alternativa (keyingi bosqich, 6-bosqich): bazaning qator darajasidagi himoyasi (RLS). U eng ishonchli, lekin hamma so'rov tranzaksiyada ishlashini talab qiladi, shuning uchun hozir emas.
- Xavf: 25 ta servisdan birini o'tkazib yuborsak, ma'lumot sizib chiqadi. Shuning uchun sinovlar va modul-modul o'tkazish shart.

### 3.6 Sinov qoidasi (har modul uchun)
Ikki filial va ikkita xodim bilan:
1. A filial xodimi ro'yxatda B filial yozuvini **ko'rmaydi**.
2. B filial yozuvini id bo'yicha so'rasa, `404`.
3. Yangi yozuv o'z filialida yaratiladi, boshqa filial id yuborsa ham.
4. B yozuvini o'zgartirish/o'chirish `404`.
5. Superadmin "Barcha" da hammasini, bitta filialda faqat o'sha filialni ko'radi.

## 4. Bosqichlar

| # | Bosqich | Natija (tugadi deyiladi) | Hajm |
|---|---|---|---|
| 0 | **Asos** | "Asosiy filial" Urganchga qayta nomlanadi, Shovot qo'shiladi. Superadmin filial qo'shadi/tahrirlaydi. Xodimga rol bilan birga filial beriladi (sarlavha, ro'yxat, filtr), yuristga bir nechta. Sarlavhada filial tanlagichi. `FilialScope` va `X-Filial` ishlaydi, lekin hali hech narsani cheklamaydi. | O'rta |
| 1 | **Ustunlar va ko'chirish** | 3.3 dagi jadvallarga `filial_id` qo'shiladi, mavjud ma'lumot Urganchga o'tadi, yangi yozuvlar filialni oladi. Qatorlar soni oldin va keyin tengligi tekshiriladi. | O'rta |
| 2 | **Cheklashni yoqish** (modul-modul) | Tartib: o'quvchilar va qabul, guruhlar va xonalar, davomat va jurnal, moliya (to'lov, xarajat, qarz), imtihon va planshet, KPI va vazifalar, tadbirlar, arizalar, yuridik. Har modul 3.6 sinovidan o'tadi. | Katta |
| 3 | **Hisobotlar** | Boshqaruv paneli va analitika tanlangan filial bo'yicha. Superadminda "Filiallar bo'yicha" solishtirish (tushum, qarz, o'quvchilar soni, xarajat, sof natija). | O'rta |
| 4 | **Kitob bo'limi** | Matn nomi (`users.branch_name`) va erkin `branch_id` haqiqiy filialga bog'lanadi, eski nom ustuni olib tashlanadi. Ombor va nashriyot markaziy qoladi, har filialning so'rovi ajratilgan ko'rinadi. | Kichik |
| 5 | **Planshetlar** | Qabul planshetlari: har filialda 5 tadan, faqat o'sha filial uchun. Imtihon planshetlari (20–30 ta): faqat Urganchda, chunki imtihonlar Urganchda o'tadi va o'quvchilar o'sha yerga boradi. Planshetlar ro'yxati (istalgan son, nom, filial, tur: qabul yoki imtihon). Bir martalik ulash va uzoq muddatli, qo'lda o'chiriladigan kalit. Imtihonchi panelida "Planshetlar". Qabul navbati va planshetlari filial bo'yicha. 5 ta planshetga bog'lanish olib tashlanadi. | Katta |
| 6 | **O'quvchi ko'chirish va kurslar katalogi** | (a) Menejerlar orasida ko'chirish so'rovi va tasdiq (3.4). (b) **Kurslar katalogi bazaga ko'chadi:** superadminning umumiy "Ro'yxatlar" bo'limida qabul anketasida tanlanadigan kurslarni qo'shish, o'chirish va narxini belgilash (hozir ro'yxat kodda yozilgan, yangi kurs qo'shib bo'lmaydi). Anketa va guruh yaratish shu bazadan oladi. | O'rta |
| 7 | **Mustahkamlash** | Qator darajasidagi himoyani (RLS) ko'rib chiqish, ishlatilmagan ustunlarni tozalash, hujjatlar. | Kichik |

**Ketma-ketlik sababi:** 0 va 1 xavfsiz (hech narsani buzmaydi, faqat ustun va ro'yxat qo'shadi). Xavf 2-bosqichda, shuning uchun u modul-modul va sinov bilan boradi. 5-bosqich filial asosisiz qurilsa, qayta qurish kerak bo'ladi.

## 5. Ekranlar (nima o'zgaradi)
- **Sarlavha:** filial tanlagichi yoki filial chipi.
- **Xodimlar sahifasi (superadmin):** har qatorda rol yonida **filial** ustuni, filial bo'yicha filtr. Rol berish oynasida filial tanlash majburiy (markaziy rollardan tashqari: bu rollarda "Markaziy" yozuvi chiqadi).
- **Ro'yxatlar** (o'quvchilar, guruhlar, to'lovlar, xarajatlar): "Barcha filiallar" tanlanganda **Filial** ustuni qo'shiladi.
- **Yaratish oynalari:** filial faol filialdan avtomatik oladi, "Barcha"da tanlash so'raladi.
- **Superadmin:** "Filiallar" sahifasi (nom, manzil, faol, xodimlar soni, o'quvchilar soni).
- **Boshqaruv paneli va analitika:** filial bo'yicha, superadminda solishtirish.

## 6. Xavflar va ularni kamaytirish
| Xavf | Chora |
|---|---|
| Biror servis cheklashdan o'tmay qoladi va ma'lumot sizadi | Modul-modul yoqish, 3.6 sinovi, "filialsiz so'rov" ni qidiruvchi tekshiruv, 6-bosqichda RLS |
| Ko'chirish ma'lumotni buzadi | Har bosqichdan oldin zaxira nusxa, nusxa bazada sinab ko'rish, qatorlar soni tekshiruvi, hamma eski yozuv "Asosiy filial"ga |
| Tezlik tushadi | Har `filial_id` ustuniga indeks, ro'yxatlarda mavjud sahifalash saqlanadi |
| Xodim ikki filialda ishlasa chalkashlik | Tanlagich, har yozuvda filial ko'rinadi, hisobotlar tanlangan filial bo'yicha |
| Boshqa dasturchi (Azizbek) bilan ziddiyat | Har bosqich alohida commit, push oldidan `origin/main` ni tekshirish, migratsiya raqamlarini kelishish |
| Ishlayotgan imtihon/planshet ishlari buziladi | 5-bosqichdan oldin planshetlarga tegilmaydi, 2-bosqichda imtihon moduli oxirida o'tkaziladi |

## 7. Tasdiqlangan qarorlar (2026-12-17, foydalanuvchi javobi)
1. **Filiallar:** Urganch va Shovot. "Asosiy filial" yo'q: mavjud hamma ma'lumot va xodimlar Urganchga o'tadi. Kitob bo'limidagi "Urganch filiali" xodimi ham shu Urganch.
2. **Xodim faqat bitta filialda** ishlaydi. Istisno: yurist.
3. **O'quvchi ko'chirish:** menejer boshqa filial menejeriga so'rov yuboradi, qabul qiluvchi tasdiqlasa o'quvchi hamma ma'lumoti bilan o'tadi (3.4).
4. **Kurslar va narxlar** hamma filialda bir xil, narxni superadmin belgilaydi. **Yangi:** qabulda tanlanadigan kurslarni qo'shish/o'chirish superadminning umumiy bo'limida bo'ladi (6-bosqich).
5. **Tadbirlar** ikkala filial uchun umumiy yoki bitta filial uchun, bir kunda yoki faqat bittasida.
6. **Sayt arizalari** avval umumiy tushadi, keyin filialga biriktiriladi.
7. **Yurist** filialga bog'langan, bitta yuristga ikki filialni biriktirish mumkin.
8. **Planshetlar:** qabul uchun har filialda 5 tadan (faqat o'sha filial uchun); imtihon planshetlari faqat Urganchda, chunki imtihonlar o'sha yerda o'tadi.

**Saqlanib qolgan qarorlar:** o'quvchi ko'chirilganda eski to'lovlar ham u bilan ketadi (bitta o'quvchi yozuvi bitta filialda turadi), hisobotlarda o'tish sanasigacha bo'lgan tushum eski filialga yoziladi.

## 8. Keyingi qadam
Savollarga javob olindi. Foydalanuvchi rejani ko'rib tasdiqlagach, **0-bosqich** uchun batafsil vazifalar rejasi yoziladi va qurish boshlanadi. 1-bosqichdan oldin bazaning zaxira nusxasi olinadi.

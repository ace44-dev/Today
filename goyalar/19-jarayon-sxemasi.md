# Jarayon sxemasi (Mermaid)

Sana: 2026-12-14. Qayerda ko'rish: GitHub (push qilingach `.md` ichida o'zi chiziladi), brauzerda [19-jarayon-sxemasi.html](19-jarayon-sxemasi.html) (ikki marta bosib oching, internet kerak), yoki kodni https://mermaid.live ga qo'ying.

Rang: **yashil** tayyor, **sariq** qisman (kodda bor, lekin to'liq emas yoki real sinalmagan), **kulrang uzuq chiziq** rejalashtirilgan, **och** keyinroq.

## 1. O'quvchi: anketadan birinchi oygacha

```mermaid
flowchart TB
  subgraph M1["Menejer"]
    A1["Anketa to'ldiradi<br/>chala saqlash, rangli belgi"]
  end
  subgraph E["Imtihonchi va planshet"]
    E1["Imtihonga qo'yadi"] --> E2["O'quvchi testni topshiradi"] --> E3["Daraja natijasi"]
  end
  subgraph F["Moliyachi"]
    F1{"Suhbat: narx haqida kelishdimi?"}
    F2["Rad etildi<br/>sabab yoziladi"]
    F3["Birinchi oy summasini kiritadi<br/>kunlar bo'yicha taklif"]
  end
  subgraph T["O'qituvchi"]
    T0["Kurs rejasini yuklaydi<br/>butun reja, har fanga bitta"]
    T1["Birinchi dars<br/>qaysi mavzudan kelgani aytiladi"]
    T2["Davomat: dars boshlangach 15 daqiqa"]
  end
  subgraph M2["Menejer"]
    M3["Guruhga tavsiya<br/>daraja, o'tilgan mavzu, vaqt, bo'sh joy"]
    M4["Guruhga qo'yadi<br/>birinchi dars sanasi"]
    M5["Davomatni oladi<br/>o'qituvchi olmasa"]
  end
  subgraph S["Support"]
    S1["Qoldirilgan darsni o'tadi<br/>mavzu kurs rejasidan"]
    S2["Qo'shimcha dars puli"]
  end
  subgraph X["Keyinroq"]
    X1["Shartnoma va elektron imzo"]
  end
  A1 --> E1
  E3 --> F1
  F1 -- "ha" --> M3
  F1 -- "yo'q" --> F2
  F2 -. "qayta ko'rib chiqish" .-> F1
  T0 --> M3
  M3 --> M4
  M4 --> F3
  M4 --> T1
  T1 --> T2
  T2 -- "15 daqiqada olinmasa" --> M5
  T2 -- "kelmadi" --> S1
  S1 --> S2
  F3 --> P1["Ikkinchi oydan to'liq narx<br/>avtomatik"]
  E3 -.-> X1
  classDef done fill:#d8f3e3,stroke:#1f9d6a,color:#0f1b33
  classDef part fill:#fff0cf,stroke:#d9a441,color:#0f1b33
  classDef plan fill:#eceff5,stroke:#8a93a6,color:#0f1b33,stroke-dasharray: 5 4
  classDef later fill:#fff,stroke:#c4cad6,color:#8a93a6,stroke-dasharray: 2 4
  class A1,E1,E2,E3,F1,F2,T2,M4,M5 done
  class T1,M3,S1,S2,F3,P1 part
  class T0 plan
  class X1 later
```

## 2. Kitob oqimi: filial, ombor, nashriyot

```mermaid
flowchart LR
  subgraph B["Filial"]
    B1["Kitob so'raydi"]
    B2["Qabul qiladi<br/>kamomad bo'lsa sabab bilan"]
    B3["O'quvchiga beradi<br/>narx va pul yoziladi"]
    B4["Pulni omborga topshiradi"]
  end
  subgraph W["Ombor"]
    W1["So'rovni ko'radi, yuboradi"]
    W2["Filial pulini yozadi<br/>qarz eng eski yuborma bo'yicha yopiladi"]
    W3["Tipografiya buyurtma beradi"]
    W4["Tayyor kitobni qabul qiladi<br/>kamomad yoziladi"]
    W5["Nashriyotga to'lov yozadi"]
  end
  subgraph P["Nashriyot"]
    P1["Bosqichlarni siljitadi<br/>maket, bosma, tayyor"]
    P2["Hisob-kitobni ko'radi<br/>faqat ko'radi"]
  end
  B1 --> W1 --> B2 --> B3 --> B4 --> W2
  W3 --> P1 --> W4 --> W5 --> P2
  classDef done fill:#d8f3e3,stroke:#1f9d6a,color:#0f1b33
  class B1,B2,B3,B4,W1,W2,W3,W4,W5,P1,P2 done
```

## 3. Imtihon: muallifdan natijagacha

```mermaid
flowchart LR
  subgraph A["Savol tuzuvchi"]
    A1["Fan sahifasida varaq yaratadi<br/>formula, rasm, PDF, audio"]
    A2["Nashr qiladi"]
  end
  subgraph X["Imtihonchi"]
    X1["Guruhga imtihon tayinlaydi<br/>sana, vaqt, varaq"]
    X2["Navbatdagi o'quvchini planshetga qo'yadi"]
    X3["Natijalarni ko'radi"]
  end
  subgraph S["O'quvchi, planshet"]
    S1["Varaqni topshiradi<br/>javoblar yangilansa ham qoladi"]
  end
  subgraph R["Tizim"]
    R1["Test: avtomatik ball"]
    R2["Writing: AI baholaydi<br/>imtihonchi tuzatadi"]
    R3["Natija o'qituvchi paneliga"]
  end
  A1 --> A2 --> X1 --> X2 --> S1 --> R1 --> X3
  S1 -.-> R2
  R1 -.-> R3
  classDef done fill:#d8f3e3,stroke:#1f9d6a,color:#0f1b33
  classDef plan fill:#eceff5,stroke:#8a93a6,color:#0f1b33,stroke-dasharray: 5 4
  class A1,A2,X1,X2,X3,S1,R1 done
  class R2,R3 plan
```

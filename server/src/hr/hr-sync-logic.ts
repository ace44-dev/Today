/** Tizim hisoblari (users) va HR xodim kartalari o'rtasidagi bog'lanish qoidalari. */

/** Hisob roli bo'yicha HR bo'limi va lavozimi. Qurilma (tablet) va nashriyot (publisher) xodim emas. */
export const ROLE_POSITIONS: Record<string, { department: string; position: string }> = {
  teacher: { department: "Ta'lim", position: "O'qituvchi" },
  support_teacher: { department: "Ta'lim", position: "Yordamchi o'qituvchi" },
  examiner: { department: "Ta'lim", position: 'Imtihonchi' },
  author: { department: "Ta'lim", position: 'Savol tuzuvchi' },
  manager: { department: 'Boshqaruv', position: 'Servis menejeri' },
  head_manager: { department: 'Boshqaruv', position: 'Bosh menejer' },
  yurist: { department: 'Boshqaruv', position: 'Yurist' },
  hr: { department: 'Boshqaruv', position: 'HR xodimi' },
  branch: { department: 'Boshqaruv', position: 'Filial rahbari' },
  superadmin: { department: 'Boshqaruv', position: 'Yoshulli' },
  accountant: { department: 'Moliya', position: 'Moliyachi' },
  warehouse: { department: 'Ombor', position: 'Omborchi' },
  sales: { department: 'Marketing', position: 'Sotuv menejeri' },
  project_manager: { department: 'Boshqaruv', position: 'Loyihalar menejeri' },
};

/**
 * Lavozim nomini solishtirish kaliti: alifbo farqi (ç/ch, ş/sh, ö/o', ğ/g'), apostrof turi, katta-kichik harf
 * va ortiqcha bo'shliq hisobga olinmaydi. "Moliyaçi" va "Moliyachi" bitta lavozim.
 */
export function positionKey(name: string): string {
  return name.normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' ')
    .replace(/[\u2018\u2019\u02bb\u02bc`´]/g, "'")
    .replace(/ç/g, 'ch').replace(/ş/g, 'sh').replace(/ö/g, "o'").replace(/ğ/g, "g'")
    .replace(/'+/g, "'");
}

export function syncRoles(): string[] {
  return Object.keys(ROLE_POSITIONS);
}

/** "Familiya Ism Otasining ismi" ni bo'ladi. Bitta so'z bo'lsa u familiya, ism "-" bo'ladi. */
export function splitFullName(fullName: string): { lastName: string; firstName: string; middleName: string | null } {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { lastName: '-', firstName: '-', middleName: null };
  if (words.length === 1) return { lastName: words[0], firstName: '-', middleName: null };
  return { lastName: words[0], firstName: words[1], middleName: words.length > 2 ? words.slice(2).join(' ') : null };
}

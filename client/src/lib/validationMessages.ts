/**
 * Brauzerning standart forma xabarlari ("Please fill out this field") brauzer tilida chiqadi. Hamma formada
 * o'zbekcha ko'rinishi uchun `invalid` hodisasini ushlab xabarni almashtiramiz. Ilova o'zi qo'ygan xabar
 * (`setCustomValidity`) bo'lsa tegilmaydi.
 */
type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

export function validationMessage(field: Field): string {
  const state = field.validity;
  const type = field instanceof HTMLInputElement ? field.type : '';
  if (state.valueMissing) {
    if (type === 'checkbox') return 'Davom etiş uçun belgilang.';
    if (type === 'radio' || field instanceof HTMLSelectElement) return 'Ro‘yxatdan birini tanlang.';
    if (type === 'file') return 'Fayl tanlang.';
    return 'Şu maydonni töldiring.';
  }
  if (state.typeMismatch) {
    if (type === 'email') return 'Email manzili notöğri. Masalan: ism@misol.uz';
    if (type === 'url') return 'Havola notöğri. https:// bilan boşlang.';
    return 'Qiymat notöğri formatda.';
  }
  if (state.patternMismatch) return (field.title && field.title.trim()) || 'Qiymat notöğri formatda.';
  if (state.tooShort) return `Kamida ${(field as HTMLInputElement).minLength} ta belgi kiriting.`;
  if (state.tooLong) return `Ko‘pi bilan ${(field as HTMLInputElement).maxLength} ta belgi kiriting.`;
  if (state.rangeUnderflow) return type === 'date' || type === 'datetime-local' ? `Sana ${(field as HTMLInputElement).min} dan oldin bölmasin.` : `Eng kami qiymat: ${(field as HTMLInputElement).min}.`;
  if (state.rangeOverflow) return type === 'date' || type === 'datetime-local' ? `Sana ${(field as HTMLInputElement).max} dan keyin bölmasin.` : `Eng köpi qiymat: ${(field as HTMLInputElement).max}.`;
  if (state.stepMismatch) return Number((field as HTMLInputElement).step) === 1 || !(field as HTMLInputElement).step ? 'Butun son kiriting.' : 'Qiymat notöğri.';
  if (state.badInput) return 'Qiymat notöğri kiritilgan.';
  return '';
}

/** Ilova yuklanganda bir marta chaqiriladi. */
export function installUzbekValidation(target: Document = document): void {
  target.addEventListener('invalid', (event) => {
    const field = event.target as Field | null;
    if (!field || typeof field.setCustomValidity !== 'function' || field.validity.customError) return;
    const message = validationMessage(field);
    if (message) {
      field.setCustomValidity(message);
      field.dataset.uzValidation = '1'; // keyin qiymat o'zgarganda tozalash uchun
    }
  }, true);
  // Qiymat o'zgarganda xabar tozalanadi, aks holda maydon to'g'rilangandan keyin ham yaroqsiz qolardi.
  const clear = (event: Event) => {
    const field = event.target as Field | null;
    if (field && typeof field.setCustomValidity === 'function' && field.dataset?.uzValidation === '1') {
      field.setCustomValidity('');
      delete field.dataset.uzValidation;
    }
  };
  target.addEventListener('input', clear, true);
  target.addEventListener('change', clear, true);
}

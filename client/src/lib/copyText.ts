/**
 * Matnni buferga nusxalaydi. `navigator.clipboard` faqat xavfsiz manzillarda (https, localhost) bor;
 * oddiy http manzilda (masalan nip.io) u yo'q, shuning uchun yashirin matn maydoni va `execCommand` ishlatiladi.
 * Nusxalandimi, shuni qaytaradi.
 */
export async function copyText(text: string): Promise<boolean> {
  if (window.isSecureContext && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* ruxsat berilmadi: zaxira usulga o'tamiz */
    }
  }
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.top = "0";
  field.style.left = "0";
  field.style.opacity = "0";
  const active = document.activeElement as HTMLElement | null;
  document.body.appendChild(field);
  field.focus();
  field.select();
  field.setSelectionRange(0, text.length);
  let ok: boolean;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(field);
  active?.focus?.();
  return ok;
}

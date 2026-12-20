/** Filial belgisi uchun bosh harf(lar): "Urganch" → U, "Shovot" → Sh. */
export function filialInitials(name: string) {
  const text = name.trim();
  if (!text) return '?';
  const digraph = /^(sh|ch)/i.exec(text);
  return digraph ? digraph[1][0].toUpperCase() + digraph[1][1].toLowerCase() : text[0].toUpperCase();
}

const COLORS = ['#16a34a', '#2563eb', '#d97706', '#9333ea', '#dc2626', '#0891b2', '#be185d', '#65a30d'];
/** Filialga barqaror rang: id bo'yicha, filial qo'shilsa eskilarining rangi o'zgarmaydi. */
export const filialColor = (id: number) => COLORS[(id - 1 + COLORS.length) % COLORS.length];

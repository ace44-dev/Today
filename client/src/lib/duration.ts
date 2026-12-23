/** Daqiqalarni o'qishga qulay ko'rinishda yozadi: 45 → «45 daq», 75 → «1 soat 15 daq», 120 → «2 soat». */
export function minutesText(total: number): string {
  const minutes = Math.max(0, Math.round(total));
  if (minutes < 60) return `${minutes} daq`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} soat ${rest} daq` : `${hours} soat`;
}

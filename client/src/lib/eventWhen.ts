const MONTHS_SHORT = ["yan", "fev", "mar", "apr", "may", "iyun", "iyul", "avg", "sen", "okt", "noy", "dek"];
const pad = (n: number) => String(n).padStart(2, "0");

/** Imtihon yoki tadbir vaqti: kun, oy, soat va "Bugun / Ertaga / 3 kundan keyin / Ötdi". */
export function eventWhen(iso: string, now = new Date()) {
  const d = new Date(iso);
  const day0 = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day0(d) - day0(now)) / 86_400_000);
  const past = d.getTime() < now.getTime();
  const rel = past ? "Ötdi" : diff === 0 ? "Bugun" : diff === 1 ? "Ertaga" : `${diff} kundan keyin`;
  return { day: d.getDate(), month: MONTHS_SHORT[d.getMonth()], time: `${pad(d.getHours())}:${pad(d.getMinutes())}`, rel, past, soon: !past && diff <= 1 };
}

/** Support darslari soatlari: ertalab 8 dan kechki 20 gacha. */
export const HOURS = Array.from({ length: 13 }, (_, i) => 8 + i);
export const hh = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

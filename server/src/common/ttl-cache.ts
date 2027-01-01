/**
 * Qisqa muddatli xotira keshi: og'ir hisobotlar (bir nechta filial × ko'p so'rov) bir necha adminda ketma-ket
 * ochilganda bazani qayta-qayta yuklamasligi uchun. Bir vaqtda kelgan bir xil so'rovlar bitta hisoblashga birlashadi.
 * Xato keshlanmaydi. Ko'p jarayonli muhitda har jarayonning o'z keshi bo'ladi (shuning uchun TTL qisqa tutiladi).
 */
export class TtlCache<T> {
  private readonly store = new Map<string, { at: number; value: Promise<T> }>();

  constructor(
    private readonly ttlMs: number,
    private readonly maxEntries = 200,
  ) {}

  async get(key: string, load: () => Promise<T>): Promise<T> {
    const now = Date.now();
    const hit = this.store.get(key);
    if (hit && now - hit.at < this.ttlMs) return hit.value;

    if (this.store.size >= this.maxEntries) this.evict(now);
    const value = load();
    this.store.set(key, { at: now, value });
    // Xato bo'lsa keyingi so'rov qayta urinsin.
    value.catch(() => {
      if (this.store.get(key)?.value === value) this.store.delete(key);
    });
    return value;
  }

  clear(): void {
    this.store.clear();
  }

  private evict(now: number): void {
    for (const [key, entry] of this.store) {
      if (now - entry.at >= this.ttlMs) this.store.delete(key);
    }
    // Hammasi yangi bo'lsa, eng eskisini chiqaramiz (Map kiritilish tartibini saqlaydi).
    if (this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next().value;
      if (oldest !== undefined) this.store.delete(oldest);
    }
  }
}

/** Guruh sig'imi faqat shu toifalardan (serverdagi groups/group-capacity.ts bilan bir xil). */
export const GROUP_CAPACITIES = [16, 18, 20, 24] as const;
export const DEFAULT_GROUP_CAPACITY = 16;
export const asGroupCapacity = (n: number) => ((GROUP_CAPACITIES as readonly number[]).includes(n) ? n : DEFAULT_GROUP_CAPACITY);

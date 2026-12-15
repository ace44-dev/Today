import type { PaperQuestion } from "../../services/academicApi";

/** Har savol turi muharririga beriladigan umumiy xossalar. */
export type KindFieldsProps = {
  question: PaperQuestion;
  set: (patch: Partial<PaperQuestion>) => void;
  /** Radio guruhi uchun noyob nom. */
  group: string;
  /** Berilsa, "variantlarni bo'limdagi hamma variantli savollarga qo'llash" tugmasi chiqadi. */
  onApplyOptions?: (options: string[]) => void;
};

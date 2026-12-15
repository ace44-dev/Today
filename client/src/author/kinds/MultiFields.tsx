import OptionList from "./OptionList";
import { formatMulti, parseMulti } from "./index";
import type { KindFieldsProps } from "./types";

/** Bir nechta to'g'ri variant (masalan IELTS "Choose TWO letters"). To'g'ri variantlar `answer` da "0,2" bo'lib saqlanadi. */
export default function MultiFields({ question, set, group }: KindFieldsProps) {
  const options = question.options ?? [];
  const correct = parseMulti(question.answer);
  return (
    <>
      <OptionList options={options} mode="checkbox" group={group} isCorrect={(i) => correct.includes(i)}
        onPick={(i) => set({ answer: formatMulti(correct.includes(i) ? correct.filter((x) => x !== i) : [...correct, i]) })}
        onChange={(next) => set({ options: next })}
        onRemove={(i) => set({ options: options.filter((_, j) => j !== i), answer: formatMulti(correct.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x))) })} />
      <p className="au-hint">Kamida 2 ta to‘g‘ri variantni belgilang. O‘quvchi hammasini topsagina ball oladi.</p>
    </>
  );
}

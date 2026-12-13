import { useEffect } from 'react'

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

const isField = (target: EventTarget | null): target is Field =>
	target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement

const number = (value: string) => Number(value).toLocaleString('ru-RU')
const date = (value: string) => value.split('-').reverse().join('.')

/** Brauzerning standart (ingliz tilidagi) tekshiruv xabari o'rniga o'zbekchasi. */
function messageFor(field: Field): string {
	const state = field.validity
	const isDate = field instanceof HTMLInputElement && field.type === 'date'
	if (state.valueMissing) return field instanceof HTMLSelectElement ? 'Ro‘yxatdan tanlang.' : 'Maydonni to‘ldiring.'
	if (state.badInput) return isDate ? 'Sanani to‘g‘ri kiriting.' : 'Sonni to‘g‘ri kiriting.'
	if (state.typeMismatch || state.patternMismatch) return 'Qiymat noto‘g‘ri formatda.'
	if (field instanceof HTMLInputElement) {
		if (state.rangeUnderflow) return isDate ? `Sana ${date(field.min)} dan oldin bo‘lmasligi kerak.` : `Qiymat ${number(field.min)} dan kam bo‘lmasligi kerak.`
		if (state.rangeOverflow) return isDate ? `Sana ${date(field.max)} dan keyin bo‘lmasligi kerak.` : `Qiymat ${number(field.max)} dan oshmasligi kerak.`
		if (state.stepMismatch) return !field.step || field.step === '1' ? 'Butun son kiriting.' : 'Qiymat noto‘g‘ri.'
	}
	if (state.tooShort) return 'Matn juda qisqa.'
	if (state.tooLong) return 'Matn juda uzun.'
	return ''
}

/** Panel ichidagi hamma shakl maydonlari uchun o'zbekcha tekshiruv xabarlari. */
export function useUzbekValidation() {
	useEffect(() => {
		const onInvalid = (event: Event) => {
			if (!isField(event.target)) return
			event.target.setCustomValidity('')
			event.target.setCustomValidity(messageFor(event.target))
		}
		const onChange = (event: Event) => { if (isField(event.target)) event.target.setCustomValidity('') }
		document.addEventListener('invalid', onInvalid, true)
		document.addEventListener('input', onChange, true)
		document.addEventListener('change', onChange, true)
		return () => {
			document.removeEventListener('invalid', onInvalid, true)
			document.removeEventListener('input', onChange, true)
			document.removeEventListener('change', onChange, true)
		}
	}, [])
}

export type StudentForm = {
	full_name: string
	phone1: string
	/** Qo'shimcha telefonlar (cheklovsiz). */
	extra_phones: string[]
	birth_date: string
	district: string
	mahalla: string
	street: string
	house_no: string
	/** Maktab yoki (talaba bo'lsa) universitet. */
	school: string
	/** Talaba bo'lsa: fakultet. */
	faculty: string
	grade: string
	father_name: string
	father_job: string
	father_phone: string
	father_extra_phones: string[]
	mother_name: string
	mother_job: string
	mother_phone: string
	mother_extra_phones: string[]
	courses: string[]
	medium: string
	source: string
}

export const STUDENT_GRADE = 'Talaba'

export const EMPTY_FORM: StudentForm = {
	full_name: '',
	phone1: '',
	extra_phones: [],
	birth_date: '',
	district: '',
	mahalla: '',
	street: '',
	house_no: '',
	school: '',
	faculty: '',
	grade: '',
	father_name: '',
	father_job: '',
	father_phone: '',
	father_extra_phones: [],
	mother_name: '',
	mother_job: '',
	mother_phone: '',
	mother_extra_phones: [],
	courses: [],
	medium: '',
	source: '',
}

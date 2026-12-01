export type StudentForm = {
	full_name: string
	phone1: string
	phone2: string
	birth_date: string
	district: string
	mahalla: string
	street: string
	house_no: string
	school: string
	grade: string
	father_name: string
	father_job: string
	father_phone: string
	mother_name: string
	mother_job: string
	mother_phone: string
	subjects: string[]
	medium: string
	goal: string
	source: string
	consent: boolean
}

export const EMPTY_FORM: StudentForm = {
	full_name: '',
	phone1: '',
	phone2: '',
	birth_date: '',
	district: '',
	mahalla: '',
	street: '',
	house_no: '',
	school: '',
	grade: '',
	father_name: '',
	father_job: '',
	father_phone: '',
	mother_name: '',
	mother_job: '',
	mother_phone: '',
	subjects: [],
	medium: '',
	goal: '',
	source: '',
	consent: false,
}

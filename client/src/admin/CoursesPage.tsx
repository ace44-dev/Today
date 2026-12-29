import { BookOpen, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import FileUpload from './FileUpload'
import {
	createCourse,
	deleteCourse,
	getAdminCourses,
	updateCourse,
	type Course,
	type CourseInput,
} from '../services/api'
import MoneyInput from '../components/MoneyInput';
import { GROUP_TITLES, getCourseCatalog, type CatalogCourse } from '../services/courseCatalogApi';
import { uzNum } from '../lib/num';

const emptyForm: CourseInput = {
	title: '',
	slug: '',
	description: '',
	category: '',
	price: '0',
	durationWeeks: 12,
	isActive: true,
	imageUrl: '',
}

const CYRILLIC_TO_LATIN: Record<string, string> = {
	а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y',
	к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
	х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya',
	ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h',
}

function makeSlug(value: string) {
	return value
		.toLowerCase()
		.trim()
		.replace(/[’'`‘ʻ]/g, '')
		.replace(/[а-яёўқғҳ]/g, (char) => CYRILLIC_TO_LATIN[char] ?? '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '')
}

export default function CoursesPage() {
	const [courses, setCourses] = useState<Course[]>([])
	const [loading, setLoading] = useState(true)
	const [saving, setSaving] = useState(false)
	const [error, setError] = useState('')
	const [formOpen, setFormOpen] = useState(false)
	const [editingId, setEditingId] = useState<number | null>(null)
	const [form, setForm] = useState<CourseInput>(emptyForm)
	// Kurs nomi bitta joydan olinadi: Röyxatlar → «Kurslar va narxlar» katalogi.
	const [catalog, setCatalog] = useState<CatalogCourse[]>([])

	const loadCourses = useCallback(async () => {
		setLoading(true)
		setError('')
		try {
			setCourses(await getAdminCourses())
		} catch (cause) {
			setError(
				cause instanceof Error ? cause.message : 'Kurslarni yuklab bölmadi.',
			)
		} finally {
			setLoading(false)
		}
	}, [])

	useEffect(() => {
		void loadCourses()
		getCourseCatalog().then(list => setCatalog(list.filter(item => item.isActive))).catch(() => undefined)
	}, [loadCourses])

	function pickCatalog(name: string) {
		const item = catalog.find(c => c.name === name)
		setForm(current => ({
			...current,
			title: name,
			slug: editingId === null ? makeSlug(name) : current.slug,
			category: item ? GROUP_TITLES[item.groupKey] : current.category,
			price: item && item.monthlyPrice > 0 ? String(item.monthlyPrice) : current.price,
		}))
	}

	const onSite = new Set(courses.map(c => c.title))
	const choices = catalog.filter(c => !onSite.has(c.name) || c.name === form.title)

	function openCreate() {
		setEditingId(null)
		setForm(emptyForm)
		setError('')
		setFormOpen(true)
	}

	function openEdit(course: Course) {
		setEditingId(course.id)
		setForm({
			title: course.title,
			slug: course.slug,
			description: course.description,
			category: course.category,
			price: course.price,
			durationWeeks: course.durationWeeks,
			isActive: course.isActive,
			imageUrl: course.imageUrl ?? '',
		})
		setError('')
		setFormOpen(true)
	}

	async function saveCourse(event: FormEvent<HTMLFormElement>) {
		event.preventDefault()
		setSaving(true)
		setError('')
		const payload = {
			...form,
			// Slug maydoni yo'q: nomdan o'zi hosil bo'ladi (nom lotincha harf/raqamsiz bo'lsa zaxira qiymat)
			slug: form.slug.length >= 2 ? form.slug : `kurs-${Date.now().toString(36)}`,
			price: String(form.price),
			durationWeeks: Number(form.durationWeeks),
		}
		try {
			if (editingId === null) await createCourse(payload)
			else await updateCourse(editingId, payload)
			setFormOpen(false)
			await loadCourses()
		} catch (cause) {
			setError(
				cause instanceof Error ? cause.message : 'Kursni saqlab bölmadi.',
			)
		} finally {
			setSaving(false)
		}
	}

	async function removeCourse(course: Course) {
		if (!window.confirm(`“${course.title}” kursini faolsizlantiraymi?`)) return
		setError('')
		try {
			await deleteCourse(course.id)
			await loadCourses()
		} catch (cause) {
			setError(
				cause instanceof Error ? cause.message : 'Kursni öçirib bölmadi.',
			)
		}
	}

	function setField<K extends keyof CourseInput>(
		key: K,
		value: CourseInput[K],
	) {
		setForm(current => ({ ...current, [key]: value }))
	}

	const inputClass =
		'mt-1.5 w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm outline-none focus:border-green-500 focus:ring-4 focus:ring-green-50'

	return (
		<div className='admin-page space-y-5'>
			<div className='admin-page-title'>
				<span className='admin-page-icon'>
					<BookOpen size={24} />
				</span>
				<div>
					<h2>Kurslar</h2>
					<p>Kurslarni qöşing va ma’lumotlarini boşqaring.</p>
				</div>
				<div className='ml-auto flex gap-2'>
					<button
						type='button'
						onClick={() => void loadCourses()}
						disabled={loading}
						className='inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50'
					>
						<RefreshCw size={16} /> Yangilaş
					</button>
					<button
						type='button'
						onClick={openCreate}
						className='inline-flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700'
					>
						<Plus size={17} /> Kurs qöşiş
					</button>
				</div>
			</div>

			{error && (
				<p
					role='alert'
					className='rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700'
				>
					{error}
				</p>
			)}

			{formOpen && (
				<form
					onSubmit={saveCourse}
					className='rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6'
				>
					<div className='mb-5 flex items-center justify-between'>
						<h3 className='text-lg font-bold'>
							{editingId === null ? 'Yangi kurs' : 'Kursni tahrirlaş'}
						</h3>
						<button
							type='button'
							aria-label='Formani yopiş'
							onClick={() => setFormOpen(false)}
							className='rounded-lg p-2 text-gray-500 hover:bg-gray-100'
						>
							<X size={18} />
						</button>
					</div>
					<div className='grid gap-4 sm:grid-cols-2'>
						<label className='text-sm font-semibold text-gray-700'>
							Kurs
							<select
								required
								className={inputClass}
								value={form.title}
								onChange={e => pickCatalog(e.target.value)}
							>
								<option value=''>Kursni tanlang</option>
								{form.title && !choices.some(c => c.name === form.title) && <option value={form.title}>{form.title}</option>}
								{choices.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
							</select>
							<span className='mt-1 block text-xs font-normal text-gray-500'>Röyxat «Röyxatlar → Kurslar va narxlar» dan olinadi. Yangi kurs avval öşa yerga qöşiladi.</span>
						</label>
						<label className='text-sm font-semibold text-gray-700'>
							Yönaliş
							<input
								required
								maxLength={100}
								className={inputClass}
								value={form.category}
								onChange={e => setField('category', e.target.value)}
								placeholder='Ingliz tili'
							/>
						</label>
						<label className='text-sm font-semibold text-gray-700'>
							Narxi (söm, oyiga)
							<MoneyInput decimals
								required
								min='0'
								className={inputClass}
								value={form.price}
								onChange={e => setField('price', e.target.value)}
							/>
							<span className='mt-1 block text-xs font-normal text-gray-500'>Katalogdagi narx qöyiladi; özgartirsangiz moliyaga ham yoziladi.</span>
						</label>
						<label className='text-sm font-semibold text-gray-700'>
							Davomiyligi (hafta)
							<input
								required
								type='number'
								min='1'
								step='1'
								className={inputClass}
								value={form.durationWeeks}
								onChange={e =>
									setField('durationWeeks', Number(e.target.value))
								}
							/>
						</label>
						<label className='flex items-center gap-2 self-end pb-3 text-sm font-semibold text-gray-700'>
							<input
								type='checkbox'
								checked={form.isActive}
								onChange={e => setField('isActive', e.target.checked)}
								className='size-4 accent-green-600'
							/>{' '}
							Faol kurs
						</label>
						<div className='sm:col-span-2'>
							<FileUpload kind='image' label='Kurs rasmi (saytda körinadi)' value={form.imageUrl ?? ''} onChange={url => setField('imageUrl', url)} aspect='aspect-[16/9]' />
						</div>
					</div>
					<div className='mt-5 flex justify-end gap-2'>
						<button
							type='button'
							onClick={() => setFormOpen(false)}
							className='rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50'
						>
							Bekor qiliş
						</button>
						<button
							disabled={saving}
							className='rounded-xl bg-green-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50'
						>
							{saving ? 'Saqlanmoqda…' : 'Saqlaş'}
						</button>
					</div>
				</form>
			)}

			<div className='overflow-hidden rounded-2xl border border-gray-200 bg-white'>
				{loading ? (
					<p className='p-8 text-center text-sm text-gray-500'>
						Kurslar yuklanmoqda…
					</p>
				) : courses.length === 0 ? (
					<div className='p-10 text-center'>
						<BookOpen className='mx-auto text-gray-400' size={34} />
						<h3 className='mt-4 font-bold text-gray-900'>
							Kurslar hali qöşilmagan
						</h3>
						<p className='mt-2 text-sm text-gray-500'>
							“Kurs qöşiş” tugmasi orqali birinçi kursni yarating.
						</p>
					</div>
				) : (
					<div className='overflow-x-auto'>
						<table className='w-full min-w-[760px] text-left text-sm'>
							<thead className='bg-gray-50 text-xs uppercase tracking-wide text-gray-500'>
								<tr>
									<th className='px-5 py-4'>Kurs</th>
									<th className='px-5 py-4'>Yönaliş</th>
									<th className='px-5 py-4'>Narxi</th>
									<th className='px-5 py-4'>Davomiyligi</th>
									<th className='px-5 py-4'>Holati</th>
									<th className='px-5 py-4'>Amallar</th>
								</tr>
							</thead>
							<tbody className='divide-y divide-gray-100'>
								{courses.map(course => (
									<tr key={course.id}>
										<td className='px-5 py-4'>
											<strong className='block text-gray-900'>
												{course.title}
											</strong>
											<span className='text-xs text-gray-500'>
												{course.slug}
											</span>
										</td>
										<td className='px-5 py-4 text-gray-700'>
											{course.category}
										</td>
										<td className='whitespace-nowrap px-5 py-4 text-gray-700'>
											{uzNum.format(Number(course.price))} söm
										</td>
										<td className='whitespace-nowrap px-5 py-4 text-gray-700'>
											{course.durationWeeks} hafta
										</td>
										<td className='px-5 py-4'>
											<span
												className={`rounded-full px-3 py-1.5 text-xs font-semibold ${course.isActive ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'}`}
											>
												{course.isActive ? 'Faol' : 'Faol emas'}
											</span>
										</td>
										<td className='px-5 py-4'>
											<div className='flex gap-2'>
												<button
													type='button'
													onClick={() => openEdit(course)}
													aria-label={`${course.title} kursini tahrirlaş`}
													className='rounded-lg border border-gray-200 p-2 text-gray-600 hover:bg-gray-50'
												>
													<Pencil size={15} />
												</button>
												{course.isActive && (
													<button
														type='button'
														onClick={() => void removeCourse(course)}
														aria-label={`${course.title} kursini faolsizlantiriş`}
														className='rounded-lg border border-red-100 p-2 text-red-600 hover:bg-red-50'
													>
														<Trash2 size={15} />
													</button>
												)}
											</div>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
			</div>
		</div>
	)
}

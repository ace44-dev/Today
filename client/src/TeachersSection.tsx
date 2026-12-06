import {
	ArrowRight,
	ArrowUpRight,
	Award,
	GraduationCap,
	Users,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import Reveal from './components/Reveal'
import { assetUrl, getSiteTeachers } from './services/siteApi'

type Teacher = {
	name: string
	subject: string
	experience: string
	tag: string
	image: string
	alt: string
}

/** Server javob bermasa ko'rsatiladigan zaxira ro'yxat. */
const fallbackTeachers: Teacher[] = [
	{
		name: 'Aziza Karimova',
		subject: 'Ingliz tili · IELTS / CEFR',
		experience: '8 yil',
		tag: 'IELTS 8.5',
		image: '/teachers/aziza.png',
		alt: 'Aziza Karimova — ingliz tili o‘qituvchisi',
	},
	{
		name: 'Sardor Matyoqubov',
		subject: 'Matematika',
		experience: '6 yil',
		tag: 'Prezident maktabi tayyorlovi',
		image: '/teachers/sardor.png',
		alt: 'Sardor Matyoqubov — matematika o‘qituvchisi',
	},
	{
		name: 'Madina Yusupova',
		subject: 'Kimyo va Biologiya',
		experience: '7 yil',
		tag: 'Milliy sertifikat',
		image: '/teachers/madina.png',
		alt: 'Madina Yusupova — kimyo va biologiya o‘qituvchisi',
	},
	{
		name: 'Bekzod Ollaberganov',
		subject: 'Rus tili',
		experience: '5 yil',
		tag: 'C1 daraja',
		image: '/teachers/bekzod.png',
		alt: 'Bekzod Ollaberganov — rus tili o‘qituvchisi',
	},
]

const label = 'text-[11px] font-extrabold uppercase tracking-[0.24em] text-moss'

export default function TeachersSection() {
	const [teachers, setTeachers] = useState<Teacher[]>(fallbackTeachers)
	useEffect(() => {
		getSiteTeachers()
			.then(rows => {
				setTeachers(
					rows.map(row => ({
						name: row.name,
						subject: row.subject,
						experience: row.experience,
						tag: row.tag,
						image: assetUrl(row.imageUrl),
						alt: `${row.name} — ${row.subject}`,
					})),
				)
			})
			.catch(() => undefined)
	}, [])
	return (
		<section
			id='teachers'
			className='scroll-mt-24 bg-cream px-5 py-24 sm:px-8 sm:py-32'
		>
			<div className='mx-auto max-w-[1400px]'>
				<Reveal className='grid gap-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-end'>
					<div>
						<p className={label}>O‘qituvchilar</p>
						<h2 className='mt-4 font-display break-words text-[clamp(1.75rem,4.4vw,3.5rem)] font-bold leading-[1.08] tracking-tight'>
							Ustozlar bilan{' '}
							<span className='font-serif font-normal italic text-moss'>
								tanishing
							</span>
						</h2>
					</div>
					<p className='max-w-md text-sm leading-7 text-ink/55 lg:justify-self-end'>
						Har bir dars ortida o‘z fanining ustasi turadi. Tajribali
						o‘qituvchilar bilan bilim olish yanada ishonchli va samarali
						kechadi.
					</p>
				</Reveal>

				<div className='mt-12 grid gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4'>
					{teachers.map((teacher, index) => (
						<Reveal
							key={teacher.name}
							delay={(index % 4) * 70}
							className='h-full'
						>
							<article className='group flex h-full flex-col overflow-hidden rounded-[1.75rem] border border-line bg-paper p-2.5 transition-all duration-500 hover:-translate-y-2 hover:border-moss/40 hover:shadow-[0_36px_70px_-42px_rgba(22,163,74,0.6)]'>
								<div className='relative overflow-hidden rounded-[1.35rem] bg-mint'>
									{teacher.image ? (
										<img
											src={teacher.image}
											alt={teacher.alt}
											loading='lazy'
											className='aspect-[4/5] w-full object-cover object-top transition-transform duration-700 group-hover:scale-[1.04]'
										/>
									) : (
										<div className='aspect-[4/5] w-full' />
									)}
									{teacher.experience && <span className='absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-cream/95 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.1em] text-forest shadow-sm backdrop-blur'>
										<GraduationCap size={12} className='text-moss' />
										{teacher.experience} tajriba
									</span>}
								</div>

								<div className='flex flex-1 flex-col px-3 pb-3 pt-5'>
									<h3 className='font-display text-[17px] font-semibold leading-tight tracking-tight'>
										{teacher.name}
									</h3>
									<p className='mt-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-moss'>
										{teacher.subject}+
									</p>

									<div className='mt-5 flex items-center justify-between gap-3 border-t border-line pt-4'>
										<span className='inline-flex items-center gap-1.5 text-[11px] font-bold text-ink/55'>
											<Award size={14} className='shrink-0 text-moss' />
											{teacher.tag}
										</span>
										<a
											href='#application'
											aria-label={`${teacher.name} bilan bog‘lanish`}
											className='grid h-9 w-9 shrink-0 place-items-center rounded-full bg-moss text-cream transition-colors group-hover:bg-forest'
										>
											<ArrowUpRight size={16} />
										</a>
									</div>
								</div>
							</article>
						</Reveal>
					))}
				</div>

				<Reveal className='mt-5' delay={80}>
					<div className='flex flex-col gap-6 rounded-[1.75rem] border border-line bg-mint p-7 sm:flex-row sm:items-center sm:justify-between sm:p-9'>
						<div className='flex items-start gap-4'>
							<span className='grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-cream text-moss shadow-sm'>
								<Users size={22} />
							</span>
							<div>
								<p className='font-display text-lg font-semibold leading-snug'>
									60 ga yaqin ustoz va xodim — bitta maqsad yo‘lida
								</p>
								<p className='mt-1.5 max-w-xl text-[13px] leading-6 text-forest/70'>
									Darslar tushunarli, amaliy va natijaga yo‘naltirilgan. Har bir
									o‘quvchiga alohida e’tibor qaratiladi.
								</p>
							</div>
						</div>
						<a
							href='#application'
							className='inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-moss px-6 py-3.5 text-[11px] font-bold uppercase tracking-[0.14em] text-cream transition-colors hover:bg-forest'
						>
							Bepul sinov darsi <ArrowRight size={15} />
						</a>
					</div>
				</Reveal>
			</div>
		</section>
	)
}

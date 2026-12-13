import { useEffect, useRef, useState } from 'react'

import { bookflow } from '../store'
import type { StudentHit } from '../types'

export interface PickedStudent {
	id: number | null
	name: string
}

/** O'quvchini ism bo'yicha qidiradi; ro'yxatda bo'lmasa, ismni erkin yozish mumkin (id bo'lmaydi). */
export default function StudentPicker({ value, onChange }: { value: PickedStudent; onChange: (next: PickedStudent) => void }) {
	const [hits, setHits] = useState<StudentHit[]>([])
	const [open, setOpen] = useState(false)
	const seq = useRef(0)

	useEffect(() => {
		if (value.id !== null || value.name.trim().length < 2) {
			setHits([])
			return
		}
		const mine = ++seq.current
		const timer = window.setTimeout(async () => {
			const found = await bookflow.searchStudents(value.name)
			if (mine === seq.current) setHits(found)
		}, 250)
		return () => window.clearTimeout(timer)
	}, [value.id, value.name])

	return <div className="bf-combo">
		<input
			required minLength={2} maxLength={180} autoComplete="off" placeholder="Ism bo‘yicha qidiring yoki yozing"
			value={value.name}
			onChange={event => { onChange({ id: null, name: event.target.value }); setOpen(true) }}
			onFocus={() => setOpen(true)}
			onBlur={() => window.setTimeout(() => setOpen(false), 120)}
		/>
		{value.id !== null && <small className="bf-combo-note">Ro‘yxatdagi o‘quvchi tanlandi</small>}
		{open && hits.length > 0 && <ul className="bf-combo-list" role="listbox">
			{hits.map(hit => <li key={hit.id}>
				<button type="button" role="option" aria-selected={false} onMouseDown={event => event.preventDefault()} onClick={() => { onChange({ id: hit.id, name: hit.fullName }); setOpen(false) }}>
					<strong>{hit.fullName}</strong><small>{hit.groupName}</small>
				</button>
			</li>)}
		</ul>}
	</div>
}

import { useMemo, useState, type CSSProperties, type FormEvent } from 'react'
import { BookOpen, Check, CircleSlash, ImagePlus, Layers, Pencil, Plus, Search } from 'lucide-react'

import { LineTabs, RowMenu } from '../bookflow/controls'
import { Modal, PageHead } from '../bookflow/ui'
import { usePublisherData, type PublisherBook } from './PublisherDataContext'
import { formatSum } from './orderStatus'

const COLORS = ['#315b52', '#bd623f', '#536b8c', '#b58a40', '#59734e', '#657997', '#8c5e61', '#63848a']
type Tab = 'all' | 'active' | 'inactive'

function Cover({ book }: { book: PublisherBook }) {
	if (book.coverImage) return <img className="pp-cover-img" src={book.coverImage} alt={`${book.title} muqovasi`} />
	return <span className="bf-cover" style={{ background: book.coverColor } as CSSProperties} aria-hidden="true">{book.cover.split('\n')[0].slice(0, 8)}</span>
}

export default function BooksPage() {
	const { books, saveBook: persistBook, toggleBook, error } = usePublisherData()
	const [tab, setTab] = useState<Tab>('all')
	const [query, setQuery] = useState('')
	const [editing, setEditing] = useState<PublisherBook | null>(null)
	const [coverImage, setCoverImage] = useState<string | undefined>()

	const needle = query.trim().toLowerCase()
	const filtered = useMemo(() => books.filter(book => (tab === 'all' || book.active === (tab === 'active')) && `${book.title} ${book.category}`.toLowerCase().includes(needle)), [books, tab, needle])
	const sorted = filtered
	const activeCount = books.filter(book => book.active).length

	function openBook(book?: PublisherBook) {
		setEditing(book ?? { id: '', title: '', category: '', price: 0, active: true, cover: '', coverColor: COLORS[books.length % COLORS.length] })
		setCoverImage(undefined)
	}

	async function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault()
		if (!editing) return
		const updated = { ...editing, cover: editing.cover || editing.title.toLocaleUpperCase('uz-UZ'), coverImage: coverImage ?? editing.coverImage }
		if (!(await persistBook(updated))) return // xato yuqorida ko'rinadi, oyna ochiq qoladi
		setEditing(null)
		setCoverImage(undefined)
	}

	return <div className="bf-view">
		<PageHead title="Kitoblar" sub={`${books.length} ta kitob, ${activeCount} tasi buyurtma uchun ochiq`}>
			<button type="button" className="bf-btn" onClick={() => openBook()}><Plus size={14} /> Kitob qo‘shish</button>
		</PageHead>

		<LineTabs value={tab} onChange={setTab} tabs={[
			{ key: 'all', label: 'Barchasi', icon: Layers, count: books.length },
			{ key: 'active', label: 'Faol', icon: BookOpen, count: activeCount },
			{ key: 'inactive', label: 'Faol emas', icon: CircleSlash, count: books.length - activeCount },
		]} />

		<div className="bf-toolbar">
			<label className="bf-search"><Search size={13} /><input type="search" placeholder="Kitob yoki turkum" value={query} onChange={event => setQuery(event.target.value)} aria-label="Qidirish" /></label>
		</div>

		<div className="bf-table-wrap">
			<table className="bf-data-table">
				<thead><tr>
					<th>Kitob</th>
					<th>Turkum</th>
					<th className="is-num">Narxi</th>
					<th>Katalogda</th>
					<th className="bf-col-act"><span className="bf-sr">Amallar</span></th>
				</tr></thead>
				<tbody>{sorted.map(book => <tr key={book.id} className={book.active ? '' : 'pp-inactive'}>
					<td><span className="bf-book"><Cover book={book} /><span><strong>{book.title}</strong></span></span></td>
					<td>{book.category}</td>
					<td className="is-num"><span className="bf-amount">{formatSum(book.price)}<small>so‘m</small></span></td>
					<td className="pp-keep"><button type="button" className="pp-switch" aria-pressed={book.active} aria-label={book.active ? 'Kitobni faolsizlantirish' : 'Kitobni faollashtirish'} onClick={() => void toggleBook(book.id)}><i /></button></td>
					<td className="bf-col-act"><RowMenu items={[{ label: 'Tahrirlash', icon: Pencil, onClick: () => openBook(book) }]} /></td>
				</tr>)}</tbody>
			</table>
			{sorted.length === 0 && <div className="bf-empty">Kitob topilmadi.</div>}
		</div>
		<footer className="bf-tablefoot"><span>{sorted.length} ta kitob</span></footer>

		{editing && <Modal kicker="NASHR MA’LUMOTI" title={editing.id ? 'Kitobni tahrirlash' : 'Yangi kitob'} onClose={() => setEditing(null)}>
			<form onSubmit={save}>
				<label className="bf-field"><span className="bf-field-label">Kitob nomi</span><input required maxLength={140} value={editing.title} onChange={event => setEditing({ ...editing, title: event.target.value })} placeholder="Masalan, Matematika 7-sinf" /></label>
				<div className="pp-field-row">
					<label className="bf-field"><span className="bf-field-label">Turkum</span><input required maxLength={60} value={editing.category} onChange={event => setEditing({ ...editing, category: event.target.value })} placeholder="Darslik, atlas, chet tili" /></label>
					<label className="bf-field"><span className="bf-field-label">Narxi (so‘m)</span><input required type="number" min="0" step="1000" value={editing.price || ''} onChange={event => setEditing({ ...editing, price: Number(event.target.value) })} placeholder="68000" /></label>
				</div>
				<div className="bf-field">
					<span className="bf-field-label">Muqova rasmi <span className="bf-optional">(ixtiyoriy)</span></span>
					<span className="pp-upload">
						<label><input type="file" accept="image/*" aria-label="Muqova rasmi yuklash" onChange={event => { const file = event.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = () => setCoverImage(String(reader.result)); reader.readAsDataURL(file) }} /><ImagePlus size={15} /> Rasm tanlash</label>
						{(coverImage ?? editing.coverImage) && <img src={coverImage ?? editing.coverImage} alt="Tanlangan muqova" />}
					</span>
				</div>
				<div className="bf-field">
					<span className="bf-field-label">Muqova rangi</span>
					<div className="pp-colors">{COLORS.map(color => <button type="button" key={color} aria-label={`Muqova rangi ${color}`} aria-pressed={editing.coverColor === color} style={{ backgroundColor: color }} onClick={() => setEditing({ ...editing, coverColor: color })} />)}</div>
				</div>
				<label className="pp-check"><input type="checkbox" checked={editing.active} onChange={event => setEditing({ ...editing, active: event.target.checked })} /> Katalogda faol ko‘rinsin</label>
				{error && <p className="pp-error" role="alert">{error}</p>}
				<footer className="bf-modal-foot">
					<button type="button" className="bf-btn is-ghost" onClick={() => setEditing(null)}>Bekor qilish</button>
					<button type="submit" className="bf-btn"><Check size={14} /> Saqlash</button>
				</footer>
			</form>
		</Modal>}
	</div>
}

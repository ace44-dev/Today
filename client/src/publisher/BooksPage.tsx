import { useMemo, useState, type FormEvent } from 'react'
import { BookOpen, Check, ImagePlus, Pencil, Plus, Search, X } from 'lucide-react'

import { usePublisherData, type PublisherBook } from './PublisherDataContext'
import { formatSum } from './orderStatus'

const COLORS = ['#315b52', '#bd623f', '#536b8c', '#b58a40', '#59734e', '#657997', '#8c5e61', '#63848a']

function Cover({ book, image }: { book: PublisherBook; image?: string }) {
	const coverImage = image ?? book.coverImage
	return <span className="pub-book-cover" style={{ '--cover-color': book.coverColor } as React.CSSProperties}>{coverImage ? <img src={coverImage} alt={`${book.title} muqovasi`} /> : <><i className="pub-cover-emblem"><BookOpen size={18} /></i><b>{book.cover.split('\n').map(line => <span key={line}>{line}</span>)}</b><small>TODAY PRESS</small></>}</span>
}

export default function BooksPage() {
	const { books, setBooks } = usePublisherData()
	const [query, setQuery] = useState('')
	const [status, setStatus] = useState<'all' | 'active' | 'inactive'>('all')
	const [editing, setEditing] = useState<PublisherBook | null>(null)
	const [coverImage, setCoverImage] = useState<string | undefined>()

	const visible = useMemo(() => books.filter(book =>
		(status === 'all' || book.active === (status === 'active')) &&
		(`${book.title} ${book.category}`.toLowerCase().includes(query.trim().toLowerCase())),
	), [books, query, status])

	function openBook(book?: PublisherBook) {
		setEditing(book ?? { id: '', title: '', category: '', price: 0, active: true, cover: '', coverColor: COLORS[books.length % COLORS.length] })
		setCoverImage(undefined)
	}

	function saveBook(event: FormEvent<HTMLFormElement>) {
		event.preventDefault()
		if (!editing) return
		const updated = { ...editing, id: editing.id || `book-${Date.now()}`, cover: editing.cover || editing.title.toLocaleUpperCase('uz-UZ'), coverImage: coverImage ?? editing.coverImage }
		setBooks(current => editing.id ? current.map(book => book.id === editing.id ? updated : book) : [updated, ...current])
		setEditing(null)
		setCoverImage(undefined)
	}

	function toggleBook(bookId: string) {
		setBooks(current => current.map(book => book.id === bookId ? { ...book, active: !book.active } : book))
	}

	return <div className="pub-books-page">
		<header className="pub-page-heading"><div><div className="pub-eyebrow"><span /> KATALOG BOSHQARUVI</div><h1>Kitoblar <em>fondi.</em></h1><p>Nashrlarni tartiblang, narxni yangilang va faol holatini belgilang.</p></div><button type="button" className="pub-primary-button" onClick={() => openBook()}><Plus size={16} /> Kitob qo‘shish</button></header>
		<div className="pub-book-stats"><article><small>JAMI NASHR</small><strong>{books.length}</strong><span>Katalogdagi nomlar</span></article><article><small>FAOL</small><strong>{books.filter(book => book.active).length}</strong><span>Buyurtma berish mumkin</span></article><article><small>FAOL EMAS</small><strong>{books.filter(book => !book.active).length}</strong><span>Katalogda yashirilgan</span></article><article className="pub-book-stats-ink"><small>KATALOG QIYMATI</small><strong>{formatSum(books.filter(book => book.active).reduce((sum, book) => sum + book.price, 0))} <i>so‘m</i></strong><span>Bir nusxadan hisoblanganda</span></article></div>
		<section className="pub-panel pub-books-panel"><div className="pub-books-toolbar"><div className="pub-filter-tabs"><button className={status === 'all' ? 'active' : ''} onClick={() => setStatus('all')}>Barchasi <i>{books.length}</i></button><button className={status === 'active' ? 'active' : ''} onClick={() => setStatus('active')}>Faol <i>{books.filter(book => book.active).length}</i></button><button className={status === 'inactive' ? 'active' : ''} onClick={() => setStatus('inactive')}>Faol emas <i>{books.filter(book => !book.active).length}</i></button></div><label className="pub-table-search"><Search size={15} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Kitob yoki tur bo‘yicha izlash" /></label></div>
			<div className="pub-book-grid">{visible.map(book => <article className={`pub-book-card${book.active ? '' : ' inactive'}`} key={book.id}><div className="pub-book-card-top"><Cover book={book} /><button type="button" aria-label={`${book.title} kitobini tahrirlash`} onClick={() => openBook(book)}><Pencil size={15} /></button></div><div className="pub-book-card-body"><span className="pub-book-category">{book.category}</span><h2>{book.title}</h2><strong>{formatSum(book.price)} <i>so‘m</i></strong><div className="pub-book-card-bottom"><span className={`pub-book-active${book.active ? ' on' : ''}`}><i />{book.active ? 'Faol' : 'Faol emas'}</span><button type="button" className="pub-toggle" aria-label={book.active ? 'Kitobni faolsizlantirish' : 'Kitobni faollashtirish'} aria-pressed={book.active} onClick={() => toggleBook(book.id)}><i /></button></div></div></article>)}</div>
			{visible.length === 0 && <div className="pub-empty"><BookOpen size={22} /><strong>Kitob topilmadi</strong><span>Izlash so‘zini yoki filtrni o‘zgartiring.</span></div>}
		</section>
		{editing && <div className="pub-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setEditing(null) }}><section className="pub-modal" role="dialog" aria-modal="true" aria-labelledby="book-modal-title"><header><div><span className="pub-panel-kicker">NASHR MA’LUMOTI</span><h2 id="book-modal-title">{editing.id ? 'Kitobni tahrirlash' : 'Yangi kitob'}</h2></div><button type="button" className="pub-icon-button" aria-label="Yopish" onClick={() => setEditing(null)}><X size={18} /></button></header><form onSubmit={saveBook}><label>Kitob nomi<input required maxLength={140} value={editing.title} onChange={event => setEditing({ ...editing, title: event.target.value })} placeholder="Masalan, Matematika 7-sinf" /></label><div className="pub-form-row"><label>Turkum<input required maxLength={60} value={editing.category} onChange={event => setEditing({ ...editing, category: event.target.value })} placeholder="Darslik, atlas, chet tili" /></label><label>Narxi<input required type="number" min="0" step="1000" value={editing.price || ''} onChange={event => setEditing({ ...editing, price: Number(event.target.value) })} placeholder="68000" /></label></div><label>Muqova rasmi <span className="pub-optional-label">(ixtiyoriy)</span><span className="pub-upload-field"><input type="file" accept="image/*" onChange={event => { const file = event.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = () => setCoverImage(String(reader.result)); reader.readAsDataURL(file) }} /><span><ImagePlus size={17} /> Rasm tanlash</span>{coverImage && <img src={coverImage} alt="Tanlangan muqova" />}</span></label><label>Muqova rangi<div className="pub-color-options">{COLORS.map(color => <button type="button" key={color} aria-label={`Muqova rangi ${color}`} aria-pressed={editing.coverColor === color} className={editing.coverColor === color ? 'selected' : ''} style={{ backgroundColor: color }} onClick={() => setEditing({ ...editing, coverColor: color })} />)}</div></label><label className="pub-modal-active"><input type="checkbox" checked={editing.active} onChange={event => setEditing({ ...editing, active: event.target.checked })} /><span><Check size={13} /></span> Katalogda faol ko‘rinsin</label><footer><button type="button" className="pub-secondary-button" onClick={() => setEditing(null)}>Bekor qilish</button><button type="submit" className="pub-primary-button"><Check size={15} /> Saqlash</button></footer></form></section></div>}
	</div>
}

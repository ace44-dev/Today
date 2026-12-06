import { useEffect, useState } from 'react'
import Reveal from './components/Reveal'
import { assetUrl, getGallery, type GalleryItem } from './services/siteApi'

/** Markaz galereyasi. Superadmin rasm qo'shmaguncha bo'lim ko'rinmaydi. */
export default function GallerySection() {
	const [items, setItems] = useState<GalleryItem[]>([])
	useEffect(() => {
		getGallery().then(setItems).catch(() => undefined)
	}, [])
	if (items.length === 0) return null
	return (
		<section id='gallery' className='scroll-mt-24 bg-paper px-5 py-24 sm:px-8 sm:py-28'>
			<div className='mx-auto max-w-[1400px]'>
				<Reveal>
					<p className='text-[11px] font-extrabold uppercase tracking-[0.24em] text-moss'>Galereya</p>
					<h2 className='mt-4 font-display text-[clamp(1.75rem,4.4vw,3.5rem)] font-bold leading-[1.08] tracking-tight'>
						Markazimizdan <span className='font-serif font-normal italic text-moss'>lavhalar</span>
					</h2>
				</Reveal>
				<div className='mt-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4'>
					{items.map((item, index) => (
						<Reveal key={item.id} delay={(index % 4) * 60}>
							<figure className='overflow-hidden rounded-[1.4rem] border border-line bg-mint'>
								<img src={assetUrl(item.imageUrl)} alt={item.caption || 'Markaz rasmi'} loading='lazy' className='aspect-[4/3] w-full object-cover' />
								{item.caption && <figcaption className='px-4 py-3 text-[12px] font-semibold text-ink/70'>{item.caption}</figcaption>}
							</figure>
						</Reveal>
					))}
				</div>
			</div>
		</section>
	)
}

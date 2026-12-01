import { formatSum } from '../orderStatus'

interface OrdersSummaryProps {
	newCount: number
	copies: number
	value: number
}

/**
 * Operatsion xulosa: asosiy raqam — javob kutayotgan yangi buyurtmalar,
 * qolgan ikkitasi bosmaxona uchun fizik hajm va pul qiymati.
 */
export default function OrdersSummary({
	newCount,
	copies,
	value,
}: OrdersSummaryProps) {
	return (
		<section className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5 rounded-[14px] bg-mint px-5 py-4 sm:px-6 sm:py-5">
			<div className="flex items-end gap-3">
				<span className="font-display text-[42px] leading-none font-semibold tracking-tight text-forest tabular-nums">
					{newCount}
				</span>
				<span className="pb-0.5 text-[12.5px] leading-tight font-semibold text-forest/70">
					Yangi
					<br />
					<span className="font-medium">buyurtma</span>
				</span>
			</div>

			<dl className="flex items-end gap-6 sm:gap-10">
				<div>
					<dt className="text-[10.5px] font-bold tracking-[0.09em] text-forest/50 uppercase">
						Nusxa
					</dt>
					<dd className="mt-1 text-[15px] font-semibold text-forest tabular-nums">
						{copies} ta
					</dd>
				</div>
				<div>
					<dt className="text-[10.5px] font-bold tracking-[0.09em] text-forest/50 uppercase">
						Jami buyurtma qiymati
					</dt>
					<dd className="mt-1 text-[15px] font-semibold text-forest tabular-nums">
						{formatSum(value)} so‘m
					</dd>
				</div>
			</dl>
		</section>
	)
}

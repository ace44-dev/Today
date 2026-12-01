import { formatSum } from '../orderStatus'

interface OrdersSummaryProps {
	newCount: number
	copies: number
	value: number
}

export default function OrdersSummary({ newCount, copies, value }: OrdersSummaryProps) {
	return (
		<section className="pub-summary-strip" aria-label="Yangi buyurtmalar, buyurtma qiymati va nusxalar">
			<article className="pub-summary-cell"><span>Yangi buyurtma</span><strong>{newCount} <i>ta</i></strong></article>
			<article className="pub-summary-cell"><span>Nashr nusxalari</span><strong>{copies} <i>dona</i></strong></article>
			<article className="pub-summary-cell"><span>Buyurtmalar qiymati</span><strong>{formatSum(value)} <i>so‘m</i></strong></article>
		</section>
	)
}

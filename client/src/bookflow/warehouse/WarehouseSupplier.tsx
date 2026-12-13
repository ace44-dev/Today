import SupplierLedger from '../SupplierLedger'
import { useBookflow } from '../useBookflow'

/** Ombor mudiri: nashriyotga qarz va to'lovlar (tipografiya buyurtmalari asosida). */
export default function WarehouseSupplier() {
	const { report } = useBookflow()
	return <SupplierLedger report={report} />
}

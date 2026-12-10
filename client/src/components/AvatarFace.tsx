import { getAdminUser } from '../services/auth'
import { assetUrl } from '../services/siteApi'

/** Profil rasmi bo'lsa shuni, bo'lmasa harf(lar)ni ko'rsatadi. Konteyner `overflow: hidden` bo'lishi kerak. */
export default function AvatarFace({ fallback }: { fallback: string }) {
	const url = getAdminUser()?.avatarUrl
	return url ? <img src={assetUrl(url)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : <>{fallback}</>
}

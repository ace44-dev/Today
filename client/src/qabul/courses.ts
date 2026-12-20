import { useEffect, useState } from 'react'

import { getCourseCatalog, type CatalogCourse } from '../services/courseCatalogApi'

/**
 * Anketadagi kurslar bazadan olinadi (superadmin "Ro'yxatlar"da qo'shadi va o'chiradi).
 * Bir sahifa ochilishida bir marta so'raladi; ro'yxat o'zgarsa `reloadCourseCatalog()` chaqiriladi.
 */
let cache: Promise<CatalogCourse[]> | null = null

export function reloadCourseCatalog() {
	cache = null
}

/** Faol kurslar (tartib: katalog tartibi). */
export function useCourseCatalog() {
	const [courses, setCourses] = useState<CatalogCourse[] | null>(null)
	const [error, setError] = useState('')
	useEffect(() => {
		let active = true
		cache ??= getCourseCatalog()
		cache
			.then(list => { if (active) setCourses(list.filter(course => course.isActive)) })
			.catch((cause: unknown) => {
				cache = null
				if (active) setError(cause instanceof Error ? cause.message : 'Kurslar yuklanmadi.')
			})
		return () => { active = false }
	}, [])
	return { courses, error }
}

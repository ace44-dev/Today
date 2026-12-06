import { useSyncExternalStore } from 'react'

import type { QabulState } from './flowTypes'
import { getQabulState, subscribeQabul } from './qabulStore'

export const useQabul = (): QabulState => useSyncExternalStore(subscribeQabul, getQabulState)

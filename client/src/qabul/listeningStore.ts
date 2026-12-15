/** Listening audiosining qurilmadagi joyi (sahifa yangilansa shu joydan davom etadi). */
export const listeningKeyPrefix = (sittingId: number) => `today_listening_v1_${sittingId}_`
export const listeningKey = (sittingId: number, sectionId: number) => `${listeningKeyPrefix(sittingId)}${sectionId}`

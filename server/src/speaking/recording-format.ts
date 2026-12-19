/** Brauzer yozuvi formatini fayl ichidagi imzo bo'yicha aniqlaydi (kengaytma yoki mijoz aytgan tur ishonchsiz). */
export type RecordingFormat = { ext: 'webm' | 'mp4' | 'ogg' | 'wav' | 'mp3'; mime: string };

/** Chrome/Edge/Firefox: WebM yoki OGG; Safari/iOS: MP4. WAV/MP3 ham qabul qilinadi. Boshqasi (rasm, PDF, skript) rad etiladi. */
export function sniffRecording(buffer: Buffer): RecordingFormat | null {
  if (buffer.length < 12) return null;
  if (buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return { ext: 'webm', mime: 'audio/webm' };
  if (buffer.subarray(0, 4).toString('latin1') === 'OggS') return { ext: 'ogg', mime: 'audio/ogg' };
  if (buffer.subarray(4, 8).toString('latin1') === 'ftyp') return { ext: 'mp4', mime: 'audio/mp4' };
  if (buffer.subarray(0, 4).toString('latin1') === 'RIFF' && buffer.subarray(8, 12).toString('latin1') === 'WAVE') return { ext: 'wav', mime: 'audio/wav' };
  if (buffer.subarray(0, 3).toString('latin1') === 'ID3' || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)) return { ext: 'mp3', mime: 'audio/mpeg' };
  return null;
}

import { useEffect } from 'react';
import { ExternalLink, FileText, X } from 'lucide-react';
import { guideVideo } from '../../lib/guideMedia';
import { assetUrl } from '../../services/siteApi';
import { hasNativeBack, haptic, telegram, useNativeBack } from '../mobile/telegramChrome';
import { hrGuideViewed, type HrGuideItem } from './hrApi';

/** Tashqi havolani Telegram'ning o'z brauzerida (yoki YouTube ilovasida) ochadi; Telegram tashqarisida yangi oynada. */
function openExternal(url: string) {
  const app = telegram();
  if (app?.openLink) app.openLink(url);
  else window.open(url, '_blank', 'noopener');
}

/** Yo'riqnoma to'liq ekranda: video (YouTube ichida yoki fayl), matn, PDF va test tugmasi. Ochilganda "ko'rildi" yoziladi. */
export default function GuideSheet({ token, guide, onClose, onStartTest }: {
  token: string; guide: HrGuideItem; onClose: () => void; onStartTest: (paperId: number) => void;
}) {
  const video = guideVideo(guide.videoUrl);
  useNativeBack(true, onClose);

  useEffect(() => { hrGuideViewed(token, guide.id).catch(() => undefined); }, [token, guide.id]);

  return (
    <div className="hr-sheet light hr-guide" role="dialog" aria-label={guide.title}>
      <div className="hr-sheet-bar">
        {hasNativeBack() ? <span /> : <button className="hr-ghost" onClick={onClose} aria-label="Yopiş"><X size={20} /></button>}
        <span>Yo‘riqnoma</span>
        <span />
      </div>
      <div className="hr-guide-body">
        {video?.kind === 'youtube' && (
          <>
            <div className="hr-guide-video">
              <iframe
                src={video.embed}
                title={guide.title}
                allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
            <button className="hr-guide-link" onClick={() => { haptic.tap(); openExternal(video.watch); }}>
              <ExternalLink size={16} aria-hidden="true" />YouTube'da oçiş
            </button>
          </>
        )}
        {video?.kind === 'file' && (
          <div className="hr-guide-video"><video src={video.src} controls playsInline preload="metadata" /></div>
        )}
        {video?.kind === 'link' && (
          <button className="hr-guide-link" onClick={() => { haptic.tap(); openExternal(video.href); }}>
            <ExternalLink size={16} aria-hidden="true" />Videoni oçiş
          </button>
        )}

        <h2 className="hr-guide-title">{guide.title}</h2>
        {guide.description && <p className="hr-sub">{guide.description}</p>}
        {guide.body && <div className="hr-guide-text">{guide.body}</div>}

        {guide.fileUrl && (
          <button className="hr-guide-link" onClick={() => { haptic.tap(); openExternal(new URL(assetUrl(guide.fileUrl), window.location.origin).href); }}>
            <FileText size={16} aria-hidden="true" />PDF'ni oçiş
          </button>
        )}
      </div>
      {guide.testPaperId && (
        <div className="hr-sheet-foot">
          <button className="hr-go in compact" onClick={() => { haptic.light(); onStartTest(guide.testPaperId as number); }}>
            Testni işlaş{guide.testTitle ? `: ${guide.testTitle}` : ''}
          </button>
        </div>
      )}
    </div>
  );
}

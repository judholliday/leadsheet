import { useState } from 'react';
import { useLeadSheetStore } from '../../store/leadSheetStore';
import { useVoicingStore } from '../../store/voicingStore';
import { encodeShare } from '../../lib/share';
import { NARROW } from '../../hooks/useMediaQuery';

const button =
  'px-3 py-1.5 text-sm whitespace-nowrap bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500';

/** Whether this page is only reachable from this computer, so its links won't open elsewhere. */
const isLocal = () => /^(localhost|127\.|\[::1\]|.*\.local$)/.test(window.location.hostname);

/** Make a link to the open song, and share or copy it. */
export function ShareButton() {
  const [link, setLink] = useState<string | null>(null);

  const share = async () => {
    const sheet = useLeadSheetStore.getState().leadSheet;
    const { selected, custom } = useVoicingStore.getState();
    const url = window.location.origin + window.location.pathname + (await encodeShare(sheet, selected, custom));
    // On a phone, the system share sheet (Messages, WhatsApp, email…).
    if (navigator.share && window.matchMedia(NARROW).matches && !isLocal()) {
      try {
        await navigator.share({ title: sheet.title, text: `${sheet.title} – lead sheet`, url });
        return;
      } catch (err) {
        if ((err as Error).name === 'AbortError') return; // closed the share sheet
      }
    }
    setLink(url);
  };

  return (
    <>
      <button onClick={share} className={`${button} font-semibold`} title="Make a link anyone can open to see and play this song">
        ↗ Share
      </button>
      {link && <ShareDialog link={link} onClose={() => setLink(null)} />}
    </>
  );
}

function ShareDialog({ link, onClose }: { link: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      (document.getElementById('share-link') as HTMLInputElement | null)?.select();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/30" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Share this song"
        className="w-full sm:max-w-md bg-white sm:rounded-lg rounded-t-lg shadow-xl p-4 flex flex-col gap-3"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <h2 className="text-lg font-bold">Share this song</h2>
        <p className="text-sm text-gray-600">
          Anyone with this link can see the song and play it on their phone or computer, and save a copy. The song is
          inside the link, so later changes need a new link.
        </p>
        <input
          id="share-link"
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm text-gray-700"
          aria-label="Share link"
        />
        {isLocal() && (
          <p className="text-xs rounded bg-amber-50 text-amber-800 px-2 py-1.5">
            This copy of the app is running on this computer only, so the link will only open here. Once the app is put
            online, links will open anywhere.
          </p>
        )}
        <div className="flex gap-2">
          <button onClick={copy} autoFocus className="flex-1 px-3 py-2 text-sm font-semibold text-white bg-blue-600 rounded hover:bg-blue-700">
            {copied ? 'Copied ✓' : 'Copy link'}
          </button>
          <a href={link} target="_blank" rel="noopener" className="px-3 py-2 text-sm border border-gray-300 rounded hover:bg-gray-50">
            Preview
          </a>
          <button onClick={onClose} className="px-3 py-2 text-sm border border-gray-300 rounded hover:bg-gray-50">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

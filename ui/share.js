// Hands a generated file or a message to the share sheet of the phone; without one the file is downloaded and the
// message is copied.
import { toast } from './dom.js';

function copy(text) {
  const failed = () => toast('Teilen und Kopieren gehen hier nicht.');
  if (!navigator.clipboard) failed();
  else navigator.clipboard.writeText(text).then(() => toast('Kopiert. Füge es in eine Nachricht ein.'), failed);
}

/** Call inside the tap, with nothing awaited before: iOS ignores it otherwise. */
export function shareText(text) {
  if (!navigator.share) {
    copy(text);
    return;
  }
  navigator.share({ text }).catch((error) => {
    if (error.name !== 'AbortError') copy(text);
  });
}

export async function shareFile(name, content, type) {
  const file = new File([content], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled';
      console.warn('Sharing failed, downloading instead', error);
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'downloaded';
}

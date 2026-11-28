// One microphone for the whole app. iPhones allow one capture at a time: opening the
// microphone a second time (say, to record story time while Hearth is listening) can
// silence the first. So everything that needs the microphone borrows a copy of one
// shared stream, and the microphone is switched off as soon as nothing is using it.

let base = null, opening = null, users = 0;

const live = s => s && s.getAudioTracks().some(t => t.readyState === 'live');

async function baseStream() {
  if (live(base)) return base;
  opening ||= navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    .then(s => { base = s; return s; })
    .finally(() => { opening = null; });
  return opening;
}

/**
 * Borrow the microphone. Returns { stream, close }: always call close() when done.
 * Throws like getUserMedia when the parent says no or there is no microphone.
 */
export async function openMic() {
  const s = await baseStream();
  users++;
  const copy = new MediaStream(s.getAudioTracks().map(t => t.clone()));
  let closed = false;
  return {
    stream: copy,
    close() {
      if (closed) return;
      closed = true;
      copy.getTracks().forEach(t => t.stop());
      users = Math.max(0, users - 1);
      // Switch the microphone off when nothing is using it, so the phone's mic light goes out.
      if (!users && base) { base.getTracks().forEach(t => t.stop()); base = null; }
    },
  };
}

/** How many parts of the app are using the microphone (for tests). */
export const micUsers = () => users;

// The store apps.
//
// Android (Google Play) runs Hearth inside Chrome itself (a Trusted Web Activity), so
// everything works exactly as on the website and nothing here is used.
//
// iPhone (App Store) wraps the same files in a small native shell (Capacitor). A few
// things go through iOS instead of the browser: sharing and saving files, and the
// daily bedtime reminder. Each one falls back to the web way if anything goes wrong.

export const isNative = () => !!(typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.());

let pluginsP = null;
function plugins() {
  // The native shell's own small library, bundled into the iPhone build only.
  pluginsP ||= import('../vendor/capacitor/core.js').then(core => ({
    Share: core.registerPlugin('Share'),
    Filesystem: core.registerPlugin('Filesystem'),
    LocalNotifications: core.registerPlugin('LocalNotifications'),
  }));
  return pluginsP;
}

const toBase64 = blob => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(',')[1] || '');
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});

/** A plain file name: letters, digits, dots and dashes only. */
const safeName = name => String(name).replace(/[^\w.-]+/g, '-').slice(0, 80) || 'hearth-file';

/**
 * Share or save a file through iOS's share sheet. Resolves true when the sheet was shown
 * (whatever the parent chose), false when the native way isn't available.
 */
export async function nativeShareFile(blob, name, { title = '', text = '' } = {}) {
  if (!isNative()) return false;
  try {
    const { Filesystem, Share } = await plugins();
    const { uri } = await Filesystem.writeFile({ path: safeName(name), data: await toBase64(blob), directory: 'CACHE' });
    await Share.share({ title, text: text || undefined, files: [uri], dialogTitle: title || undefined });
    return true;
  } catch (e) {
    return /cancel/i.test(String(e?.message || e));   // the parent closed the sheet: that's fine
  }
}

/** Share some text (feedback) through iOS's share sheet. */
export async function nativeShareText(title, text) {
  if (!isNative()) return false;
  try { const { Share } = await plugins(); await Share.share({ title, text }); return true; }
  catch (e) { return /cancel/i.test(String(e?.message || e)); }
}

// ---- daily bedtime reminder (iPhone app): a notification scheduled on the phone ----
const REMINDER_ID = 4210;

/** Turn on the daily reminder at "HH:MM". Resolves true when scheduled. */
export async function setNativeReminder(hhmm, { title, body }) {
  if (!isNative()) return false;
  try {
    const { LocalNotifications } = await plugins();
    const perm = await LocalNotifications.requestPermissions();
    if (perm?.display !== 'granted') return false;
    const [hour, minute] = String(hhmm || '19:30').split(':').map(Number);
    await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] }).catch(() => {});
    await LocalNotifications.schedule({ notifications: [{ id: REMINDER_ID, title, body, schedule: { on: { hour, minute }, repeats: true, allowWhileIdle: true } }] });
    return true;
  } catch { return false; }
}

export async function clearNativeReminder() {
  if (!isNative()) return;
  try { const { LocalNotifications } = await plugins(); await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] }); } catch { /* ignore */ }
}

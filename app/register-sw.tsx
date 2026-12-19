'use client';
import { useEffect, useState } from 'react';

const CACHE_PREFIX = 'bagan-guide-';
const EXPECTED_CACHE = 'bagan-guide-v10';

async function checkCacheReady() {
  if (!('caches' in window)) return false;
  const keys = await caches.keys();
  const cacheName = keys.includes(EXPECTED_CACHE) ? EXPECTED_CACHE : keys.find(key => key.startsWith(CACHE_PREFIX));
  if (!cacheName) return false;
  const cache = await caches.open(cacheName);
  const [home, data] = await Promise.all([cache.match('/'), cache.match('/api/bagan')]);
  if (!home || !data) return false;
  const html = await home.text();
  const assets = Array.from(html.matchAll(/(?:src|href)="(\/_next\/static\/[^"?]+(?:\?[^\"]*)?)"/g), match => match[1]);
  const cachedAssets = await Promise.all(Array.from(new Set(assets)).map(asset => cache.match(asset)));
  return assets.length > 0 && cachedAssets.every(Boolean);
}

export function RegisterSW() {
  const [status, setStatus] = useState<'checking' | 'ready' | 'pending' | 'insecure'>('checking');
  const [updated, setUpdated] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV === 'development') {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistrations().then(registrations =>
          registrations.filter(registration => registration.scope.startsWith(location.origin)).forEach(registration => registration.unregister())
        );
      }
      return;
    }
    if (!window.isSecureContext || !('serviceWorker' in navigator)) {
      setStatus('insecure');
      return;
    }

    let cancelled = false;
    const hadController = Boolean(navigator.serviceWorker.controller);
    const onControllerChange = () => {
      if (!cancelled && hadController) setUpdated(true);
      checkCacheReady().then(ok => { if (!cancelled) setStatus(ok ? 'ready' : 'pending'); }).catch(() => {});
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    navigator.serviceWorker.register('/sw.js').then(async registration => {
      registration.update().catch(() => {});
      await navigator.serviceWorker.ready;
      const ok = await checkCacheReady();
      if (!cancelled) setStatus(ok ? 'ready' : 'pending');
    }).catch(() => { if (!cancelled) setStatus('pending'); });

    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, []);

  if (process.env.NODE_ENV === 'development') return null;

  const statusText =
    status === 'ready' ? '✓ အခြေခံစာမျက်နှာနှင့် နေရာဒေတာ offline သိမ်းပြီး (v10)' :
    status === 'insecure' ? 'HTTPS ဖြင့် ဖွင့်မှသာ ဖုန်းတွင် Offline/Install နှင့် GPS စမ်းနိုင်မည်' :
    status === 'checking' ? 'Offline သိမ်းဆည်းမှု စစ်ဆေးနေသည်…' :
    'Offline သိမ်းဆည်းမှု မပြီးသေးပါ';

  return <div className="install-status" role="status">
    <span>{statusText}{updated && <> · <button type="button" className="underline font-semibold" onClick={() => location.reload()}>ဒေတာအသစ် ပြန်ဖွင့်ရန်</button></>}</span>
    <details>
      <summary>ဖုန်းမှာ app ထည့်ရန်</summary>
      <p>Android Chrome: ⋮ → Install app / ပင်မမျက်နှာပြင်သို့ ထည့်ရန်။ iPhone Safari: Share (□↑) → Add to Home Screen။ ထည့်ပြီးနောက် အင်တာနက်ဖွင့်ထားချိန် တစ်ကြိမ်ဖွင့်ပြီး ✓ Offline သိမ်းပြီး ပေါ်မှ Airplane Mode စမ်းပါ။</p>
    </details>
  </div>;
}

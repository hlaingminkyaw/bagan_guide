'use client';
import { useEffect, useState } from 'react';
export function RegisterSW() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV === 'development') {
      navigator.serviceWorker.getRegistrations().then(registrations =>
        registrations.filter(registration => registration.scope.startsWith(location.origin)).forEach(registration => registration.unregister())
      );
      return;
    }
    navigator.serviceWorker.register('/sw.js').then(async () => {
      await navigator.serviceWorker.ready;
      const cache = await caches.open('bagan-guide-v5');
      const [home, data] = await Promise.all([cache.match('/'), cache.match('/api/bagan')]);
      if (!home || !data) { setReady(false); return; }
      const html = await home.text();
      const assets = Array.from(html.matchAll(/(?:src|href)="(\/_next\/static\/[^"?]+(?:\?[^\"]*)?)"/g), match => match[1]);
      const cachedAssets = await Promise.all(assets.map(asset => cache.match(asset)));
      setReady(assets.length > 0 && cachedAssets.every(Boolean));
    }).catch(() => setReady(false));
  }, []);
  if (process.env.NODE_ENV === 'development') return null;
  return <div className="install-status"><span>{ready ? '✓ အခြေခံစာမျက်နှာနှင့် နေရာဒေတာ offline သိမ်းပြီး' : 'Offline သိမ်းဆည်းမှု မပြီးသေးပါ'}</span><details><summary>ဖုန်းမှာ app ထည့်ရန်</summary><p>Android Chrome: ⋮ → ပင်မမျက်နှာပြင်သို့ ထည့်ရန်။ iPhone Safari: Share → Add to Home Screen။ ထည့်ပြီးနောက် အင်တာနက်ဖွင့်ထားချိန် တစ်ကြိမ်ဖွင့်ပါ။</p></details></div>;
}

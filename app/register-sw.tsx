'use client';
import { useEffect, useState } from 'react';

export function RegisterSW() {
  const [updated, setUpdated] = useState(false);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV === 'development') {
      navigator.serviceWorker.getRegistrations().then(registrations =>
        registrations.filter(registration => registration.scope.startsWith(location.origin)).forEach(registration => registration.unregister())
      );
      return;
    }
    if (!window.isSecureContext) return;

    let cancelled = false;
    const hadController = Boolean(navigator.serviceWorker.controller);
    const onControllerChange = () => {
      if (!cancelled && hadController) setUpdated(true);
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    navigator.serviceWorker.register('/sw.js').then(registration => {
      registration.update().catch(() => {});
    }).catch(() => {});

    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, []);

  if (process.env.NODE_ENV === 'development' || !updated) return null;

  return <div className="install-status" role="status">
    <span>အချက်အလက်အသစ် ရရှိပါပြီ · <button type="button" className="underline font-semibold" onClick={() => location.reload()}>ပြန်ဖွင့်ရန်</button></span>
  </div>;
}

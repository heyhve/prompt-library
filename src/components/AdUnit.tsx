import { useEffect, useRef } from 'react';

const client = 'ca-pub-6558224888596733';

declare global {
  interface Window {
    adsbygoogle?: object[];
  }
}

export function AdUnit() {
  const requested = useRef(false);
  useEffect(() => {
    if (requested.current) return;
    requested.current = true;
    if (!document.getElementById('adsense')) {
      const script = document.createElement('script');
      script.id = 'adsense';
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + client;
      document.head.appendChild(script);
    }
    (window.adsbygoogle ??= []).push({});
  }, []);

  return (
    <ins className="adsbygoogle block min-h-[90px] w-full"
      data-ad-client={client} data-ad-test="on" data-ad-slot="5708878820"
      data-ad-format="auto" data-full-width-responsive="true" />
  );
}

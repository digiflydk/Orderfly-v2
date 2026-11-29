'use client';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { PrinterManufacturer } from '@/lib/printing/models';

// Test (pilot) and live device paths per server-polled protocol.
const protocols = {
  star: { test: 'cloudprnt-pilot', live: 'cloudprnt', name: 'CloudPRNT' },
  epson: { test: 'epson-sdp-pilot', live: 'epson-sdp', name: 'Server Direct Print' },
} as const;

/** Nonsecret setup information remains available after activation/rotation. */
export function PrinterPilotAddress({ scope, manufacturer, showUsername = true }: {
  scope: Readonly<{ brandId: string; locationId: string; printerId: string }>; manufacturer: PrinterManufacturer; showUsername?: boolean;
}) {
  const [base, setBase] = useState(''), [message, setMessage] = useState('');
  const protocol = protocols[manufacturer];
  const address = (path: string) => base && `${base}/api/${path}/${[scope.brandId, scope.locationId, scope.printerId].map(encodeURIComponent).join('/')}`;
  const url = address(protocol.test), orderUrl = address(protocol.live);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    setBase(window.location.protocol === 'https:' ? window.location.origin : '');
    setMessage('');
  }, [scope.brandId, scope.locationId, scope.printerId]);
  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); if (mounted.current) setMessage('Printeradressen er kopieret. Adgangskoden skal indtastes separat.'); }
    catch { if (mounted.current) setMessage('Markér og kopiér printeradressen fra feltet.'); }
  }
  return <div className="space-y-2">
    {showUsername && <p className="text-sm">Brugernavn: <code>orderfly</code></p>}
    {url ? <><label className="block text-sm">Test URL<input aria-label={`${protocol.name}-pilotadresse`} readOnly value={url} className="block border rounded w-full px-2 py-1" onFocus={event => event.target.select()} /></label>
      <Button variant="outline" onClick={() => void copy(url)}>Kopiér Test URL</Button>
      <p className="text-sm">Test URL bruges til valgfrit testprint.</p>
      <label className="block text-sm">Live URL<input aria-label={`${protocol.name}-ordre-adresse`} readOnly value={orderUrl} className="block border rounded w-full px-2 py-1" onFocus={event => event.target.select()} /></label>
      <Button variant="outline" onClick={() => void copy(orderUrl)}>Kopiér Live URL</Button>
      <p className="text-xs text-muted-foreground">Live URL er klar til opsætning. Ordreprint kræver aktivering af autoprint. En testbon er ikke nødvendig.</p></>
      : <p className="text-sm">Åbn administrationen via HTTPS for at få den sikre printeradresse.</p>}
    {manufacturer === 'epson' && <section aria-label="Opsætning i Epson Web Config" className="rounded-md border p-3 text-sm">
      <h3 className="font-semibold">Opsætning i printerens Web Config</h3>
      <ol className="mt-1 list-decimal space-y-1 pl-5">
        <li>Åbn printerens IP-adresse i en browser, og log ind i Web Config.</li>
        <li>Under Device Admin: sæt Device ID til <code>local_printer</code>.</li>
        <li>Gå til TM-i Settings → Services → Server Direct Print, og vælg Enable.</li>
        <li>Server 1 URL: indsæt Test URL eller Live URL ovenfor. Interval: 5 sekunder.</li>
        <li>Slå Basic-godkendelse til med ID <code>orderfly</code> og Orderfly-adgangskoden som password. Gem indstillingerne.</li>
      </ol>
    </section>}
    {message && <p role="status">{message}</p>}
  </div>;
}

/** Supported printer hardware. Client-safe: no server or Node imports. */
export const PRINTER_MANUFACTURERS = ['star', 'epson'] as const;
export const PRINTER_MODELS = ['mc-print2', 'mc-print3', 'tm-m30ii', 'tm-m30iii'] as const;
export const PRINTER_TRANSPORTS = ['cloudprnt-http', 'cloudprnt-mqtt', 'epson-sdp'] as const;
export type PrinterManufacturer = typeof PRINTER_MANUFACTURERS[number];
export type PrinterModel = typeof PRINTER_MODELS[number];
export type PrinterTransport = typeof PRINTER_TRANSPORTS[number];
export type PaperWidthMm = 58 | 80;

export const printerManufacturerOf = (model: PrinterModel): PrinterManufacturer =>
  model.startsWith('tm-') ? 'epson' : 'star';

/** Paper widths each model prints with the shared 203 dpi layout (384/576 dots). */
export function printerModelSupportsWidth(model: PrinterModel, paperWidthMm: number): boolean {
  if (model === 'mc-print2') return paperWidthMm === 58;
  if (printerManufacturerOf(model) === 'epson') return paperWidthMm === 80;
  return paperWidthMm === 58 || paperWidthMm === 80;
}

/** Whether manufacturer, model, transport and width form supported hardware. */
export function supportedPrinterProfile(p: { manufacturer: string; model: string; transport: string; paperWidthMm: number }): boolean {
  if (!(PRINTER_MODELS as readonly string[]).includes(p.model)) return false;
  const model = p.model as PrinterModel;
  if (p.manufacturer !== printerManufacturerOf(model) || !printerModelSupportsWidth(model, p.paperWidthMm)) return false;
  if (p.manufacturer === 'epson') return p.transport === 'epson-sdp';
  return p.transport === 'cloudprnt-http' || (p.transport === 'cloudprnt-mqtt' && model !== 'mc-print2');
}

/** The printer fetches its jobs from Orderfly over HTTPS (Star CloudPRNT HTTP or
 * Epson Server Direct Print). Only these transports receive automatic or manual output. */
export const serverPolledOutput = (p: { manufacturer: string; transport: string }): boolean =>
  (p.manufacturer === 'star' && p.transport === 'cloudprnt-http')
  || (p.manufacturer === 'epson' && p.transport === 'epson-sdp');

/** The transport used when a printer is connected through the simple setup flow. */
export const defaultPrinterTransport = (model: PrinterModel): PrinterTransport =>
  printerManufacturerOf(model) === 'epson' ? 'epson-sdp' : 'cloudprnt-http';

export const PRINTER_MODEL_LABELS: Readonly<Record<PrinterModel, string>> = {
  'mc-print2': 'Star mC-Print2', 'mc-print3': 'Star mC-Print3',
  'tm-m30ii': 'Epson TM-m30II', 'tm-m30iii': 'Epson TM-m30III',
};
export const PRINTER_TRANSPORT_LABELS: Readonly<Record<PrinterTransport, string>> = {
  'cloudprnt-http': 'CloudPRNT HTTP', 'cloudprnt-mqtt': 'CloudPRNT MQTT', 'epson-sdp': 'Epson Server Direct Print',
};
export const PRINTER_MANUFACTURER_LABELS: Readonly<Record<PrinterManufacturer, string>> = {
  star: 'Star Micronics', epson: 'Epson',
};

export type PrinterProfile = { model: PrinterModel; transport: PrinterTransport; paperWidthMm: PaperWidthMm };
/** After a model change, width and transport fall back to what the model supports. */
export function fitPrinterProfile(p: PrinterProfile): PrinterProfile {
  const paperWidthMm = printerModelSupportsWidth(p.model, p.paperWidthMm) ? p.paperWidthMm : p.paperWidthMm === 80 ? 58 : 80;
  const supported = supportedPrinterProfile({ ...p, paperWidthMm, manufacturer: printerManufacturerOf(p.model) });
  return { model: p.model, paperWidthMm, transport: supported ? p.transport : defaultPrinterTransport(p.model) };
}
export const manufacturerModels = (manufacturer: PrinterManufacturer) => PRINTER_MODELS.filter(model => printerManufacturerOf(model) === manufacturer);

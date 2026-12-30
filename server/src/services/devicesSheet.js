import { exportData } from '../excel.js';
import { collectDevicesData, getInvoiceNumber } from './requestService.js';

const SHEET_NAME = 'الأجهزة';
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const HEADER_ROW = [
  'رقم طلب الصرف\\العميل',
  'id',
  'الكرتونة',
  'رقم التسلسل',
  'الشريحة',
  'الكارت',
  'الأسم',
  'رقم الفاتورة',
  'المدة',
  'SKU',
  'الموديل',
  'التحميل',
];

function deviceRow(requestId, request, device) {
  const serial = String(device.DecoderSerialNo || device.id || device.ID || '');
  const isActivated = Boolean((request.activation_data || {})[serial]);
  return [
    requestId,
    device.ID || device.id || '',
    device.CartonSerialNo || '',
    serial,
    device.ChipSerialNo || '',
    device.CardSerialNo || '',
    request.name || '',
    getInvoiceNumber(request) || '',
    device.duration || '',
    device.sku || '',
    device.Model_name || '',
    isActivated ? 'محمل' : 'غير محمل',
  ];
}

// Returned devices are left out of the sheet.
export const heldDevices = (request) => collectDevicesData(request).filter((device) => !device.returned);

// `entries` is a list of [requestId, request] pairs.
export function sendDevicesSheet(res, fileName, entries) {
  const deviceRows = entries.flatMap(([requestId, request]) =>
    heldDevices(request).map((device) => deviceRow(requestId, request, device)),
  );
  res.setHeader('Content-Type', XLSX_TYPE);
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`);
  res.send(exportData([HEADER_ROW, ...deviceRows], SHEET_NAME));
}

import { REQUEST_SOURCE_DISBURSEMENT, REQUEST_SOURCE_CUSTOMER, REQUEST_SOURCE_ALL } from '../config.js';
import { normalizeName } from '../dataManager.js';
import { getInvoiceNumber, collectInvoiceImages } from './requestService.js';
import { heldDevices } from './devicesSheet.js';

// The report reads data only through this file, so a database move changes only this file.

const typeFor = (source) => (source === REQUEST_SOURCE_CUSTOMER ? 'عميل' : 'وكيل');

const isSameName = (firstName, secondName) => normalizeName(firstName) === normalizeName(secondName);

const sumQuantity = (lineItems) =>
  lineItems.reduce((total, lineItem) => total + (Number(lineItem.count) || 0), 0);

export function listBeneficiaries(dm, source) {
  const sources =
    source === REQUEST_SOURCE_ALL ? [REQUEST_SOURCE_DISBURSEMENT, REQUEST_SOURCE_CUSTOMER] : [source];
  const found = new Map();
  for (const currentSource of sources) {
    for (const [, request] of dm.iterRequests(currentSource)) {
      const name = String(request.name || '').trim();
      if (name) found.set(`${currentSource}|${normalizeName(name)}`, { name, source: currentSource });
    }
  }
  return [...found.values()].sort((first, second) => first.name.localeCompare(second.name, 'ar'));
}

function groupItemsByType(requests) {
  const totals = new Map();
  for (const lineItem of requests.flatMap((request) => request.items || [])) {
    const type = String(lineItem.device_type || '').trim() || '—';
    totals.set(type, (totals.get(type) || 0) + sumQuantity([lineItem]));
  }
  return [...totals].map(([type, quantity]) => ({ type, quantity }));
}

// A return is stored either as a returns[] entry or in returned_devices[].
function requestReturnIds(request) {
  const fromReturnScreen = (request.returns || []).flatMap((entry) => entry.device_ids || []);
  const fromRequest = (request.returned_devices || []).map((device) => device.ID);
  return [...fromReturnScreen, ...fromRequest];
}

const requestDefectIds = (request) => (request.defects || []).flatMap((entry) => entry.device_ids || []);

// Return and defect records also hold devices that were never tied to a request.
function recordDeviceIds(records, name, source) {
  return records
    .filter((record) => isSameName(record.name, name) && record.beneficiary_type === typeFor(source))
    .flatMap((record) => record.device_ids || []);
}

function summarize(requests, returnIds, defectIds) {
  const lineItems = requests.flatMap((request) => request.items || []);
  const hasInvoice = (request) => getInvoiceNumber(request) || collectInvoiceImages(request).length;
  return {
    totalItems: lineItems.length,
    totalQuantity: sumQuantity(lineItems),
    totalInvoices: requests.filter(hasInvoice).length,
    totalShipments: requests.filter((request) => request.shipment_id).length,
    totalReturned: new Set(returnIds.map(String)).size,
    totalDefects: new Set(defectIds.map(String)).size,
  };
}

function buildProfile(dm, requests, name, source) {
  const contact = dm.findContact(name, source)?.[1];
  const newestFirst = [...requests].reverse();
  const pick = (key) => contact?.[key] || newestFirst.find((request) => request[key])?.[key] || '';
  return {
    name,
    phone: pick('phone'),
    region: pick('region'),
    receiver: pick('receiver'),
    type: contact?.type || pick('beneficiary_type') || typeFor(source),
  };
}

// Oldest first.
export function findRequestsByName(dm, name, source) {
  return dm
    .iterRequests(source)
    .filter(([, request]) => isSameName(request.name, name))
    .sort(([, first], [, second]) => String(first.created_at).localeCompare(String(second.created_at)));
}

export function buildBeneficiaryReport(dm, name, source) {
  const entries = findRequestsByName(dm, name, source);
  if (!entries.length) return null;
  const requests = entries.map(([, request]) => request);
  const returnRecordIds = recordDeviceIds(dm.listReturnRequests(), name, source);
  const defectRecordIds = recordDeviceIds(dm.listDefectRequests(), name, source);
  const returnIds = [...requests.flatMap(requestReturnIds), ...returnRecordIds];
  const defectIds = [...requests.flatMap(requestDefectIds), ...defectRecordIds];
  return {
    profile: { ...buildProfile(dm, requests, name, source), createdAt: requests[0].created_at },
    summary: { totalOrders: requests.length, ...summarize(requests, returnIds, defectIds) },
    items: groupItemsByType(requests),
    requestIds: entries.map(([requestId]) => requestId).reverse(),
    owner: { name, source },
    hasDevices: requests.some((request) => heldDevices(request).length),
  };
}

export function buildRequestReport(dm, requestId) {
  const found = dm.findRequest(requestId);
  if (!found) return null;
  const [source, request] = found;
  return {
    owner: { name: String(request.name || '').trim(), source },
    summary: summarize([request], requestReturnIds(request), requestDefectIds(request)),
  };
}

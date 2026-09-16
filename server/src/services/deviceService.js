import { INVENTORY_STORAGE_RETURN, STATUS_DISPATCHED } from '../config.js';
import { parseReqId } from './requestService.js';
import { t as defaultT } from '../i18n.js';

export class DeviceService {
  constructor(dm) {
    this.dm = dm;
  }

  saveDevicesAndInventory(reqId, devicesData, storageId = null, t = defaultT) {
    reqId = parseReqId(reqId);
    if (!reqId || !this.dm.requestExists(reqId)) {
      throw new Error(t('errors.requestNotFound'));
    }
    if (!devicesData || !devicesData.length) {
      throw new Error(t('errors.noDeviceNumbers'));
    }

    // Defensive de-dup: collapse repeat IDs within the incoming payload
    // itself (e.g. a double-click or a stale-state re-add on the client
    // sending the same device more than once in one request), then drop
    // anything already saved on this request from an earlier call.
    const seenIncoming = new Set();
    devicesData = devicesData.filter((d) => {
      if (!d.ID || seenIncoming.has(d.ID)) return false;
      seenIncoming.add(d.ID);
      return true;
    });
    const alreadySaved = new Set(
      (this.dm.getRequest(reqId).devices_data || []).map((d) => d.ID),
    );
    devicesData = devicesData.filter((d) => !alreadySaved.has(d.ID));
    if (!devicesData.length) {
      throw new Error(t('errors.devicesAlreadySaved'));
    }

    // Everything dispatched from this screen — carton-imported or scanned
    // in one at a time by barcode — now comes from a single storage: the
    // one picked on the devices screen's radio buttons. Removal only
    // touches that storage, whatever it is (no more hardcoding مخزن خدمة
    // العملاء for the barcode/individual path).
    const selectedSid = this.dm._normalizeStorageId(storageId);
    const removed = this.dm.removeInventoryItems(devicesData, selectedSid);

    const req = this.dm.getRequest(reqId);
    req.devices_data = [...(req.devices_data || []), ...devicesData];
    req.devices_serials = req.devices_data.map(
      (d) => d.DecoderSerialNo || d.id || '',
    );
    req.devices_confirmed = true;
    req.status = STATUS_DISPATCHED;
    req.devices_confirmed_at = new Date().toISOString();
    req.inventory_storage = selectedSid;
    this.dm.recordCustomerDevices(req.name, devicesData, { req_id: reqId });
    req.customer_devices_recorded = true;
    this.dm.saveRequest(reqId);

    const summaryParts = [t('summary.devicesSaved', { count: devicesData.length })];
    if (removed)
      summaryParts.push(
        t('summary.deductedFrom', {
          storage: t('storage.' + selectedSid),
          count: removed,
        }),
      );
    const logDetail = removed
      ? `خصم من ${this.dm.getStorageLabel(selectedSid)}: ${removed}`
      : 'بدون خصم من المخزون';
    this.dm.log.logOperation(
      'save_devices',
      `حفظ ${devicesData.length} جهاز للطلب ${reqId} | ${logDetail}`,
    );
    this.dm.syncCustomerDevicesFile(req.name);

    return [req, summaryParts.join('\n')];
  }

  deductFinancialBalance(reqId, devicesData = null, t = defaultT) {
    reqId = parseReqId(reqId);
    if (!reqId || !this.dm.requestExists(reqId)) {
      throw new Error(t('errors.requestNotFound'));
    }

    const req = this.dm.getRequest(reqId);
    if (req.financial_deducted) {
      throw new Error(t('errors.financialAlreadyDeducted'));
    }

    const items = devicesData && devicesData.length ? devicesData : req.devices_data || [];
    if (!items.length) {
      throw new Error(t('errors.noDevicesToDeduct'));
    }

    let financialDeducted = 0;
    let financialSkipped = 0;
    const financialErrors = [];

    for (const device of items) {
      const serials = [
        device.DecoderSerialNo,
        device.ChipSerialNo,
        device.CartonSerialNo,
        device.CardSerialNo,
        device.id,
      ];
      let deducted = false;
      for (const serial of serials) {
        if (!serial) continue;
        const record = this.dm.findRecordBySerial(String(serial));
        if (record) {
          const [success, message] = this.dm.deductFromRecord(record.record_id, 1.0, t);
          if (success) {
            financialDeducted += 1;
            deducted = true;
            break;
          }
          financialErrors.push(`${serial}: ${message}`);
          deducted = true;
          break;
        }
      }
      if (!deducted) financialSkipped += 1;
    }

    req.financial_deducted = true;
    req.financial_deducted_at = new Date().toISOString();
    this.dm.saveRequest(reqId);

    this.dm.log.logOperation(
      'deduct_financial',
      `خصم رصيد ${financialDeducted} جهاز للطلب ${reqId}`,
    );

    let summary = `${t('summary.financialDeducted', { count: financialDeducted })}\n${t(
      'summary.financialNoRecord',
      { count: financialSkipped },
    )}`;
    if (financialErrors.length)
      summary += '\n' + t('summary.financialErrors') + '\n' + financialErrors.slice(0, 5).join('\n');
    return [req, summary];
  }

  returnDevices(reqId, deviceIds, notes = '', t = defaultT) {
    reqId = parseReqId(reqId);
    if (!reqId || !this.dm.requestExists(reqId)) {
      throw new Error(t('errors.requestNotFound'));
    }
    const ids = (deviceIds || []).filter(Boolean);
    if (!ids.length) {
      throw new Error(t('errors.noDevicesToReturn'));
    }

    const req = this.dm.getRequest(reqId);
    const currentDevices = req.devices_data || [];
    const idSet = new Set(ids.map(String));
    const returned = currentDevices.filter((d) => idSet.has(String(d.ID)));
    if (!returned.length) {
      throw new Error(t('errors.devicesNotInRequest'));
    }
    const remaining = currentDevices.filter((d) => !idSet.has(String(d.ID)));

    const returnSid = this.dm._normalizeStorageId(INVENTORY_STORAGE_RETURN);
    const returnedAt = new Date().toISOString();
    const returnedRecords = returned.map((d) => ({
      ...d,
      returned_at: returnedAt,
      return_notes: notes || '',
    }));

    req.devices_data = remaining;
    req.devices_serials = remaining.map((d) => d.DecoderSerialNo || d.id || '');
    req.returned_devices = [...(req.returned_devices || []), ...returnedRecords];
    this.dm.saveRequest(reqId);

    this.dm.addInventoryItems(returned, returnSid);

    this.dm.log.logOperation(
      'return_devices',
      `إرجاع ${returned.length} جهاز من الطلب ${reqId} إلى ${this.dm.getStorageLabel(returnSid)}`,
    );
    this.dm.syncCustomerDevicesFile(req.name);

    const summary = t('summary.devicesReturned', {
      count: returned.length,
      storage: t('storage.' + returnSid),
    });
    return [req, summary];
  }

  confirmDispatch(reqId, devicesData, storageId = null, t = defaultT) {
    const [, summaryDevices] = this.saveDevicesAndInventory(reqId, devicesData, storageId, t);
    const [, summaryFinancial] = this.deductFinancialBalance(reqId, devicesData, t);
    return [`${summaryDevices}\n${summaryFinancial}`];
  }
}

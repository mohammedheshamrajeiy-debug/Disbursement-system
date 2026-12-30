import { Router } from 'express';
import { REQUEST_SOURCE_ALL, REQUEST_SOURCE_DISBURSEMENT, REQUEST_SOURCE_CUSTOMER } from '../config.js';
import {
  listBeneficiaries,
  buildBeneficiaryReport,
  buildRequestReport,
  findRequestsByName,
} from '../services/reportService.js';
import { sendDevicesSheet } from '../services/devicesSheet.js';

const VALID_SOURCES = [REQUEST_SOURCE_ALL, REQUEST_SOURCE_DISBURSEMENT, REQUEST_SOURCE_CUSTOMER];
const toSource = (value) => (VALID_SOURCES.includes(value) ? value : REQUEST_SOURCE_ALL);

function sendReport(req, res, report) {
  if (!report) return res.status(404).json({ error: req.t('errors.requestNotFound') });
  return res.json(report);
}

// Characters that are not allowed in a file name.
const toFileName = (name) => `${name.replace(/[\\/:*?"<>|']/g, '_').trim()}.xlsx`;

export function reportRoutes(dm) {
  const router = Router();

  router.get('/beneficiaries', (req, res) => {
    res.json({ beneficiaries: listBeneficiaries(dm, toSource(req.query.source)) });
  });

  router.get('/beneficiary', (req, res) => {
    const name = String(req.query.name || '');
    const source = toSource(req.query.source);
    const isSingleSource = source !== REQUEST_SOURCE_ALL;
    sendReport(req, res, isSingleSource ? buildBeneficiaryReport(dm, name, source) : null);
  });

  router.get('/beneficiary/devices.xlsx', (req, res) => {
    const name = String(req.query.name || '').trim();
    const source = toSource(req.query.source);
    const entries = source === REQUEST_SOURCE_ALL ? [] : findRequestsByName(dm, name, source);
    if (!entries.length) return res.status(404).json({ error: req.t('errors.requestNotFound') });
    sendDevicesSheet(res, toFileName(name), entries);
  });

  router.get('/requests/:id', (req, res) => {
    sendReport(req, res, buildRequestReport(dm, req.params.id));
  });

  return router;
}

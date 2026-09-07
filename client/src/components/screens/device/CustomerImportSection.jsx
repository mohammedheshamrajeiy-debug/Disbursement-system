import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, Modal } from "../../ui.jsx";
import { DeviceBrowseTable } from "./DeviceTables.jsx";
import { exportCsv } from "../../../utils.js";

export default function CustomerImportSection({
  custQuery,
  setCustQuery,
  addCustSelected,
  custSel,
  setCustSel,
  filteredCust,
  customerName,
  invoiceNumber,
  toggle,
  storageId,
  scanCode,
  setScanCode,
  addScannedItem,
}) {
  const { t } = useTranslation();
  const [browseOpen, setBrowseOpen] = useState(false);
  const rows = filteredCust.map((r) => ({
    ...r,
    customer_name: customerName,
    invoice_number: invoiceNumber,
  }));
  const storageLabel = t(`storage.${storageId}`);

  function handleAddSelected() {
    addCustSelected();
    setBrowseOpen(false);
  }

  return (
    <Card title={t("customerImport.title", { storage: storageLabel })}>
      <div className="form-row">
        <div className="field" style={{ flex: 1, minWidth: 200 }}>
          <label>{t("customerImport.barcodeLabel")}</label>
          <input
            value={scanCode}
            onChange={(e) => setScanCode(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addScannedItem()}
            autoFocus
          />
        </div>
        <button className="btn btn-primary" onClick={addScannedItem}>
          {t("customerImport.add")}
        </button>
        <button className="btn" type="button" onClick={() => setBrowseOpen(true)}>
          {t("customerImport.selectFromStorage")}
        </button>
      </div>

      {browseOpen ? (
        <Modal
          title={t("customerImport.modalTitle", { storage: storageLabel })}
          onClose={() => setBrowseOpen(false)}
          wide
          footer={
            <>
              <button className="btn btn-primary" onClick={handleAddSelected}>
                {t("customerImport.addSelectedCount", { count: custSel.size })}
              </button>
              <button className="btn" type="button" onClick={() => setBrowseOpen(false)}>
                {t("customerImport.done")}
              </button>
            </>
          }
        >
          <div className="field">
            <label>{t("customerImport.searchLabel")}</label>
            <input
              value={custQuery}
              onChange={(e) => setCustQuery(e.target.value)}
            />
          </div>
          <DeviceBrowseTable
            rows={rows}
            sel={custSel}
            toggleSel={(id) => toggle(custSel, setCustSel, id)}
            onExport={() =>
              exportCsv(
                "customer_storage.csv",
                [
                  t("customerImport.customerName"),
                  t("customerImport.invoiceNumber"),
                  "ID",
                  "CartonSerialNo",
                  "DecoderSerialNo",
                  "ChipSerialNo",
                  "CardSerialNo",
                ],
                rows.map((r) => [
                  r.customer_name,
                  r.invoice_number,
                  r.ID,
                  r.CartonSerialNo,
                  r.DecoderSerialNo,
                  r.ChipSerialNo,
                  r.CardSerialNo,
                ]),
              )
            }
          />
        </Modal>
      ) : null}
    </Card>
  );
}

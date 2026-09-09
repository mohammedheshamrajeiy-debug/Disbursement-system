import { useTranslation } from "react-i18next";
import { Card } from "../../ui.jsx";
import { DeviceBrowseTable } from "./DeviceTables.jsx";
import { exportCsv } from "../../../utils.js";

function buildCustomerStorageRows(filteredCustomerItems, customerName, invoiceNumber) {
  return filteredCustomerItems.map((customerItem) => ({
    ...customerItem,
    customer_name: customerName,
    invoice_number: invoiceNumber,
  }));
}

function exportCustomerStorageRows(customerStorageRows, t) {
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
    customerStorageRows.map((row) => [
      row.customer_name,
      row.invoice_number,
      row.ID,
      row.CartonSerialNo,
      row.DecoderSerialNo,
      row.ChipSerialNo,
      row.CardSerialNo,
    ]),
  );
}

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
}) {
  const { t } = useTranslation();
  const customerStorageRows = buildCustomerStorageRows(filteredCust, customerName, invoiceNumber);

  return (
    <Card title={t("customerImport.title")}>
      <div className="form-row">
        <div className="field">
          <label>{t("customerImport.searchLabel")}</label>
          <input
            value={custQuery}
            onChange={(e) => setCustQuery(e.target.value)}
          />
        </div>
        <button className="btn btn-primary" onClick={addCustSelected}>
          {t("customerImport.addSelectedCount", { count: custSel.size })}
        </button>
      </div>
      <DeviceBrowseTable
        rows={customerStorageRows}
        sel={custSel}
        toggleSel={(deviceId) => toggle(custSel, setCustSel, deviceId)}
        onExport={() => exportCustomerStorageRows(customerStorageRows, t)}
      />
    </Card>
  );
}

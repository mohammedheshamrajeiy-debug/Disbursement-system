import { useTranslation } from "react-i18next";
import { Card } from "../../ui.jsx";
import { DeviceEditTable, CARTON_DEV_COLS } from "./DeviceTables.jsx";
import { exportCsv } from "../../../utils.js";

function buildCartonRows(cartonTable, customerName, invoiceNumber) {
  return cartonTable.map((cartonDevice) => ({
    ...cartonDevice,
    customer_name: customerName,
    invoice_number: invoiceNumber,
  }));
}

function removeSelectedCartonRows(cartonTable, cartonSel) {
  return cartonTable.filter((cartonDevice) => !cartonSel.has(cartonDevice.ID));
}

function exportCartonRows(cartonRows, t) {
  exportCsv(
    "carton_devices.csv",
    [
      t("cartonImport.customerName"),
      t("cartonImport.invoiceNumber"),
      "ID",
      "CartonSerialNo",
      "DecoderSerialNo",
      "ChipSerialNo",
      "CardSerialNo",
      "SKU",
      t("cartonImport.duration"),
    ],
    cartonRows.map((cartonDevice) => [
      cartonDevice.customer_name,
      cartonDevice.invoice_number,
      cartonDevice.ID,
      cartonDevice.CartonSerialNo,
      cartonDevice.DecoderSerialNo,
      cartonDevice.ChipSerialNo,
      cartonDevice.CardSerialNo,
      cartonDevice.sku,
      cartonDevice.duration,
    ]),
  );
}

export default function CartonImportSection({
  cartonNo,
  setCartonNo,
  cartonSku,
  setCartonSku,
  cartonDuration,
  setCartonDuration,
  fetchCarton,
  deleteCarton,
  cartonTable,
  setCartonTable,
  cartonSel,
  setCartonSel,
  customerName,
  invoiceNumber,
  toggle,
}) {
  const { t } = useTranslation();
  const cartonRows = buildCartonRows(cartonTable, customerName, invoiceNumber);

  function deleteSelectedCartonDevices() {
    setCartonTable(removeSelectedCartonRows(cartonTable, cartonSel));
    setCartonSel(new Set());
  }

  return (
    <Card title={t("cartonImport.title")}>
      <div className="form-row">
        <div className="field">
          <label>{t("cartonImport.cartonNumber")}</label>
          <input
            value={cartonNo}
            onChange={(e) => setCartonNo(e.target.value)}
          />
        </div>
        <button className="btn" onClick={fetchCarton}>
          {t("cartonImport.fetchCarton")}
        </button>
        <button className="btn btn-danger" onClick={deleteCarton}>
          {t("cartonImport.deleteCarton")}
        </button>
      </div>
      <div className="form-row">
        <div className="field">
          <label>{t("cartonImport.skuOptional")}</label>
          <input
            value={cartonSku}
            onChange={(e) => setCartonSku(e.target.value)}
          />
        </div>
        <div className="field">
          <label>{t("cartonImport.durationOptional")}</label>
          <input
            value={cartonDuration}
            onChange={(e) => setCartonDuration(e.target.value)}
          />
        </div>
      </div>
      <h4 style={{ marginTop: 12 }}>{t("cartonImport.addedCartonDevices")}</h4>
      <DeviceEditTable
        rows={cartonRows}
        sel={cartonSel}
        toggleSel={(deviceId) => toggle(cartonSel, setCartonSel, deviceId)}
        columns={CARTON_DEV_COLS}
        onDelete={deleteSelectedCartonDevices}
        onExport={() => exportCartonRows(cartonRows, t)}
      />
    </Card>
  );
}

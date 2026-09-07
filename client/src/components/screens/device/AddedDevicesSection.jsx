import { useTranslation } from "react-i18next";
import { Card } from "../../ui.jsx";
import { DeviceEditTable, CARTON_DEV_COLS } from "./DeviceTables.jsx";

// Shows every device added so far, no matter which method (carton or
// storage/customer service) or which storage it came from. Lives under
// both import panels so it's always the single place devices show up.
export default function AddedDevicesSection({
  cartonTable,
  setCartonTable,
  cartonSel,
  setCartonSel,
  individualTable,
  setIndividualTable,
  individualSel,
  setIndividualSel,
  customerName,
  invoiceNumber,
  toggle,
  deleteSelected,
  exportDevices,
}) {
  const { t } = useTranslation();
  const rows = cartonTable
    .concat(individualTable)
    .map((r) => ({
      ...r,
      customer_name: customerName,
      invoice_number: invoiceNumber,
    }));
  const combinedSel = new Set([...cartonSel, ...individualSel]);

  function toggleCombinedSel(id) {
    if (cartonTable.some((r) => r.ID === id)) {
      toggle(cartonSel, setCartonSel, id);
    } else {
      toggle(individualSel, setIndividualSel, id);
    }
  }

  return (
    <Card title={t("addedDevicesSection.title")}>
      <DeviceEditTable
        rows={rows}
        sel={combinedSel}
        toggleSel={toggleCombinedSel}
        columns={CARTON_DEV_COLS}
        onDelete={deleteSelected}
        onExport={exportDevices}
      />
    </Card>
  );
}

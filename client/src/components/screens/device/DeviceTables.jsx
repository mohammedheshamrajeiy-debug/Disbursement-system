import { useTranslation } from "react-i18next";

export const DEV_COLS = [
  { key: "customer_name", title: "deviceTables.customerName" },
  { key: "invoice_number", title: "deviceTables.invoiceNumber" },
  { key: "ID", title: "deviceTables.id" },
  { key: "CartonSerialNo", title: "deviceTables.carton" },
  { key: "DecoderSerialNo", title: "deviceTables.receiver" },
  { key: "ChipSerialNo", title: "deviceTables.chip" },
  { key: "CardSerialNo", title: "deviceTables.card" },
  { key: "Model_name", title: "deviceTables.model" },
];

export const CARTON_DEV_COLS = [
  ...DEV_COLS,
  { key: "sku", title: "deviceTables.sku" },
  { key: "duration", title: "deviceTables.duration" },
];

export function DeviceBrowseTable({ rows, sel, toggleSel, onExport, columns = DEV_COLS }) {
  const { t } = useTranslation();
  return (
    <div>
      <div className="table-wrap" style={{ marginTop: 10 }}>
        <table className="grid">
          <thead>
            <tr>
              <th></th>
              {columns.map((column) => (
                <th key={column.key}>{t(column.title)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((deviceRow) => (
              <tr key={deviceRow.ID} className={sel.has(deviceRow.ID) ? "selected" : ""}>
                <td>
                  <input
                    type="checkbox"
                    checked={sel.has(deviceRow.ID)}
                    onChange={() => toggleSel(deviceRow.ID)}
                  />
                </td>
                {columns.map((column) => (
                  <td key={column.key}>{deviceRow[column.key] || ""}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length ? <div className="empty-hint">{t("deviceTables.noResults")}</div> : null}
      {onExport ? (
        <button
          className="btn btn-sm"
          style={{ marginTop: 8 }}
          onClick={onExport}
        >
          {t("deviceTables.export")}
        </button>
      ) : null}
    </div>
  );
}

// Extracted so DeviceEditTable's render body doesn't have to carry the
// select-all toggling logic inline — it only needs the result.
function toggleAllDeviceRows(rows, sel, toggleSel) {
  const allRowsSelected = rows.length > 0 && rows.every((deviceRow) => sel.has(deviceRow.ID));
  if (allRowsSelected) {
    rows.forEach((deviceRow) => {
      if (sel.has(deviceRow.ID)) toggleSel(deviceRow.ID);
    });
  } else {
    rows.forEach((deviceRow) => {
      if (!sel.has(deviceRow.ID)) toggleSel(deviceRow.ID);
    });
  }
}

export function DeviceEditTable({
  rows,
  sel,
  toggleSel,
  onDelete,
  columns = DEV_COLS,
  onExport,
}) {
  const { t } = useTranslation();
  const allRowsSelected = rows.length > 0 && rows.every((deviceRow) => sel.has(deviceRow.ID));

  return (
    <div>
      <div className="table-wrap" style={{ marginTop: 10 }}>
        <table className="grid">
          <thead>
            <tr>
              <th>
                {rows.length ? (
                  <input
                    type="checkbox"
                    checked={allRowsSelected}
                    onChange={() => toggleAllDeviceRows(rows, sel, toggleSel)}
                    title={t("deviceTables.selectAll")}
                  />
                ) : null}
              </th>
              {columns.map((column) => (
                <th key={column.key}>{t(column.title)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((deviceRow) => (
              <tr key={deviceRow.ID} className={sel.has(deviceRow.ID) ? "selected" : ""}>
                <td>
                  <input
                    type="checkbox"
                    checked={sel.has(deviceRow.ID)}
                    onChange={() => toggleSel(deviceRow.ID)}
                  />
                </td>
                {columns.map((column) => (
                  <td key={column.key}>{deviceRow[column.key] || ""}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length ? <div className="empty-hint">{t("deviceTables.tableEmpty")}</div> : null}
      <div className="form-row" style={{ marginTop: 8 }}>
        {rows.length ? (
          <button className="btn btn-danger btn-sm" onClick={onDelete}>
            {t("deviceTables.deleteSelectedCount", { count: sel.size })}
          </button>
        ) : null}
        {onExport ? (
          <button className="btn btn-sm" onClick={onExport}>
            {t("deviceTables.export")}
          </button>
        ) : null}
      </div>
    </div>
  );
}

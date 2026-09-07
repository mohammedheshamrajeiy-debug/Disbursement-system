import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, downloadUrl } from "../../api.js";
import { Card, Table, useNotify, money } from "../ui.jsx";

const INVENTORY_STORAGES = [
  { id: "storage_1", label: "storage.storage_1" },
  { id: "storage_2", label: "storage.storage_2" },
  { id: "storage_customer", label: "storage.storage_customer" },
  { id: "storage_return", label: "storage.storage_return" },
  { id: "storage_defect", label: "storage.storage_defect" },
];

const BASE_INVENTORY_COLUMNS = [
  { title: "ID", key: "ID" },
  { title: "inventoryScreen.carton", key: "CartonSerialNo" },
  { title: "inventoryScreen.receiver", key: "DecoderSerialNo" },
  { title: "inventoryScreen.chip", key: "ChipSerialNo" },
  { title: "inventoryScreen.card", key: "CardSerialNo" },
  { title: "inventoryScreen.model", key: "Model_name" },
];

// مخزن المرتجع ومخزن العيب المصنعي mix devices from every customer into
// one flat list, so those are the only storages where "whose device is
// this" matters — the other storages don't have a customer attached yet,
// so the column stays hidden there instead of showing an always-empty
// cell.
const STORAGES_SHOWING_CUSTOMER_NAME = ["storage_return", "storage_defect"];
const CUSTOMER_NAME_INVENTORY_COLUMNS = [
  ...BASE_INVENTORY_COLUMNS,
  { title: "inventoryScreen.customerName", key: "CustomerName" },
];

// مخزن العيب المصنعي cares about what's wrong with the device, not its
// chip/card/model — and "ID" there is really just the scanned serial, not
// a meaningful sequence, so it's shown as a plain row number instead.
const DEFECT_STORAGE_INVENTORY_COLUMNS = [
  { title: "ID", key: "ID", render: (_row, rowIndex) => rowIndex + 1 },
  { title: "inventoryScreen.carton", key: "CartonSerialNo" },
  { title: "inventoryScreen.receiver", key: "DecoderSerialNo" },
  { title: "inventoryScreen.defectType", key: "DefectType" },
  { title: "inventoryScreen.customerName", key: "CustomerName" },
];

function resolveActiveInventoryColumns(storageId) {
  if (storageId === "storage_defect") return DEFECT_STORAGE_INVENTORY_COLUMNS;
  if (STORAGES_SHOWING_CUSTOMER_NAME.includes(storageId)) return CUSTOMER_NAME_INVENTORY_COLUMNS;
  return BASE_INVENTORY_COLUMNS;
}

export default function InventoryScreen() {
  const notify = useNotify();
  const { t } = useTranslation();
  const [storageId, setStorageId] = useState("storage_1");
  const [searchQuery, setSearchQuery] = useState("");
  const [inventoryItems, setInventoryItems] = useState([]);
  const [storageCounts, setStorageCounts] = useState([]);
  const [financialSummary, setFinancialSummary] = useState(null);
  const [isImportingExcel, setIsImportingExcel] = useState(false);

  const [moveCartonNumber, setMoveCartonNumber] = useState("");
  const [moveFromStorageId, setMoveFromStorageId] = useState("storage_1");
  const [moveToStorageId, setMoveToStorageId] = useState("storage_2");

  const latestInventoryLoadSequenceNumber = useRef(0);

  async function loadInventory() {
    const thisLoadSequenceNumber = ++latestInventoryLoadSequenceNumber.current;
    try {
      const inventoryQueryParams = new URLSearchParams({ storage_id: storageId });
      if (searchQuery.trim()) inventoryQueryParams.set("query", searchQuery.trim());
      const inventoryResponse = await api(`/inventory?${inventoryQueryParams}`);
      // A newer load already started while this one was in flight — drop
      // this now-stale response instead of letting it overwrite fresher data.
      if (thisLoadSequenceNumber !== latestInventoryLoadSequenceNumber.current) return;
      setInventoryItems(inventoryResponse.items || []);
      setStorageCounts(inventoryResponse.counts || []);
    } catch (loadInventoryError) {
      if (thisLoadSequenceNumber !== latestInventoryLoadSequenceNumber.current) return;
      console.error(`Failed to load inventory for storage "${storageId}":`, loadInventoryError);
      notify(t("inventoryScreen.cartonNotFound"), "error");
    }
  }

  async function loadFinancialSummary() {
    try {
      const summaryResponse = await api("/inventory/summary");
      setFinancialSummary(summaryResponse);
    } catch (loadSummaryError) {
      console.error("Failed to load inventory financial summary:", loadSummaryError);
    }
  }

  useEffect(() => {
    loadInventory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageId]);

  useEffect(() => {
    loadFinancialSummary();
  }, []);

  async function importExcel(selectedFile) {
    if (!selectedFile) return;
    setIsImportingExcel(true);
    try {
      const importFormData = new FormData();
      importFormData.append("file", selectedFile);
      importFormData.append("storage_id", storageId);
      const importResponse = await api("/inventory/import", {
        method: "POST",
        formData: importFormData,
      });
      notify(
        t("inventoryScreen.importedDevices", {
          added: importResponse.added,
          total: importResponse.total,
          label: t("storage." + storageId),
        }),
      );
      await loadInventory();
      await loadFinancialSummary();
    } catch (importError) {
      console.error(`Failed to import Excel file into "${storageId}":`, importError);
      notify(importError.message || t("inventoryScreen.cartonNotFound"), "error");
    } finally {
      setIsImportingExcel(false);
    }
  }

  async function moveCartonAction() {
    const trimmedCartonNumber = moveCartonNumber.trim();
    if (!trimmedCartonNumber) {
      notify(t("inventoryScreen.enterCarton"), "error");
      return;
    }
    try {
      const moveCartonResponse = await api("/inventory/move-carton", {
        method: "POST",
        body: { carton: trimmedCartonNumber, from: moveFromStorageId, to: moveToStorageId },
      });
      if (!moveCartonResponse.moved) {
        notify(t("inventoryScreen.cartonNotFound"), "error");
        return;
      }
      notify(
        t("inventoryScreen.movedDevices", {
          count: moveCartonResponse.moved,
          from: t("storage." + moveFromStorageId),
          to: t("storage." + moveToStorageId),
        }),
      );
      setMoveCartonNumber("");
      await loadInventory();
      await loadFinancialSummary();
    } catch (moveCartonError) {
      console.error(`Failed to move carton "${trimmedCartonNumber}":`, moveCartonError);
      notify(moveCartonError.message || t("inventoryScreen.cartonNotFound"), "error");
    }
  }

  const activeInventoryColumns = resolveActiveInventoryColumns(storageId);

  function downloadInventory() {
    window.location.href = downloadUrl(`/inventory/export?storage_id=${storageId}`);
  }

  return (
    <div>
      <Card title={t("inventoryScreen.inventorySummary")}>
        {financialSummary ? (
          <InventoryFinancialSummaryBar financialSummary={financialSummary} t={t} />
        ) : null}
      </Card>

      <Card title={t("inventoryScreen.moveCartonBetweenStorages")}>
        <div className="form-grid">
          <div className="field">
            <label>{t("inventoryScreen.cartonNumber")}</label>
            <input
              value={moveCartonNumber}
              onChange={(event) => setMoveCartonNumber(event.target.value)}
            />
          </div>
          <div className="field">
            <label>{t("inventoryScreen.from")}</label>
            <select value={moveFromStorageId} onChange={(event) => setMoveFromStorageId(event.target.value)}>
              {INVENTORY_STORAGES.map((storageOption) => (
                <option key={storageOption.id} value={storageOption.id}>
                  {t(storageOption.label)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>{t("inventoryScreen.to")}</label>
            <select value={moveToStorageId} onChange={(event) => setMoveToStorageId(event.target.value)}>
              {INVENTORY_STORAGES.map((storageOption) => (
                <option key={storageOption.id} value={storageOption.id}>
                  {t(storageOption.label)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>&nbsp;</label>
            <button className="btn btn-primary" onClick={moveCartonAction}>
              {t("inventoryScreen.move")}
            </button>
          </div>
        </div>
      </Card>

      <Card title={t("inventoryScreen.inventory")}>
        <div className="form-row" style={{ marginBottom: 12 }}>
          <div className="radio-row">
            {INVENTORY_STORAGES.map((storageOption) => {
              const matchingCount = storageCounts.find((count) => count.id === storageOption.id);
              return (
                <label key={storageOption.id}>
                  <input
                    type="radio"
                    name="inv"
                    checked={storageId === storageOption.id}
                    onChange={() => setStorageId(storageOption.id)}
                  />
                  {t(storageOption.label)}
                  {matchingCount ? <b> ({matchingCount.count})</b> : null}
                </label>
              );
            })}
          </div>
        </div>
        <div className="form-row">
          <div className="field">
            <label>{t("common.search")}</label>
            <input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && loadInventory()}
            />
          </div>
          <button className="btn" onClick={loadInventory}>
            {t("common.search")}
          </button>
          <label className="btn" style={{ cursor: "pointer" }}>
            {isImportingExcel ? t("inventoryScreen.importing") : t("inventoryScreen.importExcel")}
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              hidden
              onChange={(event) => importExcel(event.target.files[0])}
            />
          </label>
          <button className="btn" onClick={downloadInventory}>
            {t("inventoryScreen.exportExcel")}
          </button>
        </div>
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table className="grid">
            <thead>
              <tr>
                {activeInventoryColumns.map((column) => (
                  <th key={column.key}>{t(column.title)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {inventoryItems.map((inventoryItem, rowIndex) => (
                <tr key={inventoryItem.ID}>
                  {activeInventoryColumns.map((column) => (
                    <td key={column.key}>
                      {column.render ? column.render(inventoryItem, rowIndex) : inventoryItem[column.key] || ""}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!inventoryItems.length ? (
          <div className="empty-hint">{t("inventoryScreen.noDevicesInStorage")}</div>
        ) : null}
      </Card>
    </div>
  );
}

function InventoryFinancialSummaryBar({ financialSummary, t }) {
  return (
    <div className="info-bar">
      {financialSummary.storage_counts.map((storageCount) => (
        <span key={storageCount.id}>
          {t("storage." + storageCount.id)}: <b>{storageCount.count}</b>
        </span>
      ))}
      <span>
        {t("inventoryScreen.totalInventory")} <b>{financialSummary.inventory_count}</b>
      </span>
      <span>
        {t("inventoryScreen.financialRecordsCount")} <b>{financialSummary.record_count}</b>
      </span>
      <span>
        {t("inventoryScreen.currentBalance")} <b>{money(financialSummary.total_balance)}</b>
      </span>
      <span>
        {t("inventoryScreen.deductions")} <b>{money(financialSummary.total_deductions)}</b>
      </span>
    </div>
  );
}

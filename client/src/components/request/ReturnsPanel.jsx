import { useState } from "react";
import { useTranslation } from "react-i18next";
import i18n from "../../i18n.jsx";
import { Card, Table, fmtTime } from "../ui.jsx";
import ImagesModal from "./ImagesModal.jsx";
import { useSearchableRecordList } from "../../hooks/useSearchableRecordList.js";

// Browse-only version of "المرتجع": unified search for name or ID, same pattern as
// الطلبات المحفوظة (RequestPanel), just backed by return records instead of requests.
// No lookup/scan/submit here — actually processing a return still only happens from
// the الأجهزة tab.
export default function ReturnsPanel({ title = i18n.t("returnsPanel.title") }) {
  const { t } = useTranslation();
  const [notesImagePreviewUrls, setNotesImagePreviewUrls] = useState(null);

  const {
    isLoadingRecords,
    reloadRecords,
    searchQuery,
    setSearchQuery,
    distinctRecordNames,
    filteredRecords,
    selectedRecordId,
    setSelectedRecordId,
    selectedRecord: selectedReturnRecord,
  } = useSearchableRecordList({ listEndpoint: "/returns/requests" });

  const deviceColumns = [
    { title: "ID", key: "ID" },
    { title: t("returnsPanel.receiver"), key: "DecoderSerialNo" },
    { title: t("returnsPanel.chip"), key: "ChipSerialNo" },
    { title: t("returnsPanel.card"), key: "CardSerialNo" },
    { title: t("returnsPanel.model"), key: "Model_name" },
  ];

  return (
    <Card title={title}>
      <div className="form-row">
        <div className="field" style={{ flex: 3 }}>
          <label>{t("common.selectNameOrId")}</label>
          <input
            id="returns-panel-search-input"
            list="returns-panel-names"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={t("common.typeToSearch")}
          />
          <datalist id="returns-panel-names">
            {distinctRecordNames.map((candidateName) => (
              <option key={candidateName} value={candidateName} />
            ))}
          </datalist>
        </div>
        <div className="field" style={{ flex: 2 }}>
          <label>{t("returnsPanel.selectReturn")}</label>
          <select value={selectedRecordId} onChange={(event) => setSelectedRecordId(event.target.value)}>
            <option value="">{t("common.select")}</option>
            {filteredRecords.map((returnRecord) => (
              <option key={returnRecord.req_id} value={returnRecord.req_id}>
                {returnRecord.req_id} - {returnRecord.name} (
                {t("returnsPanel.devicesCount", {
                  count: (returnRecord.device_ids || []).length,
                })}
                )
              </option>
            ))}
          </select>
        </div>
        <button className="btn" onClick={reloadRecords}>
          {t("common.update")}
        </button>
      </div>

      {isLoadingRecords ? (
        <div className="empty-hint">{t("common.loading")}</div>
      ) : selectedReturnRecord ? (
        <>
          <div className="details-grid" style={{ marginTop: 12, marginBottom: 12 }}>
            <div className="kv">
              <b>{t("returnsPanel.returnNumber")}</b> {selectedReturnRecord.req_id}
            </div>
            <div className="kv">
              <b>{t("returnsPanel.name")}</b> {selectedReturnRecord.name}
            </div>
            <div className="kv">
              <b>{t("returnsPanel.date")}</b> {fmtTime(selectedReturnRecord.created_at)}
            </div>
            <div className="kv">
              <b>{t("returnsPanel.fromRequest")}</b>{" "}
              {(selectedReturnRecord.source_requests || []).join("، ") || "—"}
            </div>
            <div className="kv">
              <b>{t("returnsPanel.notes")}</b>{" "}
              {selectedReturnRecord.notes || t("returnsPanel.noNotes")}
            </div>
          </div>
          {selectedReturnRecord.notes_image ? (
            <div className="img-thumbs" style={{ marginBottom: 12 }}>
              <img
                className="img-thumb"
                src={selectedReturnRecord.notes_image}
                onClick={() => setNotesImagePreviewUrls([selectedReturnRecord.notes_image])}
                alt=""
              />
            </div>
          ) : null}
          <Table
            columns={deviceColumns}
            rows={selectedReturnRecord.devices_data || []}
            rowKey={(row) => row.ID}
            emptyText={t("returnsPanel.noDevices")}
          />
        </>
      ) : (
        <div className="empty-hint" style={{ marginTop: 12 }}>
          {t("returnsPanel.selectReturnForDetails")}
        </div>
      )}

      {notesImagePreviewUrls ? (
        <ImagesModal
          title={t("returnsPanel.notesImage")}
          urls={notesImagePreviewUrls}
          onClose={() => setNotesImagePreviewUrls(null)}
        />
      ) : null}
    </Card>
  );
}

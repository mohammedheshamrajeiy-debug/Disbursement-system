import { useState } from "react";
import { useTranslation } from "react-i18next";
import i18n from "../../i18n.jsx";
import { Card, Table, fmtTime } from "../ui.jsx";
import ImagesModal from "./ImagesModal.jsx";
import { useSearchableRecordList } from "../../hooks/useSearchableRecordList.js";

// Browse-only version of "العيب المصنعي": unified search for name or ID, same pattern as
// الطلبات المحفوظة (RequestPanel), just backed by defect records instead of requests.
// No lookup/scan/submit here — actually processing a defect return still only happens from
// the الأجهزة tab.
export default function DefectsPanel({ title = i18n.t("defectsPanel.title") }) {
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
    selectedRecord: selectedDefectRecord,
  } = useSearchableRecordList({ listEndpoint: "/defects/requests" });

  const deviceColumns = [
    { title: "ID", key: "ID" },
    { title: t("defectsPanel.receiver"), key: "DecoderSerialNo" },
    { title: t("defectsPanel.chip"), key: "ChipSerialNo" },
    { title: t("defectsPanel.card"), key: "CardSerialNo" },
    { title: t("defectsPanel.model"), key: "Model_name" },
  ];

  return (
    <Card title={title}>
      <div className="form-row">
        <div className="field" style={{ flex: 3 }}>
          <label>{t("common.selectNameOrId")}</label>
          <input
            id="defects-panel-search-input"
            list="defects-panel-names"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={t("common.typeToSearch")}
          />
          <datalist id="defects-panel-names">
            {distinctRecordNames.map((candidateName) => (
              <option key={candidateName} value={candidateName} />
            ))}
          </datalist>
        </div>
        <div className="field" style={{ flex: 2 }}>
          <label>{t("defectsPanel.selectDefect")}</label>
          <select value={selectedRecordId} onChange={(event) => setSelectedRecordId(event.target.value)}>
            <option value="">{t("common.select")}</option>
            {filteredRecords.map((defectRecord) => (
              <option key={defectRecord.req_id} value={defectRecord.req_id}>
                {defectRecord.req_id} - {defectRecord.name} (
                {t("defectsPanel.deviceCount", {
                  count: (defectRecord.device_ids || []).length,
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
      ) : selectedDefectRecord ? (
        <>
          <div className="details-grid" style={{ marginTop: 12, marginBottom: 12 }}>
            <div className="kv">
              <b>{t("defectsPanel.defectNumber")}</b> {selectedDefectRecord.req_id}
            </div>
            <div className="kv">
              <b>{t("defectsPanel.name")}</b> {selectedDefectRecord.name}
            </div>
            <div className="kv">
              <b>{t("defectsPanel.date")}</b> {fmtTime(selectedDefectRecord.created_at)}
            </div>
            <div className="kv">
              <b>{t("defectsPanel.fromRequest")}</b>{" "}
              {(selectedDefectRecord.source_requests || []).join("، ") || "—"}
            </div>
            <div className="kv">
              <b>{t("defectsPanel.notes")}</b>{" "}
              {selectedDefectRecord.notes || t("defectsPanel.noNotes")}
            </div>
          </div>
          {selectedDefectRecord.notes_image ? (
            <div className="img-thumbs" style={{ marginBottom: 12 }}>
              <img
                className="img-thumb"
                src={selectedDefectRecord.notes_image}
                onClick={() => setNotesImagePreviewUrls([selectedDefectRecord.notes_image])}
                alt=""
              />
            </div>
          ) : null}
          <Table
            columns={deviceColumns}
            rows={selectedDefectRecord.devices_data || []}
            rowKey={(row) => row.ID}
            emptyText={t("defectsPanel.noDevices")}
          />
        </>
      ) : (
        <div className="empty-hint" style={{ marginTop: 12 }}>
          {t("defectsPanel.selectDefectHint")}
        </div>
      )}

      {notesImagePreviewUrls ? (
        <ImagesModal
          title={t("defectsPanel.notesImage")}
          urls={notesImagePreviewUrls}
          onClose={() => setNotesImagePreviewUrls(null)}
        />
      ) : null}
    </Card>
  );
}

import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import i18n from "../../i18n.jsx";
import { api } from "../../api.js";
import { Card, useNotify } from "../ui.jsx";
import { sortArabicFirst } from "../../utils.js";
import { labelId } from "./RequestPanel.jsx";

function labelName(rawLabel) {
  const labelText = String(rawLabel);
  const labelParts = labelText.split(" - ");
  if (labelParts.length < 2) return "";
  const namePart = labelParts.slice(1).join(" - ");
  return namePart.replace(/\s*\([^)]*\)\s*$/, "").trim();
}

// Separate from "الطلبات المحفوظة" (which just displays any request
// read-only). This panel only lists requests that already finished this
// screen's stage, and handing a pick back to the caller so it can be loaded
// straight into the normal editable form to correct a mistake.
export default function EditRequestPanel({
  source = "all",
  stage,
  title = i18n.t("common.edit"),
  onSelect,
}) {
  const { t } = useTranslation();
  const notify = useNotify();
  const [editableRequestLabels, setEditableRequestLabels] = useState([]);
  const [selectedBeneficiaryName, setSelectedBeneficiaryName] = useState("");
  const [selectedLabel, setSelectedLabel] = useState("");
  const [loading, setLoading] = useState(false);

  async function loadEditableRequestLabels() {
    try {
      const labelsQueryParams = new URLSearchParams({ source, stage, completed: "1" });
      const requestLabelsResponse = await api(`/requests/labels?${labelsQueryParams}`);
      setEditableRequestLabels(requestLabelsResponse.labels || []);
      setSelectedLabel("");
    } catch (loadLabelsError) {
      console.error("Failed to load editable request labels:", loadLabelsError);
      notify(loadLabelsError.message || t("errors.unexpected"), "error");
    }
  }

  useEffect(() => {
    loadEditableRequestLabels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, stage]);

  const beneficiaryNames = useMemo(() => {
    const uniqueNames = new Set();
    for (const label of editableRequestLabels) {
      const beneficiaryName = labelName(label);
      if (beneficiaryName) uniqueNames.add(beneficiaryName);
    }
    return sortArabicFirst([...uniqueNames]);
  }, [editableRequestLabels]);

  const filteredRequestLabels = useMemo(() => {
    if (!selectedBeneficiaryName) return editableRequestLabels;
    return editableRequestLabels.filter(
      (label) => labelName(label) === selectedBeneficiaryName,
    );
  }, [editableRequestLabels, selectedBeneficiaryName]);

  async function selectRequestForEditing(label) {
    const requestId = labelId(label);
    setSelectedLabel(label);
    setLoading(true);
    try {
      const requestDetailsResponse = await api(
        `/requests/${encodeURIComponent(requestId)}`,
      );
      if (onSelect) onSelect(requestDetailsResponse);
    } catch (selectRequestError) {
      console.error("Failed to load request for editing:", selectRequestError);
      notify(selectRequestError.message || t("errors.unexpected"), "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card title={title}>
      <div className="form-row">
        <div className="field" style={{ flex: 1 }}>
          <label>{t("common.selectName")}</label>
          <select
            value={selectedBeneficiaryName}
            onChange={(e) => {
              setSelectedBeneficiaryName(e.target.value);
              setSelectedLabel("");
            }}
          >
            <option value="">{t("editRequestPanel.allNames")}</option>
            {beneficiaryNames.map((beneficiaryName) => (
              <option key={beneficiaryName} value={beneficiaryName}>
                {beneficiaryName}
              </option>
            ))}
          </select>
        </div>
        <div className="field" style={{ flex: 2 }}>
          <label>{t("editRequestPanel.selectRequestToEdit")}</label>
          <select
            value={selectedLabel}
            onChange={(e) => e.target.value && selectRequestForEditing(e.target.value)}
          >
            <option value="">{t("common.select")}</option>
            {filteredRequestLabels.map((label) => (
              <option key={label} value={label}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <button className="btn" onClick={() => loadEditableRequestLabels()}>
          {t("common.update")}
        </button>
      </div>
      {loading ? <div className="empty-hint">{t("common.loading")}</div> : null}
      {!loading && !editableRequestLabels.length ? (
        <div className="empty-hint">
          {t("editRequestPanel.noCompletedRequests")}
        </div>
      ) : null}
    </Card>
  );
}

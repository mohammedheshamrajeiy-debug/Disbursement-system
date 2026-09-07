import { useTranslation } from "react-i18next";
import { Card } from "../../ui.jsx";

export default function ActionsSection({
  saveAndDeduct,
  isSavingDevices = false,
  deleteSelected,
  deleteAll,
  exportDevices,
}) {
  const { t } = useTranslation();
  return (
    <Card title={t("actionsSection.title")}>
      <div className="form-row" style={{ marginTop: 8 }}>
        <button className="btn btn-success" onClick={saveAndDeduct} disabled={isSavingDevices}>
          {isSavingDevices ? t("common.loading") : t("actionsSection.saveAndDeduct")}
        </button>
        <button className="btn btn-danger" onClick={deleteSelected}>
          {t("actionsSection.deleteSelected")}
        </button>
        <button className="btn btn-danger" onClick={deleteAll}>
          {t("actionsSection.deleteAll")}
        </button>
        <button className="btn" onClick={exportDevices}>
          {t("actionsSection.exportExcel")}
        </button>
      </div>
    </Card>
  );
}

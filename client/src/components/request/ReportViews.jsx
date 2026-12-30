import { useTranslation } from "react-i18next";
import { downloadUrl } from "../../api.js";
import { Table, fmtTime } from "../ui.jsx";

const PROFILE_KEYS = ["name", "phone", "region", "receiver", "type", "createdAt"];

function ValueGrid({ entries }) {
  const { t } = useTranslation();
  return (
    <div className="details-grid" style={{ marginTop: 12 }}>
      {entries.map(([labelKey, value]) => (
        <div className="kv" key={labelKey}>
          <b>{t(`report.${labelKey}`)}:</b> {value === 0 ? 0 : value || "—"}
        </div>
      ))}
    </div>
  );
}

export function ReportTotals({ summary }) {
  return <ValueGrid entries={Object.entries(summary)} />;
}

function DevicesSheetLink({ owner }) {
  const { t } = useTranslation();
  const path = `/reports/beneficiary/devices.xlsx?${new URLSearchParams(owner)}`;
  return (
    <a className="btn" href={downloadUrl(path)}>{t("requestDetails.openDevicesSheet")}</a>
  );
}

export function NameReport({ report, showItems }) {
  const { t } = useTranslation();
  const profileEntries = PROFILE_KEYS.map((key) => [
    key,
    key === "createdAt" ? fmtTime(report.profile[key]) : report.profile[key],
  ]);
  const columns = [
    { title: t("report.type"), key: "type" },
    { title: t("report.totalQuantity"), key: "quantity" },
  ];
  return (
    <>
      <ValueGrid entries={profileEntries} />
      <ReportTotals summary={report.summary} />
      {showItems ? (
        <div className="details-section">
          <h4>{t("report.items")}</h4>
          <Table columns={columns} rows={report.items} rowKey={(row) => row.type} />
        </div>
      ) : null}
      {report.hasDevices ? <DevicesSheetLink owner={report.owner} /> : null}
    </>
  );
}

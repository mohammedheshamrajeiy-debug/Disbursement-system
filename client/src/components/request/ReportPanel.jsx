import { useTranslation } from "react-i18next";
import { Card, Field } from "../ui.jsx";
import RequestDetails from "./RequestDetails.jsx";
import { NameReport, ReportTotals } from "./ReportViews.jsx";
import { toKey, useReportData } from "./useReportData.js";

// What each tab hides. Tabs not listed here show everything.
const TAB_RULES = {
  invoice: { hiddenFields: ["waybill"], hideItemsInNameView: true },
  devices: { hiddenFields: ["invoiceNumber", "invoiceImage", "waybill"] },
};

function NameSelect({ report }) {
  const { t } = useTranslation();
  return (
    <Field label={t("report.selectName")}>
      <select value={report.selectedKey} onChange={(event) => report.selectName(event.target.value)}>
        <option value="">{t("common.select")}</option>
        {report.beneficiaries.map((beneficiary) => (
          <option key={toKey(beneficiary)} value={toKey(beneficiary)}>
            {beneficiary.name} ({t(`report.${beneficiary.source}`)})
          </option>
        ))}
      </select>
    </Field>
  );
}

function RequestSelect({ report }) {
  const { t } = useTranslation();
  return (
    <Field label={t("report.selectRequest")}>
      <select
        value={report.selection?.requestId || ""}
        disabled={!report.nameReport}
        onChange={(event) => report.selectRequest(event.target.value)}
      >
        <option value="">{t("report.allRequests")}</option>
        {report.nameReport?.requestIds.map((requestId) => (
          <option key={requestId} value={requestId}>{requestId}</option>
        ))}
      </select>
    </Field>
  );
}

function ReportBody({ report, rules }) {
  const { t } = useTranslation();
  const { selection, nameReport } = report;
  if (selection) {
    return (
      <>
        <ReportTotals summary={selection.report.summary} />
        <RequestDetails
          request={{ ...selection.payload.req, display: selection.payload.display }}
          hideFinancial
          hiddenFields={rules.hiddenFields}
        />
      </>
    );
  }
  if (!nameReport) return <div className="empty-hint">{t("report.emptyHint")}</div>;
  return <NameReport report={nameReport} showItems={!rules.hideItemsInNameView} />;
}

export default function ReportPanel({ source = "all", tab, highlight, onSelect }) {
  const { t } = useTranslation();
  const report = useReportData({ source, highlight, onSelect });
  return (
    <Card title={t("report.title")}>
      <div className="form-row">
        <NameSelect report={report} />
        <RequestSelect report={report} />
      </div>
      <ReportBody report={report} rules={TAB_RULES[tab] || {}} />
    </Card>
  );
}

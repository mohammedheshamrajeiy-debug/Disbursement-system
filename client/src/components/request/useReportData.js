import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "../../api.js";
import { useNotify } from "../ui.jsx";
import { labelId } from "./RequestPanel.jsx";

const EMPTY_VIEW = { selectedKey: "", nameReport: null, selection: null };

export const toKey = (beneficiary) => `${beneficiary.source}|${beneficiary.name}`;

const fetchNameReport = (beneficiary) => api(`/reports/beneficiary?${new URLSearchParams(beneficiary)}`);

async function fetchRequestView(requestId) {
  const path = encodeURIComponent(requestId);
  const [report, payload] = await Promise.all([api(`/reports/requests/${path}`), api(`/requests/${path}`)]);
  const nameReport = await fetchNameReport(report.owner);
  return { selectedKey: toKey(report.owner), nameReport, selection: { requestId, report, payload } };
}

function useReportError() {
  const { t } = useTranslation();
  const notify = useNotify();
  return (error) => {
    console.error("Failed to load report:", error);
    notify(error.message || t("errors.unexpected"), "error");
  };
}

function useBeneficiaries(source, reportError) {
  const [beneficiaries, setBeneficiaries] = useState([]);

  async function loadBeneficiaries() {
    try {
      const response = await api(`/reports/beneficiaries?source=${source}`);
      setBeneficiaries(response.beneficiaries);
    } catch (error) {
      reportError(error);
    }
  }

  useEffect(() => {
    loadBeneficiaries();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);

  return beneficiaries;
}

// Only the newest pick is applied, so a slow earlier response cannot overwrite it.
function useLatestLoad(reportError) {
  const latestPick = useRef(0);
  return async (load, apply) => {
    const pick = ++latestPick.current;
    try {
      const result = await load();
      if (pick === latestPick.current) apply(result);
    } catch (error) {
      reportError(error);
    }
  };
}

export function useReportData({ source, highlight, onSelect }) {
  const reportError = useReportError();
  const beneficiaries = useBeneficiaries(source, reportError);
  const loadLatest = useLatestLoad(reportError);
  const [view, setView] = useState(EMPTY_VIEW);

  function selectName(key) {
    setView({ ...EMPTY_VIEW, selectedKey: key });
    const beneficiary = beneficiaries.find((candidate) => toKey(candidate) === key);
    loadLatest(
      () => (beneficiary ? fetchNameReport(beneficiary) : null),
      (nameReport) => setView({ ...EMPTY_VIEW, selectedKey: key, nameReport }),
    );
  }

  function selectRequest(requestId) {
    setView((current) => ({ ...current, selection: null }));
    loadLatest(
      () => (requestId ? fetchRequestView(requestId) : null),
      (requestView) => {
        if (!requestView) return;
        setView(requestView);
        onSelect?.(requestView.selection.payload);
      },
    );
  }

  useEffect(() => {
    const requestId = labelId(highlight || "");
    if (requestId && requestId !== view.selection?.requestId) selectRequest(requestId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlight]);

  return { beneficiaries, ...view, selectName, selectRequest };
}

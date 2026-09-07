import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";

export const BENEFICIARY_SOURCE_AGENT = "disbursement";
export const BENEFICIARY_SOURCE_CUSTOMER = "customer";

/**
 * DefectSection and ReturnSection both need the exact same "which
 * beneficiary pool (وكيل vs عميل) am I searching against, and what names
 * exist in it" logic. This hook is the single source of truth for that,
 * instead of having it copy-pasted into every scan screen.
 */
export function useBeneficiaryDirectory({ namesEndpoint, onBeneficiaryReset }) {
  const [beneficiaryType, setBeneficiaryType] = useState(BENEFICIARY_SOURCE_AGENT);
  const [beneficiaryName, setBeneficiaryName] = useState("");
  const [beneficiaryNames, setBeneficiaryNames] = useState([]);

  const fetchBeneficiaryNames = useCallback(async () => {
    try {
      const response = await api(`${namesEndpoint}?source=${beneficiaryType}`);
      setBeneficiaryNames(response.names || []);
    } catch (fetchNamesError) {
      console.error(
        `Failed to load beneficiary names from ${namesEndpoint}:`,
        fetchNamesError,
      );
      setBeneficiaryNames([]);
    }
  }, [namesEndpoint, beneficiaryType]);

  useEffect(() => {
    fetchBeneficiaryNames();
  }, [fetchBeneficiaryNames]);

  function switchBeneficiaryType(nextBeneficiaryType) {
    if (nextBeneficiaryType === beneficiaryType) return;
    setBeneficiaryType(nextBeneficiaryType);
    // Switching context — a device list scanned under وكيل means nothing
    // once you're looking at عميل, so the caller gets a chance to wipe
    // whatever scan state it's holding before it gets mixed up.
    setBeneficiaryName("");
    onBeneficiaryReset?.();
  }

  return {
    beneficiaryType,
    beneficiaryName,
    setBeneficiaryName,
    beneficiaryNames,
    switchBeneficiaryType,
    refetchBeneficiaryNames: fetchBeneficiaryNames,
  };
}

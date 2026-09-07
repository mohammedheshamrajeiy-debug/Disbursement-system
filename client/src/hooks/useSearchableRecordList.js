import { useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import { sortArabicFirst } from "../utils.js";

/**
 * ReturnsPanel and DefectsPanel are the same component copy-pasted: fetch
 * a list of records, let the user narrow it by typing a name or id, and
 * derive whichever record is currently selected. This hook is that
 * shared behavior, parameterized only by which endpoint to read from and
 * which fields on the record count as "name"/"id".
 */
export function useSearchableRecordList({ listEndpoint, nameField = "name", idField = "req_id" }) {
  const [records, setRecords] = useState([]);
  const [isLoadingRecords, setIsLoadingRecords] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRecordId, setSelectedRecordId] = useState("");

  async function loadRecords() {
    setIsLoadingRecords(true);
    try {
      const listResponse = await api(listEndpoint);
      setRecords(listResponse.requests || []);
    } catch (loadRecordsError) {
      console.error(`Failed to load records from "${listEndpoint}":`, loadRecordsError);
      setRecords([]);
    } finally {
      setIsLoadingRecords(false);
    }
  }

  useEffect(() => {
    loadRecords();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listEndpoint]);

  // Starting a new search invalidates whatever was previously selected —
  // done here as its own effect rather than inside the filteredRecords
  // memo below, since triggering a state update from within a memo's
  // computation is a side effect a pure derivation shouldn't have.
  useEffect(() => {
    if (searchQuery.trim()) setSelectedRecordId("");
  }, [searchQuery]);

  const distinctRecordNames = useMemo(() => {
    const recordNameSet = new Set();
    for (const record of records) {
      const recordName = record[nameField];
      if (recordName) recordNameSet.add(recordName);
    }
    return sortArabicFirst([...recordNameSet]);
  }, [records, nameField]);

  const filteredRecords = useMemo(() => {
    const normalizedSearchQuery = searchQuery.trim().toLowerCase();
    if (!normalizedSearchQuery) return records;
    return records.filter((record) => {
      const recordName = String(record[nameField] || "").toLowerCase();
      const recordId = String(record[idField] || "").toLowerCase();
      return recordName.includes(normalizedSearchQuery) || recordId.includes(normalizedSearchQuery);
    });
  }, [records, searchQuery, nameField, idField]);

  const selectedRecord = useMemo(
    () => filteredRecords.find((record) => record[idField] === selectedRecordId) || null,
    [filteredRecords, selectedRecordId, idField],
  );

  return {
    isLoadingRecords,
    reloadRecords: loadRecords,
    searchQuery,
    setSearchQuery,
    distinctRecordNames,
    filteredRecords,
    selectedRecordId,
    setSelectedRecordId,
    selectedRecord,
  };
}

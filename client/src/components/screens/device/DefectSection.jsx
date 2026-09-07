import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, uploadImages } from "../../../api.js";
import { Card, Modal, Table, useNotify, fmtTime } from "../../ui.jsx";
import ImagesModal from "../../request/ImagesModal.jsx";
import {
  BENEFICIARY_SOURCE_AGENT,
  BENEFICIARY_SOURCE_CUSTOMER,
  useBeneficiaryDirectory,
} from "../../../hooks/useBeneficiaryDirectory.js";
import { useScannedDeviceList } from "../../../hooks/useScannedDeviceList.js";

function buildDefectDeviceLookupUrl(beneficiaryName, scannedCode, beneficiaryType) {
  const lookupParams = new URLSearchParams({
    name: beneficiaryName,
    carton: scannedCode,
    source: beneficiaryType,
  });
  return `/defects/lookup?${lookupParams}`;
}

async function fetchMatchedDefectDevices(beneficiaryName, scannedCode, beneficiaryType) {
  const lookupUrl = buildDefectDeviceLookupUrl(beneficiaryName, scannedCode, beneficiaryType);
  const lookupResponse = await api(lookupUrl);
  return lookupResponse.items || [];
}

async function fetchReplacementDeviceByCode(scannedCode) {
  const lookupParams = new URLSearchParams({ code: scannedCode });
  const lookupResponse = await api(`/defects/replacement-lookup?${lookupParams}`);
  return lookupResponse.item || null;
}

function buildDefectSubmissionPayload({
  beneficiaryName,
  beneficiaryType,
  defectTypeDescription,
  defectNotes,
  defectNotesImageUrl,
  scannedDevices,
  replacementDevices,
}) {
  return {
    name: beneficiaryName.trim(),
    notes: defectNotes,
    notes_image: defectNotesImageUrl,
    defect_type: defectTypeDescription.trim(),
    devices: scannedDevices,
    replacements: replacementDevices,
    source: beneficiaryType,
  };
}

function buildDefectCreatedMessage(t, createdDefectRecord) {
  const baseMessage = t("defectSection.created", {
    count: createdDefectRecord.returned,
    reqId: createdDefectRecord.defect_req_id,
    storage: t("storage.storage_defect"),
  });
  const replacedMessage = createdDefectRecord.replaced
    ? t("defectSection.replaced", { count: createdDefectRecord.replaced })
    : "";
  const sourceRequestsMessage =
    createdDefectRecord.affected_requests && createdDefectRecord.affected_requests.length
      ? t("defectSection.createdFromRequests", {
          requests: createdDefectRecord.affected_requests.join("، "),
        })
      : "";
  return baseMessage + replacedMessage + sourceRequestsMessage;
}

export default function DefectSection() {
  const { t } = useTranslation();
  const notify = useNotify();

  const scannedDeviceList = useScannedDeviceList({
    onDuplicateCode: (duplicateCode) =>
      notify(t("defectSection.codeAlreadyEntered", { value: duplicateCode }), "error"),
    onDeviceAlreadyAdded: () => notify(t("defectSection.deviceAlreadyAdded"), "error"),
  });
  const replacementDeviceList = useScannedDeviceList({
    onDuplicateCode: (duplicateCode) =>
      notify(t("defectSection.codeAlreadyEntered", { value: duplicateCode }), "error"),
  });

  const beneficiaryDirectory = useBeneficiaryDirectory({
    namesEndpoint: "/requests/names",
    onBeneficiaryReset: () => {
      scannedDeviceList.clearScannedDevices();
      replacementDeviceList.clearScannedDevices();
    },
  });
  const { beneficiaryType, beneficiaryName, setBeneficiaryName, beneficiaryNames } =
    beneficiaryDirectory;

  const [scannedDeviceCodeInput, setScannedDeviceCodeInput] = useState("");
  const [replacementDeviceCodeInput, setReplacementDeviceCodeInput] = useState("");
  const [defectTypeDescription, setDefectTypeDescription] = useState("");
  const [defectNotes, setDefectNotes] = useState("");
  const [defectNotesImageUrl, setDefectNotesImageUrl] = useState("");
  const [defectNotesImagePreviewUrls, setDefectNotesImagePreviewUrls] = useState(null);
  const [isSubmittingDefect, setIsSubmittingDefect] = useState(false);
  const [lastCreatedDefectRecord, setLastCreatedDefectRecord] = useState(null);
  const [isBeneficiaryNameListVisible, setIsBeneficiaryNameListVisible] = useState(false);
  const [isReplacementPickerVisible, setIsReplacementPickerVisible] = useState(false);
  const [isDefectLogVisible, setIsDefectLogVisible] = useState(false);
  const [selectedDefectRecordForDetail, setSelectedDefectRecordForDetail] = useState(null);
  const scannedDeviceCodeInputRef = useRef(null);

  function pickBeneficiaryNameFromList(pickedName) {
    setBeneficiaryName(pickedName);
    setIsBeneficiaryNameListVisible(false);
    notify(t("defectSection.nameSelected", { name: pickedName }));
  }

  async function handleDefectNotesImageUpload(files) {
    try {
      const uploadResponse = await uploadImages(files);
      if (uploadResponse.urls && uploadResponse.urls.length) {
        setDefectNotesImageUrl(uploadResponse.urls[0]);
      }
    } catch (uploadError) {
      console.error("Failed to upload defect notes image:", uploadError);
      notify(t("defectSection.lookupFailed"), "error");
    }
  }

  async function handleScanDefectDeviceCode(rawScannedCode) {
    if (!beneficiaryName.trim()) {
      notify(t("defectSection.typeBeneficiaryNameFirst"), "error");
      return;
    }

    const lookupDeviceByCode = (scannedCode) =>
      fetchMatchedDefectDevices(beneficiaryName.trim(), scannedCode, beneficiaryType);
    const scanResult = await scannedDeviceList.scanDeviceCode(rawScannedCode, lookupDeviceByCode);
    if (!scanResult) return;

    setScannedDeviceCodeInput("");
    const { addedDevices, deviceWasMatched } = scanResult;
    if (!addedDevices.length) return;

    notify(
      deviceWasMatched
        ? t("defectSection.addedDevices", { count: addedDevices.length, value: rawScannedCode })
        : t("defectSection.addedDevice", { value: rawScannedCode }),
    );
  }

  async function handleScanReplacementDeviceCode(rawScannedCode) {
    const scannedCode = rawScannedCode.trim();
    if (!scannedCode) return;
    if (!beneficiaryName.trim()) {
      notify(t("defectSection.typeBeneficiaryNameFirst"), "error");
      return;
    }
    if (replacementDeviceList.hasCodeAlreadyBeenEntered(scannedCode)) {
      notify(t("defectSection.codeAlreadyEntered", { value: scannedCode }), "error");
      return;
    }

    let matchedReplacementDevice;
    try {
      matchedReplacementDevice = await fetchReplacementDeviceByCode(scannedCode);
    } catch (lookupError) {
      console.error(`Replacement device lookup failed for "${scannedCode}":`, lookupError);
      notify(lookupError.message || t("defectSection.lookupFailed"), "error");
      return;
    }
    if (!matchedReplacementDevice) {
      notify(t("defectSection.deviceNotFoundCustomerStore"), "error");
      return;
    }

    addReplacementDeviceToList(matchedReplacementDevice, scannedCode);
    setReplacementDeviceCodeInput("");
  }

  function addReplacementDeviceToList(replacementDevice, scannedCode) {
    const addedDevices = replacementDeviceList.addResolvedDevices([replacementDevice], scannedCode);
    if (addedDevices.length) {
      notify(t("defectSection.replacementAdded", { value: scannedCode }));
    }
  }

  function handlePickReplacementDeviceFromStorage(pickedReplacementDevice) {
    const pickedDeviceCode = String(pickedReplacementDevice.ID || "").trim();
    if (!pickedDeviceCode) return;
    addReplacementDeviceToList(pickedReplacementDevice, pickedDeviceCode);
  }

  function handleRemoveScannedDevice(deviceId) {
    scannedDeviceList.removeScannedDevice(deviceId);
    notify(t("defectSection.deviceRemoved", { id: deviceId }));
  }

  function handleRemoveReplacementDevice(deviceId) {
    replacementDeviceList.removeScannedDevice(deviceId);
    notify(t("defectSection.deviceRemoved", { id: deviceId }));
  }

  function resetDefectFormAfterSubmit() {
    scannedDeviceList.clearScannedDevices();
    replacementDeviceList.clearScannedDevices();
    setScannedDeviceCodeInput("");
    setDefectTypeDescription("");
    setReplacementDeviceCodeInput("");
    setDefectNotes("");
    setDefectNotesImageUrl("");
  }

  async function handleSubmitDefect() {
    if (!beneficiaryName.trim()) {
      notify(t("defectSection.typeBeneficiaryName"), "error");
      return;
    }
    if (!scannedDeviceList.scannedDevices.length) {
      notify(t("defectSection.addAtLeastOneDevice"), "error");
      return;
    }

    setIsSubmittingDefect(true);
    try {
      const submissionPayload = buildDefectSubmissionPayload({
        beneficiaryName,
        beneficiaryType,
        defectTypeDescription,
        defectNotes,
        defectNotesImageUrl,
        scannedDevices: scannedDeviceList.scannedDevices,
        replacementDevices: replacementDeviceList.scannedDevices,
      });
      const createdDefectRecord = await api("/defects", {
        method: "POST",
        body: submissionPayload,
      });

      notify(buildDefectCreatedMessage(t, createdDefectRecord));
      setLastCreatedDefectRecord(createdDefectRecord);
      resetDefectFormAfterSubmit();
    } catch (submitError) {
      console.error("Failed to submit manufacturing defect:", submitError);
      notify(submitError.message || t("defectSection.failedToComplete"), "error");
    } finally {
      setIsSubmittingDefect(false);
    }
  }

  return (
    <Card title={t("defectSection.title")}>
      {lastCreatedDefectRecord ? (
        <LastDefectSummaryBanner defectRecord={lastCreatedDefectRecord} t={t} />
      ) : null}

      <div className="form-grid">
        <div className="field">
          <label>{t("defectSection.beneficiaryType")}</label>
          <div className="form-row" style={{ gap: 6 }}>
            <button
              type="button"
              className={`btn btn-sm ${beneficiaryType === BENEFICIARY_SOURCE_AGENT ? "btn-primary" : ""}`}
              onClick={() => beneficiaryDirectory.switchBeneficiaryType(BENEFICIARY_SOURCE_AGENT)}
            >
              {t("defectSection.agent")}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${beneficiaryType === BENEFICIARY_SOURCE_CUSTOMER ? "btn-primary" : ""}`}
              onClick={() => beneficiaryDirectory.switchBeneficiaryType(BENEFICIARY_SOURCE_CUSTOMER)}
            >
              {t("defectSection.customer")}
            </button>
          </div>
        </div>
        <div className="field">
          <label>{t("defectSection.beneficiaryName")}</label>
          <div className="form-row" style={{ gap: 6 }}>
            <input
              list="defect-names-list"
              value={beneficiaryName}
              onChange={(event) => setBeneficiaryName(event.target.value)}
              placeholder={t("defectSection.namePlaceholder")}
            />
            <datalist id="defect-names-list">
              {beneficiaryNames.map((candidateName) => (
                <option key={candidateName} value={candidateName} />
              ))}
            </datalist>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setIsBeneficiaryNameListVisible(true)}
            >
              {t("defectSection.list")}
            </button>
          </div>
        </div>
      </div>

      <div className="form-row" style={{ marginTop: 12 }}>
        <div className="field">
          <label>{t("defectSection.notes")}</label>
          <textarea
            rows={4}
            value={defectNotes}
            onChange={(event) => setDefectNotes(event.target.value)}
          />
        </div>
        <div className="field">
          <label>{t("defectSection.notesImage")}</label>
          <input
            type="file"
            accept="image/*,.pdf"
            onChange={(event) => handleDefectNotesImageUpload(event.target.files)}
          />
          {defectNotesImageUrl ? (
            <div className="img-thumbs">
              <img
                className="img-thumb"
                src={defectNotesImageUrl}
                onClick={() => setDefectNotesImagePreviewUrls([defectNotesImageUrl])}
                alt=""
              />
            </div>
          ) : null}
        </div>
      </div>

      <div className="form-grid" style={{ marginTop: 12 }}>
        <div className="field">
          <label>{t("defectSection.scanDeviceLabel")}</label>
          <div className="form-row" style={{ gap: 6 }}>
            <input
              ref={scannedDeviceCodeInputRef}
              autoFocus
              value={scannedDeviceCodeInput}
              onChange={(event) => setScannedDeviceCodeInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                handleScanDefectDeviceCode(scannedDeviceCodeInput);
              }}
              placeholder={t("defectSection.scanPlaceholder")}
            />
            <button
              type="button"
              className="btn"
              onClick={() => handleScanDefectDeviceCode(scannedDeviceCodeInput)}
            >
              {t("common.add")}
            </button>
          </div>
        </div>
        <div className="field" style={{ gridColumn: "1 / -1" }}>
          <label>{t("defectSection.defectType")}</label>
          <input
            type="text"
            value={defectTypeDescription}
            onChange={(event) => setDefectTypeDescription(event.target.value)}
            placeholder={t("defectSection.defectTypePlaceholder")}
          />
        </div>
        <div className="field">
          <label>{t("defectSection.replacementLabel")}</label>
          <div className="form-row" style={{ gap: 6 }}>
            <input
              value={replacementDeviceCodeInput}
              onChange={(event) => setReplacementDeviceCodeInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                handleScanReplacementDeviceCode(replacementDeviceCodeInput);
              }}
              placeholder={t("defectSection.scanPlaceholder")}
            />
            <button
              type="button"
              className="btn"
              onClick={() => handleScanReplacementDeviceCode(replacementDeviceCodeInput)}
            >
              {t("common.add")}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setIsReplacementPickerVisible(true)}
            >
              {t("defectSection.chooseFromStorage")}
            </button>
          </div>
        </div>
      </div>

      <div className="form-row" style={{ marginTop: 12 }}>
        <button className="btn btn-sm" onClick={() => setIsDefectLogVisible(true)}>
          {t("defectSection.defectRequestsLog")}
        </button>
        {scannedDeviceList.scannedDevices.length ? (
          <button className="btn" onClick={scannedDeviceList.clearScannedDevices}>
            {t("defectSection.clearList")}
          </button>
        ) : null}
      </div>

      {scannedDeviceList.scannedDevices.length ? (
        <ScannedDeviceTable
          scannedDevices={scannedDeviceList.scannedDevices}
          onRemoveDevice={handleRemoveScannedDevice}
          t={t}
        />
      ) : (
        <div className="empty-hint" style={{ marginTop: 12 }}>
          {t("defectSection.emptyHint")}
        </div>
      )}

      {replacementDeviceList.scannedDevices.length ? (
        <ReplacementDeviceTable
          replacementDevices={replacementDeviceList.scannedDevices}
          onRemoveDevice={handleRemoveReplacementDevice}
          t={t}
        />
      ) : null}

      {scannedDeviceList.scannedDevices.length ? (
        <div className="form-row" style={{ marginTop: 10 }}>
          <button className="btn btn-primary" disabled={isSubmittingDefect} onClick={handleSubmitDefect}>
            {isSubmittingDefect ? t("defectSection.registering") : t("defectSection.registerDefect")}
          </button>
        </div>
      ) : null}

      {isDefectLogVisible ? (
        <DefectRequestsLogModal
          onClose={() => setIsDefectLogVisible(false)}
          onOpenDefectRecord={(defectRecord) => {
            setIsDefectLogVisible(false);
            setSelectedDefectRecordForDetail(defectRecord);
          }}
        />
      ) : null}

      {selectedDefectRecordForDetail ? (
        <DefectRequestDetailModal
          defectRecord={selectedDefectRecordForDetail}
          onClose={() => setSelectedDefectRecordForDetail(null)}
        />
      ) : null}

      {defectNotesImagePreviewUrls ? (
        <ImagesModal
          title={t("defectSection.notesImage")}
          urls={defectNotesImagePreviewUrls}
          onClose={() => setDefectNotesImagePreviewUrls(null)}
        />
      ) : null}

      {isReplacementPickerVisible ? (
        <ReplacementPickerModal
          onClose={() => setIsReplacementPickerVisible(false)}
          alreadyPickedDeviceCodes={replacementDeviceList.enteredDeviceCodes}
          onPickReplacementDevice={handlePickReplacementDeviceFromStorage}
        />
      ) : null}

      {isBeneficiaryNameListVisible ? (
        <Modal
          title={t("defectSection.beneficiariesList")}
          onClose={() => setIsBeneficiaryNameListVisible(false)}
          wide
          footer={
            <button className="btn" onClick={() => setIsBeneficiaryNameListVisible(false)}>
              {t("common.close")}
            </button>
          }
        >
          <Table
            columns={[
              { title: t("defectSection.name"), render: (candidateName) => candidateName },
              {
                title: "",
                render: (candidateName) => (
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={() => pickBeneficiaryNameFromList(candidateName)}
                  >
                    {t("defectSection.choose")}
                  </button>
                ),
              },
            ]}
            rows={beneficiaryNames}
            rowKey={(candidateName) => candidateName}
            emptyText={t("common.noData")}
          />
        </Modal>
      ) : null}
    </Card>
  );
}

function LastDefectSummaryBanner({ defectRecord, t }) {
  return (
    <div className="empty-hint" style={{ marginBottom: 8, fontWeight: 600 }}>
      {t("defectSection.lastDefect", {
        count: defectRecord.returned,
        reqId: defectRecord.defect_req_id,
      })}
      {defectRecord.affected_requests && defectRecord.affected_requests.length
        ? t("defectSection.createdFromRequests", {
            requests: defectRecord.affected_requests.join("، "),
          })
        : ""}
    </div>
  );
}

function ScannedDeviceTable({ scannedDevices, onRemoveDevice, t }) {
  return (
    <>
      <h4 style={{ marginTop: 14 }}>
        {t("defectSection.addedDevicesCount", { count: scannedDevices.length })}
      </h4>
      <div className="table-wrap" style={{ marginTop: 8 }}>
        <table className="grid">
          <thead>
            <tr>
              <th>ID</th>
              <th>{t("defectSection.requestNo")}</th>
              <th>{t("defectSection.receiver")}</th>
              <th>{t("defectSection.chip")}</th>
              <th>{t("defectSection.card")}</th>
              <th>{t("defectSection.model")}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {scannedDevices.map((scannedDevice) => (
              <tr key={scannedDevice.ID}>
                <td>{scannedDevice.ID}</td>
                <td>{scannedDevice.req_id || "—"}</td>
                <td>{scannedDevice.DecoderSerialNo || "—"}</td>
                <td>{scannedDevice.ChipSerialNo || "—"}</td>
                <td>{scannedDevice.CardSerialNo || "—"}</td>
                <td>{scannedDevice.Model_name || "—"}</td>
                <td>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={() => onRemoveDevice(scannedDevice.ID)}
                  >
                    {t("common.delete")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function ReplacementDeviceTable({ replacementDevices, onRemoveDevice, t }) {
  return (
    <>
      <h4 style={{ marginTop: 14 }}>
        {t("defectSection.replacementDevicesCount", { count: replacementDevices.length })}
      </h4>
      <div className="table-wrap" style={{ marginTop: 8 }}>
        <table className="grid">
          <thead>
            <tr>
              <th>ID</th>
              <th>{t("defectSection.receiver")}</th>
              <th>{t("defectSection.chip")}</th>
              <th>{t("defectSection.card")}</th>
              <th>{t("defectSection.model")}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {replacementDevices.map((replacementDevice) => (
              <tr key={replacementDevice.ID}>
                <td>{replacementDevice.ID}</td>
                <td>{replacementDevice.DecoderSerialNo || "—"}</td>
                <td>{replacementDevice.ChipSerialNo || "—"}</td>
                <td>{replacementDevice.CardSerialNo || "—"}</td>
                <td>{replacementDevice.Model_name || "—"}</td>
                <td>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={() => onRemoveDevice(replacementDevice.ID)}
                  >
                    {t("common.delete")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function DefectRequestsLogModal({ onClose, onOpenDefectRecord }) {
  const { t } = useTranslation();
  const notify = useNotify();
  const [defectRecords, setDefectRecords] = useState([]);

  async function loadDefectRecords() {
    try {
      const response = await api("/defects/requests");
      setDefectRecords(response.requests || []);
    } catch (loadError) {
      console.error("Failed to load defect requests log:", loadError);
      notify(t("defectSection.lookupFailed"), "error");
    }
  }

  useEffect(() => {
    loadDefectRecords();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const columns = [
    { title: t("defectSection.no"), key: "req_id" },
    { title: t("defectSection.name"), key: "name" },
    { title: t("defectSection.date"), render: (record) => fmtTime(record.created_at) },
    {
      title: t("defectSection.deviceCount"),
      render: (record) => (record.device_ids || []).length,
    },
    {
      title: t("defectSection.fromRequests"),
      render: (record) => (record.source_requests || []).join("، ") || "—",
    },
    { title: t("defectSection.notes"), render: (record) => record.notes || "—" },
    {
      title: "",
      render: (record) => (
        <button className="btn btn-sm btn-primary" onClick={() => onOpenDefectRecord(record)}>
          {t("common.show")}
        </button>
      ),
    },
  ];

  return (
    <Modal
      title={t("defectSection.defectRequestsLog")}
      onClose={onClose}
      wide
      footer={
        <button className="btn" onClick={onClose}>
          {t("common.close")}
        </button>
      }
    >
      <Table columns={columns} rows={defectRecords} emptyText={t("defectSection.noDefectRequests")} />
    </Modal>
  );
}

function ReplacementPickerModal({ onClose, alreadyPickedDeviceCodes, onPickReplacementDevice }) {
  const { t } = useTranslation();
  const notify = useNotify();
  const [customerStorageItems, setCustomerStorageItems] = useState([]);
  const [isLoadingCustomerStorage, setIsLoadingCustomerStorage] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    api("/inventory/customer-items")
      .then((response) => setCustomerStorageItems(response.items || []))
      .catch((loadError) => {
        console.error("Failed to load customer service storage:", loadError);
        notify(loadError.message || t("defectSection.customerStoreLoadFailed"), "error");
      })
      .finally(() => setIsLoadingCustomerStorage(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const filteredCustomerStorageItems = normalizedSearchQuery
    ? customerStorageItems.filter((storageItem) =>
        Object.values(storageItem).some((fieldValue) =>
          String(fieldValue || "").toLowerCase().includes(normalizedSearchQuery),
        ),
      )
    : customerStorageItems;

  const columns = [
    { title: "ID", key: "ID" },
    { title: t("defectSection.receiver"), key: "DecoderSerialNo" },
    { title: t("defectSection.chip"), key: "ChipSerialNo" },
    { title: t("defectSection.card"), key: "CardSerialNo" },
    { title: t("defectSection.model"), key: "Model_name" },
    {
      title: "",
      render: (storageItem) => {
        const isAlreadyPicked = alreadyPickedDeviceCodes.has(String(storageItem.ID || "").trim());
        return (
          <button
            className="btn btn-sm btn-primary"
            disabled={isAlreadyPicked}
            onClick={() => onPickReplacementDevice(storageItem)}
          >
            {isAlreadyPicked ? t("defectSection.added") : t("defectSection.choose")}
          </button>
        );
      },
    },
  ];

  return (
    <Modal
      title={t("defectSection.pickReplacementTitle", { count: customerStorageItems.length })}
      onClose={onClose}
      wide
      footer={
        <button className="btn" onClick={onClose}>
          {t("common.close")}
        </button>
      }
    >
      <div className="field" style={{ marginBottom: 10 }}>
        <input
          autoFocus
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder={t("defectSection.searchPlaceholder")}
        />
      </div>
      {isLoadingCustomerStorage ? (
        <div className="empty-hint">{t("common.loading")}</div>
      ) : (
        <Table
          columns={columns}
          rows={filteredCustomerStorageItems}
          rowKey={(storageItem) => storageItem.ID}
          emptyText={t("defectSection.noDevicesCustomerStore")}
        />
      )}
    </Modal>
  );
}

function DefectRequestDetailModal({ defectRecord, onClose }) {
  const { t } = useTranslation();
  const [previewImageUrls, setPreviewImageUrls] = useState(null);

  const scannedDeviceColumns = [
    { title: "ID", key: "ID", render: (_row, rowIndex) => rowIndex + 1 },
    { title: t("defectSection.carton"), key: "CartonSerialNo" },
    { title: t("defectSection.receiver"), key: "DecoderSerialNo" },
    { title: t("defectSection.defectType"), key: "DefectType" },
    { title: t("defectSection.customerName"), key: "CustomerName" },
  ];
  const replacementDeviceColumns = [
    { title: "ID", key: "ID" },
    { title: t("defectSection.receiver"), key: "DecoderSerialNo" },
    { title: t("defectSection.chip"), key: "ChipSerialNo" },
    { title: t("defectSection.card"), key: "CardSerialNo" },
    { title: t("defectSection.model"), key: "Model_name" },
  ];

  return (
    <Modal
      title={t("defectSection.defectRecord", { id: defectRecord.req_id })}
      onClose={onClose}
      wide
      footer={
        <button className="btn" onClick={onClose}>
          {t("common.close")}
        </button>
      }
    >
      <div className="details-grid" style={{ marginBottom: 12 }}>
        <div className="kv">
          <b>{t("defectSection.defectNo")}:</b> {defectRecord.req_id}
        </div>
        <div className="kv">
          <b>{t("defectSection.name")}:</b> {defectRecord.name}
        </div>
        <div className="kv">
          <b>{t("defectSection.type")}:</b> {defectRecord.beneficiary_type || "—"}
        </div>
        <div className="kv">
          <b>{t("defectSection.date")}:</b> {fmtTime(defectRecord.created_at)}
        </div>
        <div className="kv">
          <b>{t("defectSection.fromRequests")}:</b>{" "}
          {(defectRecord.source_requests || []).join("، ") || "—"}
        </div>
        <div className="kv">
          <b>{t("defectSection.notes")}:</b> {defectRecord.notes || t("defectSection.noNotes")}
        </div>
      </div>
      {defectRecord.notes_image ? (
        <div className="img-thumbs" style={{ marginBottom: 12 }}>
          <img
            className="img-thumb"
            src={defectRecord.notes_image}
            onClick={() => setPreviewImageUrls([defectRecord.notes_image])}
            alt=""
          />
        </div>
      ) : null}
      <Table
        columns={scannedDeviceColumns}
        rows={defectRecord.devices_data || []}
        rowKey={(row) => row.ID}
        emptyText={t("defectSection.noDevices")}
      />
      {defectRecord.replacements_data && defectRecord.replacements_data.length ? (
        <>
          <h4 style={{ marginTop: 14 }}>
            {t("defectSection.replacementDevicesCount", {
              count: defectRecord.replacements_data.length,
            })}
          </h4>
          <Table
            columns={replacementDeviceColumns}
            rows={defectRecord.replacements_data}
            rowKey={(row) => row.ID}
            emptyText={t("defectSection.noReplacementDevices")}
          />
        </>
      ) : null}
      {previewImageUrls ? (
        <ImagesModal
          title={t("defectSection.notesImage")}
          urls={previewImageUrls}
          onClose={() => setPreviewImageUrls(null)}
        />
      ) : null}
    </Modal>
  );
}

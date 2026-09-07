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

function buildReturnDeviceLookupUrl(beneficiaryName, scannedCode, beneficiaryType) {
  const lookupParams = new URLSearchParams({
    name: beneficiaryName,
    carton: scannedCode,
    source: beneficiaryType,
  });
  return `/returns/lookup?${lookupParams}`;
}

async function fetchMatchedReturnDevices(beneficiaryName, scannedCode, beneficiaryType) {
  const lookupUrl = buildReturnDeviceLookupUrl(beneficiaryName, scannedCode, beneficiaryType);
  const lookupResponse = await api(lookupUrl);
  return lookupResponse.items || [];
}

function buildReturnSubmissionPayload({
  beneficiaryName,
  beneficiaryType,
  returnNotes,
  returnNotesImageUrl,
  scannedDevices,
}) {
  return {
    name: beneficiaryName.trim(),
    notes: returnNotes,
    notes_image: returnNotesImageUrl,
    devices: scannedDevices,
    source: beneficiaryType,
  };
}

function buildReturnCreatedMessage(t, createdReturnRecord) {
  const baseMessage = t("returnSection.created", {
    count: createdReturnRecord.returned,
    reqId: createdReturnRecord.return_req_id,
    storage: t("storage.storage_return"),
  });
  const sourceRequestsMessage =
    createdReturnRecord.affected_requests && createdReturnRecord.affected_requests.length
      ? t("returnSection.createdFromRequests", {
          requests: createdReturnRecord.affected_requests.join("، "),
        })
      : "";
  return baseMessage + sourceRequestsMessage;
}

export default function ReturnSection() {
  const { t } = useTranslation();
  const notify = useNotify();

  const scannedDeviceList = useScannedDeviceList({
    onDuplicateCode: (duplicateCode) =>
      notify(t("returnSection.codeAlreadyEntered", { value: duplicateCode }), "error"),
    onDeviceAlreadyAdded: () => notify(t("returnSection.deviceAlreadyAdded"), "error"),
  });

  const beneficiaryDirectory = useBeneficiaryDirectory({
    namesEndpoint: "/requests/names",
    onBeneficiaryReset: scannedDeviceList.clearScannedDevices,
  });
  const { beneficiaryType, beneficiaryName, setBeneficiaryName, beneficiaryNames } =
    beneficiaryDirectory;

  const [cartonNumberInput, setCartonNumberInput] = useState("");
  const [scannedDeviceCodeInput, setScannedDeviceCodeInput] = useState("");
  const [returnNotes, setReturnNotes] = useState("");
  const [returnNotesImageUrl, setReturnNotesImageUrl] = useState("");
  const [returnNotesImagePreviewUrls, setReturnNotesImagePreviewUrls] = useState(null);
  const [isSubmittingReturn, setIsSubmittingReturn] = useState(false);
  const [lastCreatedReturnRecord, setLastCreatedReturnRecord] = useState(null);
  const [isBeneficiaryNameListVisible, setIsBeneficiaryNameListVisible] = useState(false);
  const [isReturnLogVisible, setIsReturnLogVisible] = useState(false);
  const [selectedReturnRecordForDetail, setSelectedReturnRecordForDetail] = useState(null);
  const scannedDeviceCodeInputRef = useRef(null);

  function pickBeneficiaryNameFromList(pickedName) {
    setBeneficiaryName(pickedName);
    setIsBeneficiaryNameListVisible(false);
    notify(t("returnSection.nameSelected", { name: pickedName }));
  }

  async function handleReturnNotesImageUpload(files) {
    try {
      const uploadResponse = await uploadImages(files);
      if (uploadResponse.urls && uploadResponse.urls.length) {
        setReturnNotesImageUrl(uploadResponse.urls[0]);
      }
    } catch (uploadError) {
      console.error("Failed to upload return notes image:", uploadError);
      notify(t("returnSection.failedToComplete"), "error");
    }
  }

  // Carton search requires an actual match — a carton number on its own
  // isn't a device, so unlike the code scanner there is nothing sensible
  // to fall back to when nothing is found.
  async function handleSearchCarton() {
    if (!beneficiaryName.trim()) {
      notify(t("returnSection.typeBeneficiaryNameFirst"), "error");
      return;
    }
    const cartonNumber = cartonNumberInput.trim();
    if (!cartonNumber) {
      notify(t("returnSection.enterCartonNo"), "error");
      return;
    }
    if (scannedDeviceList.hasCodeAlreadyBeenEntered(cartonNumber)) {
      notify(t("returnSection.codeAlreadyEntered", { value: cartonNumber }), "error");
      return;
    }

    let matchedDevices;
    try {
      matchedDevices = await fetchMatchedReturnDevices(
        beneficiaryName.trim(),
        cartonNumber,
        beneficiaryType,
      );
    } catch (lookupError) {
      console.error(`Carton lookup failed for "${cartonNumber}":`, lookupError);
      notify(t("returnSection.noDevicesForCarton"), "error");
      return;
    }
    if (!matchedDevices.length) {
      notify(t("returnSection.noDevicesForCarton"), "error");
      return;
    }

    const addedDevices = scannedDeviceList.addResolvedDevices(matchedDevices, cartonNumber);
    if (addedDevices.length) {
      notify(t("returnSection.addedDevices", { count: addedDevices.length, value: cartonNumber }));
    }
    setCartonNumberInput("");
  }

  async function handleScanReturnDeviceCode(rawScannedCode) {
    if (!beneficiaryName.trim()) {
      notify(t("returnSection.typeBeneficiaryNameFirst"), "error");
      return;
    }

    const lookupDeviceByCode = (scannedCode) =>
      fetchMatchedReturnDevices(beneficiaryName.trim(), scannedCode, beneficiaryType);
    const scanResult = await scannedDeviceList.scanDeviceCode(rawScannedCode, lookupDeviceByCode);
    if (!scanResult) return;

    setScannedDeviceCodeInput("");
    const { addedDevices, deviceWasMatched } = scanResult;
    if (!addedDevices.length) return;

    notify(
      deviceWasMatched
        ? t("returnSection.addedDevices", { count: addedDevices.length, value: rawScannedCode })
        : t("returnSection.addedDevice", { value: rawScannedCode }),
    );
  }

  function handleRemoveScannedDevice(deviceId) {
    scannedDeviceList.removeScannedDevice(deviceId);
    notify(t("returnSection.deviceRemoved", { id: deviceId }));
  }

  function resetReturnFormAfterSubmit() {
    scannedDeviceList.clearScannedDevices();
    setCartonNumberInput("");
    setScannedDeviceCodeInput("");
    setReturnNotes("");
    setReturnNotesImageUrl("");
  }

  async function handleSubmitReturn() {
    if (!beneficiaryName.trim()) {
      notify(t("returnSection.typeBeneficiaryName"), "error");
      return;
    }
    if (!scannedDeviceList.scannedDevices.length) {
      notify(t("returnSection.addAtLeastOneDevice"), "error");
      return;
    }

    setIsSubmittingReturn(true);
    try {
      const submissionPayload = buildReturnSubmissionPayload({
        beneficiaryName,
        beneficiaryType,
        returnNotes,
        returnNotesImageUrl,
        scannedDevices: scannedDeviceList.scannedDevices,
      });
      const createdReturnRecord = await api("/returns", {
        method: "POST",
        body: submissionPayload,
      });

      notify(buildReturnCreatedMessage(t, createdReturnRecord));
      setLastCreatedReturnRecord(createdReturnRecord);
      resetReturnFormAfterSubmit();
    } catch (submitError) {
      console.error("Failed to submit return:", submitError);
      notify(submitError.message || t("returnSection.failedToComplete"), "error");
    } finally {
      setIsSubmittingReturn(false);
    }
  }

  return (
    <Card title={t("returnSection.title")}>
      {lastCreatedReturnRecord ? (
        <LastReturnSummaryBanner returnRecord={lastCreatedReturnRecord} t={t} />
      ) : null}

      <div className="form-grid">
        <div className="field">
          <label>{t("returnSection.beneficiaryType")}</label>
          <div className="form-row" style={{ gap: 6 }}>
            <button
              type="button"
              className={`btn btn-sm ${beneficiaryType === BENEFICIARY_SOURCE_AGENT ? "btn-primary" : ""}`}
              onClick={() => beneficiaryDirectory.switchBeneficiaryType(BENEFICIARY_SOURCE_AGENT)}
            >
              {t("returnSection.agent")}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${beneficiaryType === BENEFICIARY_SOURCE_CUSTOMER ? "btn-primary" : ""}`}
              onClick={() => beneficiaryDirectory.switchBeneficiaryType(BENEFICIARY_SOURCE_CUSTOMER)}
            >
              {t("returnSection.customer")}
            </button>
          </div>
        </div>
        <div className="field">
          <label>{t("returnSection.beneficiaryName")}</label>
          <div className="form-row" style={{ gap: 6 }}>
            <input
              list="return-names-list"
              value={beneficiaryName}
              onChange={(event) => setBeneficiaryName(event.target.value)}
              placeholder={t("returnSection.namePlaceholder")}
            />
            <datalist id="return-names-list">
              {beneficiaryNames.map((candidateName) => (
                <option key={candidateName} value={candidateName} />
              ))}
            </datalist>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setIsBeneficiaryNameListVisible(true)}
            >
              {t("returnSection.list")}
            </button>
          </div>
        </div>
      </div>

      <div className="form-row" style={{ marginTop: 12 }}>
        <div className="field">
          <label>{t("returnSection.notes")}</label>
          <textarea
            rows={4}
            value={returnNotes}
            onChange={(event) => setReturnNotes(event.target.value)}
          />
        </div>
        <div className="field">
          <label>{t("returnSection.notesImage")}</label>
          <input
            type="file"
            accept="image/*,.pdf"
            onChange={(event) => handleReturnNotesImageUpload(event.target.files)}
          />
          {returnNotesImageUrl ? (
            <div className="img-thumbs">
              <img
                className="img-thumb"
                src={returnNotesImageUrl}
                onClick={() => setReturnNotesImagePreviewUrls([returnNotesImageUrl])}
                alt=""
              />
            </div>
          ) : null}
        </div>
      </div>

      <div className="form-grid" style={{ marginTop: 12 }}>
        <div className="field">
          <label>{t("returnSection.cartonLabel")}</label>
          <div className="form-row" style={{ gap: 6 }}>
            <input
              value={cartonNumberInput}
              onChange={(event) => setCartonNumberInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                handleSearchCarton();
              }}
              placeholder={t("returnSection.cartonNoPlaceholder")}
            />
            <button type="button" className="btn" onClick={handleSearchCarton}>
              {t("common.search")}
            </button>
          </div>
        </div>
        <div className="field">
          <label>{t("returnSection.scanDeviceLabel")}</label>
          <div className="form-row" style={{ gap: 6 }}>
            <input
              ref={scannedDeviceCodeInputRef}
              autoFocus
              value={scannedDeviceCodeInput}
              onChange={(event) => setScannedDeviceCodeInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                handleScanReturnDeviceCode(scannedDeviceCodeInput);
              }}
              placeholder={t("returnSection.scanPlaceholder")}
            />
            <button
              type="button"
              className="btn"
              onClick={() => handleScanReturnDeviceCode(scannedDeviceCodeInput)}
            >
              {t("common.add")}
            </button>
          </div>
        </div>
      </div>

      <div className="form-row" style={{ marginTop: 12 }}>
        <button className="btn btn-sm" onClick={() => setIsReturnLogVisible(true)}>
          {t("returnSection.returnRequestsLog")}
        </button>
        {scannedDeviceList.scannedDevices.length ? (
          <button className="btn" onClick={scannedDeviceList.clearScannedDevices}>
            {t("returnSection.clearList")}
          </button>
        ) : null}
      </div>

      {scannedDeviceList.scannedDevices.length ? (
        <>
          <ScannedReturnDeviceTable
            scannedDevices={scannedDeviceList.scannedDevices}
            onRemoveDevice={handleRemoveScannedDevice}
            t={t}
          />
          <div className="form-row" style={{ marginTop: 10 }}>
            <button
              className="btn btn-primary"
              disabled={isSubmittingReturn}
              onClick={handleSubmitReturn}
            >
              {isSubmittingReturn ? t("returnSection.returning") : t("returnSection.registerReturn")}
            </button>
          </div>
        </>
      ) : (
        <div className="empty-hint" style={{ marginTop: 12 }}>
          {t("returnSection.emptyHint")}
        </div>
      )}

      {isReturnLogVisible ? (
        <ReturnRequestsLogModal
          onClose={() => setIsReturnLogVisible(false)}
          onOpenReturnRecord={(returnRecord) => {
            setIsReturnLogVisible(false);
            setSelectedReturnRecordForDetail(returnRecord);
          }}
        />
      ) : null}

      {selectedReturnRecordForDetail ? (
        <ReturnRequestDetailModal
          returnRecord={selectedReturnRecordForDetail}
          onClose={() => setSelectedReturnRecordForDetail(null)}
        />
      ) : null}

      {returnNotesImagePreviewUrls ? (
        <ImagesModal
          title={t("returnSection.notesImage")}
          urls={returnNotesImagePreviewUrls}
          onClose={() => setReturnNotesImagePreviewUrls(null)}
        />
      ) : null}

      {isBeneficiaryNameListVisible ? (
        <Modal
          title={t("returnSection.beneficiariesList")}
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
              { title: t("returnSection.name"), render: (candidateName) => candidateName },
              {
                title: "",
                render: (candidateName) => (
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={() => pickBeneficiaryNameFromList(candidateName)}
                  >
                    {t("returnSection.choose")}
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

function LastReturnSummaryBanner({ returnRecord, t }) {
  return (
    <div className="empty-hint" style={{ marginBottom: 8, fontWeight: 600 }}>
      {t("returnSection.lastReturn", {
        count: returnRecord.returned,
        reqId: returnRecord.return_req_id,
      })}
      {returnRecord.affected_requests && returnRecord.affected_requests.length
        ? t("returnSection.createdFromRequests", {
            requests: returnRecord.affected_requests.join("، "),
          })
        : ""}
    </div>
  );
}

function ScannedReturnDeviceTable({ scannedDevices, onRemoveDevice, t }) {
  return (
    <>
      <h4 style={{ marginTop: 14 }}>
        {t("returnSection.addedDevicesCount", { count: scannedDevices.length })}
      </h4>
      <div className="table-wrap" style={{ marginTop: 8 }}>
        <table className="grid">
          <thead>
            <tr>
              <th>ID</th>
              <th>{t("returnSection.requestNo")}</th>
              <th>{t("returnSection.receiver")}</th>
              <th>{t("returnSection.chip")}</th>
              <th>{t("returnSection.card")}</th>
              <th>{t("returnSection.model")}</th>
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

function ReturnRequestsLogModal({ onClose, onOpenReturnRecord }) {
  const { t } = useTranslation();
  const notify = useNotify();
  const [returnRecords, setReturnRecords] = useState([]);

  useEffect(() => {
    api("/returns/requests")
      .then((response) => setReturnRecords(response.requests || []))
      .catch((loadError) => {
        console.error("Failed to load return requests log:", loadError);
        notify(t("returnSection.failedToComplete"), "error");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const columns = [
    { title: t("returnSection.no"), key: "req_id" },
    { title: t("returnSection.name"), key: "name" },
    { title: t("returnSection.date"), render: (record) => fmtTime(record.created_at) },
    {
      title: t("returnSection.deviceCount"),
      render: (record) => (record.device_ids || []).length,
    },
    {
      title: t("returnSection.fromRequests"),
      render: (record) => (record.source_requests || []).join("، ") || "—",
    },
    { title: t("returnSection.notes"), render: (record) => record.notes || "—" },
    {
      title: "",
      render: (record) => (
        <button className="btn btn-sm btn-primary" onClick={() => onOpenReturnRecord(record)}>
          {t("common.show")}
        </button>
      ),
    },
  ];

  return (
    <Modal
      title={t("returnSection.returnRequestsLog")}
      onClose={onClose}
      wide
      footer={
        <button className="btn" onClick={onClose}>
          {t("common.close")}
        </button>
      }
    >
      <Table columns={columns} rows={returnRecords} emptyText={t("returnSection.noReturnRequests")} />
    </Modal>
  );
}

function ReturnRequestDetailModal({ returnRecord, onClose }) {
  const { t } = useTranslation();
  const [previewImageUrls, setPreviewImageUrls] = useState(null);

  const scannedDeviceColumns = [
    { title: "ID", key: "ID" },
    { title: t("returnSection.receiver"), key: "DecoderSerialNo" },
    { title: t("returnSection.chip"), key: "ChipSerialNo" },
    { title: t("returnSection.card"), key: "CardSerialNo" },
    { title: t("returnSection.model"), key: "Model_name" },
  ];

  return (
    <Modal
      title={t("returnSection.returnRecord", { id: returnRecord.req_id })}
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
          <b>{t("returnSection.returnNo")}:</b> {returnRecord.req_id}
        </div>
        <div className="kv">
          <b>{t("returnSection.name")}:</b> {returnRecord.name}
        </div>
        <div className="kv">
          <b>{t("returnSection.type")}:</b> {returnRecord.beneficiary_type || "—"}
        </div>
        <div className="kv">
          <b>{t("returnSection.date")}:</b> {fmtTime(returnRecord.created_at)}
        </div>
        <div className="kv">
          <b>{t("returnSection.fromRequests")}:</b>{" "}
          {(returnRecord.source_requests || []).join("، ") || "—"}
        </div>
        <div className="kv">
          <b>{t("returnSection.notes")}:</b> {returnRecord.notes || t("returnSection.noNotes")}
        </div>
      </div>
      {returnRecord.notes_image ? (
        <div className="img-thumbs" style={{ marginBottom: 12 }}>
          <img
            className="img-thumb"
            src={returnRecord.notes_image}
            onClick={() => setPreviewImageUrls([returnRecord.notes_image])}
            alt=""
          />
        </div>
      ) : null}
      <Table
        columns={scannedDeviceColumns}
        rows={returnRecord.devices_data || []}
        rowKey={(row) => row.ID}
        emptyText={t("returnSection.noDevices")}
      />
      {previewImageUrls ? (
        <ImagesModal
          title={t("returnSection.notesImage")}
          urls={previewImageUrls}
          onClose={() => setPreviewImageUrls(null)}
        />
      ) : null}
    </Modal>
  );
}

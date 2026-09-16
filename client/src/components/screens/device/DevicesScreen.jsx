import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, uploadImages } from "../../../api.js";
import { useNotify } from "../../ui.jsx";
import RequestPanel from "../../request/RequestPanel.jsx";
import DevicesSection from "./DevicesSection.jsx";
import ImagesModal from "../../request/ImagesModal.jsx";
import { useNav } from "../../../App.jsx";
import { exportCsv } from "../../../utils.js";
import useChatDrawer from "../../chat/useChatDrawer.jsx";
import { useAsyncAction } from "../../../hooks/useAsyncAction.js";

function toggleIdInSelectionSet(selectedIdSet, setSelectedIdSet, deviceId) {
  setSelectedIdSet((previousSelectedIds) => {
    const nextSelectedIds = new Set(previousSelectedIds);
    if (nextSelectedIds.has(deviceId)) nextSelectedIds.delete(deviceId);
    else nextSelectedIds.add(deviceId);
    return nextSelectedIds;
  });
}

export default function DevicesScreen() {
  const notify = useNotify();
  const { t } = useTranslation();
  const { selectedRequest, setSelectedRequest } = useNav();

  const [reqId, setReqId] = useState("");
  const [request, setRequest] = useState(null);
  const [storageId, setStorageId] = useState("storage_1");
  const [storageCounts, setStorageCounts] = useState([]);
  const [customerStorageItems, setCustomerStorageItems] = useState([]);
  const [activeSection, setActiveSection] = useState("summary");

  const [cartonNo, setCartonNo] = useState("");
  const [cartonSku, setCartonSku] = useState("");
  const [cartonDuration, setCartonDuration] = useState("");
  const [cartonDeviceTable, setCartonDeviceTable] = useState([]);
  const [selectedCartonDeviceIds, setSelectedCartonDeviceIds] = useState(new Set());

  const [customerStorageSearchQuery, setCustomerStorageSearchQuery] = useState("");
  const [selectedCustomerStorageItemIds, setSelectedCustomerStorageItemIds] = useState(new Set());
  const [individualDeviceTable, setIndividualDeviceTable] = useState([]);
  const [selectedIndividualDeviceIds, setSelectedIndividualDeviceIds] = useState(new Set());
  const [customerImportScanCode, setCustomerImportScanCode] = useState("");

  const [deliveryMethod, setDeliveryMethod] = useState("shipment");
  const [bolNumber, setBolNumber] = useState("");
  const [carrier, setCarrier] = useState("");
  const [shipDate, setShipDate] = useState("");
  const [shipImage, setShipImage] = useState("");
  const [handDate, setHandDate] = useState("");
  const [handReceiver, setHandReceiver] = useState("");
  const [handNotes, setHandNotes] = useState("");
  const [handImage, setHandImage] = useState("");
  const [imagePreviewUrls, setImagePreviewUrls] = useState(null);

  const drawerItems = [
    { key: "summary", label: t("devicesScreen.drawerSummary") },
    { key: "delivery", label: t("devicesScreen.drawerDelivery") },
    { key: "actions", label: t("devicesScreen.drawerActions") },
    { key: "saved", label: t("devicesScreen.drawerSaved") },
    { key: "return", label: t("devicesScreen.drawerReturn") },
    { key: "defect", label: t("devicesScreen.drawerDefect") },
    { key: "chat", label: t("messageWindow.chat") },
  ];

  const chat = useChatDrawer({
    currentTab: "devices",
    active: activeSection === "chat",
    onOpen: () => setActiveSection("chat"),
    onClose: () => setActiveSection("summary"),
  });

  async function loadRequestById(requestId) {
    try {
      const requestResponse = await api(`/requests/${encodeURIComponent(requestId)}`);
      setRequest({ ...requestResponse.req, display: requestResponse.display });
    } catch (loadRequestError) {
      console.error(`Failed to load request "${requestId}":`, loadRequestError);
      notify(t("devicesScreen.selectRequestFirst"), "error");
      setRequest(null);
    }
  }

  useEffect(() => {
    if (selectedRequest && selectedRequest.req_id) {
      setReqId(selectedRequest.req_id);
      loadRequestById(selectedRequest.req_id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRequest]);

  useEffect(() => {
    if (!reqId) {
      setRequest(null);
      return;
    }
    loadRequestById(reqId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reqId]);

  useEffect(() => {
    api(`/inventory?storage_id=${storageId}`)
      .then((inventoryResponse) => setStorageCounts(inventoryResponse.counts || []))
      .catch((loadCountsError) => {
        console.error("Failed to load storage counts:", loadCountsError);
        setStorageCounts([]);
      });
  }, [storageId, request]);

  // "Import from storage" (browse list + barcode scan) now reads from
  // whichever storage is selected on the radio buttons, not always مخزن
  // خدمة العملاء — so this has to re-run whenever storageId changes.
  useEffect(() => {
    api(`/inventory/customer-items?storage_id=${storageId}`)
      .then((inventoryResponse) => setCustomerStorageItems(inventoryResponse.items || []))
      .catch((loadCustomerItemsError) => {
        console.error(`Failed to load items for storage "${storageId}":`, loadCustomerItemsError);
        setCustomerStorageItems([]);
      });
  }, [request, storageId]);

  const currentDevices = request
    ? request.devices_data || request.devices_serials || []
    : [];

  const customerName = request?.name || "—";
  const invoiceNumber = request?.display?.invoice_number || request?.invoice_number || "—";

  const [isFetchingCarton, fetchCarton] = useAsyncAction(async () => {
    if (!cartonNo.trim()) {
      notify(t("devicesScreen.enterCartonNo"), "error");
      return;
    }
    try {
      const cartonLookupParams = new URLSearchParams({
        carton: cartonNo.trim(),
        storage_id: storageId,
      });
      const cartonLookupResponse = await api(`/inventory/carton?${cartonLookupParams}`);
      if (!cartonLookupResponse.items.length) {
        notify(
          t("devicesScreen.cartonNotFound", {
            carton: cartonNo.trim(),
            storage: t("storage." + storageId),
          }),
          "error",
        );
        return;
      }
      const cartonDevicesWithMeta = cartonLookupResponse.items.map((cartonDevice) => ({
        ...cartonDevice,
        sku: cartonSku.trim(),
        duration: cartonDuration.trim(),
      }));
      const existingDeviceIds = new Set(cartonDeviceTable.map((device) => device.ID));
      const newCartonDevices = cartonDevicesWithMeta.filter(
        (cartonDevice) => !existingDeviceIds.has(cartonDevice.ID),
      );
      setCartonDeviceTable((previousTable) => [...previousTable, ...newCartonDevices]);
      notify(t("devicesScreen.addedFromCarton", { count: newCartonDevices.length }));
      setCartonNo("");
    } catch (fetchCartonError) {
      console.error(`Failed to fetch carton "${cartonNo}":`, fetchCartonError);
      notify(
        fetchCartonError.message ||
          t("devicesScreen.cartonNotFound", {
            carton: cartonNo.trim(),
            storage: t("storage." + storageId),
          }),
        "error",
      );
    }
  });

  function deleteCarton() {
    if (!cartonNo.trim()) return notify(t("devicesScreen.enterCartonNo"), "error");
    const trimmedCartonNumber = cartonNo.trim();
    const remainingCartonDevices = cartonDeviceTable.filter(
      (cartonDevice) => String(cartonDevice.CartonSerialNo || "") !== trimmedCartonNumber,
    );
    const removedDeviceCount = cartonDeviceTable.length - remainingCartonDevices.length;
    if (!removedDeviceCount) {
      notify(t("devicesScreen.cartonNotInTable", { carton: trimmedCartonNumber }), "error");
      return;
    }
    setCartonDeviceTable(remainingCartonDevices);
    setSelectedCartonDeviceIds((previousSelectedIds) => {
      const nextSelectedIds = new Set(previousSelectedIds);
      for (const cartonDevice of cartonDeviceTable) {
        if (String(cartonDevice.CartonSerialNo || "") === trimmedCartonNumber) {
          nextSelectedIds.delete(cartonDevice.ID);
        }
      }
      return nextSelectedIds;
    });
    notify(
      t("devicesScreen.deletedFromCarton", {
        count: removedDeviceCount,
        carton: trimmedCartonNumber,
      }),
    );
    setCartonNo("");
  }

  function addCustSelected() {
    const pickedCustomerStorageItems = customerStorageItems.filter((storageItem) =>
      selectedCustomerStorageItemIds.has(storageItem.ID),
    );
    if (!pickedCustomerStorageItems.length) {
      notify(t("devicesScreen.selectFromCustomerStorage"), "error");
      return;
    }
    const existingDeviceIds = new Set(individualDeviceTable.map((device) => device.ID));
    const newIndividualDevices = pickedCustomerStorageItems.filter(
      (storageItem) => !existingDeviceIds.has(storageItem.ID),
    );
    setIndividualDeviceTable((previousTable) => [...previousTable, ...newIndividualDevices]);
    notify(t("devicesScreen.addedDevices", { count: newIndividualDevices.length }));
    setSelectedCustomerStorageItemIds(new Set());
  }

  // Barcode-scan add for "Import from storage" — looks the code up in
  // whichever storage is selected on the radio buttons (storageId), not
  // hardcoded to مخزن خدمة العملاء. Mirrors the carton-fetch flow above,
  // just for a single device instead of a whole carton.
  async function addScannedItem() {
    const code = customerImportScanCode.trim();
    if (!code) return;
    if (individualDeviceTable.some((device) => device.ID === code)) {
      notify(t("devicesScreen.barcodeAlreadyAdded"), "error");
      return;
    }
    try {
      const lookupParams = new URLSearchParams({ code, storage_id: storageId });
      const lookupResponse = await api(`/inventory/lookup?${lookupParams}`);
      if (!lookupResponse.item) {
        notify(t("devicesScreen.barcodeNotFound", { code }), "error");
        return;
      }
      setIndividualDeviceTable((previousTable) => [...previousTable, lookupResponse.item]);
      setCustomerImportScanCode("");
    } catch (lookupError) {
      console.error(`Failed to look up device "${code}" in storage "${storageId}":`, lookupError);
      notify(lookupError.message || t("devicesScreen.barcodeNotFound", { code }), "error");
    }
  }

  function deleteSelected() {
    setCartonDeviceTable((previousTable) =>
      previousTable.filter((device) => !selectedCartonDeviceIds.has(device.ID)),
    );
    setIndividualDeviceTable((previousTable) =>
      previousTable.filter((device) => !selectedIndividualDeviceIds.has(device.ID)),
    );
    setSelectedCartonDeviceIds(new Set());
    setSelectedIndividualDeviceIds(new Set());
    notify(t("devicesScreen.deletedSelected"));
  }

  function deleteAll() {
    if (!window.confirm(t("devicesScreen.confirmDeleteAll"))) return;
    setCartonDeviceTable([]);
    setIndividualDeviceTable([]);
    setSelectedCartonDeviceIds(new Set());
    setSelectedIndividualDeviceIds(new Set());
  }

  function exportDevices() {
    exportCsv(
      `devices_${reqId || "table"}.csv`,
      [
        t("devicesScreen.customerName"),
        t("devicesScreen.invoiceNumber"),
        "ID",
        "CartonSerialNo",
        "DecoderSerialNo",
        "ChipSerialNo",
        "CardSerialNo",
        "Model_name",
        "SKU",
        t("devicesScreen.duration"),
      ],
      cartonDeviceTable.concat(individualDeviceTable).map((deviceRow) => [
        customerName,
        invoiceNumber,
        deviceRow.ID,
        deviceRow.CartonSerialNo,
        deviceRow.DecoderSerialNo,
        deviceRow.ChipSerialNo,
        deviceRow.CardSerialNo,
        deviceRow.Model_name,
        deviceRow.sku,
        deviceRow.duration,
      ]),
    );
  }

  function buildDevicesData() {
    return [
      ...cartonDeviceTable.map((device) => ({ ...device, import_source: "carton" })),
      ...individualDeviceTable.map((device) => ({ ...device, import_source: "individual" })),
    ];
  }

  const [isSavingDevices, saveAndDeduct] = useAsyncAction(async () => {
    if (!reqId) {
      notify(t("devicesScreen.selectRequestFirst"), "error");
      return;
    }
    const devicesToDispatch = buildDevicesData();
    if (!devicesToDispatch.length && !(request && request.devices_confirmed)) {
      notify(t("devicesScreen.noDevicesInTables"), "error");
      return;
    }
    try {
      const dispatchResponse = await api(
        `/requests/${encodeURIComponent(reqId)}/confirm-dispatch`,
        { method: "POST", body: { devices_data: devicesToDispatch, storage_id: storageId } },
      );
      notify(dispatchResponse.summary || t("devicesScreen.savedAndDeducted"));
      setCartonDeviceTable([]);
      setIndividualDeviceTable([]);
      setSelectedCartonDeviceIds(new Set());
      setSelectedIndividualDeviceIds(new Set());
      setRequest({ ...dispatchResponse.req, display: null });
    } catch (dispatchError) {
      console.error(`Failed to confirm dispatch for request "${reqId}":`, dispatchError);
      notify(dispatchError.message || t("devicesScreen.noDevicesInTables"), "error");
    }
  });

  async function uploadDeliveryImage(files, imageKind) {
    try {
      const uploadResponse = await uploadImages(files);
      if (uploadResponse.urls && uploadResponse.urls.length) {
        if (imageKind === "ship") setShipImage(uploadResponse.urls[0]);
        else setHandImage(uploadResponse.urls[0]);
      }
    } catch (uploadImageError) {
      console.error(`Failed to upload ${imageKind} delivery image:`, uploadImageError);
      notify(t("devicesScreen.enterBolNumber"), "error");
    }
  }

  async function submitShipmentDelivery() {
    if (!bolNumber.trim()) {
      notify(t("devicesScreen.enterBolNumber"), "error");
      return false;
    }
    await api(`/requests/${encodeURIComponent(reqId)}/shipment`, {
      method: "POST",
      body: { bol_number: bolNumber, carrier, shipment_date: shipDate, image: shipImage },
    });
    notify(t("devicesScreen.shipmentSaved"));
    setBolNumber("");
    setCarrier("");
    setShipDate("");
    setShipImage("");
    return true;
  }

  async function submitHandDelivery() {
    await api(`/requests/${encodeURIComponent(reqId)}/hand-delivery`, {
      method: "POST",
      body: { delivery_date: handDate, receiver: handReceiver, notes: handNotes, image: handImage },
    });
    notify(t("devicesScreen.handDeliverySaved"));
    setHandDate("");
    setHandReceiver("");
    setHandNotes("");
    setHandImage("");
    return true;
  }

  async function saveDelivery() {
    if (!reqId) {
      notify(t("devicesScreen.selectRequestFirst"), "error");
      return;
    }
    try {
      const deliverySavedSuccessfully =
        deliveryMethod === "shipment" ? await submitShipmentDelivery() : await submitHandDelivery();
      if (deliverySavedSuccessfully) await loadRequestById(reqId);
    } catch (saveDeliveryError) {
      console.error(`Failed to save delivery for request "${reqId}":`, saveDeliveryError);
      notify(saveDeliveryError.message || t("devicesScreen.selectRequestFirst"), "error");
    }
  }

  function handleSavedRequestSelect(selectedRequestPayload) {
    const selectedRequestId =
      selectedRequestPayload.req.req_id ||
      selectedRequestPayload.req.request_id ||
      selectedRequestPayload.req_id;
    setReqId(selectedRequestId);
    setRequest({ ...selectedRequestPayload.req, display: selectedRequestPayload.display });
  }

  const countsByStorageId = useMemo(() => {
    const countsMap = {};
    for (const storageCount of storageCounts) countsMap[storageCount.id] = storageCount.count;
    return countsMap;
  }, [storageCounts]);

  const filteredCustomerStorageItems = useMemo(() => {
    const normalizedSearchQuery = customerStorageSearchQuery.trim().toLowerCase();
    if (!normalizedSearchQuery) return customerStorageItems;
    return customerStorageItems.filter((storageItem) =>
      Object.values(storageItem).some((fieldValue) =>
        String(fieldValue || "").toLowerCase().includes(normalizedSearchQuery),
      ),
    );
  }, [customerStorageItems, customerStorageSearchQuery]);

  return (
    <div className="request-form-root">
      <RequestPanel
        source="all"
        stage="devices"
        title={t("devicesScreen.panelTitle")}
        sections={["header", "notes", "invoice", "shipment", "hand", "devices"]}
        highlight={selectedRequest?.req_id}
        showDetails={false}
        onSelect={(selectedRequestPayload) => {
          const selectedRequestId =
            selectedRequestPayload.req.req_id || selectedRequestPayload.req.request_id;
          setReqId(selectedRequestId);
          setRequest({ ...selectedRequestPayload.req, display: selectedRequestPayload.display });
          setSelectedRequest({ req_id: selectedRequestId, req: selectedRequestPayload.req });
        }}
      />
      <div className="request-form-layout">
        <div className="request-form-content">
          {activeSection === "chat" ? (
            chat.content
          ) : (
            <DevicesSection
              activeSection={activeSection}
              setActiveSection={setActiveSection}
              selectedRequest={selectedRequest}
              onSavedRequestSelect={handleSavedRequestSelect}
              reqId={reqId}
              setReqId={setReqId}
              storageId={storageId}
              setStorageId={setStorageId}
              countsFor={countsByStorageId}
              request={request}
              currentDevices={currentDevices}
              customerName={customerName}
              invoiceNumber={invoiceNumber}
              cartonNo={cartonNo}
              setCartonNo={setCartonNo}
              cartonSku={cartonSku}
              setCartonSku={setCartonSku}
              cartonDuration={cartonDuration}
              setCartonDuration={setCartonDuration}
              fetchCarton={fetchCarton}
              deleteCarton={deleteCarton}
              cartonTable={cartonDeviceTable}
              setCartonTable={setCartonDeviceTable}
              cartonSel={selectedCartonDeviceIds}
              setCartonSel={setSelectedCartonDeviceIds}
              custQuery={customerStorageSearchQuery}
              setCustQuery={setCustomerStorageSearchQuery}
              addCustSelected={addCustSelected}
              custSel={selectedCustomerStorageItemIds}
              setCustSel={setSelectedCustomerStorageItemIds}
              filteredCust={filteredCustomerStorageItems}
              scanCode={customerImportScanCode}
              setScanCode={setCustomerImportScanCode}
              addScannedItem={addScannedItem}
              toggle={toggleIdInSelectionSet}
              method={deliveryMethod}
              setMethod={setDeliveryMethod}
              bolNumber={bolNumber}
              setBolNumber={setBolNumber}
              carrier={carrier}
              setCarrier={setCarrier}
              shipDate={shipDate}
              setShipDate={setShipDate}
              shipImage={shipImage}
              handDate={handDate}
              setHandDate={setHandDate}
              handReceiver={handReceiver}
              setHandReceiver={setHandReceiver}
              handNotes={handNotes}
              setHandNotes={setHandNotes}
              handImage={handImage}
              uploadImage={uploadDeliveryImage}
              saveDelivery={saveDelivery}
              setView={setImagePreviewUrls}
              saveAndDeduct={saveAndDeduct}
              deleteSelected={deleteSelected}
              deleteAll={deleteAll}
              exportDevices={exportDevices}
              isFetchingCarton={isFetchingCarton}
              isSavingDevices={isSavingDevices}
            />
          )}
        </div>
        <div className="request-form-sidebar">
          {drawerItems.map((item) =>
            item.key === "chat" ? (
              chat.menuItem
            ) : (
              <button
                key={item.key}
                type="button"
                className={`accordion-btn ${activeSection === item.key ? "active" : ""}`}
                onClick={() => setActiveSection(item.key)}
              >
                {item.label}
              </button>
            ),
          )}
        </div>
      </div>

      {imagePreviewUrls ? (
        <ImagesModal
          title={t("devicesScreen.shipImagesTitle")}
          urls={imagePreviewUrls}
          onClose={() => setImagePreviewUrls(null)}
        />
      ) : null}
    </div>
  );
}

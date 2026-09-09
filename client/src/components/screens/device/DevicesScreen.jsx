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

export default function DevicesScreen() {
  const notify = useNotify();
  const { t } = useTranslation();
  const { selectedRequest, setSelectedRequest } = useNav();

  const [reqId, setReqId] = useState("");
  const [request, setRequest] = useState(null);
  const [storageId, setStorageId] = useState("storage_1");
  const [storageCounts, setStorageCounts] = useState([]);
  const [custItems, setCustItems] = useState([]);
  const [activeSection, setActiveSection] = useState("summary");

  const [cartonNo, setCartonNo] = useState("");
  const [cartonSku, setCartonSku] = useState("");
  const [cartonDuration, setCartonDuration] = useState("");
  const [cartonTable, setCartonTable] = useState([]);
  const [cartonSel, setCartonSel] = useState(new Set());

  const [custQuery, setCustQuery] = useState("");
  const [custSel, setCustSel] = useState(new Set());
  const [individualTable, setIndividualTable] = useState([]);
  const [individualSel, setIndividualSel] = useState(new Set());

  const [cartonFetchBusy, setCartonFetchBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);

  const [method, setMethod] = useState("shipment");
  const [bolNumber, setBolNumber] = useState("");
  const [carrier, setCarrier] = useState("");
  const [shipDate, setShipDate] = useState("");
  const [shipImage, setShipImage] = useState("");
  const [handDate, setHandDate] = useState("");
  const [handReceiver, setHandReceiver] = useState("");
  const [handNotes, setHandNotes] = useState("");
  const [handImage, setHandImage] = useState("");
  const [view, setView] = useState(null);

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

  async function loadRequest(targetReqId) {
    try {
      const requestDetailsResponse = await api(
        `/requests/${encodeURIComponent(targetReqId)}`,
      );
      setRequest({ ...requestDetailsResponse.req, display: requestDetailsResponse.display });
    } catch (loadRequestError) {
      console.error("Failed to load request:", loadRequestError);
      setRequest(null);
    }
  }

  useEffect(() => {
    if (selectedRequest && selectedRequest.req_id) {
      setReqId(selectedRequest.req_id);
      loadRequest(selectedRequest.req_id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRequest]);

  useEffect(() => {
    if (!reqId) {
      setRequest(null);
      return;
    }
    loadRequest(reqId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reqId]);

  async function loadStorageCounts() {
    try {
      const inventoryResponse = await api(`/inventory?storage_id=${storageId}`);
      setStorageCounts(inventoryResponse.counts || []);
    } catch (loadStorageCountsError) {
      console.error("Failed to load storage counts:", loadStorageCountsError);
      notify(loadStorageCountsError.message || t("errors.unexpected"), "error");
    }
  }

  useEffect(() => {
    loadStorageCounts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageId, request]);

  async function loadCustomerStorageItems() {
    try {
      const customerItemsResponse = await api("/inventory/customer-items");
      setCustItems(customerItemsResponse.items || []);
    } catch (loadCustomerItemsError) {
      console.error("Failed to load customer storage items:", loadCustomerItemsError);
      notify(loadCustomerItemsError.message || t("errors.unexpected"), "error");
    }
  }

  useEffect(() => {
    loadCustomerStorageItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  const currentDevices = request
    ? request.devices_data || request.devices_serials || []
    : [];

  const customerName = request?.name || "—";
  const invoiceNumber = request?.display?.invoice_number || request?.invoice_number || "—";

  async function fetchCarton() {
    // Guard against a double Enter/click firing this twice before the first
    // call finishes — without this, both calls read the same (still empty)
    // `cartonTable` and both think none of the carton's devices are added
    // yet, so the whole carton gets pushed in twice.
    if (cartonFetchBusy) return;
    if (!cartonNo.trim()) return notify(t("devicesScreen.enterCartonNo"), "error");
    setCartonFetchBusy(true);
    try {
      const cartonQueryParams = new URLSearchParams({
        carton: cartonNo.trim(),
        storage_id: storageId,
      });
      const cartonLookupResponse = await api(`/inventory/carton?${cartonQueryParams}`);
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
      const cartonItemsWithMeta = cartonLookupResponse.items.map((cartonItem) => ({
        ...cartonItem,
        sku: cartonSku.trim(),
        duration: cartonDuration.trim(),
      }));
      const existingCartonIds = new Set(cartonTable.map((row) => row.ID));
      const newCartonItems = cartonItemsWithMeta.filter(
        (row) => !existingCartonIds.has(row.ID),
      );
      setCartonTable((previousCartonTable) => [...previousCartonTable, ...newCartonItems]);
      notify(t("devicesScreen.addedFromCarton", { count: newCartonItems.length }));
      setCartonNo("");
    } catch (fetchCartonError) {
      console.error("Failed to fetch carton:", fetchCartonError);
      notify(fetchCartonError.message || t("errors.unexpected"), "error");
    } finally {
      setCartonFetchBusy(false);
    }
  }

  function deleteCarton() {
    if (!cartonNo.trim()) return notify(t("devicesScreen.enterCartonNo"), "error");
    const cartonNumberToDelete = cartonNo.trim();
    const remainingCartonRows = cartonTable.filter(
      (row) => String(row.CartonSerialNo || "") !== cartonNumberToDelete,
    );
    const removedCartonRowCount = cartonTable.length - remainingCartonRows.length;
    if (!removedCartonRowCount) {
      notify(t("devicesScreen.cartonNotInTable", { carton: cartonNumberToDelete }), "error");
      return;
    }
    setCartonTable(remainingCartonRows);
    setCartonSel((previousSelection) => {
      const updatedSelection = new Set(previousSelection);
      for (const row of cartonTable) {
        if (String(row.CartonSerialNo || "") === cartonNumberToDelete) {
          updatedSelection.delete(row.ID);
        }
      }
      return updatedSelection;
    });
    notify(
      t("devicesScreen.deletedFromCarton", {
        count: removedCartonRowCount,
        carton: cartonNumberToDelete,
      }),
    );
    setCartonNo("");
  }

  function addCustSelected() {
    const selectedCustomerItems = custItems.filter((row) => custSel.has(row.ID));
    if (!selectedCustomerItems.length) {
      notify(t("devicesScreen.selectFromCustomerStorage"), "error");
      return;
    }
    const existingIndividualIds = new Set(individualTable.map((row) => row.ID));
    const newIndividualItems = selectedCustomerItems.filter(
      (row) => !existingIndividualIds.has(row.ID),
    );
    setIndividualTable((previousIndividualTable) => [
      ...previousIndividualTable,
      ...newIndividualItems,
    ]);
    notify(t("devicesScreen.addedDevices", { count: newIndividualItems.length }));
    setCustSel(new Set());
  }

  function deleteSelected() {
    const remainingCartonRows = cartonTable.filter((row) => !cartonSel.has(row.ID));
    const remainingIndividualRows = individualTable.filter(
      (row) => !individualSel.has(row.ID),
    );
    setCartonTable(remainingCartonRows);
    setIndividualTable(remainingIndividualRows);
    setCartonSel(new Set());
    setIndividualSel(new Set());
    notify(t("devicesScreen.deletedSelected"));
  }

  function deleteAll() {
    if (!window.confirm(t("devicesScreen.confirmDeleteAll"))) return;
    setCartonTable([]);
    setIndividualTable([]);
    setCartonSel(new Set());
    setIndividualSel(new Set());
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
      cartonTable
        .concat(individualTable)
        .map((row) => [
          customerName,
          invoiceNumber,
          row.ID,
          row.CartonSerialNo,
          row.DecoderSerialNo,
          row.ChipSerialNo,
          row.CardSerialNo,
          row.Model_name,
          row.sku,
          row.duration,
        ]),
    );
  }

  function buildDevicesData() {
    return [
      ...cartonTable.map((row) => ({ ...row, import_source: "carton" })),
      ...individualTable.map((row) => ({ ...row, import_source: "individual" })),
    ];
  }

  async function saveAndDeduct() {
    // Same class of bug as fetchCarton: without a lock, a second click
    // before the first request returns re-sends the same devices and the
    // server appended them again (server also de-dupes now, but stopping
    // the double request here is still the right fix).
    if (saveBusy) return;
    if (!reqId) return notify(t("devicesScreen.selectRequestFirst"), "error");
    const devicesToSave = buildDevicesData();
    if (!devicesToSave.length && !(request && request.devices_confirmed)) {
      notify(t("devicesScreen.noDevicesInTables"), "error");
      return;
    }
    setSaveBusy(true);
    try {
      const confirmDispatchResponse = await api(
        `/requests/${encodeURIComponent(reqId)}/confirm-dispatch`,
        {
          method: "POST",
          body: { devices_data: devicesToSave, storage_id: storageId },
        },
      );
      notify(confirmDispatchResponse.summary || t("devicesScreen.savedAndDeducted"));
      setCartonTable([]);
      setIndividualTable([]);
      setCartonSel(new Set());
      setIndividualSel(new Set());
      setRequest({ ...confirmDispatchResponse.req, display: null });
    } catch (saveAndDeductError) {
      console.error("Failed to save devices and deduct balance:", saveAndDeductError);
      notify(saveAndDeductError.message || t("errors.unexpected"), "error");
    } finally {
      setSaveBusy(false);
    }
  }

  async function uploadImage(files, kind) {
    try {
      const uploadResponse = await uploadImages(files);
      if (!uploadResponse.urls || !uploadResponse.urls.length) return;
      if (kind === "ship") setShipImage(uploadResponse.urls[0]);
      else setHandImage(uploadResponse.urls[0]);
    } catch (uploadImageError) {
      console.error("Failed to upload delivery image:", uploadImageError);
      notify(uploadImageError.message || t("errors.unexpected"), "error");
    }
  }

  async function saveDelivery() {
    if (!reqId) return notify(t("devicesScreen.selectRequestFirst"), "error");
    try {
      if (method === "shipment") {
        if (!bolNumber.trim()) {
          notify(t("devicesScreen.enterBolNumber"), "error");
          return;
        }
        await api(`/requests/${encodeURIComponent(reqId)}/shipment`, {
          method: "POST",
          body: {
            bol_number: bolNumber,
            carrier,
            shipment_date: shipDate,
            image: shipImage,
          },
        });
        notify(t("devicesScreen.shipmentSaved"));
        setBolNumber("");
        setCarrier("");
        setShipDate("");
        setShipImage("");
      } else {
        await api(`/requests/${encodeURIComponent(reqId)}/hand-delivery`, {
          method: "POST",
          body: {
            delivery_date: handDate,
            receiver: handReceiver,
            notes: handNotes,
            image: handImage,
          },
        });
        notify(t("devicesScreen.handDeliverySaved"));
        setHandDate("");
        setHandReceiver("");
        setHandNotes("");
        setHandImage("");
      }
      loadRequest(reqId);
    } catch (saveDeliveryError) {
      console.error("Failed to save delivery data:", saveDeliveryError);
      notify(saveDeliveryError.message || t("errors.unexpected"), "error");
    }
  }

  function handleSavedRequestSelect(savedRequestSelection) {
    const selectedRequestId =
      savedRequestSelection.req.req_id ||
      savedRequestSelection.req.request_id ||
      savedRequestSelection.req_id;
    setReqId(selectedRequestId);
    setRequest({ ...savedRequestSelection.req, display: savedRequestSelection.display });
  }

  const countsFor = useMemo(() => {
    const countsByStorageId = {};
    for (const storageCount of storageCounts) countsByStorageId[storageCount.id] = storageCount.count;
    return countsByStorageId;
  }, [storageCounts]);

  const filteredCust = useMemo(() => {
    const normalizedQuery = custQuery.trim().toLowerCase();
    if (!normalizedQuery) return custItems;
    return custItems.filter((row) =>
      Object.values(row).some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(normalizedQuery),
      ),
    );
  }, [custItems, custQuery]);

  function toggle(selectionSet, setSelectionSet, id) {
    setSelectionSet((previousSelection) => {
      const updatedSelection = new Set(previousSelection);
      if (updatedSelection.has(id)) updatedSelection.delete(id);
      else updatedSelection.add(id);
      return updatedSelection;
    });
  }

  return (
    <div className="request-form-root">
      <RequestPanel
        source="all"
        stage="devices"
        title={t("devicesScreen.panelTitle")}
        sections={["header", "notes", "invoice", "shipment", "hand", "devices"]}
        highlight={selectedRequest?.req_id}
        showDetails={false}
        onSelect={(requestPanelSelection) => {
          const selectedRequestId =
            requestPanelSelection.req.req_id || requestPanelSelection.req.request_id;
          setReqId(selectedRequestId);
          setRequest({ ...requestPanelSelection.req, display: requestPanelSelection.display });
          setSelectedRequest({ req_id: selectedRequestId, req: requestPanelSelection.req });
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
            countsFor={countsFor}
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
            cartonTable={cartonTable}
            setCartonTable={setCartonTable}
            cartonSel={cartonSel}
            setCartonSel={setCartonSel}
            custQuery={custQuery}
            setCustQuery={setCustQuery}
            addCustSelected={addCustSelected}
            custSel={custSel}
            setCustSel={setCustSel}
            filteredCust={filteredCust}
            toggle={toggle}
            method={method}
            setMethod={setMethod}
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
            uploadImage={uploadImage}
            saveDelivery={saveDelivery}
            setView={setView}
            saveAndDeduct={saveAndDeduct}
              deleteSelected={deleteSelected}
              deleteAll={deleteAll}
              exportDevices={exportDevices}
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

      {view ? (
        <ImagesModal
          title={t("devicesScreen.shipImagesTitle")}
          urls={view}
          onClose={() => setView(null)}
        />
      ) : null}
    </div>
  );
}

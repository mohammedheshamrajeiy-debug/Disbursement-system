import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, uploadImages } from "../../api.js";
import {
  Card,
  Field,
  Table,
  Modal,
  useNotify,
  fmtTime,
} from "../ui.jsx";
import DetailSection from "./DetailSection.jsx";
import ImagesModal from "./ImagesModal.jsx";
import ReturnsPanel from "./ReturnsPanel.jsx";
import DefectsPanel from "./DefectsPanel.jsx";
import { useNav } from "../../App.jsx";
import { sortArabicFirst } from "../../utils.js";
import useChatDrawer from "../chat/useChatDrawer.jsx";

export default function RequestFormScreen({ source, typeLabel }) {
  const { t } = useTranslation();
  const isCustomer = source === "customer";
  const notify = useNotify();
  const { setSelectedRequest } = useNav() || {};

  const [reqId, setReqId] = useState("");
  const [btype, setBtype] = useState(isCustomer ? "عميل" : "وكيل");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [region, setRegion] = useState("");
  const [receiver, setReceiver] = useState("");
  const [notes, setNotes] = useState("");
  const [notesImage, setNotesImage] = useState("");
  const [items, setItems] = useState([
    { device_type: "", count: "", description: "" },
  ]);
  const [names, setNames] = useState([]);
  const [history, setHistory] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [showContacts, setShowContacts] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showRequests, setShowRequests] = useState(false);
  const [saved, setSaved] = useState(null);
  const [notesView, setNotesView] = useState(null);
  const [activeSection, setActiveSection] = useState("agent");

  async function loadId() {
    try {
      const nextIdResponse = await api(`/requests/next-id?source=${source}`);
      setReqId(nextIdResponse.req_id);
    } catch (loadIdError) {
      console.error("Failed to load next request id:", loadIdError);
      notify(loadIdError.message || t("errors.unexpected"), "error");
    }
  }

  async function loadNames() {
    try {
      const namesResponse = await api(`/requests/names?source=${source}`);
      setNames(sortArabicFirst(namesResponse.names));
    } catch (loadNamesError) {
      console.error("Failed to load beneficiary names:", loadNamesError);
      notify(loadNamesError.message || t("errors.unexpected"), "error");
    }
  }

  async function loadContacts() {
    try {
      const contactsResponse = await api(`/contacts?source=${source}`);
      setContacts(sortArabicFirst(contactsResponse.contacts, (contact) => contact.name));
    } catch (loadContactsError) {
      console.error("Failed to load contacts:", loadContactsError);
      notify(loadContactsError.message || t("errors.unexpected"), "error");
    }
  }

  useEffect(() => {
    loadId();
    loadNames();
    loadContacts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);

  async function fetchHistory() {
    if (!name.trim()) return notify(t("requestForm.enterNameFirst"), "error");
    try {
      const historyQueryParams = new URLSearchParams({ source, name: name.trim() });
      const historyResponse = await api(`/requests/history?${historyQueryParams}`);
      setHistory(historyResponse.history);
      setShowHistory(true);
    } catch (fetchHistoryError) {
      console.error("Failed to fetch beneficiary history:", fetchHistoryError);
      notify(fetchHistoryError.message || t("errors.unexpected"), "error");
    }
  }

  function addItem() {
    setItems((previousItems) => [
      ...previousItems,
      { device_type: "", count: "", description: "" },
    ]);
  }
  function setItem(itemIndex, fieldKey, fieldValue) {
    setItems((previousItems) =>
      previousItems.map((item, index) =>
        index === itemIndex ? { ...item, [fieldKey]: fieldValue } : item,
      ),
    );
  }
  function delItem(itemIndex) {
    setItems((previousItems) => previousItems.filter((_, index) => index !== itemIndex));
  }

  async function uploadNotesImage(files) {
    try {
      const uploadResponse = await uploadImages(files);
      if (uploadResponse.urls && uploadResponse.urls.length) {
        setNotesImage(uploadResponse.urls[0]);
      }
    } catch (uploadNotesImageError) {
      console.error("Failed to upload notes image:", uploadNotesImageError);
      notify(uploadNotesImageError.message || t("errors.unexpected"), "error");
    }
  }

  async function saveRequest() {
    if (!name.trim()) return notify(t("requestForm.enterName"), "error");
    const cleanItems = items
      .map((item) => ({
        device_type: item.device_type,
        count: item.count === "" ? "" : Number(item.count),
        description: item.description,
      }))
      .filter((item) => item.device_type && item.count !== "");
    if (!cleanItems.length)
      return notify(t("requestForm.enterItem"), "error");

    try {
      const saveRequestResponse = await api("/requests", {
        method: "POST",
        body: {
          source,
          name: name.trim(),
          phone,
          region,
          receiver,
          beneficiary_type: btype,
          notes,
          notes_image: notesImage,
          items: cleanItems,
        },
      });
      notify(t("requestForm.savedSuccess", { id: saveRequestResponse.req_id }));
      setSaved(saveRequestResponse.req);
      setSelectedRequest?.({ req_id: saveRequestResponse.req_id });
      setName("");
      setPhone("");
      setRegion("");
      setReceiver("");
      setNotes("");
      setNotesImage("");
      setItems([{ device_type: "", count: "", description: "" }]);
      loadId();
      loadNames();
    } catch (saveRequestError) {
      console.error("Failed to save request:", saveRequestError);
      notify(saveRequestError.message || t("errors.unexpected"), "error");
    }
  }

  async function saveContact() {
    if (!name.trim()) return notify(t("requestForm.enterNameFirst"), "error");
    try {
      await api("/contacts", {
        method: "POST",
        body: {
          source,
          name: name.trim(),
          phone,
          region,
          receiver,
          beneficiary_type: btype,
        },
      });
      notify(t("requestForm.contactSaved"));
      loadContacts();
    } catch (saveContactError) {
      console.error("Failed to save contact:", saveContactError);
      notify(saveContactError.message || t("errors.unexpected"), "error");
    }
  }

  async function deleteContact() {
    if (!name.trim()) return notify(t("requestForm.enterNameFirst"), "error");
    if (!window.confirm(t("requestForm.deleteConfirm", { name: name.trim() }))) return;
    try {
      await api(
        `/contacts?source=${source}&name=${encodeURIComponent(name.trim())}`,
        { method: "DELETE" },
      );
      notify(t("requestForm.deleted"));
      loadNames();
    } catch (deleteContactError) {
      console.error("Failed to delete contact:", deleteContactError);
      notify(deleteContactError.message || t("errors.unexpected"), "error");
    }
  }

  function fillFromContact(contact) {
    setName(contact.name);
    setPhone(contact.phone || "");
    setRegion(contact.region || "");
    setReceiver(contact.receiver || "");
    if (contact.beneficiary_type) setBtype(contact.beneficiary_type);
  }

  function pickFromContacts(contact) {
    fillFromContact(contact);
    setShowContacts(false);
    notify(t("requestForm.selected", { name: contact.name }));
  }

  function handleNameChange(nameValue) {
    setName(nameValue);
    const matchedContact = contacts.find(
      (contact) => contact.name.trim().toLowerCase() === nameValue.trim().toLowerCase(),
    );
    if (matchedContact) fillFromContact(matchedContact);
  }

  function handleSavedSelect(savedRequestSelection) {
    const savedRequestRecord = savedRequestSelection.req || savedRequestSelection;
    setSaved(savedRequestRecord);
    setSelectedRequest?.({
      req_id: savedRequestRecord.req_id || savedRequestRecord.request_id,
    });
  }

  const summary = useMemo(() => {
    if (!history) return null;
    const historyRequestsList = history.requests || [];
    return {
      total: historyRequestsList.length,
      invoice: historyRequestsList.filter((request) => request.invoice_complete).length,
      shipment: historyRequestsList.filter((request) => request.shipment_complete).length,
      dispatched: historyRequestsList.filter((request) => request.devices_dispatch_complete)
        .length,
      activation: historyRequestsList.filter((request) => request.activation_complete).length,
      last: historyRequestsList[0],
    };
  }, [history]);

  const itemsColumns = [
    {
      title: t("requestForm.deviceType"),
      render: (row, index) => (
        <input
          value={row.device_type}
          onChange={(e) => setItem(index, "device_type", e.target.value)}
          placeholder={t("requestForm.exampleScreen")}
        />
      ),
    },
    {
      title: t("requestForm.quantity"),
      render: (row, index) => (
        <input
          style={{ width: 80 }}
          type="number"
          value={row.count}
          onChange={(e) => setItem(index, "count", e.target.value)}
        />
      ),
    },
    {
      title: t("requestForm.description"),
      render: (row, index) => (
        <input
          value={row.description}
          onChange={(e) => setItem(index, "description", e.target.value)}
          placeholder={t("common.optional")}
        />
      ),
    },
    {
      title: "",
      render: (_row, index) => (
        <button className="btn btn-danger btn-sm" onClick={() => delItem(index)}>
          {t("common.delete")}
        </button>
      ),
    },
  ];

  const sectionTitle = isCustomer
    ? t("requestForm.customerRequest")
    : t("requestForm.agentRequest");
  const drawerItems = [
    { key: "agent", label: sectionTitle },
    { key: "saved", label: t("requestForm.savedRequests") },
    { key: "return", label: t("requestForm.return") },
    { key: "defect", label: t("requestForm.defect") },
    { key: "chat", label: t("messageWindow.chat") },
  ];

  const chat = useChatDrawer({
    currentTab: source,
    active: activeSection === "chat",
    onOpen: () => setActiveSection("chat"),
    onClose: () => setActiveSection("agent"),
  });

  function renderSection() {
    if (activeSection === "return") {
      return <ReturnsPanel title={t("requestForm.returns")} />;
    }
    if (activeSection === "defect") {
      return <DefectsPanel title={t("requestForm.defect")} />;
    }
    if (activeSection === "chat") {
      return chat.content;
    }
    if (activeSection === "saved") {
      return (
        <DetailSection
          source={source}
          title={t("requestForm.savedRequestsWithType", { type: typeLabel })}
          sections={[
            "header",
            "notes",
            "invoice",
            "shipment",
            "hand",
            "devices",
          ]}
          hideFinancial
          highlight={saved ? saved.request_id : undefined}
          onSelect={handleSavedSelect}
        />
      );
    }

    return (
      <>
        <RequestInfoSection
          sectionTitle={sectionTitle}
          isCustomer={isCustomer}
          typeLabel={typeLabel}
          btype={btype}
          setBtype={setBtype}
          name={name}
          setName={handleNameChange}
          names={names}
          phone={phone}
          setPhone={setPhone}
          region={region}
          setRegion={setRegion}
          receiver={receiver}
          setReceiver={setReceiver}
          notes={notes}
          setNotes={setNotes}
          notesImage={notesImage}
          uploadNotesImage={uploadNotesImage}
          notesView={notesView}
          setNotesView={setNotesView}
          saveRequest={saveRequest}
          saveContact={saveContact}
          fetchHistory={fetchHistory}
          deleteContact={deleteContact}
          setShowContacts={() => {
            loadContacts();
            setShowContacts(true);
          }}
          summary={summary}
        />
        <RequestItemsSection
          items={items}
          itemsColumns={itemsColumns}
          addItem={addItem}
          saveRequest={saveRequest}
          setItem={setItem}
          delItem={delItem}
        />
      </>
    );
  }

  return (
    <div className="request-form-root">
      <div className="request-form-layout">
        <div className="request-form-content">{renderSection()}</div>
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

      {showContacts ? (
        <Modal
          title={t("requestForm.contactsListTitle", { type: typeLabel })}
          onClose={() => setShowContacts(false)}
          wide
          footer={
            <button className="btn" onClick={() => setShowContacts(false)}>
              {t("common.close")}
            </button>
          }
        >
          <Table
            columns={[
              { title: t("requestForm.name"), key: "name" },
              { title: t("requestForm.phone"), key: "phone" },
              { title: t("requestForm.region"), key: "region" },
              { title: t("requestForm.receiver"), key: "receiver" },
              { title: t("requestForm.type"), key: "type" },
              {
                title: "",
                render: (contact) => (
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={() => pickFromContacts(contact)}
                  >
                    {t("requestForm.choose")}
                  </button>
                ),
              },
            ]}
            rows={contacts}
            emptyText={t("common.noData")}
          />
        </Modal>
      ) : null}

      {showHistory && history ? (
        <Modal
          title={t("requestForm.historyTitle", { name })}
          onClose={() => setShowHistory(false)}
          wide
          footer={
            <button className="btn" onClick={() => setShowHistory(false)}>
              {t("common.close")}
            </button>
          }
        >
          <RequestHistoryList history={history} />
        </Modal>
      ) : null}

      {showRequests ? (
        <RequestsListModal
          source={source}
          onClose={() => setShowRequests(false)}
          onOpen={(requestRecord) => {
            setShowRequests(false);
            setSaved(requestRecord);
          }}
        />
      ) : null}

      {notesView ? (
        <ImagesModal
          title={t("requestForm.notesImage")}
          urls={notesView}
          onClose={() => setNotesView(null)}
        />
      ) : null}
    </div>
  );
}

function RequestInfoSection({
  sectionTitle,
  isCustomer,
  typeLabel,
  btype,
  setBtype,
  name,
  setName,
  names,
  phone,
  setPhone,
  region,
  setRegion,
  receiver,
  setReceiver,
  notes,
  setNotes,
  notesImage,
  uploadNotesImage,
  notesView,
  setNotesView,
  saveRequest,
  saveContact,
  fetchHistory,
  deleteContact,
  setShowContacts,
  summary,
}) {
  const { t } = useTranslation();
  return (
    <Card title={sectionTitle}>
      <div className="form-grid">
        <div className="field">
          <label>{t("requestForm.type")}</label>
          {isCustomer ? (
              <input value="عميل" readOnly />
          ) : (
            <input value="وكيل" readOnly />
          )}
        </div>
        <div className="field">
          <label>{t("requestForm.nameLabel", { type: typeLabel })}</label>
          <div className="form-row" style={{ gap: 6 }}>
            <input
              list="names-list"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("requestForm.namePlaceholder")}
            />
            <datalist id="names-list">
              {names.map((nameOption, index) => (
                <option key={index} value={nameOption} />
              ))}
            </datalist>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setShowContacts(true)}
            >
              {t("requestForm.list")}
            </button>
          </div>
        </div>
        <div className="field">
          <label>{t("requestForm.phone")}</label>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <div className="field">
          <label>{t("requestForm.region")}</label>
          <input value={region} onChange={(e) => setRegion(e.target.value)} />
        </div>
        <div className="field">
          <label>{t("requestForm.receiver")}</label>
          <input
            value={receiver}
            onChange={(e) => setReceiver(e.target.value)}
          />
        </div>
      </div>

      <div className="form-row" style={{ marginTop: 12 }}>
        <div className="field">
          <label>{t("requestForm.notes")}</label>
          <textarea
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
        <div className="field">
          <label>{t("requestForm.notesImage")}</label>
          <input
            type="file"
            accept="image/*,.pdf"
            onChange={(e) => uploadNotesImage(e.target.files)}
          />
          {notesImage ? (
            <div className="img-thumbs">
              <img
                className="img-thumb"
                src={notesImage}
                onClick={() => setNotesView([notesImage])}
                alt=""
              />
            </div>
          ) : null}
        </div>
      </div>

      <div className="form-row" style={{ marginTop: 8 }}>
        <button className="btn" onClick={saveContact}>
          {t("requestForm.saveAs", { type: typeLabel })}
        </button>
        <button className="btn" onClick={fetchHistory}>
          {t("requestForm.beneficiaryHistory")}
        </button>
        <button className="btn" onClick={deleteContact}>
          {t("requestForm.deleteUser")}
        </button>
      </div>

      {summary ? (
        <div className="info-bar" style={{ marginTop: 12 }}>
          <span>
            {t("requestForm.totalRequests")}: <b>{summary.total}</b>
          </span>
          <span>
            {t("requestForm.fullInvoices")}: <b>{summary.invoice}</b>
          </span>
          <span>
            {t("requestForm.shippingComplete")}: <b>{summary.shipment}</b>
          </span>
          <span>
            {t("requestForm.devicesComplete")}: <b>{summary.dispatched}</b>
          </span>
          <span>
            {t("requestForm.activationComplete")}: <b>{summary.activation}</b>
          </span>
          {summary.last ? (
            <span>
              {t("requestForm.lastRequest")}: <b>{summary.last.req_id}</b> (
              {fmtTime(summary.last.created_at)})
            </span>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}

function RequestItemsSection({ items, itemsColumns, addItem, saveRequest }) {
  const { t } = useTranslation();
  return (
    <Card title={t("requestForm.requestedItems")}>
      <Table
        columns={itemsColumns}
        rows={items}
        rowKey={(_row, index) => index}
        emptyText={t("requestForm.addItemEmpty")}
      />
      <div className="form-row" style={{ marginTop: 8 }}>
        <button className="btn" onClick={addItem}>
          + {t("requestForm.addItem")}
        </button>
        <button className="btn btn-primary" onClick={saveRequest}>
          {t("requestForm.saveRequest")}
        </button>
      </div>
    </Card>
  );
}

export function RequestHistoryList({ history }) {
  const { t } = useTranslation();
  const historyRequestsList = history.requests || [];
  const cols = [
    { title: t("requestForm.number"), key: "req_id" },
    { title: t("requestForm.date"), render: (request) => fmtTime(request.created_at) },
    {
      title: t("requestForm.status"),
      render: (request) => {
        const statusLabel = request.invoice_complete
          ? t("requestForm.done")
          : t("requestForm.inProgress");
        return <span className="status-chip status-invoice">{statusLabel}</span>;
      },
    },
    {
      title: t("requestForm.quantity"),
      render: (request) =>
        (request.items || []).reduce((total, item) => total + (Number(item.count) || 0), 0),
    },
  ];
  return (
    <Table
      columns={cols}
      rows={historyRequestsList}
      emptyText={t("requestForm.noHistory")}
    />
  );
}

export function RequestsListModal({ source, onClose, onOpen }) {
  const { t } = useTranslation();
  const notify = useNotify();
  const [rows, setRows] = useState([]);

  useEffect(() => {
    loadRequestsList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);

  async function loadRequestsList() {
    try {
      const requestsListResponse = await api(`/requests?source=${source}`);
      setRows(Array.isArray(requestsListResponse) ? requestsListResponse : requestsListResponse.requests || []);
    } catch (loadRequestsListError) {
      console.error("Failed to load requests list:", loadRequestsListError);
      notify(loadRequestsListError.message || t("errors.unexpected"), "error");
    }
  }

  const cols = [
    { title: t("requestForm.number"), key: "req_id" },
    { title: t("requestForm.name"), key: "name" },
    { title: t("requestForm.phone"), key: "phone" },
    { title: t("requestForm.date"), render: (request) => fmtTime(request.created_at) },
    {
      title: t("requestForm.status"),
      render: (request) => <span>{request.display ? request.display.status : request.status}</span>,
    },
    {
      title: t("requestForm.quantity"),
      render: (request) =>
        (request.items || []).reduce((total, item) => total + (Number(item.count) || 0), 0),
    },
    {
      title: "",
      render: (request) => (
        <button className="btn btn-sm btn-primary" onClick={() => onOpen(request)}>
          {t("common.show")}
        </button>
      ),
    },
  ];
  return (
    <Modal
      title={t("requestForm.requestsLog")}
      onClose={onClose}
      wide
      footer={
        <button className="btn" onClick={onClose}>
          {t("common.close")}
        </button>
      }
    >
      <Table columns={cols} rows={rows} emptyText={t("requestForm.noRequests")} />
    </Modal>
  );
}

import { useEffect, useState } from "react";
import { api, uploadImages } from "../../../api.js";
import { useNotify } from "../../ui.jsx";
import RequestPanel from "../../request/RequestPanel.jsx";
import ImagesModal from "../../request/ImagesModal.jsx";
import { useNav } from "../../../App.jsx";
import { useTranslation } from "react-i18next";
import InvoiceFormSection from "./InvoiceFormSection.jsx";
import DetailSection from "../../request/DetailSection.jsx";
import ReturnsPanel from "../../request/ReturnsPanel.jsx";
import DefectsPanel from "../../request/DefectsPanel.jsx";
import useChatDrawer from "../../chat/useChatDrawer.jsx";

export default function InvoiceScreen() {
  const notify = useNotify();
  const { t } = useTranslation();
  const { selectedRequest, setSelectedRequest, navigate } = useNav();

  const [currentRequest, setCurrentRequest] = useState(null);
  const [reqId, setReqId] = useState("");
  const [invNumber, setInvNumber] = useState("");
  const [invDate, setInvDate] = useState("");
  const [invAmount, setInvAmount] = useState("");
  const [saleOrder, setSaleOrder] = useState("");
  const [invoiceImage, setInvoiceImage] = useState("");
  const [accountantImage, setAccountantImage] = useState("");
  const [view, setView] = useState(null);
  const [activeSection, setActiveSection] = useState("invoice");

  const drawerItems = [
    { key: "invoice", label: "invoiceScreen.invoice" },
    { key: "saved", label: "invoiceScreen.savedData" },
    { key: "return", label: "invoiceScreen.return" },
    { key: "defect", label: "invoiceScreen.defect" },
    { key: "chat", label: t("messageWindow.chat") },
  ];

  const chat = useChatDrawer({
    currentTab: "invoice",
    active: activeSection === "chat",
    onOpen: () => setActiveSection("chat"),
    onClose: () => setActiveSection("invoice"),
  });

  useEffect(() => {
    if (selectedRequest && selectedRequest.req_id) {
      setReqId(selectedRequest.req_id);
    }
  }, [selectedRequest]);

  useEffect(() => {
    if (!reqId) {
      setCurrentRequest(null);
      return;
    }
    fetchRequestById(reqId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reqId]);

  // Extracted so the effect body stays declarative and the try/catch
  // doesn't get buried inside a useEffect callback.
  async function fetchRequestById(targetReqId) {
    try {
      const requestDetailsResponse = await api(
        `/requests/${encodeURIComponent(targetReqId)}`,
      );
      setCurrentRequest(requestDetailsResponse.req);
    } catch (fetchRequestError) {
      console.error("Failed to fetch request by id:", fetchRequestError);
      setCurrentRequest(null);
    }
  }

  useEffect(() => {
    if (!currentRequest) return;
    populateFormFromRequest(currentRequest);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentRequest]);

  function populateFormFromRequest(requestRecord) {
    setReqId(requestRecord.req_id || requestRecord.request_id || "");
    setInvNumber(
      requestRecord.invoice_id ||
        requestRecord.invoice_number ||
        requestRecord.accountant_bill_number ||
        "",
    );
    setInvDate(requestRecord.invoice_date || "");
    setInvAmount(requestRecord.amount || "");
    setSaleOrder(requestRecord.sale_order || "");
    setInvoiceImage(
      requestRecord.invoice_image || requestRecord.invoice_images?.[0] || "",
    );
    setAccountantImage(requestRecord.accountant_image || "");
  }

  async function upload(files, kind) {
    try {
      const uploadResponse = await uploadImages(files);
      if (!uploadResponse.urls || !uploadResponse.urls.length) return;
      if (kind === "invoice") setInvoiceImage(uploadResponse.urls[0]);
      else setAccountantImage(uploadResponse.urls[0]);
    } catch (uploadAttachmentError) {
      console.error("Failed to upload invoice attachment:", uploadAttachmentError);
      notify(uploadAttachmentError.message || t("errors.unexpected"), "error");
    }
  }

  async function save() {
    if (!reqId) return notify(t("invoiceScreen.selectRequestFirst"), "error");
    if (!invNumber.trim() && !invoiceImage)
      return notify(t("invoiceScreen.enterInvoiceNumberOrImage"), "error");

    try {
      const saveInvoiceResponse = await api(
        `/requests/${encodeURIComponent(reqId)}/invoice`,
        {
          method: "POST",
          body: {
            invoice_id: invNumber,
            invoice_date: invDate,
            amount: invAmount,
            sale_order: saleOrder,
            images: [invoiceImage, accountantImage].filter(Boolean),
          },
        },
      );

      notify(saveInvoiceResponse.message || t("invoiceScreen.invoiceSaved"));
      setCurrentRequest(saveInvoiceResponse.req);
      setSelectedRequest({ req_id: reqId, req: saveInvoiceResponse.req });
    } catch (saveInvoiceError) {
      console.error("Failed to save invoice:", saveInvoiceError);
      notify(saveInvoiceError.message || t("errors.unexpected"), "error");
    }
  }

  function handleSavedRequestSelect(savedRequestSelection) {
    const selectedRequestId =
      savedRequestSelection.req?.req_id ||
      savedRequestSelection.req?.request_id ||
      savedRequestSelection.req_id;
    if (!selectedRequestId) return;
    setReqId(selectedRequestId);
    if (savedRequestSelection.req) setCurrentRequest(savedRequestSelection.req);
  }

  function renderSection() {
    if (activeSection === "return") {
      return <ReturnsPanel title={t("invoiceScreen.returns")} />;
    }
    if (activeSection === "defect") {
      return <DefectsPanel title={t("invoiceScreen.defect")} />;
    }
    if (activeSection === "chat") {
      return chat.content;
    }
    if (activeSection === "saved") {
      return (
        <DetailSection
          source="all"
          title={t("invoiceScreen.savedData")}
          sections={[
            "header",
            "notes",
            "invoice",
            "shipment",
            "hand",
            "devices",
          ]}
          hideFinancial
          highlight={selectedRequest?.req_id}
          onSelect={handleSavedRequestSelect}
        />
      );
    }

    return (
      <InvoiceFormSection
        current={currentRequest}
        reqId={reqId}
        setReqId={setReqId}
        invNumber={invNumber}
        setInvNumber={setInvNumber}
        invDate={invDate}
        setInvDate={setInvDate}
        invAmount={invAmount}
        setInvAmount={setInvAmount}
        saleOrder={saleOrder}
        setSaleOrder={setSaleOrder}
        invoiceImage={invoiceImage}
        accountantImage={accountantImage}
        upload={upload}
        setView={setView}
        save={save}
        navigate={navigate}
      />
    );
  }

  return (
    <div className="request-form-root">
      <RequestPanel
        source="all"
        stage="invoice"
        title={t("invoiceScreen.requestsAwaitingInvoice")}
        sections={["header", "notes"]}
        highlight={selectedRequest?.req_id}
        onSelect={(requestPanelSelection) => {
          const selectedRequestId =
            requestPanelSelection.req?.req_id ||
            requestPanelSelection.req?.request_id ||
            requestPanelSelection.req_id;
          if (!selectedRequestId) return;
          setReqId(selectedRequestId);
          setSelectedRequest({
            req_id: selectedRequestId,
            req: requestPanelSelection.req || null,
          });
          if (requestPanelSelection.req) {
            setCurrentRequest(requestPanelSelection.req);
          }
        }}
      />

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
                {t(item.label)}
              </button>
            ),
          )}
        </div>
      </div>

      {view ? (
        <ImagesModal
          title={t("invoiceScreen.invoice")}
          urls={view}
          onClose={() => setView(null)}
        />
      ) : null}
    </div>
  );
}

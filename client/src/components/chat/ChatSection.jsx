import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNotify } from "../ui.jsx";
import { uploadImages } from "../../api.js";
import { getMessages, sendMessage, markAsRead } from "../../services/messageService.js";
import { onMessageNew } from "../../services/socketService.js";

const CHAT_IMAGE_FILE_EXTENSION_PATTERN = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;

function formatMessageTimestamp(timestamp) {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ChatSection({ currentTab, selectedChatTab, onCloseChat }) {
  const { t } = useTranslation();
  const notify = useNotify();
  const [conversationMessages, setConversationMessages] = useState([]);
  const [messageDraftText, setMessageDraftText] = useState("");
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [pendingAttachmentUrl, setPendingAttachmentUrl] = useState("");
  const [pendingAttachmentName, setPendingAttachmentName] = useState("");
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);
  const conversationEndRef = useRef(null);
  const attachmentFileInputRef = useRef(null);

  function scrollConversationToBottom() {
    conversationEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }

  async function loadConversationMessages() {
    try {
      const loadedMessages = await getMessages(currentTab, selectedChatTab);
      setConversationMessages(loadedMessages);
      scrollConversationToBottom();
    } catch (loadMessagesError) {
      console.error("Failed to load chat messages:", loadMessagesError);
      notify(t("messageWindow.sendError"), "error");
    }
  }

  useEffect(() => {
    loadConversationMessages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTab, selectedChatTab]);

  function isMessageRelevantToThisConversation(incomingMessage) {
    if (!incomingMessage) return false;
    const isFromCurrentTabToSelectedTab =
      incomingMessage.fromTab === currentTab && incomingMessage.toTab === selectedChatTab;
    const isFromSelectedTabToCurrentTab =
      incomingMessage.fromTab === selectedChatTab && incomingMessage.toTab === currentTab;
    return isFromCurrentTabToSelectedTab || isFromSelectedTabToCurrentTab;
  }

  useEffect(() => {
    const unsubscribeFromNewMessages = onMessageNew(async (incomingMessage) => {
      if (!isMessageRelevantToThisConversation(incomingMessage)) return;
      try {
        const refreshedMessages = await getMessages(currentTab, selectedChatTab);
        setConversationMessages((previousMessages) => {
          const previousMessageIds = new Set(previousMessages.map((message) => message.id));
          const hasNewMessage = refreshedMessages.some(
            (message) => !previousMessageIds.has(message.id),
          );
          return hasNewMessage ? refreshedMessages : previousMessages;
        });
      } catch (refreshError) {
        console.error("Failed to refresh chat after new message event:", refreshError);
      }
    });
    return unsubscribeFromNewMessages;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTab, selectedChatTab]);

  useEffect(() => {
    scrollConversationToBottom();
  }, [conversationMessages]);

  function clearMessageDraft() {
    setMessageDraftText("");
    setPendingAttachmentUrl("");
    setPendingAttachmentName("");
  }

  async function handleSendMessage() {
    if (!messageDraftText.trim() && !pendingAttachmentUrl) return;

    setIsSendingMessage(true);
    try {
      await sendMessage(currentTab, selectedChatTab, messageDraftText, "", pendingAttachmentUrl);
      clearMessageDraft();
      await loadConversationMessages();
      notify(t("messageWindow.messageSent"), "success");
    } catch (sendError) {
      console.error("Failed to send chat message:", sendError);
      notify(sendError.message || t("messageWindow.sendError"), "error");
    } finally {
      setIsSendingMessage(false);
    }
  }

  function handleMessageDraftKeyPress(keyboardEvent) {
    if (keyboardEvent.key === "Enter" && !keyboardEvent.shiftKey) {
      keyboardEvent.preventDefault();
      handleSendMessage();
    }
  }

  async function handleAttachmentFileSelected(changeEvent) {
    const selectedFile = changeEvent.target.files?.[0];
    if (!selectedFile) return;

    setIsUploadingAttachment(true);
    try {
      const uploadResponse = await uploadImages([selectedFile]);
      if (uploadResponse.urls?.length) {
        setPendingAttachmentUrl(uploadResponse.urls[0]);
        setPendingAttachmentName(selectedFile.name);
      }
    } catch (uploadError) {
      console.error("Failed to upload chat attachment:", uploadError);
      notify(uploadError.message || t("messageWindow.sendError"), "error");
    } finally {
      setIsUploadingAttachment(false);
      changeEvent.target.value = "";
    }
  }

  function removePendingAttachment() {
    setPendingAttachmentUrl("");
    setPendingAttachmentName("");
  }

  async function handleMarkMessageAsRead(messageId) {
    setConversationMessages((previousMessages) =>
      previousMessages.map((message) =>
        message.id === messageId ? { ...message, read: true } : message,
      ),
    );
    try {
      await markAsRead(messageId);
      notify(t("messageWindow.markedAsRead"), "info");
    } catch (markAsReadError) {
      // The optimistic read-state above already reflects what the user
      // expects to see, so a failed sync here shouldn't be user-facing —
      // it's still worth logging so a real outage isn't invisible to us.
      console.error(`Failed to sync read status for message ${messageId}:`, markAsReadError);
    }
  }

  function handleMessageClick(chatMessage) {
    if (!chatMessage.read && chatMessage.fromTab !== currentTab) {
      handleMarkMessageAsRead(chatMessage.id);
    }
  }

  if (!selectedChatTab) {
    return null;
  }

  const chatPartnerLabel = t(`tab_${selectedChatTab}`, selectedChatTab);

  return (
    <div className="chat-section">
      <div className="chat-section-header">
        <h3>{t("messageWindow.title")}</h3>
        <div className="chat-partner">
          {t("messageWindow.chattingWith")}: <strong>{chatPartnerLabel}</strong>
        </div>
      </div>

      <div className="chat-section-messages">
        {conversationMessages.length === 0 ? (
          <ChatEmptyState chatPartnerLabel={chatPartnerLabel} t={t} />
        ) : (
          <div className="chat-messages-list">
            {conversationMessages.map((chatMessage) => (
              <ChatMessageBubble
                key={chatMessage.id}
                chatMessage={chatMessage}
                currentTab={currentTab}
                onMessageClick={() => handleMessageClick(chatMessage)}
                t={t}
              />
            ))}
            <div ref={conversationEndRef} aria-hidden="true"></div>
          </div>
        )}
      </div>

      <div className="chat-section-input">
        {pendingAttachmentUrl && (
          <PendingAttachmentChip
            attachmentName={pendingAttachmentName}
            onRemove={removePendingAttachment}
            t={t}
          />
        )}
        <input
          type="file"
          ref={attachmentFileInputRef}
          style={{ display: "none" }}
          onChange={handleAttachmentFileSelected}
          accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt"
        />
        <textarea
          rows={4}
          value={messageDraftText}
          onChange={(changeEvent) => setMessageDraftText(changeEvent.target.value)}
          onKeyPress={handleMessageDraftKeyPress}
          placeholder={t("messageWindow.messagePlaceholder")}
          className="chat-input chat-textarea"
          aria-label={t("messageWindow.messageInput")}
          autoComplete="off"
          disabled={isSendingMessage}
        />
        <div className="chat-input-actions">
          <button
            className={`btn btn-primary chat-send-btn ${isSendingMessage ? "sending" : ""}`}
            onClick={handleSendMessage}
            disabled={(!messageDraftText.trim() && !pendingAttachmentUrl) || isSendingMessage}
            aria-label={t("messageWindow.send")}
            aria-busy={isSendingMessage}
          >
            {isSendingMessage ? (
              <>
                <span className="sending-spinner" aria-hidden="true"></span>
                <span className="sending-text" aria-hidden="true">
                  {t("messageWindow.sending")}
                </span>
              </>
            ) : (
              t("messageWindow.send")
            )}
          </button>
          <button
            type="button"
            className="btn chat-attach-btn"
            onClick={() => attachmentFileInputRef.current?.click()}
            disabled={isUploadingAttachment || isSendingMessage}
            aria-label={t("messageWindow.attach")}
            title={t("messageWindow.attach")}
          >
            {isUploadingAttachment ? "…" : "📎"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ChatEmptyState({ chatPartnerLabel, t }) {
  return (
    <div className="chat-empty-state">
      <div className="chat-empty-icon"></div>
      <p>{t("messageWindow.noMessages")}</p>
      <p className="chat-empty-hint">
        {t("messageWindow.startConversation", { user: chatPartnerLabel })}
      </p>
    </div>
  );
}

function PendingAttachmentChip({ attachmentName, onRemove, t }) {
  return (
    <div className="chat-attachment-chip">
      <span className="chat-attachment-chip-name">{attachmentName}</span>
      <button
        type="button"
        className="chat-attachment-chip-remove"
        onClick={onRemove}
        aria-label={t("common.close")}
      >
        ×
      </button>
    </div>
  );
}

function ChatMessageAttachment({ attachmentUrl, t }) {
  if (!attachmentUrl) return null;
  const isImageAttachment = CHAT_IMAGE_FILE_EXTENSION_PATTERN.test(attachmentUrl);

  return (
    <div className="chat-message-attachment">
      {isImageAttachment ? (
        <a href={attachmentUrl} target="_blank" rel="noreferrer">
          <img
            src={attachmentUrl}
            alt={t("messageWindow.attachment")}
            className="chat-attachment-image"
          />
        </a>
      ) : (
        <a
          href={attachmentUrl}
          target="_blank"
          rel="noreferrer"
          className="chat-attachment-link"
        >
          {t("messageWindow.attachment")}
        </a>
      )}
    </div>
  );
}

function ChatMessageBubble({ chatMessage, currentTab, onMessageClick, t }) {
  const isSentByCurrentTab = chatMessage.fromTab === currentTab;
  const isUnreadAndReceived = !chatMessage.read && !isSentByCurrentTab;

  function handleKeyPress(keyboardEvent) {
    if (keyboardEvent.key !== "Enter" && keyboardEvent.key !== " ") return;
    keyboardEvent.preventDefault();
    onMessageClick();
  }

  return (
    <div
      id={`msg-${chatMessage.id}`}
      className={`chat-message ${!chatMessage.read ? "unread" : ""} ${
        isSentByCurrentTab ? "sent" : "received"
      } ${isUnreadAndReceived ? "unread-received" : ""}`}
      onClick={onMessageClick}
      onKeyPress={handleKeyPress}
      tabIndex={0}
    >
      <div className="chat-message-header">
        <div className="chat-message-from-wrapper">
          <span className="chat-message-from">
            {isSentByCurrentTab ? t("messageWindow.you") : t(`tab_${chatMessage.fromTab}`, chatMessage.fromTab)}
          </span>
          {isUnreadAndReceived && (
            <span className="chat-badge-unread" aria-label={t("messageWindow.unread")}>
              ●
            </span>
          )}
        </div>
        <span className="chat-message-time" aria-hidden="true">
          {formatMessageTimestamp(chatMessage.timestamp)}
        </span>
      </div>
      <div className="chat-message-content">
        {chatMessage.content}
        <ChatMessageAttachment attachmentUrl={chatMessage.attachment} t={t} />
        {chatMessage.fromUser && (
          <div className="chat-message-from-user">
            <small>{t("messageWindow.fromUser", { user: chatMessage.fromUser })}</small>
          </div>
        )}
      </div>
    </div>
  );
}

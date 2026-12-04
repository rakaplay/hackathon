import { useEffect, useRef, useState } from 'react';
import { api, getToken } from '../api';

function convertImageToWebP(file, maxSide = 1600, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;

      if (width > maxSide || height > maxSide) {
        if (width > height) {
          height = Math.round((height * maxSide) / width);
          width = maxSide;
        } else {
          width = Math.round((width * maxSide) / height);
          height = maxSide;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Не удалось сжать изображение в WebP'));
            return;
          }
          const baseName = (file.name || 'image').replace(/\.[^.]+$/, '');
          resolve(new File([blob], `${baseName}.webp`, { type: 'image/webp' }));
        },
        'image/webp',
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Ошибка чтения изображения'));
    };

    img.src = url;
  });
}

export default function ChatDrawer({ ticketId, currentUser, onClose }) {
  const [ticket, setTicket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);
  const [uploading, setUploading] = useState(false);
  const listRef = useRef(null);
  const fileInputRef = useRef(null);

  const scrollToBottom = () => {
    setTimeout(() => {
      if (listRef.current) {
        listRef.current.scrollTop = listRef.current.scrollHeight;
      }
    }, 20);
  };

  const appendUniqueMessage = (incoming) => {
    setMessages((prev) => {
      if (prev.some((m) => m.id === incoming.id)) return prev;
      scrollToBottom();
      return [...prev, incoming];
    });
  };

  useEffect(() => {
    if (!ticketId) return;
    let active = true;

    Promise.all([api(`/api/tickets/${ticketId}`), api(`/api/tickets/${ticketId}/messages`)]).then(
      ([t, msgs]) => {
        if (!active) return;
        setTicket(t);
        setMessages(msgs);
        scrollToBottom();
      }
    );

    const token = getToken();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws/tickets/${ticketId}?token=${encodeURIComponent(token)}`;
    let ws = null;
    try {
      ws = new WebSocket(wsUrl);
      ws.onmessage = (event) => {
        if (!active) return;
        try {
          const msg = JSON.parse(event.data);
          appendUniqueMessage(msg);
        } catch {
          // ignore invalid frames
        }
      };
    } catch {
      // fallback to polling
    }

    const pollTimer = setInterval(async () => {
      if (!active) return;
      try {
        const fresh = await api(`/api/tickets/${ticketId}/messages`);
        if (!active) return;
        setMessages((prev) => {
          if (fresh.length === prev.length && fresh[fresh.length - 1]?.id === prev[prev.length - 1]?.id) {
            return prev;
          }
          scrollToBottom();
          return fresh;
        });
      } catch {
        // ignore transient errors
      }
    }, 2000);

    return () => {
      active = false;
      clearInterval(pollTimer);
      if (ws) ws.close();
    };
  }, [ticketId]);

  async function processAndUpload(rawFile) {
    if (!rawFile || !ticketId) return;

    setUploading(true);
    try {
      let fileToSend = rawFile;
      const lower = rawFile.name.toLowerCase();

      if (rawFile.type.startsWith('image/')) {
        fileToSend = await convertImageToWebP(rawFile);
      } else if (!lower.endsWith('.webm') && rawFile.type !== 'audio/webm') {
        alert('Можно отправлять только изображения и музыку в формате .webm');
        setUploading(false);
        return;
      }

      const formData = new FormData();
      formData.append('file', fileToSend);
      if (text.trim()) {
        formData.append('text', text.trim());
        setText('');
      }

      const msg = await api(`/api/tickets/${ticketId}/messages/media`, {
        method: 'POST',
        body: formData,
      });
      appendUniqueMessage(msg);
    } catch (err) {
      alert(err.message || 'Ошибка загрузки файла');
    } finally {
      setUploading(false);
    }
  }

  async function send() {
    const trimmed = text.trim();
    if (!trimmed || !ticketId) return;
    setText('');
    const msg = await api(`/api/tickets/${ticketId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ text: trimmed }),
    });
    appendUniqueMessage(msg);
  }

  async function handleFileSelect(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) await processAndUpload(file);
  }

  async function handlePaste(e) {
    const items = e.clipboardData?.items;
    if (!items) return;

    for (const item of items) {
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        const blob = item.getAsFile();
        if (blob) {
          const namedFile = new File([blob], `screenshot_${Date.now()}.png`, { type: blob.type });
          await processAndUpload(namedFile);
        }
        break;
      }
    }
  }

  const peer =
    ticket && currentUser
      ? ticket.author.id === currentUser.id
        ? ticket.recipient
        : ticket.author
      : null;

  async function shareLink() {
    if (!ticketId) return;
    const res = await api(`/api/tickets/${ticketId}/share`, { method: 'POST' });
    const url = `${window.location.origin}/?share=${encodeURIComponent(res.share_token)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt('Скопируйте ссылку на заявку и чат:', url);
    }
  }

  return (
    <div className={`chat-screen ${ticketId ? 'open' : ''}`} onPaste={handlePaste}>
      <div className="between" style={{ gap: 12 }}>
        <div className="row" style={{ gap: 12, minWidth: 0 }}>
          <button type="button" className="small secondary icon-btn" aria-label="Закрыть чат" onClick={onClose}>
            <span className="md-icon">arrow_back</span>
          </button>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 16 }}>
              {ticket ? `Заявка #${ticket.id} • Каб. ${ticket.room.number}` : 'Заявка'}
            </div>
            <div style={{ fontSize: 12, color: '#16a34a', fontWeight: 500 }}>
              {peer ? `${peer.full_name} • в сети` : 'в сети'}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="small secondary"
          onClick={shareLink}
          aria-label="Поделиться ссылкой на заявку и чат"
          title="Скопировать ссылку для просмотра"
        >
          <span className="row" style={{ gap: 6 }}>
            <span className="md-icon" style={{ fontSize: 18 }}>{copied ? 'check' : 'share'}</span>
            <span>{copied ? 'Скопировано' : 'Ссылка'}</span>
          </span>
        </button>
      </div>

      <div
        ref={listRef}
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          padding: '6px 2px',
        }}
      >
        {messages.map((m) => {
          const time = new Date(m.created_at).toLocaleTimeString('ru-RU', {
            hour: '2-digit',
            minute: '2-digit',
          });
          return (
            <div key={m.id} className={`msg ${m.sender.id === currentUser?.id ? 'mine' : 'other'}`}>
              {m.image_url && (
                <img
                  src={m.image_url}
                  alt="Вложение"
                  onLoad={scrollToBottom}
                  style={{
                    maxWidth: '240px',
                    maxHeight: '240px',
                    borderRadius: 8,
                    display: 'block',
                    marginBottom: m.text ? 6 : 0,
                  }}
                />
              )}
              {m.voice_url && (
                <audio
                  controls
                  src={m.voice_url}
                  style={{
                    maxWidth: '240px',
                    height: 36,
                    display: 'block',
                    marginBottom: m.text ? 6 : 0,
                  }}
                />
              )}
              {m.text && <div>{m.text}</div>}
              <div className="msg-time">{time}</div>
            </div>
          );
        })}
      </div>

      <div className="chat-pill-bar">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.webm,audio/webm"
          style={{ display: 'none' }}
          onChange={handleFileSelect}
        />
        <button
          type="button"
          className="small secondary icon-btn"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          title="Прикрепить фото (сожмётся в WebP) или аудио .webm"
        >
          <span className="md-icon">attach_file</span>
        </button>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={uploading ? 'Сжатие и отправка...' : 'Сообщение или Ctrl+V для фото...'}
          disabled={uploading}
          onKeyDown={(e) => e.key === 'Enter' && send()}
        />
        <button type="button" className="small icon-btn" onClick={send} disabled={uploading}>
          <span className="md-icon">arrow_upward</span>
        </button>
      </div>
    </div>
  );
}

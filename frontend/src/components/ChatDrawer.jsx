import { useEffect, useRef, useState } from 'react';
import { api } from '../api';

export default function ChatDrawer({ ticketId, currentUser, onClose }) {
  const [ticket, setTicket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const listRef = useRef(null);

  useEffect(() => {
    if (!ticketId) return;
    let active = true;
    Promise.all([api(`/api/tickets/${ticketId}`), api(`/api/tickets/${ticketId}/messages`)]).then(
      ([t, msgs]) => {
        if (!active) return;
        setTicket(t);
        setMessages(msgs);
        setTimeout(() => {
          if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
        }, 20);
      }
    );
    return () => { active = false; };
  }, [ticketId]);

  async function send() {
    const trimmed = text.trim();
    if (!trimmed || !ticketId) return;
    const msg = await api(`/api/tickets/${ticketId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ text: trimmed }),
    });
    setText('');
    setMessages((prev) => [...prev, msg]);
    setTimeout(() => {
      if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
    }, 20);
  }

  const peer =
    ticket && currentUser
      ? ticket.author.id === currentUser.id
        ? ticket.recipient
        : ticket.author
      : null;

  return (
    <div className={`chat-screen ${ticketId ? 'open' : ''}`}>
      <div className="row" style={{ gap: 12 }}>
        <button type="button" className="small secondary icon-btn" onClick={onClose}>
          <span className="md-icon">arrow_back</span>
        </button>
        <div>
          <div style={{ fontWeight: 700, fontSize: 16 }}>
            {ticket ? `Заявка #${ticket.id} • Каб. ${ticket.room.number}` : 'Заявка'}
          </div>
          <div style={{ fontSize: 12, color: '#16a34a', fontWeight: 500 }}>
            {peer ? `${peer.full_name} • в сети` : 'в сети'}
          </div>
        </div>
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
              <div>{m.text || '(голосовое)'}</div>
              <div className="msg-time">{time}</div>
            </div>
          );
        })}
      </div>

      <div className="chat-pill-bar">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Сообщение..."
          onKeyDown={(e) => e.key === 'Enter' && send()}
        />
        <button type="button" className="small icon-btn" onClick={send}>
          <span className="md-icon">arrow_upward</span>
        </button>
      </div>
    </div>
  );
}

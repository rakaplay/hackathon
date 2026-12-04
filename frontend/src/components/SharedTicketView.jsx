import { useEffect, useState } from 'react';
import { api } from '../api';
import ExpressiveLoader from './ExpressiveLoader';
import PhotoCarouselModal from './PhotoCarouselModal';

const STATUS_LABELS = {
  new: 'Новая',
  in_progress: 'В работе',
  done: 'Готово',
  cancelled: 'Отменена',
};

export default function SharedTicketView({ shareToken }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [gallery, setGallery] = useState(null);

  useEffect(() => {
    api(`/api/tickets/shared/${encodeURIComponent(shareToken)}`, { anonymous: true })
      .then(setData)
      .catch((err) => setError(err.message));
  }, [shareToken]);

  if (error) return <div className="card" role="alert">{error}</div>;
  if (!data) return (
    <div className="card" style={{ alignItems: 'center', padding: 28 }}>
      <ExpressiveLoader contained size="md" label="Загрузка заявки..." />
    </div>
  );

  const { ticket, messages } = data;
  return (
    <div className="card" style={{ gap: 14 }}>
      <div className="between">
        <strong>Заявка #{ticket.id} • Каб. {ticket.room.number}</strong>
        <span className={`badge ${ticket.status}`}>{STATUS_LABELS[ticket.status] || ticket.status}</span>
      </div>
      <div className="muted">
        От: {ticket.author.full_name} → Кому: {ticket.recipient.full_name}
      </div>
      {ticket.description && <div>{ticket.description}</div>}
      {ticket.attachments?.map((a, idx) => (
        <img
          key={a.id}
          className="preview"
          src={a.file_url}
          alt="Вложение к заявке"
          onClick={() => setGallery({ images: ticket.attachments, index: idx })}
        />
      ))}
      <hr style={{ border: 'none', borderTop: '1px solid var(--md-outline-variant)', width: '100%' }} />
      <strong>Чат ({messages.length})</strong>
      {messages.length === 0 ? (
        <div className="muted">Сообщений пока нет</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {messages.map((m) => (
            <div key={m.id} className="msg other" style={{ maxWidth: '100%' }}>
              <div className="muted" style={{ fontSize: 12, marginBottom: 2 }}>{m.sender.full_name}</div>
              <div>{m.text || '(голосовое)'}</div>
              <div className="msg-time">{new Date(m.created_at).toLocaleString('ru-RU')}</div>
            </div>
          ))}
        </div>
      )}
      {gallery && (
        <PhotoCarouselModal
          images={gallery.images}
          initialIndex={gallery.index}
          onClose={() => setGallery(null)}
        />
      )}
    </div>
  );
}

import { useState } from 'react';

const STATUS_LABELS = {
  new: 'Новая',
  in_progress: 'В работе',
  done: 'Готово',
  cancelled: 'Отменена',
};

export default function TicketsView({
  tickets,
  counts,
  direction,
  activeTicketId,
  onDirectionChange,
  onOpenChat,
  onStatusChange,
  visible,
}) {
  const [search, setSearch] = useState('');

  const filtered = search.trim()
    ? tickets.filter((t) => {
        const q = search.trim().toLowerCase();
        return (
          t.room.number.toLowerCase().includes(q) ||
          t.author.full_name.toLowerCase().includes(q) ||
          t.recipient.full_name.toLowerCase().includes(q) ||
          (t.description || '').toLowerCase().includes(q)
        );
      })
    : tickets;

  return (
    <div
      className={`desktop-show ${visible ? '' : 'hidden'}`}
      style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
    >
      <div className="tickets-toolbar">
        <div className="tabs" role="tablist" aria-label="Фильтр заявок" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <button
            type="button"
            role="tab"
            aria-selected={direction === 'to_me'}
            className={`tab ${direction === 'to_me' ? 'active' : ''}`}
            onClick={() => onDirectionChange('to_me')}
          >
            Мне{counts ? ` (${counts.to_me})` : ''}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={direction === 'from_me'}
            className={`tab ${direction === 'from_me' ? 'active' : ''}`}
            onClick={() => onDirectionChange('from_me')}
          >
            От меня{counts ? ` (${counts.from_me})` : ''}
          </button>
        </div>
        <input
          type="search"
          aria-label="Поиск заявок"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Поиск по кабинету, ФИО или тексту..."
          className="tickets-search"
        />
      </div>

      {!filtered.length ? (
        <div className="card muted">Пока нет заявок</div>
      ) : (
        <div className="tickets-grid">
          {filtered.map((t) => (
          <div
            key={t.id}
            className={`card ticket-card ${activeTicketId === t.id ? 'selected' : ''}`}
            onClick={() => onOpenChat(t.id)}
          >
            <div className="between">
              <strong>#{t.id} • Каб. {t.room.number}</strong>
              <span className={`badge ${t.status}`}>{STATUS_LABELS[t.status] || t.status}</span>
            </div>
            <div className="muted">
              {direction === 'to_me' ? `От: ${t.author.full_name}` : `Кому: ${t.recipient.full_name}`}
            </div>
            {t.description && <div>{t.description}</div>}
            {t.attachments.map((a) => (
              <img key={a.id} className="preview" src={a.file_url} alt="attachment" />
            ))}
            {t.last_message ? (
              <div
                style={{
                  background: 'var(--md-surface-container)',
                  padding: '8px 12px',
                  borderRadius: 12,
                  fontSize: 13,
                }}
              >
                <span className="muted">{t.last_message.sender.full_name}: </span>
                {t.last_message.text || '(голосовое)'}
              </div>
            ) : (
              <div className="muted" style={{ fontSize: 12 }}>
                Нет сообщений — нажмите, чтобы открыть чат
              </div>
            )}
            <div className="row">
              <button
                type="button"
                className="small secondary"
                onClick={(e) => {
                  e.stopPropagation();
                  onStatusChange(t.id, 'in_progress');
                }}
              >
                В работу
              </button>
              <button
                type="button"
                className="small tertiary"
                onClick={(e) => {
                  e.stopPropagation();
                  onStatusChange(t.id, 'done');
                }}
              >
                Готово
              </button>
            </div>
          </div>
          ))}
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';

const STATUS_LABELS = {
  new: 'Новая',
  in_progress: 'В работе',
  done: 'Готово',
  cancelled: 'Отменена',
};

export default function TicketsView({
  tickets,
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
      <div className="between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div
          className="row"
          style={{
            gap: 0,
            border: '1px solid var(--md-outline-variant)',
            borderRadius: 999,
            overflow: 'hidden',
            minWidth: 220,
          }}
        >
          <button
            type="button"
            className={`small ${direction === 'to_me' ? 'secondary' : ''}`}
            style={{
              flex: 1,
              borderRadius: 0,
              background: direction === 'to_me' ? 'var(--md-secondary-container)' : 'transparent',
              color: direction === 'to_me' ? 'var(--md-on-secondary-container)' : 'var(--md-on-surface)',
              borderRight: '1px solid var(--md-outline-variant)',
            }}
            onClick={() => onDirectionChange('to_me')}
          >
            {direction === 'to_me' ? '✓ Мне' : 'Мне'}
          </button>
          <button
            type="button"
            className={`small ${direction === 'from_me' ? 'secondary' : ''}`}
            style={{
              flex: 1,
              borderRadius: 0,
              background: direction === 'from_me' ? 'var(--md-secondary-container)' : 'transparent',
              color: direction === 'from_me' ? 'var(--md-on-secondary-container)' : 'var(--md-on-surface)',
            }}
            onClick={() => onDirectionChange('from_me')}
          >
            {direction === 'from_me' ? '✓ От меня' : 'От меня'}
          </button>
        </div>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Поиск по кабинету, ФИО или тексту..."
          style={{ flex: 1, minWidth: 200, maxWidth: 340, padding: '9px 14px' }}
        />
      </div>

      {!filtered.length ? (
        <div className="card muted">Пока нет заявок</div>
      ) : (
        filtered.map((t) => (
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
        ))
      )}
    </div>
  );
}

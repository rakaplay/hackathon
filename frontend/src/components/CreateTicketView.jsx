import { useMemo, useRef, useState } from 'react';
import { api } from '../api';

function getClassNum(u) {
  const m = (u.subtitle || '').match(/^(\d+)/) || (u.full_name || '').match(/^(\d+)/);
  return m ? m[1] : '';
}

export default function CreateTicketView({ users, rooms, currentUserId, visible, onCreated }) {
  const [recipientMode, setRecipientMode] = useState('teachers');
  const [teacherId, setTeacherId] = useState('');
  const [classNum, setClassNum] = useState('');
  const [classUserId, setClassUserId] = useState('');
  const [selected, setSelected] = useState([]);
  const [roomId, setRoomId] = useState('');
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const fileRef = useRef(null);

  const teachers = useMemo(() => {
    const list = users.filter((u) => u.role !== 'student' && u.id !== currentUserId);
    return list.length ? list : users.filter((u) => u.role !== 'student');
  }, [users, currentUserId]);
  const students = useMemo(() => users.filter((u) => u.role === 'student' && u.id !== currentUserId), [users, currentUserId]);

  const classNums = useMemo(() => {
    const nums = students.map(getClassNum).filter(Boolean);
    return [...new Set(nums)].sort((a, b) => Number(a) - Number(b));
  }, [students]);

  const activeClassNum = classNum || classNums[0] || '';
  const classLetters = useMemo(
    () => students.filter((u) => getClassNum(u) === activeClassNum),
    [students, activeClassNum]
  );

  const activeTeacherId = teacherId || (teachers[0]?.id ? String(teachers[0].id) : '');
  const activeClassUserId = classUserId || (classLetters[0]?.id ? String(classLetters[0].id) : '');
  const activeRoomId = roomId || (rooms[0]?.id ? String(rooms[0].id) : '');

  function addRecipient(id, label) {
    if (!id || selected.some((r) => r.id === id)) return;
    setSelected((prev) => [...prev, { id, label }]);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    let targets = selected.map((r) => r.id);
    if (!targets.length) {
      const fallback = recipientMode === 'teachers' ? Number(activeTeacherId) : Number(activeClassUserId);
      if (fallback) targets = [fallback];
    }
    if (!targets.length || !activeRoomId) return;

    setSending(true);
    setError('');
    const sent = [];
    try {
      for (const recipient_id of targets) {
        const ticket = await api('/api/tickets', {
          method: 'POST',
          body: JSON.stringify({
            recipient_id,
            room_id: Number(activeRoomId),
            description: description.trim() || null,
          }),
        });
        sent.push(recipient_id);
        if (photo) {
          const fd = new FormData();
          fd.append('file', photo);
          await api(`/api/tickets/${ticket.id}/attachments`, { method: 'POST', body: fd });
        }
      }
      setSelected([]);
      setDescription('');
      setPhoto(null);
      if (fileRef.current) fileRef.current.value = '';
      await onCreated(sent.length);
    } catch (err) {
      setSelected((current) => current.filter((entry) => !sent.includes(entry.id)));
      setError(sent.length ? `Отправлено заявок: ${sent.length}. ${err.message}` : err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <form
      className={`card desktop-show ${visible ? '' : 'hidden'}`}
      onSubmit={handleSubmit}
      aria-label="Создание новой заявки"
      toolname="create_ticket_form"
      tooldescription="Форма создания новой заявки получателю по кабинету"
    >
      <h2>Новая заявка</h2>
      {error && <p role="alert">{error}</p>}
      <label className="muted">Кому</label>
      <div className="tabs" role="tablist" aria-label="Тип получателя" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <button
          type="button"
          role="tab"
          aria-selected={recipientMode === 'teachers'}
          className={`tab ${recipientMode === 'teachers' ? 'active' : ''}`}
          onClick={() => setRecipientMode('teachers')}
        >
          Учителя / Службы
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={recipientMode === 'classes'}
          className={`tab ${recipientMode === 'classes' ? 'active' : ''}`}
          onClick={() => setRecipientMode('classes')}
        >
          Классы / Ученики
        </button>
      </div>

      {recipientMode === 'teachers' ? (
        <div className="row">
          <select aria-label="Выберите учителя или службу" value={activeTeacherId} onChange={(e) => setTeacherId(e.target.value)} style={{ flex: 1, minWidth: 0 }}>
            {teachers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name} {u.subtitle ? `— ${u.subtitle}` : ''}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="small secondary"
            onClick={() => {
              const u = teachers.find((x) => String(x.id) === activeTeacherId);
              if (u) addRecipient(u.id, u.full_name);
            }}
          >
            + Добавить
          </button>
        </div>
      ) : (
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <select
            value={activeClassNum}
            onChange={(e) => { setClassNum(e.target.value); setClassUserId(''); }}
            style={{ flex: '1 1 110px', minWidth: 0 }}
          >
            {classNums.map((n) => (
              <option key={n} value={n}>{n} класс</option>
            ))}
          </select>
          <select value={activeClassUserId} onChange={(e) => setClassUserId(e.target.value)} style={{ flex: '2 1 160px', minWidth: 0 }}>
            {classLetters.map((u) => {
              const label =
                u.subtitle && u.subtitle !== 'Класс (из расписания)'
                  ? `${u.subtitle} — ${u.full_name}`
                  : u.full_name;
              return (
                <option key={u.id} value={u.id}>{label}</option>
              );
            })}
          </select>
          <button
            type="button"
            className="small secondary"
            onClick={() => {
              const u = classLetters.find((x) => String(x.id) === activeClassUserId);
              if (u) addRecipient(u.id, u.full_name);
            }}
          >
            + Добавить
          </button>
        </div>
      )}

      {selected.length > 0 && (
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          {selected.map((r) => (
            <span
              key={r.id}
              className="badge"
              style={{ cursor: 'pointer' }}
              onClick={() => setSelected((prev) => prev.filter((x) => x.id !== r.id))}
            >
              {r.label} ✕
            </span>
          ))}
        </div>
      )}

      <label className="muted" htmlFor="ticket-room-select">Кабинет</label>
      <select id="ticket-room-select" value={activeRoomId} onChange={(e) => setRoomId(e.target.value)}>
        {rooms.map((r) => (
          <option key={r.id} value={r.id}>
            Каб. {r.number} ({r.floor} эт.){r.title ? ` — ${r.title}` : ''}
          </option>
        ))}
      </select>

      <label className="muted" htmlFor="ticket-description">Что случилось? (необязательно)</label>
      <textarea
        id="ticket-description"
        rows={2}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Например: нет мела у доски"
      />

      <label className="muted">Фото (необязательно)</label>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => setPhoto(e.target.files?.[0] || null)}
      />
      <div className="photo-picker" onClick={() => fileRef.current?.click()}>
        <span className="row" style={{ gap: 10 }}>
          <span className="md-icon" style={{ color: 'var(--md-primary)' }}>add_photo_alternate</span>
          <span>{photo ? photo.name : 'Прикрепить фото'}</span>
        </span>
        {photo && (
          <span
            className="md-icon"
            onClick={(e) => {
              e.stopPropagation();
              setPhoto(null);
              if (fileRef.current) fileRef.current.value = '';
            }}
          >
            close
          </span>
        )}
      </div>
      {photo && <img className="preview" src={URL.createObjectURL(photo)} alt="preview" />}

      <button type="submit" disabled={sending}>
        {sending ? 'Отправка...' : 'Отправить заявку'}
      </button>
    </form>
  );
}

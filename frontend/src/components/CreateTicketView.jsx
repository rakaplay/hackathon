import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  const [teacherModalOpen, setTeacherModalOpen] = useState(false);
  const [teacherQuery, setTeacherQuery] = useState('');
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
  const activeTeacher = teachers.find((x) => String(x.id) === activeTeacherId) || null;
  const filteredTeachers = useMemo(() => {
    const q = teacherQuery.trim().toLowerCase();
    if (!q) return teachers;
    return teachers.filter(
      (u) =>
        u.full_name.toLowerCase().includes(q) ||
        (u.subtitle || '').toLowerCase().includes(q)
    );
  }, [teachers, teacherQuery]);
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
      <div className="tabs" role="tablist" aria-label="Тип получателя">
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
          <button
            type="button"
            className="picker-trigger"
            aria-label="Выбрать учителя или службу"
            onClick={() => {
              setTeacherQuery('');
              setTeacherModalOpen(true);
            }}
          >
            <span className="picker-trigger-text">
              {activeTeacher
                ? `${activeTeacher.full_name}${activeTeacher.subtitle ? ` — ${activeTeacher.subtitle}` : ''}`
                : 'Выберите учителя или службу'}
            </span>
            <span className="md-icon" style={{ fontSize: 20, color: 'var(--md-on-surface-variant)' }}>
              search
            </span>
          </button>
          <button
            type="button"
            className="small secondary add-recipient-btn"
            aria-label="Добавить получателя"
            title="Добавить получателя"
            onClick={() => {
              if (activeTeacher) addRecipient(activeTeacher.id, activeTeacher.full_name);
            }}
          >
            <span className="row" style={{ gap: 4 }}>
              <span className="md-icon" style={{ fontSize: 18 }}>add</span>
              <span className="hide-mobile">Добавить</span>
            </span>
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
            className="small secondary add-recipient-btn"
            aria-label="Добавить получателя"
            title="Добавить получателя"
            onClick={() => {
              const u = classLetters.find((x) => String(x.id) === activeClassUserId);
              if (u) addRecipient(u.id, u.full_name);
            }}
          >
            <span className="row" style={{ gap: 4 }}>
              <span className="md-icon" style={{ fontSize: 18 }}>add</span>
              <span className="hide-mobile">Добавить</span>
            </span>
          </button>
        </div>
      )}

      {selected.length > 0 && (
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          {selected.map((r) => (
            <button
              key={r.id}
              type="button"
              className="chip"
              aria-label={`Удалить ${r.label}`}
              onClick={() => setSelected((prev) => prev.filter((x) => x.id !== r.id))}
            >
              <span>{r.label}</span>
              <span className="md-icon" style={{ fontSize: 16 }}>close</span>
            </button>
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
          <span>{photo ? photo.name : 'Прикрепить фото (необязательно)'}</span>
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

      {teacherModalOpen && createPortal(
        <div
          className="md-dialog-backdrop"
          role="presentation"
          onClick={() => setTeacherModalOpen(false)}
        >
          <div
            className="md-dialog md-dialog-wide"
            role="dialog"
            aria-modal="true"
            aria-label="Выбор учителя или службы"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="between">
              <h3>Выбор учителя / службы</h3>
              <button
                type="button"
                className="small icon-btn secondary"
                aria-label="Закрыть окно выбора"
                onClick={() => setTeacherModalOpen(false)}
              >
                <span className="md-icon">close</span>
              </button>
            </div>
            <input
              type="search"
              value={teacherQuery}
              onChange={(e) => setTeacherQuery(e.target.value)}
              placeholder="Поиск по ФИО или должности..."
              aria-label="Поиск учителя по ФИО или должности"
            />
            <div className="md-dialog-list md-dialog-grid">
              {filteredTeachers.length === 0 ? (
                <div className="muted" style={{ padding: '12px 4px' }}>Ничего не найдено</div>
              ) : (
                filteredTeachers.map((u) => {
                  const isActive = String(u.id) === activeTeacherId;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      className={`md-list-item ${isActive ? 'active' : ''}`}
                      onClick={() => {
                        setTeacherId(String(u.id));
                        setTeacherModalOpen(false);
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {u.full_name}
                        </div>
                        {u.subtitle && <div className="md-list-item-sub">{u.subtitle}</div>}
                      </div>
                      {isActive && <span className="md-icon" style={{ fontSize: 18 }}>check</span>}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </form>
  );
}

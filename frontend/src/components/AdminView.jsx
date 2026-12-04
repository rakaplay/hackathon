import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { api } from '../api';

const statuses = {
  new: 'Новое',
  in_progress: 'В работе',
  done: 'Готово',
  cancelled: 'Закрыто',
};

const metrics = {
  students: 'Ученики',
  teachers: 'Учителя',
  tickets: 'Обычные заявки',
  anonymous_reports: 'Анонимные обращения',
  new_anonymous_reports: 'Новые анонимные обращения',
};

const DANGER_ACTIONS = [
  {
    key: 'advance-year',
    endpoint: '/api/admin/danger/advance-year',
    title: 'Перевести учеников на новый учебный год (+1 класс)',
    description: 'У активных учеников номер класса увеличится на 1 (8А → 9А), 11-е классы и прошлогодние классы из расписания будут архивированы.',
    buttonLabel: 'Перевести год',
    confirmWord: 'ПОДТВЕРДИТЬ',
    severe: false,
  },
  {
    key: 'archive-schedule',
    endpoint: '/api/admin/danger/archive-schedule',
    title: 'Архивировать неактивированные записи расписания',
    description: 'Скроет всех неактивированных учителей и классы из расписания (история заявок сохранится).',
    buttonLabel: 'Архивировать',
    confirmWord: '',
    severe: false,
  },
  {
    key: 'close-open-tickets',
    endpoint: '/api/admin/danger/close-open-tickets',
    title: 'Закрыть все открытые заявки и обращения',
    description: 'Все заявки и анонимные обращения со статусом «Новая» или «В работе» будут переведены в «Готово».',
    buttonLabel: 'Закрыть все',
    confirmWord: '',
    severe: false,
  },
  {
    key: 'purge-tickets',
    endpoint: '/api/admin/danger/purge-tickets',
    title: 'Удалить всю историю заявок, чатов и обращений',
    description: 'Необратимо удалит все заявки, переписки, вложения и анонимные обращения. Аккаунты и кабинеты сохранятся.',
    buttonLabel: 'Удалить всё',
    confirmWord: 'УДАЛИТЬ',
    severe: true,
  },
];

export default function AdminView({ rooms, onRoomsChanged }) {
  const [stats, setStats] = useState(null);
  const [reports, setReports] = useState([]);
  const [error, setError] = useState('');
  const [room, setRoom] = useState('');
  const [qr, setQr] = useState('');
  const [filter, setFilter] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scheduleTeachers, setScheduleTeachers] = useState([]);
  const [realTeachers, setRealTeachers] = useState([]);
  const [schedId, setSchedId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [linkNotice, setLinkNotice] = useState('');
  const [teacherRequests, setTeacherRequests] = useState([]);
  const [generatedAccounts, setGeneratedAccounts] = useState([]);
  const [dangerPending, setDangerPending] = useState(null);
  const [dangerConfirmText, setDangerConfirmText] = useState('');
  const [dangerNotice, setDangerNotice] = useState('');
  const localOnly = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
  const link = room && !localOnly ? new URL(`/?report=${encodeURIComponent(room)}`, window.location.origin).href : '';

  async function load(status = filter, before = null) {
    setBusy(true);
    setError('');
    try {
      const query = new URLSearchParams();
      if (status) query.set('status', status);
      if (before) query.set('before', before);
      const [nextStats, items, links, requests] = await Promise.all([
        api('/api/admin/stats'),
        api(`/api/admin/reports?${query}`),
        api('/api/admin/teacher-links'),
        api('/api/admin/teacher-requests'),
      ]);
      setStats(nextStats);
      setReports((current) => before ? [...current, ...items] : items);
      setHasMore(items.length === 50);
      setScheduleTeachers(links.schedule_teachers);
      setRealTeachers(links.real_teachers);
      setTeacherRequests(requests);
      setSchedId((prev) => prev || (links.schedule_teachers[0]?.id ? String(links.schedule_teachers[0].id) : ''));
      setTargetId((prev) => prev || (links.real_teachers[0]?.id ? String(links.real_teachers[0].id) : ''));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { load(); }, []);

  useEffect(() => {
    let active = true;
    setQr('');
    if (link) {
      QRCode.toDataURL(link, { width: 250 }).then((url) => {
        if (active) setQr(url);
      }).catch(() => {
        if (active) setError('Не удалось создать QR-код');
      });
    }
    async function handleTeacherRequest(id, action) {
    setBusy(true);
    setError('');
    setLinkNotice('');
    try {
      const res = await api(`/api/admin/teacher-requests/${id}/${action}`, { method: 'POST' });
      setLinkNotice(action === 'approve' ? `Аккаунт активирован (логин: ${res.login})` : 'Запрос отклонён');
      await Promise.all([load(), onRoomsChanged()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function downloadTeachersCsv(rows) {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = ['\ufeffФИО;Логин;Пароль', ...rows.map((r) => [esc(r.full_name), esc(r.login), esc(r.password)].join(';'))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'teachers_credentials.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function generateAllTeacherAccounts() {
    setBusy(true);
    setError('');
    setLinkNotice('');
    try {
      const res = await api('/api/admin/teachers/generate-accounts', { method: 'POST' });
      setGeneratedAccounts(res.created);
      if (res.created.length) {
        downloadTeachersCsv(res.created);
        setLinkNotice(`Создано аккаунтов: ${res.created.length}. Таблица CSV скачана.`);
      } else {
        setLinkNotice('Неактивированных учителей из расписания не осталось.');
      }
      await Promise.all([load(), onRoomsChanged()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function exportAllQrHtml() {
    if (!rooms.length) return;
    setBusy(true);
    setError('');
    try {
      const cards = await Promise.all(
        rooms.map(async (r) => {
          const url = new URL(`/?report=${encodeURIComponent(r.id)}`, window.location.origin).href;
          const img = await QRCode.toDataURL(url, { width: 260, margin: 1 });
          return `<div class="qr-card"><h3>Каб. ${r.number}</h3><img src="${img}" alt="QR ${r.number}" /><p>${url}</p></div>`;
        })
      );
      const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>QR-коды кабинетов</title><style>
        body{font-family:system-ui,-apple-system,sans-serif;margin:20px;color:#111}
        .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
        .qr-card{border:1px solid #ccc;border-radius:12px;padding:12px;text-align:center;break-inside:avoid}
        .qr-card h3{margin:0 0 8px;font-size:18px}
        .qr-card img{width:180px;height:180px}
        .qr-card p{margin:6px 0 0;font-size:10px;color:#555;word-break:break-all}
        @media print{body{margin:8mm}}
      </style></head><body><div class="grid">${cards.join('')}</div></body></html>`;
      const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'qr_all_rooms.html';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return () => { active = false; };
  }, [link]);

  async function addRoom(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError('');
    try {
      const item = await api('/api/admin/rooms', {
        method: 'POST',
        body: JSON.stringify({ number: fields.get('number'), floor: Number(fields.get('floor')) }),
      });
      form.reset();
      await onRoomsChanged();
      setRoom(String(item.id));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(id, status) {
    setBusy(true);
    setError('');
    try {
      await api(`/api/admin/reports/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function linkTeacher(e) {
    e.preventDefault();
    if (!schedId || !targetId) return;
    setBusy(true);
    setLinkNotice('');
    setError('');
    try {
      const res = await api('/api/admin/link-teacher', {
        method: 'POST',
        body: JSON.stringify({
          schedule_user_id: Number(schedId),
          target_user_id: Number(targetId),
        }),
      });
      setSchedId('');
      setLinkNotice(`Привязано! Перенесено заявок: ${res.moved_tickets}`);
      await Promise.all([load(), onRoomsChanged()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleTeacherRequest(id, action) {
    setBusy(true);
    setError('');
    setLinkNotice('');
    try {
      const res = await api(`/api/admin/teacher-requests/${id}/${action}`, { method: 'POST' });
      setLinkNotice(action === 'approve' ? `Аккаунт активирован (логин: ${res.login})` : 'Запрос отклонён');
      await Promise.all([load(), onRoomsChanged()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function downloadTeachersCsv(rows) {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = ['\ufeffФИО;Логин;Пароль', ...rows.map((r) => [esc(r.full_name), esc(r.login), esc(r.password)].join(';'))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'teachers_credentials.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function generateAllTeacherAccounts() {
    setBusy(true);
    setError('');
    setLinkNotice('');
    try {
      const res = await api('/api/admin/teachers/generate-accounts', { method: 'POST' });
      setGeneratedAccounts(res.created);
      if (res.created.length) {
        downloadTeachersCsv(res.created);
        setLinkNotice(`Создано аккаунтов: ${res.created.length}. Таблица CSV скачана.`);
      } else {
        setLinkNotice('Неактивированных учителей из расписания не осталось.');
      }
      await Promise.all([load(), onRoomsChanged()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function exportAllQrHtml() {
    if (!rooms.length) return;
    setBusy(true);
    setError('');
    try {
      const cards = await Promise.all(
        rooms.map(async (r) => {
          const url = new URL(`/?report=${encodeURIComponent(r.id)}`, window.location.origin).href;
          const img = await QRCode.toDataURL(url, { width: 260, margin: 1 });
          return `<div class="qr-card"><h3>Каб. ${r.number}</h3><img src="${img}" alt="QR ${r.number}" /><p>${url}</p></div>`;
        })
      );
      const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>QR-коды кабинетов</title><style>
        body{font-family:system-ui,-apple-system,sans-serif;margin:20px;color:#111}
        .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
        .qr-card{border:1px solid #ccc;border-radius:12px;padding:12px;text-align:center;break-inside:avoid}
        .qr-card h3{margin:0 0 8px;font-size:18px}
        .qr-card img{width:180px;height:180px}
        .qr-card p{margin:6px 0 0;font-size:10px;color:#555;word-break:break-all}
        @media print{body{margin:8mm}}
      </style></head><body><div class="grid">${cards.join('')}</div></body></html>`;
      const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'qr_all_rooms.html';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="account-form">
      <div className="card">
        <h2>Статистика сервиса</h2>
        {stats && <dl className="admin-metrics">
          {Object.entries(metrics).map(([key, label]) => (
            <div key={key}><dt>{label}</dt><dd>{stats[key]}</dd></div>
          ))}
        </dl>}
        <button type="button" className="small secondary" disabled={busy} onClick={() => load()}>Обновить</button>
      </div>
      <div className="card account-form">
        <h2>Аккаунты учителей из расписания</h2>
        <div className="muted">
          Можно автоматически создать логины и пароли всем неактивированным учителям из расписания и выгрузить CSV-табличку, либо подтверждать запросы учителей вручную.
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button
            type="button"
            className="small"
            disabled={busy || scheduleTeachers.length === 0}
            onClick={generateAllTeacherAccounts}
          >
            Создать аккаунты ({scheduleTeachers.length}) и скачать CSV
          </button>
          {generatedAccounts.length > 0 && (
            <button
              type="button"
              className="small secondary"
              onClick={() => downloadTeachersCsv(generatedAccounts)}
            >
              Скачать CSV повторно
            </button>
          )}
        </div>
        {generatedAccounts.length > 0 && (
          <div style={{ maxHeight: 220, overflow: 'auto', fontSize: 13 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', padding: '4px 6px' }}>ФИО</th>
                  <th style={{ textAlign: 'left', padding: '4px 6px' }}>Логин</th>
                  <th style={{ textAlign: 'left', padding: '4px 6px' }}>Пароль</th>
                </tr>
              </thead>
              <tbody>
                {generatedAccounts.map((acc) => (
                  <tr key={acc.id}>
                    <td style={{ padding: '4px 6px' }}>{acc.full_name}</td>
                    <td style={{ padding: '4px 6px' }}><code>{acc.login}</code></td>
                    <td style={{ padding: '4px 6px' }}><code>{acc.password}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {teacherRequests.length > 0 && (
          <div className="account-form">
            <strong>Запросы на активацию ({teacherRequests.length})</strong>
            {teacherRequests.map((req) => (
              <div key={req.id} className="between" style={{ gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <strong>{req.user.full_name}</strong>{' '}
                  <span className="muted">({req.user.login})</span>
                </div>
                <div className="row">
                  <button type="button" className="small" disabled={busy} onClick={() => handleTeacherRequest(req.id, 'approve')}>
                    Подтвердить
                  </button>
                  <button type="button" className="small secondary" disabled={busy} onClick={() => handleTeacherRequest(req.id, 'reject')}>
                    Отклонить
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="card account-form">
        <h2>Привязка учителей из расписания</h2>
        <div className="muted">
          Переносит заявки с записи из расписания на реальный аккаунт учителя и убирает дубликат.
        </div>
        {scheduleTeachers.length === 0 ? (
          <div className="muted">Все учителя из расписания уже привязаны или расписание не загружено.</div>
        ) : (
          <form className="account-form" onSubmit={linkTeacher}>
            <label>Учитель из расписания
              <select value={schedId} onChange={(e) => setSchedId(e.target.value)} disabled={busy}>
                {scheduleTeachers.map((u) => (
                  <option key={u.id} value={u.id}>{u.full_name}</option>
                ))}
              </select>
            </label>
            <label>Реальный аккаунт
              <select value={targetId} onChange={(e) => setTargetId(e.target.value)} disabled={busy}>
                {realTeachers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}{u.subtitle ? ` (${u.subtitle})` : ''}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="small secondary" disabled={busy || !schedId || !targetId}>
              Привязать и перенести заявки
            </button>
          </form>
        )}
        {linkNotice && <p role="status">{linkNotice}</p>}
      </div>
      <div className="card account-form">
        <h2>QR-код для кабинета</h2>
        <form className="account-form" onSubmit={addRoom}>
          <label>Номер нового кабинета <input name="number" maxLength={32} required /></label>
          <label>Этаж <input name="floor" type="number" min={-10} max={100} required /></label>
          <button type="submit" className="small secondary" disabled={busy}>Добавить кабинет</button>
        </form>
        <label>Кабинет
          <select value={room} onChange={(event) => setRoom(event.target.value)}>
            <option value="">Выбери кабинет</option>
            {rooms.map((item) => <option value={item.id} key={item.id}>{item.number}</option>)}
          </select>
        </label>
        {room && localOnly && <p role="status">Для QR-кода телефона открой панель по сетевому адресу компьютера. В Windows запусти start-school-network.bat и открой адрес из его окна.</p>}
        {link && <a href={link}>Открыть форму для этого кабинета</a>}
        {qr && <><img className="report-qr" src={qr} alt="QR-код формы анонимного обращения" />
          <a href={qr} download={`cabinet-${room}.png`}>Скачать QR-код</a></>}
        <button
          type="button"
          className="small secondary"
          disabled={busy || !rooms.length}
          onClick={exportAllQrHtml}
        >
          Выгрузить QR-коды всех кабинетов ({rooms.length}) для печати
        </button>
      </div>
      <div className="card account-form">
        <h2>Анонимные обращения</h2>
        <label>Статус
          <select value={filter} disabled={busy} onChange={(event) => {
            setFilter(event.target.value);
            load(event.target.value);
          }}>
            <option value="">Все</option>
            {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {error && <p role="alert">{error}</p>}
        {!reports.length && !busy && <p>Обращений пока нет.</p>}
        {reports.map((report) => <article className="card account-form" key={report.id}>
          <strong>№{report.id} · Кабинет {report.room.number}</strong>
          <time dateTime={report.created_at}>{new Date(report.created_at).toLocaleString('ru-RU')}</time>
          <div className="report-text">{report.description}</div>
          <label>Статус обращения №{report.id}
            <select disabled={busy} value={report.status} onChange={(event) => changeStatus(report.id, event.target.value)}>
              {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </article>)}
        {hasMore && <button type="button" disabled={busy} onClick={() => load(filter, reports.at(-1).id)}>Показать ещё</button>}
      </div>

      <div className="card account-form danger-zone">
        <h2 className="danger-title">
          <span className="md-icon" style={{ fontSize: 22 }}>warning</span>
          <span>Красная зона (действия высокого риска)</span>
        </h2>
        <div className="muted">
          Операции меняют или удаляют данные массово. Перед выполнением требуется подтверждение.
        </div>
        {dangerNotice && <p role="status">{dangerNotice}</p>}
        {DANGER_ACTIONS.map((act) => (
          <div key={act.key} className="danger-item">
            <div style={{ flex: '1 1 240px', minWidth: 0 }}>
              <div style={{ fontWeight: 600 }}>{act.title}</div>
              <div className="muted">{act.description}</div>
            </div>
            <button
              type="button"
              className={`small ${act.severe ? 'danger-btn' : 'danger-tonal-btn'}`}
              disabled={busy}
              onClick={() => {
                setDangerConfirmText('');
                setDangerNotice('');
                setDangerPending(act);
              }}
            >
              {act.buttonLabel}
            </button>
          </div>
        ))}
      </div>

      {dangerPending && createPortal(
        <div
          className="md-dialog-backdrop"
          role="presentation"
          onClick={() => !busy && setDangerPending(null)}
        >
          <div
            className="md-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={dangerPending.title}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="danger-title">
              <span className="md-icon" style={{ fontSize: 22 }}>warning</span>
              <span>{dangerPending.title}</span>
            </h3>
            <p className="muted" style={{ margin: 0 }}>{dangerPending.description}</p>
            {dangerPending.confirmWord && (
              <label style={{ display: 'grid', gap: 6 }}>
                <span>
                  Введите <strong>{dangerPending.confirmWord}</strong> для подтверждения:
                </span>
                <input
                  autoFocus
                  value={dangerConfirmText}
                  onChange={(e) => setDangerConfirmText(e.target.value)}
                  placeholder={dangerPending.confirmWord}
                />
              </label>
            )}
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 4 }}>
              <button
                type="button"
                className="small secondary"
                disabled={busy}
                onClick={() => setDangerPending(null)}
              >
                Отмена
              </button>
              <button
                type="button"
                className="small danger-btn"
                disabled={
                  busy ||
                  (dangerPending.confirmWord &&
                    dangerConfirmText.trim().toUpperCase() !== dangerPending.confirmWord)
                }
                onClick={async () => {
                  setBusy(true);
                  setError('');
                  try {
                    const res = await api(dangerPending.endpoint, { method: 'POST' });
                    setDangerPending(null);
                    setDangerConfirmText('');
                    setDangerNotice(`Выполнено: ${Object.entries(res).map(([k, v]) => `${k}: ${v}`).join(', ')}`);
                    await Promise.all([load(), onRoomsChanged?.()]);
                  } catch (err) {
                    setError(err.message);
                    setDangerPending(null);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {dangerPending.buttonLabel}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </section>
  );
}

import { useEffect, useState } from 'react';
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

export default function AdminView({ rooms, onRoomsChanged }) {
  const [stats, setStats] = useState(null);
  const [reports, setReports] = useState([]);
  const [error, setError] = useState('');
  const [room, setRoom] = useState('');
  const [qr, setQr] = useState('');
  const [filter, setFilter] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const localOnly = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
  const link = room && !localOnly ? new URL(`/?report=${encodeURIComponent(room)}`, window.location.origin).href : '';

  async function load(status = filter, before = null) {
    setBusy(true);
    setError('');
    try {
      const query = new URLSearchParams();
      if (status) query.set('status', status);
      if (before) query.set('before', before);
      const [nextStats, items] = await Promise.all([
        api('/api/admin/stats'),
        api(`/api/admin/reports?${query}`),
      ]);
      setStats(nextStats);
      setReports((current) => before ? [...current, ...items] : items);
      setHasMore(items.length === 50);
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
    </section>
  );
}

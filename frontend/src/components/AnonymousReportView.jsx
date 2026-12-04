import { useEffect, useState } from 'react';
import { api } from '../api';

export default function AnonymousReportView({ requestedRoom }) {
  const [rooms, setRooms] = useState([]);
  const [room, setRoom] = useState('');
  const [description, setDescription] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/api/public/rooms', { anonymous: true })
      .then((items) => {
        setRooms(items);
        if (items.some((item) => String(item.id) === requestedRoom)) setRoom(requestedRoom);
        else if (requestedRoom) setError('Кабинет из ссылки не найден. Выберите кабинет из списка.');
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [requestedRoom]);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    setBusy(true);
    try {
      const report = await api('/api/public/reports', {
        method: 'POST',
        anonymous: true,
        body: JSON.stringify({ room_id: Number(room), description: description.trim() }),
      });
      setDescription('');
      setMessage(`Обращение №${report.id} передано администратору.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card auth-card">
      <h2>Сообщить о поломке</h2>
      <p>Обращение можно отправить без аккаунта. Укажи кабинет и опиши проблему.</p>
      <form className="account-form" onSubmit={submit}>
        <label>Кабинет
          <select required value={room} onChange={(event) => setRoom(event.target.value)} disabled={loading}>
            <option value="">{loading ? 'Загрузка кабинетов…' : 'Выбери кабинет'}</option>
            {rooms.map((item) => <option key={item.id} value={item.id}>{item.number}</option>)}
          </select>
        </label>
        <label>Что случилось?
          <textarea rows={5} value={description} onChange={(event) => setDescription(event.target.value)}
            required maxLength={2000} />
        </label>
        <button type="submit" disabled={busy || !room || !description.trim()}>Отправить анонимно</button>
        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
        {!loading && !rooms.length && !error && <p>Кабинеты появятся, когда администратор добавит их.</p>}
      </form>
    </section>
  );
}

import { useState } from 'react';
import { api } from '../api';

export default function ScheduleSyncView({ onSynced, visible }) {
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);

  async function syncNow() {
    setLoading(true);
    setStatus('');
    try {
      const res = await api('/api/schedule/sync', { method: 'POST' });
      setStatus(`Готово! Добавлено кабинетов: ${res.rooms_added}, пользователей: ${res.users_added}`);
      onSynced();
    } catch (err) {
      setStatus(`Ошибка: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={`card desktop-show ${visible ? '' : 'hidden'}`}>
      <h2>Синхронизация расписания</h2>
      <div className="muted">
        Загружает учителей, классы и кабинеты из NIKA (lyceum.nstu.ru) в базу.
      </div>
      <button type="button" onClick={syncNow} disabled={loading} style={{ width: 'fit-content' }}>
        {loading ? 'Синхронизация...' : 'Синхронизировать сейчас'}
      </button>
      {status && <div className="muted">{status}</div>}
    </div>
  );
}

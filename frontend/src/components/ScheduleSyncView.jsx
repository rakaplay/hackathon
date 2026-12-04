import { useState } from 'react';
import { api } from '../api';
import ExpressiveLoader from './ExpressiveLoader';

export default function ScheduleSyncView({ onSynced, visible }) {
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);

  async function syncNow() {
    setLoading(true);
    setStatus('');
    try {
      const res = await api('/api/schedule/sync', { method: 'POST' });
      const parts = [
        `Учебный год: ${res.academic_year || 'текущий'}`,
        `кабинетов +${res.rooms_added}`,
        `учителей +${res.teachers_added ?? 0}`,
        `классов +${res.classes_added ?? 0}`,
      ];
      if (res.reactivated) parts.push(`возвращено: ${res.reactivated}`);
      if (res.deactivated) parts.push(`архивировано ушедших/старых: ${res.deactivated}`);
      setStatus(`Готово! ${parts.join(', ')}.`);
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
        <span className="row" style={{ gap: 8 }}>
          {loading ? <ExpressiveLoader size="sm" /> : <span className="md-icon" style={{ fontSize: 18 }}>sync</span>}
          <span>{loading ? 'Синхронизация...' : 'Синхронизировать сейчас'}</span>
        </span>
      </button>
      {status && <div className="muted">{status}</div>}
    </div>
  );
}

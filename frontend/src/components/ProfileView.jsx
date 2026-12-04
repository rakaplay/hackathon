import { useState } from 'react';
import { api, setToken } from '../api';

export default function ProfileView({ user, onUpdated }) {
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(event, password = false) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setNotice('');
    setBusy(true);
    try {
      const data = await api(password ? '/api/auth/me/password' : '/api/auth/me', {
        method: password ? 'POST' : 'PATCH',
        body: JSON.stringify(fields),
      });
      if (password) {
        setToken(data.access_token);
        form.reset();
      }
      onUpdated(password ? data.user : data);
      setNotice(password ? 'Пароль изменён' : 'Профиль сохранён');
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card account-form">
      <h2>Настройки аккаунта</h2>
      <form className="account-form" onSubmit={save}>
        <label>Отображаемое ФИО
          <input name="full_name" defaultValue={user.full_name} required maxLength={128} />
        </label>
        <label>{user.role === 'student' ? 'Класс' : 'Должность'}
          <input name="subtitle" defaultValue={user.subtitle} maxLength={128} />
        </label>
        <button type="submit" disabled={busy}>Сохранить профиль</button>
      </form>
      <form className="account-form" onSubmit={(event) => save(event, true)}>
        <label>Текущий пароль
          <input name="current_password" type="password" autoComplete="current-password" required maxLength={128} />
        </label>
        <label>Новый пароль
          <input name="new_password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
        </label>
        <button type="submit" disabled={busy}>Изменить пароль</button>
      </form>
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}

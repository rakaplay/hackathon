import { useState } from 'react';
import { api, setToken } from '../api';

export default function AuthView({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [role, setRole] = useState('student');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const registering = mode === 'register';

  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    setBusy(true);
    try {
      const data = await api(`/api/auth/${mode}`, {
        method: 'POST',
        body: JSON.stringify(registering ? { ...fields, role } : fields),
      });
      setToken(data.access_token);
      await onAuth(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card auth-card">
      <div className="tabs account-tabs">
        <button type="button" className={`tab ${!registering ? 'active' : ''}`}
          onClick={() => { setMode('login'); setError(''); }}>Вход</button>
        <button type="button" className={`tab ${registering ? 'active' : ''}`}
          onClick={() => { setMode('register'); setError(''); }}>Регистрация</button>
      </div>
      <form className="account-form" key={mode} onSubmit={submit}>
        {registering && <label>Отображаемое ФИО
          <input name="full_name" autoComplete="name" required maxLength={128} />
        </label>}
        <label>Логин
          <input name="login" autoComplete="username" required maxLength={64}
            pattern={registering ? '[a-zA-Z0-9_.\\-]+' : undefined} />
          {registering && <small>Латинские буквы, цифры, точка, дефис или подчёркивание</small>}
        </label>
        <label>Пароль
          <input name="password" type="password" autoComplete={registering ? 'new-password' : 'current-password'}
            required minLength={registering ? 8 : undefined} maxLength={128} />
          {registering && <small>От 8 символов</small>}
        </label>
        {registering && <>
          <label>Тип аккаунта
            <select value={role} onChange={(event) => setRole(event.target.value)}>
              <option value="student">Ученик</option>
              <option value="teacher">Учитель</option>
            </select>
          </label>
          <label>{role === 'student' ? 'Класс' : 'Должность'}
            <input key={role} name="subtitle" maxLength={128} placeholder={role === 'student' ? 'Например, 8Б' : undefined} />
          </label>
        </>}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} type="submit">{registering ? 'Создать аккаунт' : 'Войти'}</button>
      </form>
    </div>
  );
}

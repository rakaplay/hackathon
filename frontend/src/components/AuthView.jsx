import { useState } from 'react';
import { api, setToken } from '../api';

export default function AuthView({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [login, setLogin] = useState('admin');
  const [password, setPassword] = useState('123456');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('teacher');
  const [subtitle, setSubtitle] = useState('');
  const [error, setError] = useState('');

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ login: login.trim(), password }),
      });
      setToken(data.access_token);
      onAuth(data.user);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    setError('');
    if (!fullName.trim() || !login.trim() || !password) {
      return setError('Заполните ФИО, логин и пароль');
    }
    try {
      const data = await api('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName.trim(),
          login: login.trim(),
          password,
          role,
          subtitle: subtitle.trim(),
        }),
      });
      setToken(data.access_token);
      onAuth(data.user);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="card auth-card">
      <div className="tabs" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <button
          type="button"
          className={`tab ${mode === 'login' ? 'active' : ''}`}
          onClick={() => { setMode('login'); setError(''); }}
        >
          Вход
        </button>
        <button
          type="button"
          className={`tab ${mode === 'register' ? 'active' : ''}`}
          onClick={() => { setMode('register'); setError(''); }}
        >
          Регистрация
        </button>
      </div>

      {error && <div className="muted" style={{ color: '#dc2626' }}>{error}</div>}

      {mode === 'login' ? (
        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input value={login} onChange={(e) => setLogin(e.target.value)} placeholder="Логин" />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Пароль"
          />
          <button type="submit">Войти</button>
          <div className="row">
            <button
              type="button"
              className="small secondary"
              onClick={() => { setLogin('admin'); setPassword('123456'); }}
            >
              Admin (123456)
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="ФИО (например, Иванов И.И.)"
          />
          <input value={login} onChange={(e) => setLogin(e.target.value)} placeholder="Логин" />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Пароль"
          />
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="teacher">Учитель</option>
            <option value="staff">Служба / Техподдержка</option>
            <option value="student">Ученик</option>
          </select>
          <input
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Должность или класс (необязательно)"
          />
          <button type="submit">Создать аккаунт</button>
        </form>
      )}
    </div>
  );
}

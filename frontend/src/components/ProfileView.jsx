import { useState } from 'react';
import { api, setToken } from '../api';

const MD_PRESETS = [
  { color: '#2f6fed', label: 'Синий' },
  { color: '#6750a4', label: 'Фиолетовый' },
  { color: '#006c4c', label: 'Изумрудный' },
  { color: '#006874', label: 'Бирюзовый' },
  { color: '#b3261e', label: 'Коралловый' },
  { color: '#825500', label: 'Янтарный' },
];

export default function ProfileView({
  user,
  onUpdated,
  seedColor,
  onSeedColorChange,
  isDark,
  onToggleDark,
}) {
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

  const isPreset = MD_PRESETS.some((p) => p.color.toLowerCase() === (seedColor || '').toLowerCase());

  return (
    <section className="card account-form">
      <h2>Настройки</h2>

      <div className="theme-box">
        <div className="between" style={{ gap: 12 }}>
          <div>
            <div style={{ fontWeight: 600 }}>Оформление (Material You)</div>
            <div className="muted">Выберите базовый цвет и тему</div>
          </div>
          <button type="button" className="small secondary" onClick={onToggleDark}>
            <span className="row" style={{ gap: 6 }}>
              <span className="md-icon" style={{ fontSize: 18 }}>{isDark ? 'light_mode' : 'dark_mode'}</span>
              <span>{isDark ? 'Светлая' : 'Тёмная'}</span>
            </span>
          </button>
        </div>

        <div className="color-swatches">
          {MD_PRESETS.map((preset) => {
            const active = preset.color.toLowerCase() === (seedColor || '').toLowerCase();
            return (
              <button
                key={preset.color}
                type="button"
                className={`color-swatch ${active ? 'active' : ''}`}
                style={{ background: preset.color }}
                title={preset.label}
                aria-label={preset.label}
                onClick={() => onSeedColorChange(preset.color)}
              >
                {active && <span className="md-icon" style={{ fontSize: 18, color: '#fff' }}>check</span>}
              </button>
            );
          })}
          <label
            className={`color-swatch custom ${!isPreset ? 'active' : ''}`}
            style={{ background: !isPreset ? seedColor : 'var(--md-surface-container-high)' }}
            title="Свой цвет"
            aria-label="Свой цвет"
          >
            <span
              className="md-icon"
              style={{ fontSize: 18, color: !isPreset ? '#fff' : 'var(--md-on-surface-variant)' }}
            >
              palette
            </span>
            <input
              type="color"
              value={seedColor}
              onChange={(e) => onSeedColorChange(e.target.value)}
              className="sr-color-input"
            />
          </label>
        </div>
      </div>

      <h3>Профиль</h3>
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

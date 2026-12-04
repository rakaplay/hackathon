import { useEffect, useState } from 'react';
import { api, setToken } from '../api';

export default function AuthView({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [role, setRole] = useState('student');
  const [scheduleTeachers, setScheduleTeachers] = useState([]);
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const registering = mode === 'register';
  const teacherRequesting = mode === 'teacher-request';

  useEffect(() => {
    if (!teacherRequesting) return;
    api('/api/auth/schedule-teachers', { anonymous: true })
      .then((list) => {
        setScheduleTeachers(list);
        if (list.length) setSelectedTeacherId((prev) => prev || String(list[0].id));
      })
      .catch((err) => setError(err.message));
  }, [teacherRequesting]);

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (teacherRequesting) {
        const res = await api('/api/auth/teacher-request', {
          method: 'POST',
          anonymous: true,
          body: JSON.stringify({
            user_id: Number(selectedTeacherId),
            password: fields.password,
          }),
        });
        setNotice(`Запрос отправлен! После подтверждения админом входите с логином «${res.login}» и вашим паролем.`);
        form.reset();
        return;
      }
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

  const chosenTeacher = scheduleTeachers.find((t) => String(t.id) === selectedTeacherId);

  return (
    <div className="card auth-card">
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={mode === 'login'} className={`tab ${mode === 'login' ? 'active' : ''}`}
          onClick={() => { setMode('login'); setError(''); setNotice(''); }}>Вход</button>
        <button type="button" role="tab" aria-selected={registering} className={`tab ${registering ? 'active' : ''}`}
          onClick={() => { setMode('register'); setError(''); setNotice(''); }}>Регистрация</button>
        <button type="button" role="tab" aria-selected={teacherRequesting} className={`tab ${teacherRequesting ? 'active' : ''}`}
          onClick={() => { setMode('teacher-request'); setError(''); setNotice(''); }}>Учителю</button>
      </div>
      <form className="account-form" key={mode} onSubmit={submit}>
        {teacherRequesting ? (
          scheduleTeachers.length === 0 ? (
            <p className="muted">Нет неактивированных учителей из расписания.</p>
          ) : (
            <>
              <label>Выберите себя из расписания
                <select value={selectedTeacherId} onChange={(e) => setSelectedTeacherId(e.target.value)}>
                  {scheduleTeachers.map((t) => (
                    <option key={t.id} value={t.id}>{t.full_name}</option>
                  ))}
                </select>
              </label>
              {chosenTeacher && (
                <div className="muted">Ваш будущий логин для входа: <strong>{chosenTeacher.login}</strong></div>
              )}
              <label>Придумайте пароль
                <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
                <small>От 8 символов. Активация заработает после подтверждения админом.</small>
              </label>
              {error && <p role="alert">{error}</p>}
              {notice && <p role="status">{notice}</p>}
              <button disabled={busy || !selectedTeacherId} type="submit">Запросить активацию</button>
            </>
          )
        ) : (
          <>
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
          </>
        )}
      </form>
    </div>
  );
}

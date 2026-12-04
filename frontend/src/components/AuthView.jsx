import { useEffect, useState } from 'react';
import { api, setToken } from '../api';
import ExpressiveLoader from './ExpressiveLoader';

const FALLBACK_NUMBERS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];
const FALLBACK_LETTERS = ['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ж', 'З', 'И', 'К', 'Л', 'М'];

export default function AuthView({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [role, setRole] = useState('student');
  const [scheduleClasses, setScheduleClasses] = useState([]);
  const [classNum, setClassNum] = useState('8');
  const [classLetter, setClassLetter] = useState('А');
  const [scheduleTeachers, setScheduleTeachers] = useState([]);
  const [loadingTeachers, setLoadingTeachers] = useState(false);
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const registering = mode === 'register';
  const teacherRequesting = mode === 'teacher-request';

  useEffect(() => {
    if (!registering || role !== 'student') return;
    api('/api/auth/schedule-classes', { anonymous: true })
      .then((list) => {
        setScheduleClasses(list);
        if (list.length) {
          const first = list.find((c) => c.grade && c.letter);
          if (first) {
            setClassNum((prev) => (list.some((c) => c.grade === prev) ? prev : first.grade));
            setClassLetter((prev) => {
              const targetGrade = list.some((c) => c.grade === classNum) ? classNum : first.grade;
              const letters = list.filter((c) => c.grade === targetGrade).map((c) => c.letter);
              return letters.includes(prev) ? prev : (letters[0] || first.letter);
            });
          }
        }
      })
      .catch(() => {});
  }, [registering, role]);

  useEffect(() => {
    if (!teacherRequesting) return;
    setLoadingTeachers(true);
    api('/api/auth/schedule-teachers', { anonymous: true })
      .then((list) => {
        setScheduleTeachers(list);
        if (list.length) setSelectedTeacherId((prev) => prev || String(list[0].id));
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoadingTeachers(false));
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
  const scheduleGrades = [...new Set(scheduleClasses.map((c) => c.grade).filter(Boolean))];
  const availableNumbers = scheduleGrades.length ? scheduleGrades : FALLBACK_NUMBERS;
  const activeClassNum = availableNumbers.includes(classNum) ? classNum : availableNumbers[0];
  const scheduleLettersForGrade = scheduleClasses
    .filter((c) => c.grade === activeClassNum && c.letter)
    .map((c) => c.letter);
  const availableLetters = scheduleLettersForGrade.length ? [...new Set(scheduleLettersForGrade)] : FALLBACK_LETTERS;
  const activeClassLetter = availableLetters.includes(classLetter) ? classLetter : availableLetters[0];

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
          loadingTeachers ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '16px 0' }}>
              <ExpressiveLoader contained size="sm" label="Загрузка списка учителей..." />
            </div>
          ) : error ? (
            <p role="alert">{error}</p>
          ) : scheduleTeachers.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>Нет неактивированных учителей из расписания.</p>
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
              {role === 'student' ? (
                <div style={{ display: 'grid', gap: 8 }}>
                  <span>Класс {scheduleGrades.length > 0 && <small className="muted">(из расписания)</small>}</span>
                  <input type="hidden" name="subtitle" value={`${activeClassNum}${activeClassLetter}`} />
                  <div className="row">
                    <select
                      aria-label="Номер класса"
                      value={activeClassNum}
                      onChange={(e) => {
                        const nextGrade = e.target.value;
                        setClassNum(nextGrade);
                        const nextLetters = scheduleClasses
                          .filter((c) => c.grade === nextGrade && c.letter)
                          .map((c) => c.letter);
                        if (nextLetters.length && !nextLetters.includes(activeClassLetter)) {
                          setClassLetter(nextLetters[0]);
                        }
                      }}
                      style={{ flex: 1 }}
                    >
                      {availableNumbers.map((n) => (
                        <option key={n} value={n}>{n} класс</option>
                      ))}
                    </select>
                    <select
                      aria-label="Буква класса"
                      value={activeClassLetter}
                      onChange={(e) => setClassLetter(e.target.value)}
                      style={{ flex: 1 }}
                    >
                      {availableLetters.map((letter) => (
                        <option key={letter} value={letter}>«{letter}»</option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <label>Должность
                  <input key={role} name="subtitle" maxLength={128} />
                </label>
              )}
            </>}
            {error && <p role="alert">{error}</p>}
            <button disabled={busy} type="submit">{registering ? 'Создать аккаунт' : 'Войти'}</button>
          </>
        )}
      </form>
    </div>
  );
}

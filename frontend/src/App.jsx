import { useEffect, useState } from 'react';
import { api, getToken, setToken } from './api';
import { applyMd3Theme } from './theme';
import AuthView from './components/AuthView';
import CreateTicketView from './components/CreateTicketView';
import TicketsView from './components/TicketsView';
import ScheduleSyncView from './components/ScheduleSyncView';
import ChatDrawer from './components/ChatDrawer';
import ProfileView from './components/ProfileView';
import AnonymousReportView from './components/AnonymousReportView';
import AdminView from './components/AdminView';

export default function App() {
  const [isDark, setIsDark] = useState(() => {
    const saved = localStorage.getItem('theme');
    if (saved) return saved === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const [seedColor, setSeedColor] = useState(() => localStorage.getItem('seedColor') || '#2f6fed');
  const [user, setUser] = useState(null);
  const requestedRoom = new URLSearchParams(window.location.search).get('report');
  const [guest, setGuest] = useState(requestedRoom !== null);
  const [sessionError, setSessionError] = useState('');
  const [tab, setTab] = useState('create');
  const [users, setUsers] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [direction, setDirection] = useState('to_me');
  const [chatTicketId, setChatTicketId] = useState(null);

  useEffect(() => {
    applyMd3Theme(seedColor, isDark);
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    localStorage.setItem('seedColor', seedColor);
  }, [seedColor, isDark]);

  async function loadDirectories() {
    const [u, r] = await Promise.all([
      api('/api/directory/recipients'),
      api('/api/directory/rooms'),
    ]);
    setUsers(u);
    setRooms(r);
  }

  async function loadTickets(dir = direction) {
    setDirection(dir);
    const items = await api(`/api/tickets?direction=${dir}`);
    setTickets(items);
  }

  async function startSession(me) {
    setUser(me);
    setSessionError('');
    try {
      await Promise.all([loadDirectories(), loadTickets('to_me')]);
    } catch (err) {
      setSessionError(err.message);
    }
  }

  useEffect(() => {
    if (guest || !getToken()) return;
    api('/api/auth/me').then(startSession).catch((err) => {
      if (err.status === 401) {
        setToken('');
        setUser(null);
      } else {
        setSessionError(err.message);
      }
    });
  }, [guest]);

  function logout() {
    setToken('');
    setUser(null);
    setTab('create');
    setChatTicketId(null);
    setSessionError('');
    setTickets([]);
  }

  async function handleStatusChange(ticketId, status) {
    await api(`/api/tickets/${ticketId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadTickets(direction);
  }

  return (
    <div className="app-shell">
      <div className="between">
        <div>
          <h1>Школьный Помощник</h1>
          <div className="muted">
            {user ? `${user.full_name}${user.subtitle ? ` (${user.subtitle})` : ''}` : 'Не авторизован'}
          </div>
        </div>
        <div className="row">
          <input
            type="color"
            value={seedColor}
            onChange={(e) => setSeedColor(e.target.value)}
            title="Базовый цвет MD3-палитры"
            style={{ width: 38, height: 38, padding: 2, borderRadius: 999, cursor: 'pointer' }}
          />
          <button
            type="button"
            className="small secondary icon-btn"
            onClick={() => setIsDark((d) => !d)}
            title="Переключить тему"
          >
            <span className="md-icon">{isDark ? 'light_mode' : 'dark_mode'}</span>
          </button>
          {user && (
            <>
              <button type="button" className="small secondary"
                onClick={() => { setChatTicketId(null); setTab(tab === 'profile' ? 'create' : 'profile'); }}>
                {tab === 'profile' ? 'К заявкам' : 'Аккаунт'}
              </button>
              {user.role === 'admin' && <button type="button" className="small secondary"
                onClick={() => { setChatTicketId(null); setTab(tab === 'admin' ? 'create' : 'admin'); }}>
                {tab === 'admin' ? 'К заявкам' : 'Администрирование'}
              </button>}
            <button type="button" className="small secondary" onClick={logout}>
              Выйти
            </button>
            </>
          )}
        </div>
      </div>

      {sessionError && <p role="alert">{sessionError}</p>}
      {guest ? (
        <>
          <a href="/">Войти в школьный помощник</a>
          <AnonymousReportView requestedRoom={requestedRoom} />
        </>
      ) : !user ? (
        <>
          <AuthView onAuth={startSession} />
          <button type="button" className="secondary" onClick={() => setGuest(true)}>
            Сообщить о поломке анонимно
          </button>
        </>
      ) : tab === 'profile' ? (
        <ProfileView key={user.id} user={user} onUpdated={setUser} />
      ) : tab === 'admin' && user.role === 'admin' ? (
        <AdminView rooms={rooms} onRoomsChanged={loadDirectories} />
      ) : (
        <div className={`desktop-grid ${chatTicketId ? 'with-chat' : ''}`}>
          <div className="desktop-left">
            <CreateTicketView
              users={users}
              rooms={rooms}
              visible={tab === 'create'}
              onCreated={async (count) => {
                alert(`Отправлено заявок: ${count}`);
                await loadTickets(direction);
              }}
            />

            {user.role === 'admin' && <ScheduleSyncView
              visible={tab === 'sync'}
              onSynced={loadDirectories}
            />}
          </div>

          <TicketsView
            tickets={tickets}
            direction={direction}
            activeTicketId={chatTicketId}
            onDirectionChange={(dir) => loadTickets(dir)}
            onOpenChat={(id) => setChatTicketId(id)}
            onStatusChange={handleStatusChange}
            visible={tab === 'tickets'}
          />

          <nav className="md-bottom-nav">
            <button
              type="button"
              className={`md-nav-item ${tab === 'create' ? 'active' : ''}`}
              onClick={() => setTab('create')}
            >
              <span className="md-nav-pill"><span className="md-icon">edit_square</span></span>
              <span>Подать</span>
            </button>
            <button
              type="button"
              className={`md-nav-item ${tab === 'tickets' ? 'active' : ''}`}
              onClick={() => { setTab('tickets'); loadTickets(direction); }}
            >
              <span className="md-nav-pill"><span className="md-icon">inbox</span></span>
              <span>Заявки</span>
            </button>
            {user.role === 'admin' && <button
              type="button"
              className={`md-nav-item ${tab === 'sync' ? 'active' : ''}`}
              onClick={() => setTab('sync')}
            >
              <span className="md-nav-pill"><span className="md-icon">sync</span></span>
              <span>Расписание</span>
            </button>}
          </nav>
        </div>
      )}

      <ChatDrawer
        ticketId={chatTicketId}
        currentUser={user}
        onClose={() => setChatTicketId(null)}
      />
    </div>
  );
}

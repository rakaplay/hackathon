import { useEffect, useRef, useState } from 'react';
import { api, getToken, setToken } from './api';
import { applyMd3Theme } from './theme';
import { registerWebMcpTools } from './webmcp';
import AuthView from './components/AuthView';
import CreateTicketView from './components/CreateTicketView';
import TicketsView from './components/TicketsView';
import ScheduleSyncView from './components/ScheduleSyncView';
import ChatDrawer from './components/ChatDrawer';
import ProfileView from './components/ProfileView';
import AnonymousReportView from './components/AnonymousReportView';
import AdminView from './components/AdminView';
import SharedTicketView from './components/SharedTicketView';

export default function App() {
  const [isDark, setIsDark] = useState(() => {
    const saved = localStorage.getItem('theme');
    if (saved) return saved === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const [seedColor, setSeedColor] = useState(() => localStorage.getItem('seedColor') || '#2f6fed');
  const [user, setUser] = useState(null);
  const params = new URLSearchParams(window.location.search);
  const requestedRoom = params.get('report');
  const shareToken = params.get('share');
  const [guest, setGuest] = useState(requestedRoom !== null);
  const [authChecking, setAuthChecking] = useState(() => requestedRoom === null && !shareToken && Boolean(getToken()));
  const [sessionError, setSessionError] = useState('');
  const [tab, setTab] = useState('create');
  const [users, setUsers] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [ticketsByDir, setTicketsByDir] = useState({ to_me: [], from_me: [] });
  const [direction, setDirection] = useState('to_me');
  const [chatTicketId, setChatTicketId] = useState(null);
  const [installPrompt, setInstallPrompt] = useState(null);
  const ticketsReqRef = useRef(0);

  useEffect(() => {
    applyMd3Theme(seedColor, isDark);
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    localStorage.setItem('seedColor', seedColor);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      const surface = getComputedStyle(document.documentElement).getPropertyValue('--md-surface').trim();
      if (surface) metaTheme.setAttribute('content', surface);
    }
  }, [seedColor, isDark]);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    const onInstalled = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function loadDirectories() {
    const [u, r] = await Promise.all([
      api('/api/directory/recipients'),
      api('/api/directory/rooms'),
    ]);
    setUsers(u);
    setRooms(r);
  }

  async function loadTickets(dir = direction) {
    const reqId = ++ticketsReqRef.current;
    setDirection(dir);
    try {
      const [toMe, fromMe] = await Promise.all([
        api('/api/tickets?direction=to_me'),
        api('/api/tickets?direction=from_me'),
      ]);
      if (reqId === ticketsReqRef.current) {
        setTicketsByDir({ to_me: toMe, from_me: fromMe });
        setSessionError('');
      }
    } catch (err) {
      if (reqId === ticketsReqRef.current) {
        setSessionError(err.message);
      }
    }
  }

  async function startSession(me) {
    setSessionError('');
    try {
      await Promise.all([loadDirectories(), loadTickets('to_me')]);
    } catch (err) {
      setSessionError(err.message);
    } finally {
      setUser(me);
    }
  }

  useEffect(() => {
    registerWebMcpTools({ onRefreshTickets: () => loadTickets() });
  }, []);

  useEffect(() => {
    if (guest || !getToken()) {
      setAuthChecking(false);
      return;
    }
    api('/api/auth/me')
      .then(startSession)
      .catch((err) => {
        if (err.status === 401) {
          setToken('');
          setUser(null);
        } else {
          setSessionError(err.message);
        }
      })
      .finally(() => setAuthChecking(false));
  }, [guest]);

  function logout() {
    setToken('');
    setUser(null);
    setTab('create');
    setChatTicketId(null);
    setSessionError('');
    setTicketsByDir({ to_me: [], from_me: [] });
  }

  async function handleStatusChange(ticketId, status) {
    await api(`/api/tickets/${ticketId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadTickets(direction);
  }

  if (authChecking) {
    return <div className="app-shell" aria-busy="true" aria-label="Загрузка приложения" />;
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-brand">
          <h1>Школьный Помощник</h1>
          <div className="muted">
            {user ? `${user.full_name}${user.subtitle ? ` (${user.subtitle})` : ''}` : 'Не авторизован'}
          </div>
        </div>
        <div className="header-actions">
          {installPrompt && (
            <button
              type="button"
              className="small tertiary"
              aria-label="Установить приложение"
              onClick={async () => {
                installPrompt.prompt();
                const { outcome } = await installPrompt.userChoice;
                if (outcome === 'accepted') setInstallPrompt(null);
              }}
            >
              <span className="row" style={{ gap: 6 }}>
                <span className="md-icon" style={{ fontSize: 18 }}>install_mobile</span>
                <span>Установить</span>
              </span>
            </button>
          )}
          <button
            type="button"
            className="small secondary icon-btn"
            onClick={() => setIsDark((d) => !d)}
            title="Переключить тему"
            aria-label={isDark ? 'Включить светлую тему' : 'Включить тёмную тему'}
          >
            <span className="md-icon">{isDark ? 'light_mode' : 'dark_mode'}</span>
          </button>
          {user && (
            <>
              <button type="button" className="small secondary"
                onClick={() => { setChatTicketId(null); setTab(tab === 'profile' ? 'create' : 'profile'); }}>
                {tab === 'profile' ? 'К заявкам' : 'Настройки'}
              </button>
              {user.role === 'admin' && <button type="button" className="small secondary"
                onClick={() => { setChatTicketId(null); setTab(tab === 'admin' ? 'create' : 'admin'); }}>
                {tab === 'admin' ? 'К заявкам' : 'Админка'}
              </button>}
              <button type="button" className="small secondary" onClick={logout}>
                Выйти
              </button>
            </>
          )}
        </div>
      </header>

      <main className="app-main">

      {sessionError && <p role="alert">{sessionError}</p>}
      {shareToken ? (
        <div className="auth-stack" style={{ maxWidth: 640 }}>
          <a href="/">Перейти в Школьный Помощник</a>
          <SharedTicketView shareToken={shareToken} />
        </div>
      ) : guest ? (
        <div className="auth-stack">
          <a href="/">Войти в школьный помощник</a>
          <AnonymousReportView requestedRoom={requestedRoom} />
        </div>
      ) : authChecking ? null : !user ? (
        <div className="auth-stack">
          <AuthView onAuth={startSession} />
          <button type="button" className="secondary" onClick={() => setGuest(true)}>
            Сообщить о поломке анонимно
          </button>
        </div>
      ) : tab === 'profile' ? (
        <ProfileView
          key={user.id}
          user={user}
          onUpdated={setUser}
          seedColor={seedColor}
          onSeedColorChange={setSeedColor}
          isDark={isDark}
          onToggleDark={() => setIsDark((d) => !d)}
        />
      ) : tab === 'admin' && user.role === 'admin' ? (
        <AdminView rooms={rooms} onRoomsChanged={loadDirectories} />
      ) : (
        <div className={`desktop-grid ${chatTicketId ? 'with-chat' : ''}`}>
          <div className="desktop-left">
            <CreateTicketView
              users={users}
              rooms={rooms}
              currentUserId={user.id}
              visible={tab === 'create'}
              onCreated={async (count) => {
                alert(`Отправлено заявок: ${count}`);
                await loadTickets('from_me');
              }}
            />

            {user.role === 'admin' && <ScheduleSyncView
              visible={tab === 'sync'}
              onSynced={loadDirectories}
            />}
          </div>

          <TicketsView
            tickets={ticketsByDir[direction] || []}
            counts={{
              to_me: ticketsByDir.to_me.length,
              from_me: ticketsByDir.from_me.length,
            }}
            direction={direction}
            activeTicketId={chatTicketId}
            onDirectionChange={(dir) => setDirection(dir)}
            onOpenChat={(id) => setChatTicketId(id)}
            onStatusChange={handleStatusChange}
            visible={tab === 'tickets'}
          />

          <nav className="md-bottom-nav" aria-label="Основная навигация">
            <button
              type="button"
              className={`md-nav-item ${tab === 'create' ? 'active' : ''}`}
              aria-current={tab === 'create' ? 'page' : undefined}
              onClick={() => setTab('create')}
            >
              <span className="md-nav-pill"><span className="md-icon" aria-hidden="true">edit_square</span></span>
              <span>Подать</span>
            </button>
            <button
              type="button"
              className={`md-nav-item ${tab === 'tickets' ? 'active' : ''}`}
              aria-current={tab === 'tickets' ? 'page' : undefined}
              onClick={() => { setTab('tickets'); loadTickets(direction); }}
            >
              <span className="md-nav-pill"><span className="md-icon" aria-hidden="true">inbox</span></span>
              <span>Заявки</span>
            </button>
            {user.role === 'admin' && <button
              type="button"
              className={`md-nav-item ${tab === 'sync' ? 'active' : ''}`}
              aria-current={tab === 'sync' ? 'page' : undefined}
              onClick={() => setTab('sync')}
            >
              <span className="md-nav-pill"><span className="md-icon" aria-hidden="true">sync</span></span>
              <span>Расписание</span>
            </button>}
          </nav>
        </div>
      )}
      </main>

      <ChatDrawer
        ticketId={chatTicketId}
        currentUser={user}
        onClose={() => setChatTicketId(null)}
      />
    </div>
  );
}

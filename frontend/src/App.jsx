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
import ExpressiveLoader from './components/ExpressiveLoader';

const STATUS_LABELS = {
  new: 'Новая',
  in_progress: 'В работе',
  done: 'Готово',
  cancelled: 'Отменена',
};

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
  const [snackbar, setSnackbar] = useState(null);
  const [notifPrefs, setNotifPrefs] = useState(null);
  const ticketsReqRef = useRef(0);
  const snackTimerRef = useRef(null);
  const prevSnapRef = useRef(null);
  const userRef = useRef(null);
  const chatIdRef = useRef(null);
  const notifPrefsRef = useRef(null);

  userRef.current = user;
  chatIdRef.current = chatTicketId;
  notifPrefsRef.current = notifPrefs;

  function showSnackbar(text, ticketId = null) {
    setSnackbar({ text, ticketId });
    if (snackTimerRef.current) clearTimeout(snackTimerRef.current);
    snackTimerRef.current = setTimeout(() => setSnackbar(null), 4500);
  }

  function notifyTicketEvent(title, body, ticketId) {
    const prefs = notifPrefsRef.current;
    if (prefs && !prefs.push_enabled) return;
    if (prefs?.dnd_after_19 && new Date().getHours() >= 19) return;

    showSnackbar(body ? `${title} — ${body}` : title, ticketId);

    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      const opts = { body, icon: '/icon-192.png', tag: `ticket-${ticketId}` };
      if (navigator.serviceWorker?.controller) {
        navigator.serviceWorker.ready
          .then((reg) => reg.showNotification(title, opts))
          .catch(() => {});
      } else {
        try {
          const n = new Notification(title, opts);
          n.onclick = () => {
            window.focus();
            if (ticketId) setChatTicketId(ticketId);
            n.close();
          };
        } catch {
          // ignore on browsers that require SW for Notification
        }
      }
    }
  }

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

  async function loadTickets(dir = direction, { preserveDir = false } = {}) {
    const reqId = ++ticketsReqRef.current;
    if (!preserveDir) setDirection(dir);
    try {
      const [toMe, fromMe] = await Promise.all([
        api('/api/tickets?direction=to_me'),
        api('/api/tickets?direction=from_me'),
      ]);
      if (reqId !== ticketsReqRef.current) return;

      const prevSnap = prevSnapRef.current;
      const nextSnap = {
        to_me: new Map(toMe.map((t) => [t.id, { status: t.status, msgId: t.last_message?.id || 0 }])),
        from_me: new Map(fromMe.map((t) => [t.id, { status: t.status, msgId: t.last_message?.id || 0 }])),
      };

      if (prevSnap && userRef.current) {
        const prefs = notifPrefsRef.current;
        const meId = userRef.current.id;
        for (const t of toMe) {
          if (!prevSnap.to_me.has(t.id) && (!prefs || prefs.new_tickets_to_me)) {
            notifyTicketEvent(
              `Новая заявка #${t.id} • Каб. ${t.room.number}`,
              `От: ${t.author.full_name}${t.description ? ` — ${t.description}` : ''}`,
              t.id
            );
          }
        }
        const seenEvents = new Set();
        for (const [list, map] of [[toMe, prevSnap.to_me], [fromMe, prevSnap.from_me]]) {
          for (const t of list) {
            const old = map.get(t.id);
            if (!old || seenEvents.has(t.id)) continue;
            if (old.status !== t.status && (!prefs || prefs.chat_messages)) {
              seenEvents.add(t.id);
              notifyTicketEvent(
                `Заявка #${t.id} • ${STATUS_LABELS[t.status] || t.status}`,
                `Каб. ${t.room.number}`,
                t.id
              );
            } else if (
              t.last_message &&
              t.last_message.id !== old.msgId &&
              t.last_message.sender.id !== meId &&
              chatIdRef.current !== t.id &&
              (!prefs || prefs.chat_messages)
            ) {
              seenEvents.add(t.id);
              notifyTicketEvent(
                `Сообщение по заявке #${t.id}`,
                `${t.last_message.sender.full_name}: ${t.last_message.text || '(голосовое)'}`,
                t.id
              );
            }
          }
        }
      }

      prevSnapRef.current = nextSnap;
      setTicketsByDir({ to_me: toMe, from_me: fromMe });
      setSessionError('');
    } catch (err) {
      if (reqId === ticketsReqRef.current) {
        setSessionError(err.message);
      }
    }
  }

  async function startSession(me) {
    setSessionError('');
    prevSnapRef.current = null;
    try {
      const [prefs] = await Promise.all([
        api('/api/settings/notifications').catch(() => null),
        loadDirectories(),
        loadTickets('to_me'),
      ]);
      if (prefs) setNotifPrefs(prefs);
    } catch (err) {
      setSessionError(err.message);
    } finally {
      setUser(me);
    }
  }

  useEffect(() => {
    if (!user) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadTickets(direction, { preserveDir: true });
      }
    }, 10000);
    return () => clearInterval(timer);
  }, [user, direction]);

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
    setNotifPrefs(null);
    prevSnapRef.current = null;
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
    return (
      <div className="app-shell">
        <div className="md-loader-screen">
          <ExpressiveLoader contained size="lg" label="Загрузка..." />
        </div>
      </div>
    );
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
            className="small header-action-btn"
            onClick={() => setIsDark((d) => !d)}
            title="Переключить тему"
            aria-label={isDark ? 'Включить светлую тему' : 'Включить тёмную тему'}
          >
            <span className="md-icon" style={{ fontSize: 20 }}>{isDark ? 'light_mode' : 'dark_mode'}</span>
          </button>
          {user && (
            <>
              <button
                type="button"
                className={`small header-action-btn ${tab === 'profile' ? 'is-active' : ''}`}
                aria-label={tab === 'profile' ? 'К заявкам' : 'Настройки'}
                title={tab === 'profile' ? 'К заявкам' : 'Настройки'}
                onClick={() => { setChatTicketId(null); setTab(tab === 'profile' ? 'create' : 'profile'); }}
              >
                <span className="md-icon" style={{ fontSize: 20 }}>
                  {tab === 'profile' ? 'arrow_back' : 'settings'}
                </span>
                <span className="hide-mobile">{tab === 'profile' ? 'К заявкам' : 'Настройки'}</span>
              </button>
              {user.role === 'admin' && (
                <button
                  type="button"
                  className={`small header-action-btn ${tab === 'admin' ? 'is-active' : ''}`}
                  aria-label={tab === 'admin' ? 'К заявкам' : 'Админка'}
                  title={tab === 'admin' ? 'К заявкам' : 'Админка'}
                  onClick={() => { setChatTicketId(null); setTab(tab === 'admin' ? 'create' : 'admin'); }}
                >
                  <span className="md-icon" style={{ fontSize: 20 }}>
                    {tab === 'admin' ? 'arrow_back' : 'admin_panel_settings'}
                  </span>
                  <span className="hide-mobile">{tab === 'admin' ? 'К заявкам' : 'Админка'}</span>
                </button>
              )}
              <button
                type="button"
                className="small header-action-btn"
                aria-label="Выйти"
                title="Выйти"
                onClick={logout}
              >
                <span className="md-icon" style={{ fontSize: 20 }}>logout</span>
                <span className="hide-mobile">Выйти</span>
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
          notifPrefs={notifPrefs}
          onNotifPrefsChange={setNotifPrefs}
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
                showSnackbar(`Отправлено заявок: ${count}`);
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
      {snackbar && (
        <div className="md-snackbar" role="status" aria-live="polite">
          <span>{snackbar.text}</span>
          {snackbar.ticketId ? (
            <button
              type="button"
              className="md-snackbar-close"
              onClick={() => {
                setChatTicketId(snackbar.ticketId);
                setSnackbar(null);
              }}
            >
              Открыть
            </button>
          ) : (
            <button type="button" className="md-snackbar-close" onClick={() => setSnackbar(null)}>
              ОК
            </button>
          )}
        </div>
      )}
    </div>
  );
}

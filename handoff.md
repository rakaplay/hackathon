# Handoff — Школьный Помощник (`/Volumes/Disc 2/hackaton-v-litsee/ticket-system/hackathon`)

Документ для быстрого восстановления полного контекста по проекту и всем изменениям, сделанным в текущей сессии.

---

## 1. Стек и запуск
- **Backend**: Python 3.12 (`uv`), FastAPI, SQLAlchemy, SQLite (`backend/school_helper.db`).
- **Frontend**: React 19 + Vite 6 (`frontend/`), собранный бандл в `frontend/dist/` раздаётся самим FastAPI (`backend/app/main.py`).
- **Системные бинарники на macOS**: `/opt/homebrew/bin/uv`, `/opt/homebrew/bin/node`, `/opt/homebrew/bin/npm`.
- **Скрипты запуска**:
  - macOS: `./start.sh` (локально `127.0.0.1:8000`), `./start.sh --lan` (`0.0.0.0:8000` для Wi-Fi и QR-кодов), `./start.sh --build` (принудительная пересборка фронта).
  - Windows: `start.bat` (сохранён без изменений).

---

## 2. Состояние базы данных (`backend/school_helper.db`)
- База очищена от тестовых заявок, сообщений, вложений, анонимных обращений и тестовых аккаунтов (выполнен `VACUUM`).
- Сохранены:
  - Аккаунт `admin` (пароль сохранён прежний, не сбрасывался).
  - Синхронизированное расписание NIKA: `57` кабинетов (`rooms`), `77` учителей (`role='teacher'`, `password_hash=''`), `39` классов (`role='student'`, `password_hash=''`).
- В `backend/app/main.py` (`lifespan`) добавлена авто-миграция: при старте проверяется наличие колонки `share_token` в `tickets` и при необходимости выполняется `ALTER TABLE tickets ADD COLUMN share_token VARCHAR(64)`.

---

## 3. Что исправлено и добавлено в этой сессии

### Расписание, получатели и классы
- **`backend/app/routers/directory.py` (`list_recipients`)**: убрана фильтрация `User.password_hash != ""`, чтобы учителя и классы из расписания снова отображались в списке получателей.
- **`backend/app/routers/tickets.py` (`create_ticket`)**: убрана проверка `not recipient.password_hash`, чтобы заявки можно было отправлять неактивированным учителям и классам из расписания (вход по паролю для них по-прежнему закрыт в `auth.py`).
- **`backend/app/routers/schedule.py` (`_fetch_text`)**: лимит чтения файла расписания увеличен с 5 МБ до 20 МБ (`20_000_001`).
- **`frontend/src/components/CreateTicketView.jsx`**:
  - Добавлен `getClassNum(u)`, который извлекает номер класса из `u.subtitle` **или** `u.full_name` (для классов из расписания вида `"10 «А» класс"`).
  - Исключён текущий пользователь (`currentUserId`) из списка получателей по умолчанию, чтобы заявки не отправлялись самому себе.

### Вкладка «Мне / От меня»
- **`frontend/src/App.jsx` (`loadTickets`, `ticketsByDir`)**: оба списка (`to_me` и `from_me`) загружаются параллельно с защитой от гонок (`ticketsReqRef`); после создания заявки автоматически открывается вкладка `from_me`.
- **`frontend/src/components/TicketsView.jsx`**: вкладки «Мне / От меня» переведены на `.tabs` / `.tab.active` с отображением счётчиков `Мне (N)` и `От меня (M)`.

### Аккаунты учителей из расписания (привязка, запросы, массовая генерация CSV)
- **`backend/app/models.py`**: добавлена модель `TeacherActivationRequest` (таблица `teacher_activation_requests`).
- **`backend/app/schemas.py`**: добавлены `LinkScheduleUserRequest`, `TeacherActivationCreate`, `TeacherActivationOut`.
- **`backend/app/routers/auth.py`**:
  - `GET /api/auth/schedule-teachers` — список неактивированных учителей из расписания.
  - `POST /api/auth/teacher-request` — создание запроса на активацию со своим паролем.
- **`backend/app/routers/reports.py` (`admin` router)**:
  - `GET /api/admin/teacher-links` и `POST /api/admin/link-teacher` — перенос заявок и сообщений с записи из расписания на реальный аккаунт и удаление дубликата.
  - `GET /api/admin/teacher-requests`, `POST /api/admin/teacher-requests/{req_id}/approve`, `POST /api/admin/teacher-requests/{req_id}/reject` — подтверждение/отклонение запросов учителей (при подтверждении `subtitle` меняется с `"Учитель (из расписания)"` на `"Учитель"`).
  - `POST /api/admin/teachers/generate-accounts` — массовая генерация случайных 10-символьных паролей всем неактивированным учителям.
- **`frontend/src/components/AuthView.jsx`**: добавлена 3-я вкладка «Учителю» для запроса активации (также исправлена ошибка `Cannot read properties of null (reading 'reset')` сохранением `const form = event.currentTarget` до `await`).
- **`frontend/src/components/AdminView.jsx`**:
  - Блок «Аккаунты учителей из расписания»: массовая генерация + автовыгрузка `teachers_credentials.csv` (UTF-8 BOM, разделитель `;`) + таблица логинов/паролей + список входящих запросов на активацию.
  - Блок «Привязка учителей из расписания».

### QR-коды и расшаривание заявок
- **`frontend/src/components/AdminView.jsx` (`exportAllQrHtml`)**: кнопка «Выгрузить QR-коды всех кабинетов (N) для печати» генерирует `qr_all_rooms.html` с сеткой A4-карточек.
- **`backend/app/models.py` (`Ticket.share_token`) & `backend/app/routers/tickets.py`**:
  - `POST /api/tickets/{ticket_id}/share` — генерация/получение `share_token`.
  - `GET /api/tickets/shared/{share_token}` — публичный read-only просмотр заявки и истории сообщений.
- **`frontend/src/components/ChatDrawer.jsx`**: кнопка «Ссылка» в шапке чата копирует `/?share=<token>`.
- **`frontend/src/components/SharedTicketView.jsx` & `App.jsx`**: обработка `?share=<token>` для просмотра заявки с `#id`, вложений и чата.

### UI, Material 3 Expressive, ПК/мобильная вёрстка, CLS, PWA и агентный браузинг
- **`frontend/src/index.css` & `App.jsx`**:
  - ПК-версия: шапка `.app-header` растянута на всю ширину экрана (`padding: 20px 28px`), основной контент `.app-main` центрирован (`max-width: 1280px`), карточки заявок в сетке `.tickets-grid`.
  - Мобильная версия: перенос кнопок в `.header-actions`, `.md-bottom-nav` с `grid-auto-flow: column` и `backdrop-filter: blur(18px)`.
  - Выбор цвета и темы перенесён из шапки в **Настройки** (`ProfileView.jsx`) в виде MD3-свотчей + системного color picker.
  - Material 3 Expressive: пружинные кривые (`--md-spring-expressive`, `--md-emphasized-decel`), shape morphing при нажатии кнопок/карточек/свотчей, анимация индикатора нижней навигации, `:focus-visible`, `prefers-reduced-motion`.
  - CLS: атомарный первый рендер в `App.jsx` (ожидание `loadDirectories` + `loadTickets` до снятия `authChecking`), `display=optional` для Google Fonts в `index.html`, фиксированные размеры `.md-icon`, `img.preview`, `.report-qr`.
- **PWA**: `frontend/public/manifest.webmanifest`, `sw.js`, `icon-192.png`, `icon-512.png`, маршруты в `backend/app/main.py`, мета-теги и `theme-color` в `index.html` / `App.jsx`, кнопка «Установить» по `beforeinstallprompt`.
- **Агентный браузинг**: `frontend/src/webmcp.js` (`navigator.modelContext.registerTool`), декларативные `toolname`/`tooldescription`, ARIA-роли и ориентиры (`<header>`, `<main>`, `<nav>`, `tablist`/`tab`), `frontend/public/llms.txt` + маршрут `/llms.txt` в `main.py`.

---

## 4. Последняя сборка
- `frontend/dist/` актуален (собран после всех правок через `npm run build`).
- База данных `backend/school_helper.db` мигрирована (колонка `tickets.share_token` добавлена).

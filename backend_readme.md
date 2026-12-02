# Backend — Школьный Помощник (FastAPI + uv)

Минимальный бэкенд для PWA-приложения школьных заявок.

## Стек
- **Python 3.12** (управляется автоматически через `uv`)
- **FastAPI** + **Uvicorn**
- **SQLAlchemy 2.x** + **SQLite** (`school_helper.db`)
- **JWT** (`pyjwt` + `pwdlib[argon2]`)

## Быстрый старт (macOS и Windows)

1. Перейдите в папку бэкенда:
   ```bash
   cd backend
   ```
2. Установите зависимости и нужную версию Python:
   ```bash
   uv sync
   ```
3. Запустите сервер:
   ```bash
   uv run uvicorn app.main:app --reload
   ```
4. Откройте Swagger UI: `http://127.0.0.1:8000/docs`

## Демо-аккаунты (пароль для всех: `123456`)
При первом запуске база автоматически наполняется тестовыми данными:
- `petrov` — Петров Александр Иванович (Завхоз • Хозяйственная часть)
- `ivanova` — Иванова Елена Петровна (Учитель математики • Каб. 304)
- `sidorov` — Сидоров Дмитрий Сергеевич (IT-специалист • Проекторы и ПК)
- `smirnov` — Смирнов Артём (8 «Б» класс)

## Основные эндпоинты
- **Auth**: `POST /api/auth/login`, `GET /api/auth/me`
- **Справочники**:
  - `GET /api/directory/recipients?q=...&role=...` — поиск получателей
  - `GET /api/directory/rooms?q=...&floor=...` — поиск кабинетов
- **Заявки**:
  - `POST /api/tickets` — создать заявку (`recipient_id`, `room_id`, `description` опционально)
  - `GET /api/tickets?direction=to_me|from_me` — списки «Мне» и «От меня»
  - `GET /api/tickets/{id}` — детали заявки
  - `PATCH /api/tickets/{id}/status` — смена статуса (`new`, `in_progress`, `done`, `cancelled`)
  - `POST /api/tickets/{id}/attachments` — загрузка фото
- **Чат**:
  - `GET /api/tickets/{id}/messages` — история сообщений
  - `POST /api/tickets/{id}/messages` — отправка текста
  - `POST /api/tickets/{id}/messages/voice` — отправка голосового сообщения
- **Настройки**:
  - `GET /api/settings/notifications`, `PATCH /api/settings/notifications`
- **Статика**: загруженные фото и голосовые доступны по `/uploads/<filename>`.

# Как запустить проект на своём компьютере

Инструкция для команды (работает одинаково на **Windows** и **macOS**).

## 1. Установите `uv` (менеджер Python и зависимостей)
Системный Python ставить не нужно — `uv` сам скачает нужную версию (Python 3.12).

- **Windows (PowerShell):**
  ```powershell
  powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
  ```
- **macOS / Linux:**
  ```bash
  curl -LsSf https://astral.sh/uv/install.sh | sh
  ```
*(После установки перезапустите терминал.)*

## 2. Запустите бэкенд
1. Перейдите в папку `backend`:
   ```bash
   cd backend
   ```
2. Установите зависимости:
   ```bash
   uv sync
   ```
3. Запустите сервер:
   ```bash
   uv run uvicorn app.main:app --reload
   ```

## 3. Проверьте в браузере
- **Тестовый UI:** `http://127.0.0.1:8000/`
- **Swagger UI (документация API):** `http://127.0.0.1:8000/docs`

### Первый вход
- Логин: `admin`, пароль: `123456` (или зарегистрируйте нового пользователя через `POST /api/auth/register` в Swagger).
- В тестовом UI откройте вкладку **«Расписание»** и нажмите **«Синхронизировать сейчас»**, чтобы загрузить учителей, классы и кабинеты в локальную базу `school_helper.db`.

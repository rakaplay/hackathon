<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/banner-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/banner-light.svg" />
    <img alt="Школьный Помощник — Material 3 Expressive" src="./docs/banner-light.svg" width="100%" />
  </picture>

  <br /><br />

  <a href="#быстрый-старт"><img src="https://img.shields.io/badge/Быстрый_старт-2f6fed?style=for-the-badge&logo=fastapi&logoColor=white" alt="Быстрый старт" /></a>
  <a href="./readme_run.md"><img src="https://img.shields.io/badge/macOS_&_Windows-006c4c?style=for-the-badge&logo=apple&logoColor=white" alt="Запуск" /></a>
  <a href="./backend_readme.md"><img src="https://img.shields.io/badge/API_&_Backend-6750a4?style=for-the-badge&logo=python&logoColor=white" alt="Backend API" /></a>
  <a href="./handoff.md"><img src="https://img.shields.io/badge/Handoff_Docs-323744?style=for-the-badge" alt="Handoff" /></a>
</div>

---

## О проекте

**«Школьный Помощник»** — веб-приложение (PWA) для быстрой отправки заявок и вызовов учителей, технических служб и классов в конкретный школьный кабинет, с встроенным чатом, фото-вложениями, анонимными QR-обращениями и автоматической синхронизацией расписания **NIKA**.

Дизайн построен по гайдлайнам **Material 3 Expressive**:
- Динамическая тональная палитра (`seedColor`, светлая/кремовая и тёмная темы).
- Пружинная физика (`linear()` springs) и **shape morphing** для кнопок, вкладок (Connected Button Groups), чипов и индикаторов загрузки.
- Адаптивная вёрстка: однострочный Top App Bar + нижняя навигация на телефонах, двухколоночная сетка и центрированные диалоги на ПК.

---

## Основные возможности

| Модуль | Что умеет |
| :--- | :--- |
| **Заявки и вызовы** | Отправка сразу нескольким получателям (окно поиска учителей/служб или выбор класса), привязка к кабинету, прикрепление фото, смена статуса (`Новая` → `В работе` → `Готово`). |
| **Чат и расшаривание** | Встроенный чат по каждой заявке с автообновлением, полноэкранная карусель фото с **pinch-to-zoom**, публичные read-only ссылки `/?share=<token>`. |
| **Уведомления** | Уведомления о новых заявках, смене статуса и сообщениях (внутри приложения через Snackbar и системные через Browser Notifications / Service Worker) с настройкой тихого режима после `19:00`. |
| **Расписание NIKA** | Синхронизация кабинетов, учителей и классов с сайта лицея, учёт учебного года (`is_active`, `academic_year`), архивирование ушедших записей без потери истории заявок. |
| **Аккаунты и классы** | Регистрация учеников с выбором номера и буквы класса из актуального расписания, запросы на активацию от учителей, массовая генерация паролей с выгрузкой CSV. |
| **QR-коды и анонимные обращения** | Генерация QR-кода для каждого кабинета и печатной сетки A4 (`qr_all_rooms.html`) для отправки сообщений о поломках без регистрации (`/?report=<room_id>`). |
| **Админ-панель и Красная зона** | Статистика, привязка дубликатов, управление обращениями и **Красная зона** (перевод классов на `+1` учебный год, архивация расписания, закрытие/очистка заявок) с подтверждением. |
| **PWA и WebMCP** | Установка на телефон и ПК (`manifest.webmanifest`, `sw.js`), поддержка агентного браузинга (`navigator.modelContext`, `/llms.txt`). |

---

## Архитектура

```mermaid
flowchart LR
  Client["React 19 + Vite 6 (PWA / M3 Expressive)"] -->|REST API / JSON| API["FastAPI (Python 3.12)"]
  API --> DB[("SQLite (school_helper.db)")]
  API --> Uploads["/uploads (фото-вложения)"]
  API -->|HTTPS sync| NIKA["Расписание NIKA (lyceum.nstu.ru)"]
```

---

## Быстрый старт

### macOS
```bash
./start.sh          # локальный запуск на http://127.0.0.1:8000
./start.sh --lan    # доступ по локальной Wi-Fi сети (0.0.0.0:8000) для телефонов и QR-кодов
./start.sh --build  # принудительная пересборка фронтенда и запуск
```

### Windows
```bat
start.bat
```

Подробная инструкция по зависимостям, переменным окружения и ручному запуску:
- [Инструкция по запуску (Windows / macOS)](./readme_run.md)
- [Документация бэкенда и API](./backend_readme.md)
- [Актуальный контекст и список изменений (handoff.md)](./handoff.md)

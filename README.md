# От ларька до торговой сети (Retail Tycoon)

Интерактивный симулятор розничного бизнеса с полноценным бэкенд-учётом, журналом операций, сверкой итогов, настраиваемыми правилами автозакупки и адаптацией покупательского спроса.

Проект выполнен в рамках тестового задания (кейс №5 «От ларька до торговой сети»). Не требует платных подписок и внешних API-ключей — полностью автономен и запускается локально за пару минут.

---

## Стек технологий

* **Backend:** Python 3.12+, FastAPI, SQLAlchemy 2.0, Pydantic v2, SQLite (`retail.db`), Pytest.
* **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons.

---

## Быстрый запуск локально

### 1. Запуск Backend (FastAPI + SQLite)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate  # для Windows: .venv\Scripts\activate
pip install -r requirements.txt
python -m uvicorn app.main:app --reload

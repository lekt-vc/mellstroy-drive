import base64
import json
import os
import secrets
import sqlite3
import sys
from datetime import datetime

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "melldrive.db")
DEFAULT_MASTER_KEY = "MELLDRIVE_MASTER_2026"


def _imul32(a: int, b: int) -> int:
    return ((a & 0xFFFFFFFF) * (b & 0xFFFFFFFF)) & 0xFFFFFFFF


def _keystream_byte(secret: str, iv_hex: str, index: int) -> int:
    seed = f"{secret}|{iv_hex}|{index}"
    h = 0x811C9DC5
    for ch in seed:
        h ^= ord(ch)
        h = _imul32(h, 0x01000193)
    h ^= (h >> 16)
    h = _imul32(h, 0x85EBCA6B)
    h ^= (h >> 13)
    h = _imul32(h, 0xC2B2AE35)
    h ^= (h >> 16)
    return h & 0xFF


def encrypt_password(plain_password: str, master_key: str = DEFAULT_MASTER_KEY) -> str:
    iv_hex = secrets.token_hex(8)
    payload = ("MD::" + plain_password).encode("utf-8")
    cipher_bytes = bytes(
        b ^ _keystream_byte(master_key, iv_hex, idx) for idx, b in enumerate(payload)
    )
    b64 = base64.b64encode(cipher_bytes).decode("ascii")
    return f"enc:v1:{iv_hex}:{b64}"


def decrypt_password(cipher_text: str, master_key: str = DEFAULT_MASTER_KEY) -> str | None:
    raw = (cipher_text or "").strip()
    if not raw.startswith("enc:v1:"):
        return None
    parts = raw.split(":")
    if len(parts) != 4:
        return None
    _, _, iv_hex, b64 = parts
    try:
        cipher_bytes = base64.b64decode(b64)
        plain_bytes = bytes(
            b ^ _keystream_byte(master_key, iv_hex, idx) for idx, b in enumerate(cipher_bytes)
        )
        decoded = plain_bytes.decode("utf-8")
        if not decoded.startswith("MD::"):
            return None
        return decoded[4:]
    except Exception:
        return None


def init_db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            role TEXT NOT NULL DEFAULT 'user',
            name TEXT NOT NULL,
            birth TEXT,
            phone TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            license TEXT NOT NULL,
            license_confirmed INTEGER NOT NULL DEFAULT 1,
            password_encrypted TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )
    cur = conn.execute("SELECT COUNT(*) FROM users")
    if cur.fetchone()[0] == 0:
        conn.execute(
            """
            INSERT INTO users (id, role, name, birth, phone, email, license, license_confirmed, password_encrypted, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "usr-demo-1",
                "user",
                "Алексей Анферов",
                "2008-09-15",
                "+7 (999) 123-45-67",
                "alexey@example.ru",
                "7700123456",
                1,
                encrypt_password("MellDriver2026"),
                datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            ),
        )
    conn.commit()
    return conn


def cmd_list(decrypt: bool = False, master_key: str = DEFAULT_MASTER_KEY) -> None:
    conn = init_db()
    rows = conn.execute(
        "SELECT id, name, email, phone, license, password_encrypted FROM users"
    ).fetchall()
    print(f"База данных: {DB_PATH} (всего пользователей: {len(rows)})")
    print("-" * 95)
    for uid, name, email, phone, lic, enc_pwd in rows:
        if decrypt:
            plain = decrypt_password(enc_pwd, master_key)
            pwd_col = f"РАСШИФРОВАНО: {plain}" if plain is not None else "ОШИБКА КЛЮЧА"
        else:
            pwd_col = enc_pwd
        print(f"{uid} | {name} | {email} | ВУ: {lic} | {pwd_col}")


def cmd_add(name: str, email: str, phone: str, license_num: str, password: str) -> None:
    conn = init_db()
    enc = encrypt_password(password)
    conn.execute(
        """
        INSERT OR REPLACE INTO users (id, role, name, birth, phone, email, license, license_confirmed, password_encrypted, created_at)
        VALUES (?, 'user', ?, '2005-01-01', ?, ?, ?, 1, ?, ?)
        """,
        (
            f"usr-{int(datetime.now().timestamp())}",
            name,
            phone,
            email.lower(),
            license_num,
            enc,
            datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        ),
    )
    conn.commit()
    print(f"Пользователь {email} сохранён в {DB_PATH}.")
    print(f"Зашифрованный пароль: {enc}")


def cmd_import_json(json_path: str) -> None:
    conn = init_db()
    with open(json_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    users = data if isinstance(data, list) else data.get("users", [])
    count = 0
    for u in users:
        enc = u.get("passwordEncrypted")
        if not enc and u.get("password"):
            enc = encrypt_password(u["password"])
        if not enc:
            continue
        conn.execute(
            """
            INSERT OR REPLACE INTO users (id, role, name, birth, phone, email, license, license_confirmed, password_encrypted, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                u.get("id", f"usr-{count + 1}"),
                u.get("role", "user"),
                u.get("name", "Водитель"),
                u.get("birth", ""),
                u.get("phone", ""),
                u.get("email", "").lower(),
                u.get("license", ""),
                1 if u.get("licenseConfirmed", True) else 0,
                enc,
                datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            ),
        )
        count += 1
    conn.commit()
    print(f"Импортировано пользователей в {DB_PATH}: {count}")


if __name__ == "__main__":
    args = sys.argv[1:]
    if not args or args[0] == "list":
        cmd_list(decrypt=False)
    elif args[0] == "decrypt":
        key = args[1] if len(args) > 1 else DEFAULT_MASTER_KEY
        cmd_list(decrypt=True, master_key=key)
    elif args[0] == "add" and len(args) >= 6:
        cmd_add(args[1], args[2], args[3], args[4], args[5])
    elif args[0] == "import-json" and len(args) >= 2:
        cmd_import_json(args[1])
    else:
        print("Использование:")
        print("  python backend/db_vault.py list                        # показать зашифрованную БД")
        print("  python backend/db_vault.py decrypt [MASTER_KEY]        # расшифровать все пароли")
        print("  python backend/db_vault.py add Имя email тел ВУ пароль # добавить юзера в SQLite")
        print("  python backend/db_vault.py import-json путь/к/файлу    # импорт из melldrive_users_db.json")

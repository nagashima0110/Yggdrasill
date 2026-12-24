"""Yggdrasill -テストスキル教育サイト-の練習用データベース（中身はすべて架空です）。

  python practice_db.py               practice.db を作り直す
  python practice_db.py --shell       SQL を入力して試す（; で実行、.exit で終わる）
  python practice_db.py --run a.sql   ファイルの SQL を実行する

Python 3.9 以上だけで動きます。通信はしません。practice.db 以外のファイルは変えません。
"""
import argparse
import random
import sqlite3
import sys
from datetime import date, timedelta

SCHEMA = """
CREATE TABLE sections (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE employees (id INTEGER PRIMARY KEY, name TEXT, section_id INTEGER, email TEXT, retired_on TEXT);
CREATE TABLE rooms (id TEXT PRIMARY KEY, min_people INTEGER, max_people INTEGER, price INTEGER);
CREATE TABLE reservations (id INTEGER PRIMARY KEY, employee_id INTEGER, room_id TEXT, day TEXT,
  start_hour INTEGER, end_hour INTEGER, people INTEGER, status TEXT, amount INTEGER, created_at TEXT);
CREATE TABLE src_reservations (id INTEGER, employee_id INTEGER, room_id TEXT, day TEXT,
  start_hour INTEGER, end_hour INTEGER, people INTEGER, status TEXT, amount INTEGER);
CREATE TABLE src_transfers (employee_id INTEGER, section_id INTEGER, changed_on TEXT);
CREATE TABLE dw_employee (employee_key INTEGER, employee_id INTEGER, section_id INTEGER,
  valid_from TEXT, valid_to TEXT, is_current INTEGER);
CREATE TABLE dw_usage (reservation_id INTEGER, employee_key INTEGER, room_id TEXT, day TEXT, hours INTEGER, amount INTEGER);
CREATE TABLE dw_monthly (month TEXT, room_id TEXT, usage_count INTEGER, amount INTEGER);
"""
ROOMS = [("A", 1, 4, 500), ("B", 2, 12, 1500), ("C", 5, 30, 3000), ("D", 1, 8, 1000)]
PRICE = {r[0]: r[3] for r in ROOMS}
FIRST = date(2027, 1, 4)


def make_reservations(rnd, count):
    """重なりも誤りもない予約を作る"""
    used, rows = set(), []
    while len(rows) < count:
        room, low, high, price = rnd.choice(ROOMS)
        day = FIRST + timedelta(days=rnd.randrange(85))
        start, hours = rnd.randrange(9, 17), rnd.choice([1, 1, 2])
        slots = {(room, day, h) for h in range(start, start + hours)}
        if day.weekday() >= 5 or slots & used:
            continue
        used |= slots
        status = "cancelled" if rnd.random() < 0.1 else "active"
        rows.append([len(rows) + 1, rnd.randrange(1, 59), room, day.isoformat(), start, start + hours,
                     rnd.randint(low, high), status, price * hours])
    return rows


def plant_quality_issues(db):
    """データベースの演習で探す、10種類の誤り"""
    run = db.execute
    pick = [r[0] for r in run("SELECT id FROM reservations WHERE status='active' AND end_hour-start_hour=1 ORDER BY id")]
    run("UPDATE reservations SET room_id='B', people=13, amount=1500, day='2027-04-01' WHERE id=?", (pick[3],))
    run("INSERT INTO reservations SELECT 301, 12, room_id, day, start_hour, end_hour, people, 'active', amount, created_at "
        "FROM reservations WHERE id=?", (pick[10],))
    run("UPDATE reservations SET employee_id=999 WHERE id=?", (pick[20],))
    run("UPDATE reservations SET end_hour=start_hour, amount=0 WHERE id=?", (pick[30],))
    run("UPDATE reservations SET amount=amount*10 WHERE id IN (?,?)", (pick[40], pick[50]))
    run("UPDATE reservations SET status='canceled' WHERE id IN (?,?)", (pick[60], pick[70]))
    run("UPDATE reservations SET day='2027/2/9' WHERE id=?", (pick[80],))
    run("UPDATE reservations SET created_at=NULL WHERE id=?", (pick[90],))
    run("UPDATE reservations SET employee_id=60, created_at='2027-02-10' WHERE id=?", (pick[100],))
    run("UPDATE employees SET email='User007@example.com' WHERE id=48")


def load_warehouse(db):
    """集計用の表へ正しく移した後で、ETLの演習で探す誤りを入れる"""
    run = db.execute
    transfers = {5: (4, "2027-02-01"), 17: (2, "2027-03-01"), 33: (4, "2027-02-15")}
    key = 0
    for emp, section in run("SELECT id, section_id FROM employees ORDER BY id").fetchall():
        periods = [(section, "2020-04-01", "9999-12-31", 1)]
        if emp in transfers:
            new, on = transfers[emp]
            run("INSERT INTO src_transfers VALUES (?,?,?)", (emp, new, on))
            last = (date.fromisoformat(on) - timedelta(days=1)).isoformat()
            periods = [(section, "2020-04-01", last, 0), (new, on, "9999-12-31", 1)]
        for p in periods:
            key += 1
            run("INSERT INTO dw_employee VALUES (?,?,?,?,?,?)", (key, emp, *p))
    run("INSERT INTO dw_usage SELECT s.id, e.employee_key, s.room_id, s.day, s.end_hour-s.start_hour, s.amount "
        "FROM src_reservations s JOIN dw_employee e ON e.employee_id=s.employee_id "
        "AND s.day BETWEEN e.valid_from AND e.valid_to WHERE s.status='active'")
    run("INSERT INTO dw_monthly SELECT substr(day,1,7), room_id, COUNT(*), SUM(amount) FROM dw_usage GROUP BY 1, 2")
    ids = [r[0] for r in run("SELECT reservation_id FROM dw_usage ORDER BY reservation_id")]
    run("DELETE FROM dw_usage WHERE reservation_id IN (?,?,?)", (ids[15], ids[90], ids[200]))
    run("INSERT INTO dw_usage SELECT * FROM dw_usage WHERE reservation_id IN (?,?)", (ids[33], ids[121]))
    run("INSERT INTO dw_usage SELECT s.id, s.employee_id, s.room_id, s.day, s.end_hour-s.start_hour, s.amount "
        "FROM src_reservations s WHERE s.status='cancelled' ORDER BY s.id LIMIT 1")
    run("UPDATE dw_usage SET amount=amount-1 WHERE reservation_id IN (?,?)", (ids[60], ids[61]))
    run("UPDATE dw_usage SET day='2027-05-02' WHERE reservation_id="
        "(SELECT MIN(id) FROM src_reservations WHERE status='active' AND day='2027-02-05')")
    run("UPDATE dw_employee SET valid_to='9999-12-31', is_current=1 WHERE employee_id=17 AND is_current=0")


def build(path):
    rnd = random.Random(2027)
    db = sqlite3.connect(path)
    tables = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    if tables and "src_transfers" not in tables:
        sys.exit(f"{path} は練習用のデータベースではないようです。別の名前を指定してください")
    for (name,) in db.execute("SELECT name FROM sqlite_master WHERE type='view'").fetchall():
        db.execute(f'DROP VIEW "{name}"')
    for name in tables:
        db.execute(f'DROP TABLE "{name}"')
    db.executescript(SCHEMA)
    db.executemany("INSERT INTO sections VALUES (?,?)", [(1, "総務"), (2, "営業"), (3, "開発"), (4, "品質保証"), (5, "新規事業")])
    db.executemany("INSERT INTO employees VALUES (?,?,?,?,?)",
                   [(i, f"社員{i:03}", rnd.randint(1, 4), f"user{i:03}@example.com", "2027-01-31" if i > 58 else None)
                    for i in range(1, 61)])
    db.executemany("INSERT INTO rooms VALUES (?,?,?,?)", ROOMS)
    db.executemany("INSERT INTO reservations VALUES (?,?,?,?,?,?,?,?,?,'2026-12-20')", make_reservations(rnd, 300))
    db.executemany("INSERT INTO src_reservations VALUES (?,?,?,?,?,?,?,?,?)", make_reservations(rnd, 300))
    plant_quality_issues(db)
    load_warehouse(db)
    db.commit()
    return db


def show(cursor):
    if cursor.description is None:
        print(f"{max(cursor.rowcount, 0)}件を変更しました")
        return
    rows = cursor.fetchall()
    print(" | ".join(c[0] for c in cursor.description))
    for row in rows[:50]:
        print(" | ".join("NULL" if v is None else str(v) for v in row))
    print(f"（{len(rows)}件{'。先頭の50件だけ表示' if len(rows) > 50 else ''}）")


def run_sql(db, text):
    statement = ""
    for line in text.splitlines(keepends=True):
        statement += line
        if sqlite3.complete_statement(statement):
            try:
                show(db.execute(statement))
            except sqlite3.Error as error:
                print("エラー:", error)
            statement = ""
    if statement.strip():
        print("最後の SQL が ; で終わっていません")


def shell(db):
    print("SQL を入力し、; で終えてください。終わるときは .exit")
    text = ""
    while True:
        try:
            line = input("   ...> " if text else "sql> ")
        except EOFError:
            return
        if line.strip() == ".exit":
            return
        text += line + "\n"
        if sqlite3.complete_statement(text):
            run_sql(db, text)
            text = ""


def main():
    parser = argparse.ArgumentParser(description="練習用データベース")
    parser.add_argument("--shell", action="store_true")
    parser.add_argument("--run", metavar="ファイル")
    parser.add_argument("--db", default="practice.db")
    args = parser.parse_args()
    if not args.shell and not args.run:
        build(args.db).close()
        print(f"{args.db} を作りました")
        return
    db = sqlite3.connect(args.db, isolation_level=None)  # BEGIN と ROLLBACK を自分で試せるようにする
    if not db.execute("SELECT 1 FROM sqlite_master WHERE name='reservations'").fetchone():
        sys.exit("先に python practice_db.py でデータベースを作ってください")
    if args.run:
        with open(args.run, encoding="utf-8-sig") as f:
            run_sql(db, f.read())
    else:
        shell(db)


if __name__ == "__main__":
    main()

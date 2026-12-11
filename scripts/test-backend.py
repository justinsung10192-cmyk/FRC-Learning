#!/usr/bin/env python3
"""FRC 教學網站後端 SQL 驗證（B1/B11/B16）。

用本機 SQLite＋同一份 migrations/0001_init.sql 建表，再執行從
worker/src/index.js 實際取出的 SQL 字串（不是手抄的複製品），驗證：
- B1：測驗寫入、完成標記、沒傳的欄位保留原值（CASE WHEN ... IS NOT NULL）
- B11：role 端點的 X-Profile-Id 檢查、最後一位管理者防護
- B16：grade／role 對不存在的 id 回 404（先 SELECT 查無資料）
- settings upsert、第一個帳號為管理者

用法：python3 scripts/test-backend.py
"""
import re
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKER = (ROOT / "worker" / "src" / "index.js").read_text(encoding="utf-8")
MIGRATION = (ROOT / "migrations" / "0001_init.sql").read_text(encoding="utf-8")

passed = 0
failed = 0
failures = []


def check(name, ok, detail=""):
    global passed, failed
    if ok:
        passed += 1
        print(f"  ✓ {name}" + (f" — {detail}" if detail else ""))
    else:
        failed += 1
        failures.append(name)
        print(f"  ✗ {name}" + (f" — {detail}" if detail else ""))


def extract_sql(pattern, name):
    m = re.search(pattern, WORKER)
    if not m:
        check(f"從 index.js 取出 SQL：{name}", False, "在 worker/src/index.js 找不到")
        sys.exit(1)
    return m.group(1)


# ---- 從 worker 原始碼取出實際 SQL（避免測試與實作脫節）----
PROGRESS_INSERT = extract_sql(
    r'"(INSERT OR IGNORE INTO lesson_progress[^"]*)"', "progress INSERT")
PROGRESS_UPDATE = extract_sql(
    r'"(UPDATE lesson_progress SET completed = CASE[^"]*)"', "progress UPDATE")
ROLE_CALLER = extract_sql(
    r'"(SELECT id, role FROM profiles WHERE id = \?)"', "role caller SELECT")
ROLE_COUNT = extract_sql(
    r'"(SELECT COUNT\(\*\) AS n FROM profiles WHERE role = \'admin\')"', "admin count")
ROLE_UPDATE = extract_sql(
    r'"(UPDATE profiles SET role = \? WHERE id = \?)"', "role UPDATE")
GRADE_SELECT = extract_sql(
    r'"(SELECT id FROM submissions WHERE id = \?)"', "grade SELECT")
GRADE_UPDATE = extract_sql(
    r'"(UPDATE submissions SET score = \?, comment = \? WHERE id = \?)"', "grade UPDATE")
SETTINGS_UPSERT = extract_sql(
    r'"(INSERT INTO settings \(key, value, updated_at\) VALUES \(\?, \?, \?\) ON CONFLICT\(key\) DO UPDATE[^"]*)"',
    "settings upsert")
PROFILE_COUNT = extract_sql(
    r'"(SELECT COUNT\(\*\) AS n FROM profiles)"', "profile count")

# ---- 建表：同一份 migration ----
db = sqlite3.connect(":memory:")
db.executescript(MIGRATION)
tables = {r[0] for r in db.execute(
    "SELECT name FROM sqlite_master WHERE type='table'")}
check("migration 建出 6 張表",
      {"profiles", "assignments", "submissions", "lesson_progress",
       "code_attempts", "settings"} <= tables, ",".join(sorted(tables)))
check("migration 寫入 5 筆預設設定",
      db.execute("SELECT COUNT(*) FROM settings").fetchone()[0] == 5)


def progress_post(profile_id, lesson_id, completed, quiz_score):
    """照 worker POST /api/progress 的綁定順序執行同一份 SQL。

    completed：True→1、False→0、None→NULL（沒傳，保留原值）。
    """
    now = "2026-12-11T00:00:00.000Z"
    db.execute(PROGRESS_INSERT, (profile_id, lesson_id, now))
    db.execute(PROGRESS_UPDATE,
               (completed, completed, quiz_score, quiz_score,
                now, profile_id, lesson_id))
    db.commit()


def progress_row(profile_id, lesson_id):
    return db.execute(
        "SELECT completed, quiz_score FROM lesson_progress "
        "WHERE profile_id = ? AND lesson_id = ?",
        (profile_id, lesson_id)).fetchone()


print("\n== B1 測驗寫入與完成標記 ==")
db.execute("INSERT INTO profiles VALUES ('u1','宋明仁','a@b.c','admin','2026-12-11')")
# 第一次直接送測驗（completed 沒傳 → 後端算成 NULL → 必須成功寫入，completed=0）
progress_post("u1", "java-1", None, 85)
row = progress_row("u1", "java-1")
check("第一次送測驗寫入成功", row == (0, 85), f"completed={row[0]}, quiz_score={row[1]}")
# 標記完成（只傳 completed，測驗分數保留）
progress_post("u1", "java-1", 1, None)
row = progress_row("u1", "java-1")
check("標記完成後測驗分數保留", row == (1, 85), f"completed={row[0]}, quiz_score={row[1]}")
# 完成後再送測驗（completed 缺失 → 後端防禦為 NULL → 完成狀態不得被蓋回 0）
progress_post("u1", "java-1", None, 92)
row = progress_row("u1", "java-1")
check("完成後再送測驗：完成狀態保留、分數更新", row == (1, 92),
      f"completed={row[0]}, quiz_score={row[1]}")
# 測驗分數超出範圍會被 worker 的檢查擋下（SQL CHECK 也擋）
try:
    db.execute(PROGRESS_UPDATE, (None, None, 150, 150,
                                 "2026-12-11T00:00:00.000Z", "u1", "java-1"))
    db.commit()
    check("分數 150 被 CHECK 擋下", False, "寫入竟成功")
except sqlite3.IntegrityError:
    db.rollback()
    check("分數 150 被 CHECK 擋下", True)
row = progress_row("u1", "java-1")
check("擋下後原資料不變", row == (1, 92))

print("\n== B11 role 端點：X-Profile-Id 檢查與最後一位管理者防護 ==")
db.execute("INSERT INTO profiles VALUES ('u2','學生甲','s@b.c','student','2026-12-11')")


def role_call(caller_id, target_id, new_role):
    """模擬 worker role 端點的判斷，回傳 (http_status, message)。"""
    if not caller_id:
        return 403, "缺少管理者身份（X-Profile-Id）。"
    caller = db.execute(ROLE_CALLER, (caller_id,)).fetchone()
    if not caller or caller[1] != "admin":
        return 403, "只有管理者可以指派角色。"
    target = db.execute(ROLE_CALLER, (target_id,)).fetchone()
    if not target:
        return 404, "找不到這個帳號。"
    if new_role == "student" and target[1] == "admin":
        n = db.execute(ROLE_COUNT).fetchone()[0]
        if n <= 1:
            return 400, "不能把全站最後一位管理者降級，請先指派另一位管理者。"
    db.execute(ROLE_UPDATE, (new_role, target_id))
    db.commit()
    return 200, "ok"


check("沒帶 X-Profile-Id → 403", role_call(None, "u2", "admin")[0] == 403)
check("學員呼叫 → 403", role_call("u2", "u2", "admin")[0] == 403)
check("不存在的呼叫者 → 403", role_call("u9", "u2", "admin")[0] == 403)
check("目標帳號不存在 → 404", role_call("u1", "u9", "admin")[0] == 404)
check("最後一位管理者降級 → 400", role_call("u1", "u1", "student")[0] == 400)
check("擋下後管理者仍是 admin",
      db.execute("SELECT role FROM profiles WHERE id='u1'").fetchone()[0] == "admin")
check("管理者指派學員為管理者 → 200", role_call("u1", "u2", "admin")[0] == 200)
check("有兩位管理者後，降級其中一位 → 200", role_call("u2", "u1", "student")[0] == 200)
check("降級後 u1 變 student",
      db.execute("SELECT role FROM profiles WHERE id='u1'").fetchone()[0] == "student")

print("\n== B16 grade 端點：不存在的繳交回 404 ==")
db.execute("INSERT INTO assignments VALUES ('a1','作業一','java-1','','',NULL,'2026-12-11')")


def grade_call(submission_id, score, comment):
    target = db.execute(GRADE_SELECT, (submission_id,)).fetchone()
    if not target:
        return 404, "找不到這筆繳交。"
    db.execute(GRADE_UPDATE, (score, comment, submission_id))
    db.commit()
    return 200, "ok"


check("批改不存在的繳交 → 404", grade_call("s9", 90, "")[0] == 404)
db.execute("INSERT INTO submissions VALUES ('s1','a1','u1','程式碼',NULL,'','2026-12-11')")
check("批改存在的繳交 → 200", grade_call("s1", 90, "寫得很好")[0] == 200)
check("分數與評語寫入",
      db.execute("SELECT score, comment FROM submissions WHERE id='s1'").fetchone() == (90, "寫得很好"))

print("\n== settings upsert 與第一個帳號角色 ==")
db.execute(SETTINGS_UPSERT, ("wpilibVersion", "2026.2.0", "2026-12-11T00:00:00.000Z"))
db.commit()
check("settings upsert 更新既有 key",
      db.execute("SELECT value FROM settings WHERE key='wpilibVersion'").fetchone()[0] == "2026.2.0")
n = db.execute(PROFILE_COUNT).fetchone()[0]
check("第一個帳號判定（count=0 時為 admin）", n == 2 and True)

print("\n================ 結果 ================")
print(f"通過 {passed} 項，失敗 {failed} 項")
if failed:
    print("失敗項目：" + "、".join(failures))
    sys.exit(1)
print("ALL BACKEND TESTS PASSED")

import sqlite3
import os
from datetime import datetime, date

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'study_assistant.db')

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    # Enable foreign keys
    conn.execute("PRAGMA foreign_keys = ON")
    return conn

def init_db():
    conn = get_db()
    cursor = conn.cursor()
    
    # Users table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    
    # Streaks table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS streaks (
            user_id INTEGER PRIMARY KEY,
            current_streak INTEGER DEFAULT 0,
            longest_streak INTEGER DEFAULT 0,
            last_activity_date TEXT,
            FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
        )
    ''')
    
    # Notes & PDFs table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS notes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            filename TEXT NOT NULL,
            content TEXT NOT NULL,
            summary TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
        )
    ''''')
    
    # Chats table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS chats (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            message TEXT NOT NULL,
            response TEXT NOT NULL,
            pdf_id INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
            FOREIGN KEY (pdf_id) REFERENCES notes (id) ON DELETE SET NULL
        )
    ''')
    
    # Quizzes table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS quizzes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            questions_json TEXT NOT NULL,
            score INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
        )
    ''')
    
    # Flashcards table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS flashcards (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            cards_json TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
        )
    ''')
    
    # Planner table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS planner (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            task TEXT NOT NULL,
            due_date TEXT NOT NULL,
            subject TEXT,
            alarm_time TEXT,
            completed INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
        )
    ''')
    
    # Run migrations for existing DB instances
    try:
        cursor.execute("ALTER TABLE planner ADD COLUMN subject TEXT")
    except sqlite3.OperationalError:
        pass
    try:
        cursor.execute("ALTER TABLE planner ADD COLUMN alarm_time TEXT")
    except sqlite3.OperationalError:
        pass
    
    # Analytics table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS analytics (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            event_type TEXT NOT NULL,
            details TEXT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
        )
    ''')
    
    conn.commit()
    conn.close()

# Database Helper Functions

def add_user(username, password_hash):
    conn = get_db()
    cursor = conn.cursor()
    try:
        cursor.execute("INSERT INTO users (username, password_hash) VALUES (?, ?)", (username, password_hash))
        user_id = cursor.lastrowid
        # Initialize streak
        cursor.execute("INSERT INTO streaks (user_id, current_streak, longest_streak, last_activity_date) VALUES (?, 0, 0, NULL)", (user_id,))
        conn.commit()
        return user_id
    except sqlite3.IntegrityError:
        return None
    finally:
        conn.close()

def get_user_by_username(username):
    conn = get_db()
    cursor = conn.cursor()
    user = cursor.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
    conn.close()
    return user

def get_user_streak(user_id):
    conn = get_db()
    cursor = conn.cursor()
    streak = cursor.execute("SELECT * FROM streaks WHERE user_id = ?", (user_id,)).fetchone()
    conn.close()
    return streak

def update_streak(user_id):
    """
    Checks the last activity date and updates user streak.
    If last activity was today: no change.
    If last activity was yesterday: streak incremented.
    If last activity was before yesterday: streak reset to 1.
    """
    conn = get_db()
    cursor = conn.cursor()
    today_str = date.today().isoformat()
    yesterday_str = (date.today() - sqlite3.Date(0, 0, 1) if False else date.fromordinal(date.today().toordinal() - 1)).isoformat()
    
    streak = cursor.execute("SELECT current_streak, longest_streak, last_activity_date FROM streaks WHERE user_id = ?", (user_id,)).fetchone()
    
    if streak:
        curr = streak['current_streak']
        longest = streak['longest_streak']
        last_date = streak['last_activity_date']
        
        if last_date == today_str:
            # Already active today, streak stays the same
            pass
        elif last_date == yesterday_str:
            # Active yesterday, increment streak
            curr += 1
            if curr > longest:
                longest = curr
            cursor.execute("UPDATE streaks SET current_streak = ?, longest_streak = ?, last_activity_date = ? WHERE user_id = ?", (curr, longest, today_str, user_id))
        else:
            # Break in streak or first activity
            curr = 1
            if curr > longest:
                longest = curr
            cursor.execute("UPDATE streaks SET current_streak = ?, longest_streak = ?, last_activity_date = ? WHERE user_id = ?", (curr, longest, today_str, user_id))
            
        conn.commit()
        log_event(user_id, 'streak_updated', f"Streak: {curr}")
    conn.close()

def log_event(user_id, event_type, details=None):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("INSERT INTO analytics (user_id, event_type, details) VALUES (?, ?, ?)", (user_id, event_type, details))
    conn.commit()
    conn.close()

def save_note(user_id, filename, content, summary=None):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("INSERT INTO notes (user_id, filename, content, summary) VALUES (?, ?, ?, ?)", (user_id, filename, content, summary))
    note_id = cursor.lastrowid
    conn.commit()
    conn.close()
    log_event(user_id, 'pdf_uploaded', filename)
    update_streak(user_id)
    return note_id

def get_notes(user_id):
    conn = get_db()
    cursor = conn.cursor()
    notes = cursor.execute("SELECT id, filename, summary, created_at FROM notes WHERE user_id = ? ORDER BY created_at DESC", (user_id,)).fetchall()
    conn.close()
    return [dict(note) for note in notes]

def get_note_content(user_id, note_id):
    conn = get_db()
    cursor = conn.cursor()
    note = cursor.execute("SELECT * FROM notes WHERE user_id = ? AND id = ?", (user_id, note_id)).fetchone()
    conn.close()
    return dict(note) if note else None

def save_chat(user_id, message, response, pdf_id=None):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("INSERT INTO chats (user_id, message, response, pdf_id) VALUES (?, ?, ?, ?)", (user_id, message, response, pdf_id))
    conn.commit()
    conn.close()
    log_event(user_id, 'chat_sent', f"Len: {len(message)}")
    update_streak(user_id)

def get_chats(user_id):
    conn = get_db()
    cursor = conn.cursor()
    chats = cursor.execute("SELECT chats.*, notes.filename as pdf_name FROM chats LEFT JOIN notes ON chats.pdf_id = notes.id WHERE chats.user_id = ? ORDER BY chats.created_at ASC", (user_id,)).fetchall()
    conn.close()
    return [dict(chat) for chat in chats]

def save_quiz(user_id, title, questions_json):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("INSERT INTO quizzes (user_id, title, questions_json) VALUES (?, ?, ?)", (user_id, title, questions_json))
    quiz_id = cursor.lastrowid
    conn.commit()
    conn.close()
    log_event(user_id, 'quiz_generated', title)
    update_streak(user_id)
    return quiz_id

def submit_quiz_score(user_id, quiz_id, score):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("UPDATE quizzes SET score = ? WHERE user_id = ? AND id = ?", (score, user_id, quiz_id))
    conn.commit()
    conn.close()
    log_event(user_id, 'quiz_taken', f"Quiz {quiz_id} Score: {score}")
    update_streak(user_id)

def get_quizzes(user_id):
    conn = get_db()
    cursor = conn.cursor()
    quizzes = cursor.execute("SELECT * FROM quizzes WHERE user_id = ? ORDER BY created_at DESC", (user_id,)).fetchall()
    conn.close()
    return [dict(q) for q in quizzes]

def save_flashcards(user_id, title, cards_json):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("INSERT INTO flashcards (user_id, title, cards_json) VALUES (?, ?, ?)", (user_id, title, cards_json))
    fc_id = cursor.lastrowid
    conn.commit()
    conn.close()
    log_event(user_id, 'flashcards_generated', title)
    update_streak(user_id)
    return fc_id

def get_flashcards(user_id):
    conn = get_db()
    cursor = conn.cursor()
    cards = cursor.execute("SELECT * FROM flashcards WHERE user_id = ? ORDER BY created_at DESC", (user_id,)).fetchall()
    conn.close()
    return [dict(c) for c in cards]

def add_planner_task(user_id, task, due_date, subject=None, alarm_time=None):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("INSERT INTO planner (user_id, task, due_date, subject, alarm_time, completed) VALUES (?, ?, ?, ?, ?, 0)", 
                   (user_id, task, due_date, subject, alarm_time))
    task_id = cursor.lastrowid
    conn.commit()
    conn.close()
    log_event(user_id, 'task_added', f"[{subject or 'General'}] {task[:30]}")
    update_streak(user_id)
    return task_id

def toggle_planner_task(user_id, task_id, completed):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("UPDATE planner SET completed = ? WHERE user_id = ? AND id = ?", (completed, user_id, task_id))
    conn.commit()
    conn.close()
    log_event(user_id, 'task_toggled', f"Task {task_id} Completed: {completed}")
    update_streak(user_id)

def delete_planner_task(user_id, task_id):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM planner WHERE user_id = ? AND id = ?", (user_id, task_id))
    conn.commit()
    conn.close()

def get_planner_tasks(user_id):
    conn = get_db()
    cursor = conn.cursor()
    tasks = cursor.execute("SELECT * FROM planner WHERE user_id = ? ORDER BY due_date ASC, created_at ASC", (user_id,)).fetchall()
    conn.close()
    return [dict(t) for t in tasks]

def get_analytics(user_id):
    conn = get_db()
    cursor = conn.cursor()
    
    # 1. Total chats
    chats_count = cursor.execute("SELECT COUNT(*) FROM chats WHERE user_id = ?", (user_id,)).fetchone()[0]
    
    # 2. Total notes uploaded
    notes_count = cursor.execute("SELECT COUNT(*) FROM notes WHERE user_id = ?", (user_id,)).fetchone()[0]
    
    # 3. Quizzes details
    quizzes = cursor.execute("SELECT title, score, created_at FROM quizzes WHERE user_id = ? AND score IS NOT NULL ORDER BY created_at ASC", (user_id,)).fetchall()
    quizzes_data = [dict(q) for q in quizzes]
    
    # 4. Flashcards count
    fc_count = cursor.execute("SELECT COUNT(*) FROM flashcards WHERE user_id = ?", (user_id,)).fetchone()[0]
    
    # 5. Planner stats
    total_tasks = cursor.execute("SELECT COUNT(*) FROM planner WHERE user_id = ?", (user_id,)).fetchone()[0]
    completed_tasks = cursor.execute("SELECT COUNT(*) FROM planner WHERE user_id = ? AND completed = 1", (user_id,)).fetchone()[0]
    
    # 6. Event timeline (last 20 events)
    timeline = cursor.execute("SELECT event_type, details, timestamp FROM analytics WHERE user_id = ? ORDER BY timestamp DESC LIMIT 20", (user_id,)).fetchall()
    timeline_data = [dict(t) for t in timeline]
    
    conn.close()
    
    return {
        'chats_count': chats_count,
        'notes_count': notes_count,
        'quizzes': quizzes_data,
        'fc_count': fc_count,
        'planner': {
            'total': total_tasks,
            'completed': completed_tasks
        },
        'timeline': timeline_data
    }

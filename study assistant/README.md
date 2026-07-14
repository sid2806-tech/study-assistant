# Studyflow AI — Modern AI-Powered Study Assistant

Studyflow AI is a modern, responsive, and glassmorphic Study Assistant web application built with Python Flask, SQLite, and Google Gemini API (featuring a fully integrated Mock AI Engine fallback). 

The application utilizes Apple- and Notion-inspired design elements to provide a beautiful workspace for active recall, summarization, progress tracking, and scheduled studying.

---

## 🌟 Key Features

*   **User Registration & Secure Login**: Individual student accounts with password hashing (via Werkzeug) and session persistence.
*   **Notion/Apple Glassmorphic Interface**: Responsive layout with backdrop-filter blurs, soft gradient glows, hover micro-interactions, and a full Dark & Light mode system.
*   **Daily Study Streak Tracker**: Live fire-streak calculation (`🔥 5 Days`) updated in the DB and sidebar whenever you study, take quizzes, complete planner tasks, or upload notes.
*   **AI Chat Assistant**:
    *   **Contextual PDF Memory**: Select any uploaded PDF document as context to ask questions directly from your materials.
    *   **Voice Input**: Native Speech-to-Text integration (using Chrome/Edge Web Speech API) for hands-free dictation.
    *   **Text-to-Speech Responses**: Synthesizes AI replies into natural speech read aloud on-demand.
*   **PDF Notes & Summarizer**:
    *   Drag-and-drop document upload.
    *   Extracts text content using `pypdf`.
    *   Generates a structured, styled Markdown AI summary.
    *   **Export as PDF**: Instantly compiles and downloads notes summaries as offline PDF booklets (generated in the backend using `fpdf2`).
*   **Interactive Quizzes & Flashcards Studio**:
    *   **Quiz Generator**: Instantly drafts 5 multiple-choice questions from pasted notes or PDFs. Answers are checked in real-time with comprehensive explanation boxes.
    *   **Flashcard Carousel**: Builds digital flipping flashcard decks with question/term fronts and answer/definition backs.
*   **Daily Study Planner**: Task scheduler that increments completion percentages and triggers daily streak logs.
*   **Graphical Progress Analytics**: Draws an interactive, glowing SVG line graph showing score history across recent quiz attempts, along with general activity logs.
*   **API Settings Panel**: Easily enter or clear your Gemini API Key directly in the UI.

---

## 🛠️ Technical Stack

*   **Backend**: Python 3.8+, Flask, SQLite (database), `pypdf` (PDF parser), `fpdf2` (PDF summary exporter), `google-generativeai` (Gemini API SDK).
*   **Frontend**: HTML5, Vanilla CSS3 (Custom properties, CSS grids, Glassmorphic variables), Vanilla ES6 JavaScript, Lucide Icons, Google Fonts (Outfit, Inter).

---

## 🚀 Easy One-Command Setup

The application features a `run.py` launcher that checks your Python package environment, **auto-installs all missing requirements** from `requirements.txt` via `pip`, configures database tables, and boots up the local server.

### Run the App:
Double-click `run.py` or run the following command in your terminal:
```powershell
python run.py
```

Open your browser and navigate to:
👉 **[http://127.0.0.1:5000](http://127.0.0.1:5000)**

---

## 🧠 AI Engines: Gemini API vs Mock Fallback

By default, the application runs on an **Interactive Mock AI Engine** so it is fully functional out-of-the-box without requiring an API key. 

*   **Mock AI Mode**: Analyzes document context for keywords (e.g. "photosynthesis", "python") to generate highly relevant, realistic chat answers, multiple-choice quizzes, flashcards, and summaries.
*   **Gemini API Mode**: To activate real AI generation:
    1. Log in to Studyflow AI.
    2. Go to the **Settings** tab.
    3. Input your **Google Gemini API Key** and click **Save Settings**.
    4. (The key will save to your active browser session; you can clear it anytime by clicking "Clear API Key").

---

## 📂 Code Structure

```
study_assistant/
│
├── app/
│   ├── __init__.py          # Flask app config, session setup, REST endpoint definitions
│   ├── database.py          # SQLite database schema, user creation, streaks, and CRUD helper methods
│   ├── gemini_service.py    # Integrates Google Generative AI API & Mock Fallback Engine
│   ├── pdf_parser.py        # PDF parser helper wrapping pypdf
│   │
│   ├── static/
│   │   ├── css/
│   │   │   └── style.css    # Unified glassmorphism style rules, light/dark variables, animations
│   │   └── js/
│   │       ├── main.js      # Global navigation, notifications, and dashboard stats loader
│   │       ├── chat.js      # Speech-to-Text, TTS reading, and AI conversation feeds
│   │       ├── notes.js     # Dropzones, uploads, summaries, and printing triggers
│   │       ├── quiz.js      # Quiz sessions (MCQ selection, retries, scores) and card flippers
│   │       ├── planner.js   # Agenda schedulers and tasks checkoffs
│   │       └── analytics.js # Dynamic SVG chart plotting and timeline tables
│   │
│   └── templates/
│       ├── base.html        # Shared HTML5 shell (CDNs, dark-theme bindings)
│       ├── login.html       # Glassmorphism login card
│       ├── register.html    # Glassmorphism registration card
│       └── dashboard.html   # Main workspace holding all SPA panels
│
├── requirements.txt         # Package dependencies
├── run.py                   # Automated setup and dev server runner
└── README.md                # This manual
```

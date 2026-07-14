import os
import io
import json
from flask import Flask, request, jsonify, render_template, redirect, url_for, session, send_file
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.utils import secure_filename
from fpdf import FPDF

from .database import (
    init_db, add_user, get_user_by_username, get_user_streak, update_streak, log_event,
    save_note, get_notes, get_note_content, save_chat, get_chats,
    save_quiz, submit_quiz_score, get_quizzes, save_flashcards, get_flashcards,
    add_planner_task, toggle_planner_task, delete_planner_task, get_planner_tasks,
    get_analytics
)
from .pdf_parser import parse_pdf
from . import gemini_service

def create_app():
    app = Flask(__name__)
    app.secret_key = os.getenv("SECRET_KEY", "study-assistant-super-secret-key-1337")
    
    # Configure upload folder
    UPLOAD_FOLDER = os.path.join(app.root_path, 'static', 'uploads')
    os.makedirs(UPLOAD_FOLDER, exist_ok=True)
    app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
    app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024 # 16 MB limit
    
    # Initialize DB
    init_db()
    
    # Authentication Decorator
    def login_required(f):
        from functools import wraps
        @wraps(f)
        def decorated_function(*args, **kwargs):
            if 'user_id' not in session:
                return jsonify({'error': 'Unauthorized'}), 401
            return f(*args, **kwargs)
        return decorated_function

    # Make session API Key available to gemini_service
    @app.before_request
    def before_request():
        if 'gemini_api_key' in session:
            os.environ['GEMINI_API_KEY'] = session['gemini_api_key']

    # --- HTML Page Routes ---
    
    @app.route('/')
    def index():
        if 'user_id' in session:
            return redirect(url_for('dashboard'))
        return redirect(url_for('login_page'))

    @app.route('/login', methods=['GET', 'POST'])
    def login_page():
        if 'user_id' in session:
            return redirect(url_for('dashboard'))
            
        if request.method == 'POST':
            username = request.form.get('username', '').strip()
            password = request.form.get('password', '').strip()
            
            if not username or not password:
                return render_template('login.html', error='Username and password are required.')
                
            user = get_user_by_username(username)
            if user and check_password_hash(user['password_hash'], password):
                session['user_id'] = user['id']
                session['username'] = user['username']
                update_streak(user['id'])
                return redirect(url_for('dashboard'))
            else:
                return render_template('login.html', error='Invalid credentials.')
                
        return render_template('login.html')

    @app.route('/register', methods=['GET', 'POST'])
    def register_page():
        if 'user_id' in session:
            return redirect(url_for('dashboard'))
            
        if request.method == 'POST':
            username = request.form.get('username', '').strip()
            password = request.form.get('password', '').strip()
            confirm_password = request.form.get('confirm_password', '').strip()
            
            if not username or not password:
                return render_template('register.html', error='All fields are required.')
                
            if len(password) < 6:
                return render_template('register.html', error='Password must be at least 6 characters.')
                
            if password != confirm_password:
                return render_template('register.html', error='Passwords do not match.')
                
            hashed = generate_password_hash(password)
            user_id = add_user(username, hashed)
            if user_id:
                session['user_id'] = user_id
                session['username'] = username
                update_streak(user_id)
                return redirect(url_for('dashboard'))
            else:
                return render_template('register.html', error='Username already exists.')
                
        return render_template('register.html')

    @app.route('/logout')
    def logout():
        session.clear()
        return redirect(url_for('login_page'))

    @app.route('/dashboard')
    def dashboard():
        if 'user_id' not in session:
            return redirect(url_for('login_page'))
        return render_template('dashboard.html', username=session['username'])

    # --- REST API Endpoints ---
    
    @app.route('/api/user-streak', methods=['GET'])
    @login_required
    def api_user_streak():
        streak = get_user_streak(session['user_id'])
        if streak:
            return jsonify({
                'current_streak': streak['current_streak'],
                'longest_streak': streak['longest_streak'],
                'last_activity_date': streak['last_activity_date']
            })
        return jsonify({'current_streak': 0, 'longest_streak': 0})

    @app.route('/api/chats', methods=['GET', 'POST'])
    @login_required
    def api_chats():
        user_id = session['user_id']
        if request.method == 'POST':
            data = request.json or {}
            message = data.get('message', '').strip()
            pdf_id = data.get('pdf_id')
            
            if not message:
                return jsonify({'error': 'Message cannot be empty'}), 400
                
            # Fetch context if PDF context is enabled
            context = None
            if pdf_id:
                note = get_note_content(user_id, pdf_id)
                if note:
                    context = note['content']
            
            # Fetch historical conversations for Gemini context
            history = get_chats(user_id)
            
            # Call AI service
            response_text = gemini_service.chat_response(message, context, history)
            
            # Save to DB
            save_chat(user_id, message, response_text, pdf_id)
            
            return jsonify({
                'message': message,
                'response': response_text,
                'pdf_id': pdf_id
            })
            
        else:
            # GET request - return history
            chats = get_chats(user_id)
            return jsonify(chats)

    @app.route('/api/upload', methods=['POST'])
    @login_required
    def api_upload():
        user_id = session['user_id']
        if 'file' not in request.files:
            return jsonify({'error': 'No file uploaded'}), 400
            
        file = request.files['file']
        if file.filename == '':
            return jsonify({'error': 'No file selected'}), 400
            
        if not file.filename.lower().endswith('.pdf'):
            return jsonify({'error': 'Only PDF files are allowed'}), 400
            
        filename = secure_filename(file.filename)
        file_path = os.path.join(app.config['UPLOAD_FOLDER'], f"{user_id}_{filename}")
        file.save(file_path)
        
        # Parse PDF text
        parsed_text = parse_pdf(file_path)
        
        # Cleanup file after parsing to save space
        try:
            os.remove(file_path)
        except Exception:
            pass
            
        if not parsed_text:
            return jsonify({'error': 'Failed to extract text from the PDF. The file may be empty or scanned images only.'}), 422
            
        # Generate summary
        summary = gemini_service.generate_summary(parsed_text)
        
        # Save to DB
        note_id = save_note(user_id, filename, parsed_text, summary)
        
        return jsonify({
            'note_id': note_id,
            'filename': filename,
            'summary': summary
        })

    @app.route('/api/notes', methods=['GET'])
    @login_required
    def api_notes():
        notes = get_notes(session['user_id'])
        return jsonify(notes)

    @app.route('/api/notes/<int:note_id>', methods=['GET'])
    @login_required
    def api_note_detail(note_id):
        note = get_note_content(session['user_id'], note_id)
        if not note:
            return jsonify({'error': 'Note not found'}), 404
        return jsonify(note)

    @app.route('/api/notes/text', methods=['POST'])
    @login_required
    def api_notes_text():
        user_id = session['user_id']
        data = request.json or {}
        title = data.get('title', '').strip()
        content = data.get('content', '').strip()
        
        if not title or not content:
            return jsonify({'error': 'Title and content are required'}), 400
            
        # Generate summary
        summary = gemini_service.generate_summary(content)
        
        # Save to DB
        filename = f"{title}.txt" if not title.lower().endswith('.txt') else title
        note_id = save_note(user_id, filename, content, summary)
        
        return jsonify({
            'note_id': note_id,
            'filename': filename,
            'summary': summary
        })

    @app.route('/api/generate-quiz', methods=['POST'])
    @login_required
    def api_generate_quiz():
        user_id = session['user_id']
        data = request.json or {}
        text = data.get('text', '').strip()
        title = data.get('title', 'Study Quiz').strip()
        
        if not text:
            return jsonify({'error': 'Material content or source text is required'}), 400
            
        # Call AI service
        questions_json_str = gemini_service.generate_quiz(text)
        
        # Save to DB
        quiz_id = save_quiz(user_id, title, questions_json_str)
        
        return jsonify({
            'quiz_id': quiz_id,
            'title': title,
            'questions': json.loads(questions_json_str)
        })

    @app.route('/api/submit-quiz', methods=['POST'])
    @login_required
    def api_submit_quiz():
        user_id = session['user_id']
        data = request.json or {}
        quiz_id = data.get('quiz_id')
        score = data.get('score')
        
        if quiz_id is None or score is None:
            return jsonify({'error': 'Quiz ID and Score are required'}), 400
            
        submit_quiz_score(user_id, quiz_id, score)
        return jsonify({'status': 'success', 'quiz_id': quiz_id, 'score': score})

    @app.route('/api/quizzes', methods=['GET'])
    @login_required
    def api_quizzes():
        quizzes = get_quizzes(session['user_id'])
        # Parse questions_json back into object list
        for q in quizzes:
            try:
                q['questions'] = json.loads(q['questions_json'])
            except Exception:
                q['questions'] = []
        return jsonify(quizzes)

    @app.route('/api/generate-flashcards', methods=['POST'])
    @login_required
    def api_generate_flashcards():
        user_id = session['user_id']
        data = request.json or {}
        text = data.get('text', '').strip()
        title = data.get('title', 'Study Flashcards').strip()
        
        if not text:
            return jsonify({'error': 'Material content or source text is required'}), 400
            
        cards_json_str = gemini_service.generate_flashcards(text)
        fc_id = save_flashcards(user_id, title, cards_json_str)
        
        return jsonify({
            'flashcard_id': fc_id,
            'title': title,
            'cards': json.loads(cards_json_str)
        })

    @app.route('/api/flashcards', methods=['GET'])
    @login_required
    def api_flashcards():
        cards = get_flashcards(session['user_id'])
        for c in cards:
            try:
                c['cards'] = json.loads(c['cards_json'])
            except Exception:
                c['cards'] = []
        return jsonify(cards)

    @app.route('/api/planner', methods=['GET', 'POST'])
    @login_required
    def api_planner():
        user_id = session['user_id']
        if request.method == 'POST':
            data = request.json or {}
            task = data.get('task', '').strip()
            due_date = data.get('due_date', '').strip()
            subject = data.get('subject', '').strip() or None
            alarm_time = data.get('alarm_time', '').strip() or None
            
            if not task or not due_date:
                return jsonify({'error': 'Task name and due date are required'}), 400
                
            task_id = add_planner_task(user_id, task, due_date, subject, alarm_time)
            return jsonify({
                'id': task_id,
                'task': task,
                'due_date': due_date,
                'subject': subject,
                'alarm_time': alarm_time,
                'completed': 0
            })
        else:
            tasks = get_planner_tasks(user_id)
            return jsonify(tasks)

    @app.route('/api/planner/<int:task_id>', methods=['PUT', 'DELETE'])
    @login_required
    def api_planner_item(task_id):
        user_id = session['user_id']
        if request.method == 'PUT':
            data = request.json or {}
            completed = data.get('completed', 0)
            toggle_planner_task(user_id, task_id, completed)
            return jsonify({'status': 'success'})
        elif request.method == 'DELETE':
            delete_planner_task(user_id, task_id)
            return jsonify({'status': 'success'})

    @app.route('/api/analytics', methods=['GET'])
    @login_required
    def api_user_analytics():
        stats = get_analytics(session['user_id'])
        return jsonify(stats)

    @app.route('/api/download-summary/<int:note_id>', methods=['GET'])
    @login_required
    def api_download_summary(note_id):
        user_id = session['user_id']
        note = get_note_content(user_id, note_id)
        if not note:
            return redirect(url_for('dashboard'))
            
        title = note['filename']
        summary_text = note['summary'] or "No summary available."
        
        # Simple PDF generation with fpdf2
        class PDF(FPDF):
            def header(self):
                # Set up font
                self.set_font('Helvetica', 'B', 15)
                # Title
                self.cell(0, 10, 'Study Assistant - Summary Report', border=0, align='C')
                self.ln(15)
                
            def footer(self):
                # Position at 1.5 cm from bottom
                self.set_y(-15)
                self.set_font('Helvetica', 'I', 8)
                # Page number
                self.cell(0, 10, f'Page {self.page_no()}/{{nb}}', align='C')

        pdf = PDF()
        pdf.alias_nb_pages()
        pdf.add_page()
        
        # Document title
        pdf.set_font('Helvetica', 'B', 12)
        pdf.cell(0, 10, f"Source Document: {title}", ln=True)
        pdf.set_font('Helvetica', 'I', 10)
        pdf.cell(0, 8, f"Generated on: {note['created_at']}", ln=True)
        pdf.ln(5)
        
        # Divider line
        pdf.line(10, pdf.get_y(), 200, pdf.get_y())
        pdf.ln(5)
        
        # Summary Content
        pdf.set_font('Helvetica', '', 10)
        
        # Clean text encoding issues (latin-1) for FPDF compatibility
        # Replace markdown formatting characters
        clean_text = summary_text.replace('**', '').replace('###', '').replace('##', '').replace('*', '-')
        encoded_text = clean_text.encode('latin-1', 'ignore').decode('latin-1')
        
        pdf.multi_cell(0, 6, encoded_text)
        
        # Output as bytes buffer
        pdf_output = pdf.output()
        buffer = io.BytesIO(pdf_output)
        buffer.seek(0)
        
        # Return file download
        download_name = f"summary_{title.replace('.pdf', '')}.pdf"
        return send_file(
            buffer,
            as_attachment=True,
            download_name=download_name,
            mimetype='application/pdf'
        )

    @app.route('/api/set-api-key', methods=['GET', 'POST'])
    def api_set_key():
        if request.method == 'POST':
            data = request.json or {}
            key = data.get('api_key', '').strip()
            if key:
                session['gemini_api_key'] = key
                os.environ['GEMINI_API_KEY'] = key
                # Update global indicator
                gemini_service.has_api = True
                return jsonify({'status': 'success', 'message': 'API Key set successfully!'})
            else:
                if 'gemini_api_key' in session:
                    del session['gemini_api_key']
                if 'GEMINI_API_KEY' in os.environ:
                    del os.environ['GEMINI_API_KEY']
                gemini_service.has_api = False
                return jsonify({'status': 'success', 'message': 'API Key cleared. Switched to Mock AI Mode.'})
        else:
            has_key = 'gemini_api_key' in session or 'GEMINI_API_KEY' in os.environ
            return jsonify({
                'has_key': has_key,
                'mode': 'Gemini API' if has_key else 'Mock AI Fallback'
            })

    return app

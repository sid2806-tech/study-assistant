import os
import json
import re
import random
import google.generativeai as genai

# Try to load API key from environment
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)
    has_api = True
else:
    has_api = False

def is_api_configured():
    return has_api or "GEMINI_API_KEY" in os.environ

def get_model():
    if not is_api_configured():
        return None
    # Ensure key is updated if set dynamically
    key = os.getenv("GEMINI_API_KEY") or GEMINI_API_KEY
    genai.configure(api_key=key)
    return genai.GenerativeModel('gemini-1.5-flash')

def clean_json_response(text):
    """
    Extracts the JSON array or object from the model response by finding the outer bounds.
    """
    # Find the JSON array bounds
    start_arr = text.find('[')
    end_arr = text.rfind(']')
    
    # If a valid array is found, return it
    if start_arr != -1 and end_arr != -1 and end_arr > start_arr:
        return text[start_arr:end_arr+1].strip()
        
    # Fallback to outer object if it's an object instead of an array
    start_obj = text.find('{')
    end_obj = text.rfind('}')
    if start_obj != -1 and end_obj != -1 and end_obj > start_obj:
        return text[start_obj:end_obj+1].strip()
        
    return text.strip()

# ==========================================
# Mock AI Engine (For offline/no-key mode)
# ==========================================

MOCK_TOPICS = {
    "photosynthesis": {
        "summary": "Photosynthesis is the biological process by which green plants, algae, and some bacteria convert light energy, usually from the Sun, into chemical energy (glucose) using carbon dioxide and water. Oxygen is released as a byproduct. It occurs primarily in chloroplasts using chlorophyll pigments.",
        "quiz": [
            {"question": "What is the primary pigment responsible for absorbing light during photosynthesis?", "options": ["Chlorophyll a", "Carotenoids", "Phycobilins", "Hemoglobin"], "answer": "Chlorophyll a", "explanation": "Chlorophyll a is the principal pigment involved in photosynthesis, absorbing blue-violet and red light."},
            {"question": "Which organelle is the site of photosynthesis in plant cells?", "options": ["Mitochondria", "Chloroplast", "Ribosome", "Lysosome"], "answer": "Chloroplast", "explanation": "Chloroplasts contain chlorophyll and are where the light-dependent and light-independent reactions of photosynthesis take place."},
            {"question": "What are the raw materials required for photosynthesis?", "options": ["Oxygen and Glucose", "Carbon dioxide and Water", "Nitrogen and Carbon dioxide", "Water and Oxygen"], "answer": "Carbon dioxide and Water", "explanation": "Plants take in carbon dioxide (CO2) from the air and water (H2O) from the soil to produce glucose and oxygen."}
        ],
        "flashcards": [
            {"front": "Photosynthesis Equation", "back": "6CO2 + 6H2O + Light Energy -> C6H12O6 + 6O2"},
            {"front": "Chlorophyll", "back": "The green pigment in chloroplasts that absorbs light energy for photosynthesis."},
            {"front": "Light-dependent reactions location", "back": "Thylakoid membranes of the chloroplast."},
            {"front": "Calvin Cycle product", "back": "G3P (sugar precursor) using ATP and NADPH."}
        ]
    },
    "python": {
        "summary": "Python is a high-level, interpreted programming language known for its readability, simplicity, and versatility. Created by Guido van Rossum and released in 1991, Python supports multiple paradigms including object-oriented, imperative, and functional programming. It is widely used in web development, data science, AI, and scripting.",
        "quiz": [
            {"question": "Who created the Python programming language?", "options": ["Dennis Ritchie", "James Gosling", "Guido van Rossum", "Bjarne Stroustrup"], "answer": "Guido van Rossum", "explanation": "Guido van Rossum designed Python in the late 1980s as a successor to the ABC language."},
            {"question": "Which of the following data structures is immutable in Python?", "options": ["List", "Dictionary", "Set", "Tuple"], "answer": "Tuple", "explanation": "Tuples are immutable sequences, meaning their elements cannot be changed after creation."},
            {"question": "What is the correct file extension for Python source files?", "options": [".py", ".pyt", ".pyc", ".pt"], "answer": ".py", "explanation": "Python source files end with the '.py' extension."}
        ],
        "flashcards": [
            {"front": "PEP 8", "back": "The official style guide for writing clean, readable Python code."},
            {"front": "List vs Tuple", "back": "Lists are mutable (can be changed); Tuples are immutable (cannot be changed)."},
            {"front": "List Comprehension", "back": "A concise way to create lists, e.g., [x*2 for x in range(5)]."},
            {"front": "__init__ method", "back": "The constructor method in Python classes, used to initialize object attributes."}
        ]
    },
    "general": {
        "summary": "Effective studying relies on active recall, spaced repetition, and proper time management. Techniques such as the Pomodoro method (25 minutes of focus, 5 minutes of rest) improve cognitive retention and reduce burnout. Keeping organized summaries and self-testing via flashcards and quizzes significantly increases retention compared to passive reading.",
        "quiz": [
            {"question": "What study technique involves testing yourself on concepts rather than just re-reading them?", "options": ["Passive reading", "Active recall", "Highlighting", "Cramming"], "answer": "Active recall", "explanation": "Active recall stimulates memory retrieval and strengthens neural pathways, leading to better long-term retention."},
            {"question": "The Pomodoro Technique suggests studying in blocks of how many minutes?", "options": ["10 minutes", "25 minutes", "50 minutes", "90 minutes"], "answer": "25 minutes", "explanation": "A standard Pomodoro block is 25 minutes of focused study followed by a 5-minute break."},
            {"question": "What is 'Spaced Repetition'?", "options": ["Reviewing material at increasing time intervals", "Studying for 5 hours straight", "Listening to lectures while sleeping", "Dividing your desk into quadrants"], "answer": "Reviewing material at increasing time intervals", "explanation": "Spaced repetition helps move information from short-term to long-term memory by reviewing it just as you are about to forget it."}
        ],
        "flashcards": [
            {"front": "Active Recall", "back": "Retrieving information from memory through testing or explanation rather than passively reading."},
            {"front": "Spaced Repetition", "back": "Reviewing concepts at increasing intervals (1 day, 3 days, 7 days) to lock them in long-term memory."},
            {"front": "Pomodoro Technique", "back": "A time management system: 25 mins focus, 5 mins break. Repeat 4 times, then take a longer break."},
            {"front": "Feynman Technique", "back": "A study method: Explain a concept in simple terms to a child, identify gaps, and review."}
        ]
    }
}

def detect_topic(text):
    text_lower = text.lower()
    for topic in MOCK_TOPICS:
        if topic in text_lower:
            return topic
    return "general"

def generate_mock_summary(text):
    topic = detect_topic(text)
    extra = ""
    if len(text) > 100 and topic != "general":
        extra = f"\n\n*Note: This summary was tailored to key terms found in your input, focusing on the study of **{topic.capitalize()}**.*"
    return MOCK_TOPICS[topic]["summary"] + extra

def generate_mock_quiz(text):
    topic = detect_topic(text)
    # Return as JSON string
    return json.dumps(MOCK_TOPICS[topic]["quiz"])

def generate_mock_flashcards(text):
    topic = detect_topic(text)
    return json.dumps(MOCK_TOPICS[topic]["flashcards"])

def generate_mock_chat(message, context=None):
    message_lower = message.lower()
    
    # Check if they are asking about the PDF
    if context and ("pdf" in message_lower or "document" in message_lower or "notes" in message_lower or "this file" in message_lower or "in the text" in message_lower):
        words = len(context.split())
        topic = detect_topic(context)
        return f"Based on the uploaded document (which appears to be about **{topic.capitalize()}** and contains roughly {words} words), the core material covers key terms such as {topic}. I can help you summarize this, generate interactive quizzes, or make custom flashcards out of it. What would you like to review first?"
        
    # Standard conversation
    if "hello" in message_lower or "hi" in message_lower:
        return "Hello! I am your AI Study Assistant. I can help summarize notes, quiz you on topics, build flashcards, or answer study questions. How can I help you learn today?"
    elif "quiz" in message_lower:
        return "I can generate custom quizzes! Go to the 'Quizzes & Flashcards' tab, paste your study materials or select an uploaded PDF, and hit 'Generate Quiz' to test your knowledge."
    elif "flashcard" in message_lower:
        return "To practice with flashcards, switch to the 'Quizzes & Flashcards' tab. We can generate interactive flipping flashcards based on any text or PDF you upload."
    elif "planner" in message_lower or "schedule" in message_lower or "todo" in message_lower:
        return "To organize your studies, open the 'Study Planner' tab. You can add tasks, set target dates, track completion, and maintain your daily streak!"
    elif "summary" in message_lower or "summarize" in message_lower:
        return "I can summarize long documents or notes. Go to the 'Summarizer' tab, paste your notes or upload a PDF, and click 'Summarize Notes'. You can also download the result as a PDF!"
    else:
        # Match topic from message
        topic = detect_topic(message)
        if topic != "general":
            return f"That's an interesting question about **{topic.capitalize()}**. Here is an overview:\n\n{MOCK_TOPICS[topic]['summary']}\n\nWhat specific part of {topic} would you like me to elaborate on?"
        else:
            return "That's a great study question. When learning something new, try to break it down into core concepts, write down a simple summary, and test yourself. If you upload a PDF on this topic, I can parse it and answer questions directly from the text!"

# ==========================================
# Public AI API Functions
# ==========================================

def generate_summary(text):
    """
    Generates a structured summary of the text.
    """
    model = get_model()
    if not model:
        return generate_mock_summary(text)
        
    prompt = f"""
    You are an expert academic summary assistant. Analyze the following text and provide a comprehensive, clear, and highly structured summary. 
    Use markdown headings, bullet points, and highlight key terms.
    
    Text to summarize:
    {text[:8000]}
    """
    try:
        response = model.generate_content(prompt)
        return response.text
    except Exception as e:
        print(f"Gemini API Error: {e}. Falling back to Mock.")
        return generate_mock_summary(text)

def generate_quiz(text, num_questions=5):
    """
    Generates a list of multiple choice questions in JSON.
    Format: [{"question": "...", "options": ["A", "B", "C", "D"], "answer": "A", "explanation": "..."}]
    """
    model = get_model()
    if not model:
        return generate_mock_quiz(text)
        
    prompt = f"""
    Generate a quiz with exactly {num_questions} multiple-choice questions based on the following text.
    Your output MUST be a valid JSON array and NOTHING else. No markdown syntax wrapper, no text before or after the JSON.
    Each item in the array must be an object with the following fields exactly:
    - "question": The question text
    - "options": An array of exactly 4 strings for options
    - "answer": The correct answer (must match one of the options exactly)
    - "explanation": A brief explanation of why this answer is correct

    Text:
    {text[:8000]}
    """
    try:
        response = model.generate_content(prompt)
        cleaned = clean_json_response(response.text)
        # Verify it parses
        json.loads(cleaned)
        return cleaned
    except Exception as e:
        print(f"Gemini API Error generating quiz: {e}. Falling back to Mock.")
        return generate_mock_quiz(text)

def generate_flashcards(text, num_cards=5):
    """
    Generates a list of flashcards in JSON.
    Format: [{"front": "Question/Term", "back": "Answer/Definition"}]
    """
    model = get_model()
    if not model:
        return generate_mock_flashcards(text)
        
    prompt = f"""
    Generate exactly {num_cards} study flashcards based on the following text.
    Your output MUST be a valid JSON array and NOTHING else. No markdown syntax wrapper, no text before or after the JSON.
    Each item in the array must be an object with the following fields exactly:
    - "front": A key term, concept, or question (keep it brief, 1-10 words)
    - "back": The definition, explanation, or answer (keep it concise, 1-3 sentences)

    Text:
    {text[:8000]}
    """
    try:
        response = model.generate_content(prompt)
        cleaned = clean_json_response(response.text)
        # Verify it parses
        json.loads(cleaned)
        return cleaned
    except Exception as e:
        print(f"Gemini API Error generating flashcards: {e}. Falling back to Mock.")
        return generate_mock_flashcards(text)

def chat_response(message, context=None, chat_history=[]):
    """
    Generates conversational chat response.
    """
    model = get_model()
    if not model:
        return generate_mock_chat(message, context)
        
    system_instruction = "You are a helpful, encouraging AI Study Assistant. You assist students with learning, summarizing, quiz-taking, and active recall. Keep responses structured and easy to read."
    if context:
        system_instruction += f"\n\nHere is some context from an uploaded PDF notes document:\n{context[:4000]}\nUse this document context to answer the user's questions if relevant, referencing it in your answers."
        
    # Build Gemini history if possible
    # For simplicity, we pass history in the prompt or configure it.
    history_prompt = ""
    if chat_history:
        history_prompt = "Recent chat history:\n"
        for chat in chat_history[-6:]: # Keep last 3 exchanges
            history_prompt += f"User: {chat['message']}\nAssistant: {chat['response']}\n"
        history_prompt += "\n"
        
    prompt = f"{system_instruction}\n\n{history_prompt}Current User Message: {message}\nAssistant:"
    
    try:
        response = model.generate_content(prompt)
        return response.text
    except Exception as e:
        print(f"Gemini API Error in chat: {e}. Falling back to Mock.")
        return generate_mock_chat(message, context)

import os
import sys
import subprocess
import importlib

def install_dependencies():
    print("Checking and installing dependencies. Please wait...")
    requirements_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), "requirements.txt")
    if not os.path.exists(requirements_file):
        print("Error: requirements.txt not found!")
        sys.exit(1)
        
    try:
        # Run pip install
        subprocess.check_call([sys.executable, "-m", "pip", "install", "-r", requirements_file])
        print("Dependencies verified and installed successfully.\n")
    except subprocess.CalledProcessError as e:
        print(f"Warning: Failed to install dependencies automatically: {e}")
        print("Please run: pip install -r requirements.txt manually.\n")

if __name__ == "__main__":
    # 1. Auto-install requirements
    install_dependencies()

    # 2. Boot up application
    try:
        from app import create_app
    except ImportError:
        print("Error: Could not import app package. Make sure you are running run.py from the project root.")
        sys.exit(1)

    app = create_app()
    
    print("==================================================================")
    print("                    STUDYFLOW AI ASSISTANT                        ")
    print("==================================================================")
    print(" Status: Active and Running                                      ")
    print(" Local URL: http://127.0.0.1:5000                                ")
    print("                                                                  ")
    print(" * Switched to Mock AI Fallback mode by default.                  ")
    print(" * To use real Gemini intelligence, input your Gemini API Key     ")
    print("   directly in the web app UI (under Settings) or set the         ")
    print("   GEMINI_API_KEY environment variable.                           ")
    print("==================================================================")
    
    # Run the server
    app.run(host="127.0.0.1", port=5000, debug=True)

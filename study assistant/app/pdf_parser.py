import os
from pypdf import PdfReader

def parse_pdf(file_path):
    """
    Parses a PDF file and returns its text content.
    """
    if not os.path.exists(file_path):
        return ""
        
    try:
        reader = PdfReader(file_path)
        text = []
        for i, page in enumerate(reader.pages):
            page_text = page.extract_text()
            if page_text:
                text.append(page_text)
        return "\n\n".join(text).strip()
    except Exception as e:
        print(f"Error parsing PDF: {e}")
        return ""

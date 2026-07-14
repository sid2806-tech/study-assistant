// ==========================================================================
// STUDYFLOW AI - PDF UPLOADS AND SUMMARIES CONTROLLER (AI STUDY LAB)
// ==========================================================================

let activeNoteId = null;
let activeNoteTitle = "";
let activeNoteContent = "";

document.addEventListener("DOMContentLoaded", () => {
    setupNotesInterface();
});

function setupNotesInterface() {
    const dropzone = document.getElementById("pdf-upload-form");
    const fileInput = document.getElementById("pdf-file-input");
    const trigger = document.getElementById("dropzone-trigger");
    const detailTabs = document.querySelectorAll(".detail-tab-btn");
    
    if (!dropzone || !fileInput) return;
    
    // Initial load
    loadNotesList();
    
    // File Input selection triggers submit
    trigger.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", () => {
        if (fileInput.files.length > 0) {
            uploadFile(fileInput.files[0]);
        }
    });
    
    // Drag & Drop handlers
    ["dragenter", "dragover"].forEach(eventName => {
        dropzone.addEventListener(eventName, (e) => {
            e.preventDefault();
            dropzone.classList.add("active");
        }, false);
    });
    
    ["dragleave", "drop"].forEach(eventName => {
        dropzone.addEventListener(eventName, (e) => {
            e.preventDefault();
            dropzone.classList.remove("active");
        }, false);
    });
    
    dropzone.addEventListener("drop", (e) => {
        const dt = e.dataTransfer;
        const files = dt.files;
        if (files.length > 0 && files[0].type === "application/pdf") {
            uploadFile(files[0]);
        } else {
            showToast("Only PDF documents are supported!", "warning");
        }
    });
    
    // Custom Text Note creation toggle
    const writeTextBtn = document.getElementById("btn-create-text-note");
    if (writeTextBtn) {
        writeTextBtn.addEventListener("click", () => {
            document.getElementById("note-view-empty").classList.add("hidden");
            document.getElementById("note-detail-active").classList.add("hidden");
            document.getElementById("note-create-text-panel").classList.remove("hidden");
        });
    }
    
    // Cancel Custom Note Creator
    const cancelTextBtn = document.getElementById("btn-cancel-custom-note");
    if (cancelTextBtn) {
        cancelTextBtn.addEventListener("click", () => {
            document.getElementById("note-create-text-panel").classList.add("hidden");
            if (activeNoteId) {
                document.getElementById("note-detail-active").classList.remove("hidden");
            } else {
                document.getElementById("note-view-empty").classList.remove("hidden");
            }
        });
    }
    
    // Save Custom Note Creator
    const saveTextBtn = document.getElementById("btn-save-custom-note");
    if (saveTextBtn) {
        saveTextBtn.addEventListener("click", async () => {
            const titleInput = document.getElementById("create-note-title");
            const contentInput = document.getElementById("create-note-content");
            const title = titleInput.value.trim();
            const content = contentInput.value.trim();
            
            if (!title || !content) {
                showToast("Please write a title and content.", "warning");
                return;
            }
            
            const loader = document.getElementById("quiz-generator-loader");
            const loaderText = document.getElementById("gen-loader-text");
            
            if (loader) {
                loader.classList.remove("hidden");
                loaderText.textContent = "Writing summary notes...";
            }
            
            try {
                const res = await fetch("/api/notes/text", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ title, content })
                });
                
                const data = await res.json();
                if (loader) loader.classList.add("hidden");
                
                if (res.ok) {
                    showToast("Study note added to library!", "success");
                    titleInput.value = "";
                    contentInput.value = "";
                    document.getElementById("note-create-text-panel").classList.add("hidden");
                    
                    activeNoteId = data.note_id;
                    await loadNotesList();
                    selectActiveNote(data.note_id);
                    refreshGlobalData();
                } else {
                    showToast(data.error || "Failed to save note", "error");
                }
            } catch (err) {
                if (loader) loader.classList.add("hidden");
                console.error("Text note save error:", err);
                showToast("Error saving study notes.", "error");
            }
        });
    }
    
    // Detail View Sub-tabs (Summary, Quiz, Flashcards, Raw Text)
    detailTabs.forEach(tab => {
        tab.addEventListener("click", () => {
            detailTabs.forEach(t => t.classList.remove("active"));
            document.querySelectorAll(".detail-content-area .detail-panel").forEach(p => p.classList.remove("active"));
            
            tab.classList.add("active");
            const panelId = tab.getAttribute("data-content");
            const targetPanel = document.getElementById(panelId);
            if (targetPanel) targetPanel.classList.add("active");
            
            // Check tab targets to trigger active quiz loading or cards loading
            if (panelId === "note-quiz-content") {
                if (typeof loadQuizForActiveNote === "function") {
                    loadQuizForActiveNote();
                }
            } else if (panelId === "note-flashcard-content") {
                if (typeof loadFlashcardsForActiveNote === "function") {
                    loadFlashcardsForActiveNote();
                }
            }
        });
    });
}

// --- Fetch Files List ---
async function loadNotesList() {
    const listContainer = document.getElementById("notes-files-list");
    if (!listContainer) return;
    
    try {
        const res = await fetch("/api/notes");
        const notes = await res.json();
        
        if (notes.length === 0) {
            listContainer.innerHTML = '<p class="empty-state">No notes found. Upload one above!</p>';
            return;
        }
        
        listContainer.innerHTML = notes.map(note => `
            <div class="file-item ${activeNoteId === note.id ? 'active' : ''}" onclick="selectActiveNote(${note.id})">
                <div class="file-item-info">
                    <i data-lucide="file-text"></i>
                    <span>${note.filename}</span>
                </div>
                <i data-lucide="chevron-right" style="width:14px;color:var(--text-muted)"></i>
            </div>
        `).join('');
        
        lucide.createIcons();
    } catch (err) {
        console.error("Failed to load PDF files list:", err);
    }
}

// --- Upload Action ---
async function uploadFile(file) {
    const progressContainer = document.getElementById("upload-progress-container");
    const fileForm = document.getElementById("pdf-upload-form");
    
    if (!progressContainer || !fileForm) return;
    
    fileForm.classList.add("hidden");
    progressContainer.classList.remove("hidden");
    
    const formData = new FormData();
    formData.append("file", file);
    
    try {
        const res = await fetch("/api/upload", {
            method: "POST",
            body: formData
        });
        
        const data = await res.json();
        
        fileForm.classList.remove("hidden");
        progressContainer.classList.add("hidden");
        document.getElementById("pdf-file-input").value = "";
        
        if (res.ok) {
            showToast("PDF parsed and summarized successfully!", "success");
            activeNoteId = data.note_id;
            
            await loadNotesList();
            selectActiveNote(data.note_id);
            refreshGlobalData();
        } else {
            showToast(data.error || "Failed to process PDF", "error");
        }
    } catch (err) {
        console.error("Upload failed:", err);
        fileForm.classList.remove("hidden");
        progressContainer.classList.add("hidden");
        showToast("Network error uploading PDF.", "error");
    }
}

// --- Render Note Details ---
async function selectActiveNote(noteId) {
    activeNoteId = noteId;
    
    document.querySelectorAll("#notes-files-list .file-item").forEach(item => {
        item.classList.remove("active");
    });
    
    const listItems = document.querySelectorAll("#notes-files-list .file-item");
    // Dynamic matching selection highlight
    
    const activeView = document.getElementById("note-detail-active");
    const emptyState = document.getElementById("note-view-empty");
    const creatorPanel = document.getElementById("note-create-text-panel");
    
    if (!activeView || !emptyState || !creatorPanel) return;
    
    creatorPanel.classList.add("hidden");
    
    try {
        const res = await fetch(`/api/notes/${noteId}`);
        const note = await res.json();
        
        if (res.ok) {
            emptyState.classList.add("hidden");
            activeView.classList.remove("hidden");
            
            activeNoteTitle = note.filename;
            activeNoteContent = note.content;
            
            document.getElementById("active-note-title").textContent = note.filename;
            
            const dateObj = new Date(note.created_at + "Z");
            document.getElementById("active-note-date").textContent = `Uploaded on ${dateObj.toLocaleDateString()} at ${dateObj.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`;
            
            // Configure Download Button
            const downloadBtn = document.getElementById("btn-download-pdf-summary");
            if (downloadBtn) {
                downloadBtn.href = `/api/download-summary/${note.id}`;
            }
            
            // Render summary markdown
            const summaryDiv = document.getElementById("note-summary-content");
            if (summaryDiv) {
                summaryDiv.innerHTML = formatMarkdownSummary(note.summary || "Summary generation in progress...");
            }
            
            // Render raw parsed text
            const rawPre = document.getElementById("note-raw-text");
            if (rawPre) {
                rawPre.textContent = note.content || "Empty content.";
            }
            
            // Reset to Summary Tab
            document.querySelector(".detail-tab-btn[data-content='note-summary-content']").click();
            
            // Highlight matching sidebar card
            document.querySelectorAll("#notes-files-list .file-item").forEach(item => {
                const titleText = item.querySelector("span").textContent;
                if (titleText === note.filename) {
                    item.classList.add("active");
                }
            });
        } else {
            showToast("Failed to fetch note content.", "error");
        }
    } catch (err) {
        console.error("Error loading note:", err);
        showToast("Error retrieving note details.", "error");
    }
}

function formatMarkdownSummary(text) {
    return text
        .replace(/### (.*?)\n/g, "<h3>$1</h3>")
        .replace(/## (.*?)\n/g, "<h2>$1</h2>")
        .replace(/# (.*?)\n/g, "<h1>$1</h1>")
        .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
        .replace(/\*(.*?)\*/g, "<em>$1</em>")
        .replace(/^- (.*?)\n/gm, "<li>$1</li>")
        .replace(/\n\n/g, "<p></p>")
        .replace(/\n/g, "<br>");
}

// ==========================================================================
// STUDYFLOW AI - CHAT ASSISTANT MODULE (VOICE & TEXT-TO-SPEECH)
// ==========================================================================

let ttsEnabled = false;
let voiceRecognitionInstance = null;
let isListening = false;

document.addEventListener("DOMContentLoaded", () => {
    setupChatInterface();
});

// Refresh dropdown options when the chat tab opens
async function refreshChatPDFDropdown() {
    const pdfSelect = document.getElementById("chat-pdf-select");
    if (!pdfSelect) return;
    
    // Save current selected value
    const currentVal = pdfSelect.value;
    
    try {
        const res = await fetch("/api/notes");
        const notes = await res.json();
        
        // Repopulate
        pdfSelect.innerHTML = '<option value="">General AI Chat (No PDF Context)</option>';
        notes.forEach(note => {
            pdfSelect.innerHTML += `<option value="${note.id}">${note.filename}</option>`;
        });
        
        // Restore value if still present
        if (notes.some(n => n.id.toString() === currentVal)) {
            pdfSelect.value = currentVal;
        }
    } catch (err) {
        console.error("Error updating PDF select context in chat:", err);
    }
}

async function setupChatInterface() {
    const inputField = document.getElementById("chat-input-field");
    const sendBtn = document.getElementById("chat-send-btn");
    const clearBtn = document.getElementById("clear-chat");
    const ttsToggle = document.getElementById("chat-tts-toggle");
    const voiceBtn = document.getElementById("chat-voice-input");
    
    if (!inputField || !sendBtn) return;
    
    // Load historical chats on load
    await loadChatHistory();
    
    // Send event handlers
    sendBtn.addEventListener("click", () => sendMessage());
    inputField.addEventListener("keypress", (e) => {
        if (e.key === "Enter") sendMessage();
    });
    
    if (clearBtn) {
        clearBtn.addEventListener("click", () => {
            const container = document.getElementById("chat-messages-container");
            if (container) {
                container.innerHTML = `
                    <div class="message assistant animate-slide-up">
                        <div class="message-bubble">
                            Chat interface cleared. Ask me another question to begin again!
                        </div>
                    </div>
                `;
            }
            if ('speechSynthesis' in window) {
                window.speechSynthesis.cancel();
            }
            showToast("Chat view reset", "info");
        });
    }
    
    // Text-to-Speech Toggle
    if (ttsToggle) {
        ttsToggle.addEventListener("click", () => {
            ttsEnabled = !ttsEnabled;
            const ttsOnIcon = ttsToggle.querySelector(".tts-on");
            const ttsOffIcon = ttsToggle.querySelector(".tts-off");
            
            if (ttsEnabled) {
                ttsOnIcon.classList.remove("hidden");
                ttsOffIcon.classList.add("hidden");
                ttsToggle.style.borderColor = "var(--accent-indigo)";
                ttsToggle.style.color = "var(--accent-indigo)";
                showToast("Text-to-Speech responses enabled!", "success");
            } else {
                ttsOnIcon.classList.add("hidden");
                ttsOffIcon.classList.remove("hidden");
                ttsToggle.style.borderColor = "var(--border-color)";
                ttsToggle.style.color = "var(--text-secondary)";
                if ('speechSynthesis' in window) {
                    window.speechSynthesis.cancel();
                }
                showToast("Text-to-Speech responses muted.", "info");
            }
        });
    }
    
    // Voice Input Setup
    if (voiceBtn) {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            voiceBtn.style.display = "none";
            console.log("Web Speech Recognition not supported in this browser.");
        } else {
            voiceRecognitionInstance = new SpeechRecognition();
            voiceRecognitionInstance.continuous = false;
            voiceRecognitionInstance.interimResults = false;
            voiceRecognitionInstance.lang = "en-US";
            
            voiceRecognitionInstance.onstart = () => {
                isListening = true;
                voiceBtn.classList.add("active");
                voiceBtn.querySelector(".mic-inactive").classList.add("hidden");
                voiceBtn.querySelector(".mic-active").classList.remove("hidden");
                inputField.placeholder = "Listening... speak now.";
            };
            
            voiceRecognitionInstance.onend = () => {
                isListening = false;
                voiceBtn.classList.remove("active");
                voiceBtn.querySelector(".mic-inactive").classList.remove("hidden");
                voiceBtn.querySelector(".mic-active").classList.add("hidden");
                inputField.placeholder = "Ask your study question...";
            };
            
            voiceRecognitionInstance.onresult = (event) => {
                const speechResult = event.results[0][0].transcript;
                inputField.value = speechResult;
                showToast(`Captured speech: "${speechResult}"`, "success");
            };
            
            voiceRecognitionInstance.onerror = (event) => {
                console.error("Speech Recognition Error:", event.error);
                showToast(`Speech recognition error: ${event.error}`, "error");
            };
            
            voiceBtn.addEventListener("click", () => {
                if (isListening) {
                    voiceRecognitionInstance.stop();
                } else {
                    voiceRecognitionInstance.start();
                }
            });
        }
    }
}

async function loadChatHistory() {
    const container = document.getElementById("chat-messages-container");
    if (!container) return;
    
    try {
        const res = await fetch("/api/chats");
        const chats = await res.json();
        
        if (chats.length > 0) {
            // Keep default assistant message, append historic ones
            const defaultMsg = container.querySelector(".message.assistant");
            container.innerHTML = "";
            if (defaultMsg) container.appendChild(defaultMsg);
            
            chats.forEach(chat => {
                appendMessageBubble("user", chat.message, chat.pdf_name);
                appendMessageBubble("assistant", chat.response);
            });
            scrollToBottom();
        }
    } catch (err) {
        console.error("Failed to load chat history:", err);
    }
}

async function sendMessage() {
    const inputField = document.getElementById("chat-input-field");
    const pdfSelect = document.getElementById("chat-pdf-select");
    const container = document.getElementById("chat-messages-container");
    const typingIndicator = document.getElementById("chat-typing-indicator");
    
    if (!inputField) return;
    const message = inputField.value.trim();
    if (!message) return;
    
    const pdfId = pdfSelect ? pdfSelect.value : "";
    const pdfName = pdfSelect && pdfId ? pdfSelect.options[pdfSelect.selectedIndex].text : null;
    
    // Clear Input
    inputField.value = "";
    
    // 1. Append User Message Bubble
    appendMessageBubble("user", message, pdfName);
    scrollToBottom();
    
    // 2. Show Typing Indicator
    if (typingIndicator) typingIndicator.classList.remove("hidden");
    scrollToBottom();
    
    try {
        const res = await fetch("/api/chats", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message, pdf_id: pdfId ? parseInt(pdfId) : null })
        });
        
        const data = await res.json();
        
        // Hide Typing Indicator
        if (typingIndicator) typingIndicator.classList.add("hidden");
        
        if (res.ok) {
            // 3. Append Assistant Message Bubble
            appendMessageBubble("assistant", data.response);
            scrollToBottom();
            
            // 4. Handle Speech Synthesis if enabled
            if (ttsEnabled) {
                speakSpeechResponse(data.response);
            }
            
            // Refresh streak counter / logs
            refreshGlobalData();
        } else {
            appendMessageBubble("assistant", `Error: ${data.error || 'Failed to process prompt'}`);
            scrollToBottom();
        }
    } catch (err) {
        console.error("Chat Error:", err);
        if (typingIndicator) typingIndicator.classList.add("hidden");
        appendMessageBubble("assistant", "Error connecting to server. Please try again.");
        scrollToBottom();
    }
}

function appendMessageBubble(sender, text, pdfName = null) {
    const container = document.getElementById("chat-messages-container");
    if (!container) return;
    
    const msgDiv = document.createElement("div");
    msgDiv.className = `message ${sender} animate-slide-up`;
    
    // Build content representation, parsing simple markdown bold/italic tags
    let formattedText = escapeHtml(text)
        .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
        .replace(/\*(.*?)\*/g, "<em>$1</em>")
        .replace(/\n/g, "<br>");
        
    // Add PDF context pill if present
    const contextPill = pdfName ? `<span class="chat-context-pill"><i data-lucide="paperclip" style="width:12px;height:12px;display:inline-block;vertical-align:middle;margin-right:3px;"></i>${pdfName}</span>` : "";
    
    msgDiv.innerHTML = `
        <div class="message-bubble">
            ${contextPill}
            <div class="bubble-text">${formattedText}</div>
        </div>
    `;
    
    container.appendChild(msgDiv);
}

function scrollToBottom() {
    const container = document.getElementById("chat-messages-container");
    if (container) {
        container.scrollTop = container.scrollHeight;
    }
}

function speakSpeechResponse(text) {
    if (!('speechSynthesis' in window)) return;
    
    // Cancel any active utterance
    window.speechSynthesis.cancel();
    
    // Strip markdown formatting symbols
    const cleanText = text
        .replace(/[*#`_\-]/g, "")
        .substring(0, 300); // Limit speech length to prevent buffer overruns
        
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = "en-US";
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    
    window.speechSynthesis.speak(utterance);
}

function escapeHtml(text) {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

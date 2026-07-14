// ==========================================================================
// STUDYFLOW AI - EMBEDDED STUDY LAB QUIZ & FLASHCARDS CONTROLLER
// ==========================================================================

let currentQuizData = null;
let currentQuizIndex = 0;
let currentQuizScore = 0;

let currentFCData = null;
let currentFCIndex = 0;

document.addEventListener("DOMContentLoaded", () => {
    setupQuizInterface();
});

function setupQuizInterface() {
    // 1. Generate quiz button inside notes
    const btnGenQuiz = document.getElementById("btn-generate-note-quiz");
    if (btnGenQuiz) {
        btnGenQuiz.addEventListener("click", generateQuizForActiveNote);
    }
    
    // 2. Generate flashcard button inside notes
    const btnGenCards = document.getElementById("btn-generate-note-cards");
    if (btnGenCards) {
        btnGenCards.addEventListener("click", generateFlashcardsForActiveNote);
    }
    
    // 3. Quiz Next button
    const nextBtn = document.getElementById("btn-next-question");
    if (nextBtn) {
        nextBtn.addEventListener("click", handleNextQuizQuestion);
    }
    
    // 4. Retry button
    const retryBtn = document.getElementById("btn-quiz-retry");
    if (retryBtn) {
        retryBtn.addEventListener("click", () => {
            currentQuizIndex = 0;
            currentQuizScore = 0;
            document.getElementById("quiz-complete-container").classList.add("hidden");
            document.getElementById("active-quiz-container").classList.remove("hidden");
            renderActiveQuestion();
        });
    }
    
    // 5. Reset Quiz Button
    const resetQuizBtn = document.getElementById("btn-reset-quiz-session");
    if (resetQuizBtn) {
        resetQuizBtn.addEventListener("click", resetNoteQuizStudio);
    }
    
    // 6. Flashcard interaction controls
    const fcCard = document.getElementById("flashcard-element");
    if (fcCard) {
        fcCard.addEventListener("click", () => {
            fcCard.classList.toggle("flipped");
        });
    }
    
    const fcPrev = document.getElementById("btn-fc-prev");
    const fcNext = document.getElementById("btn-fc-next");
    const fcFlip = document.getElementById("btn-fc-flip");
    
    if (fcPrev) fcPrev.addEventListener("click", () => navigateFlashcard(-1));
    if (fcNext) fcNext.addEventListener("click", () => navigateFlashcard(1));
    if (fcFlip) fcFlip.addEventListener("click", () => {
        if (fcCard) fcCard.classList.toggle("flipped");
    });
}

function resetNoteQuizStudio() {
    document.getElementById("quiz-session-empty").classList.remove("hidden");
    document.getElementById("active-quiz-container").classList.add("hidden");
    document.getElementById("quiz-complete-container").classList.add("hidden");
}

function resetNoteFCStudio() {
    document.getElementById("fc-session-empty").classList.remove("hidden");
    document.getElementById("active-flashcards-container").classList.add("hidden");
}

// --- Active Note Quiz Loader ---
async function loadQuizForActiveNote() {
    resetNoteQuizStudio();
    
    if (!activeNoteTitle) return;
    
    try {
        const res = await fetch("/api/quizzes");
        const quizzes = await res.json();
        
        const targetTitle = `${activeNoteTitle} Quiz`;
        const existingQuiz = quizzes.find(q => q.title === targetTitle);
        
        if (existingQuiz) {
            startQuizSession(existingQuiz);
        }
    } catch (err) {
        console.error("Error loading note quiz:", err);
    }
}

// --- Generate Note Quiz ---
async function generateQuizForActiveNote() {
    if (!activeNoteTitle || !activeNoteContent) {
        showToast("No active note content found.", "error");
        return;
    }
    
    const loader = document.getElementById("quiz-generator-loader");
    const loaderText = document.getElementById("gen-loader-text");
    
    if (loader) {
        loader.classList.remove("hidden");
        loaderText.textContent = "Analyzing note & generating AI Quiz...";
    }
    
    const targetTitle = `${activeNoteTitle} Quiz`;
    
    try {
        const res = await fetch("/api/generate-quiz", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: activeNoteContent, title: targetTitle })
        });
        
        const data = await res.json();
        if (loader) loader.classList.add("hidden");
        
        if (res.ok) {
            showToast("AI Quiz generated!", "success");
            startQuizSession(data);
            refreshGlobalData();
        } else {
            showToast(data.error || "Failed to generate quiz.", "error");
        }
    } catch (err) {
        if (loader) loader.classList.add("hidden");
        console.error("Quiz gen error:", err);
        showToast("Error generating quiz.", "error");
    }
}

// --- Start and Render Quiz Session ---
function startQuizSession(quiz) {
    currentQuizData = quiz;
    currentQuizIndex = 0;
    currentQuizScore = 0;
    
    document.getElementById("quiz-session-empty").classList.add("hidden");
    document.getElementById("quiz-complete-container").classList.add("hidden");
    document.getElementById("active-quiz-container").classList.remove("hidden");
    
    document.getElementById("active-quiz-title").textContent = quiz.title;
    document.getElementById("quiz-total-num").textContent = quiz.questions.length;
    
    renderActiveQuestion();
}

function renderActiveQuestion() {
    const q = currentQuizData.questions[currentQuizIndex];
    
    document.getElementById("quiz-current-num").textContent = currentQuizIndex + 1;
    document.getElementById("quiz-question-text").textContent = q.question;
    
    const progressFill = document.getElementById("quiz-session-progress");
    const pct = Math.round(((currentQuizIndex) / currentQuizData.questions.length) * 100);
    if (progressFill) progressFill.style.width = `${pct}%`;
    
    const feedbackBox = document.getElementById("quiz-feedback-box");
    if (feedbackBox) feedbackBox.classList.add("hidden");
    
    const container = document.getElementById("quiz-options-container");
    if (container) {
        container.innerHTML = q.options.map((opt, i) => `
            <button class="option-btn" data-option="${encodeURIComponent(opt)}">
                ${opt}
            </button>
        `).join('');
        
        container.querySelectorAll(".option-btn").forEach(btn => {
            btn.addEventListener("click", () => {
                const selectedOpt = decodeURIComponent(btn.getAttribute("data-option"));
                handleOptionSelect(selectedOpt, btn);
            });
        });
    }
}

function handleOptionSelect(selectedOpt, btn) {
    const q = currentQuizData.questions[currentQuizIndex];
    const allButtons = document.querySelectorAll("#quiz-options-container .option-btn");
    
    allButtons.forEach(b => b.classList.add("disabled"));
    
    const feedbackBox = document.getElementById("quiz-feedback-box");
    const feedbackTitle = document.getElementById("quiz-feedback-title");
    const correctIcon = feedbackBox.querySelector(".correct-icon");
    const incorrectIcon = feedbackBox.querySelector(".incorrect-icon");
    const explanationText = document.getElementById("quiz-feedback-explanation");
    
    feedbackBox.classList.remove("hidden");
    explanationText.textContent = q.explanation || "No explanation provided.";
    
    if (selectedOpt === q.answer) {
        btn.classList.add("correct");
        currentQuizScore++;
        feedbackTitle.textContent = "Correct Answer!";
        correctIcon.classList.remove("hidden");
        incorrectIcon.classList.add("hidden");
        showToast("Correct!", "success");
    } else {
        btn.classList.add("incorrect");
        feedbackTitle.textContent = `Incorrect. The correct answer was "${q.answer}"`;
        correctIcon.classList.add("hidden");
        incorrectIcon.classList.remove("hidden");
        showToast("Incorrect answer.", "error");
        
        allButtons.forEach(b => {
            if (b.textContent.trim() === q.answer) {
                b.classList.add("correct");
            }
        });
    }
    
    const nextBtn = document.getElementById("btn-next-question");
    if (nextBtn) {
        nextBtn.querySelector("span").textContent = currentQuizIndex === currentQuizData.questions.length - 1 ? "Finish Quiz" : "Next Question";
    }
}

async function handleNextQuizQuestion() {
    currentQuizIndex++;
    
    if (currentQuizIndex < currentQuizData.questions.length) {
        renderActiveQuestion();
    } else {
        document.getElementById("active-quiz-container").classList.add("hidden");
        document.getElementById("quiz-complete-container").classList.remove("hidden");
        
        const scoreStr = `${currentQuizScore}/${currentQuizData.questions.length}`;
        const pct = Math.round((currentQuizScore / currentQuizData.questions.length) * 100);
        
        document.getElementById("quiz-final-score").textContent = scoreStr;
        document.getElementById("quiz-final-percent").textContent = `${pct}%`;
        
        try {
            await fetch("/api/submit-quiz", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ quiz_id: currentQuizData.id, score: currentQuizScore })
            });
            showToast("Quiz score saved!", "success");
            refreshGlobalData();
        } catch (err) {
            console.error("Error submitting score:", err);
        }
    }
}

// --- Active Note Flashcard Loader ---
async function loadFlashcardsForActiveNote() {
    resetNoteFCStudio();
    
    if (!activeNoteTitle) return;
    
    try {
        const res = await fetch("/api/flashcards");
        const flashcardsList = await res.json();
        
        const targetTitle = `${activeNoteTitle} Flashcards`;
        const existingFC = flashcardsList.find(f => f.title === targetTitle);
        
        if (existingFC) {
            startFlashcardsSession(existingFC);
        }
    } catch (err) {
        console.error("Error loading note flashcards:", err);
    }
}

// --- Generate Note Flashcards ---
async function generateFlashcardsForActiveNote() {
    if (!activeNoteTitle || !activeNoteContent) {
        showToast("No active note content found.", "error");
        return;
    }
    
    const loader = document.getElementById("quiz-generator-loader");
    const loaderText = document.getElementById("gen-loader-text");
    
    if (loader) {
        loader.classList.remove("hidden");
        loaderText.textContent = "Analyzing notes & writing flashcards...";
    }
    
    const targetTitle = `${activeNoteTitle} Flashcards`;
    
    try {
        const res = await fetch("/api/generate-flashcards", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: activeNoteContent, title: targetTitle })
        });
        
        const data = await res.json();
        if (loader) loader.classList.add("hidden");
        
        if (res.ok) {
            showToast("AI Flashcards created!", "success");
            startFlashcardsSession(data);
            refreshGlobalData();
        } else {
            showToast(data.error || "Failed to generate cards.", "error");
        }
    } catch (err) {
        if (loader) loader.classList.add("hidden");
        console.error("Flashcards gen error:", err);
        showToast("Error generating cards.", "error");
    }
}

// --- Start and Render Flashcards Session ---
function startFlashcardsSession(fc) {
    currentFCData = fc;
    currentFCIndex = 0;
    
    document.getElementById("fc-session-empty").classList.add("hidden");
    document.getElementById("active-flashcards-container").classList.remove("hidden");
    
    document.getElementById("active-fc-title").textContent = fc.title;
    document.getElementById("fc-total-num").textContent = fc.cards.length;
    
    renderActiveFlashcard();
}

function renderActiveFlashcard() {
    const card = currentFCData.cards[currentFCIndex];
    
    document.getElementById("fc-current-num").textContent = currentFCIndex + 1;
    
    const element = document.getElementById("flashcard-element");
    if (element) element.classList.remove("flipped");
    
    setTimeout(() => {
        document.getElementById("fc-front-text").textContent = card.front;
        document.getElementById("fc-back-text").textContent = card.back;
    }, 150);
    
    document.getElementById("btn-fc-prev").disabled = currentFCIndex === 0;
    document.getElementById("btn-fc-next").querySelector("span").textContent = currentFCIndex === currentFCData.cards.length - 1 ? "Finish" : "Next";
}

function navigateFlashcard(direction) {
    const nextIdx = currentFCIndex + direction;
    
    if (nextIdx >= 0 && nextIdx < currentFCData.cards.length) {
        currentFCIndex = nextIdx;
        renderActiveFlashcard();
    } else if (nextIdx >= currentFCData.cards.length) {
        showToast("Flashcard deck complete!", "success");
        resetNoteFCStudio();
    }
}

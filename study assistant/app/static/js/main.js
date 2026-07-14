// ==========================================================================
// STUDYFLOW AI - CORE MAIN APPLICATION CONTROLLER
// ==========================================================================

document.addEventListener("DOMContentLoaded", () => {
    // 1. Initial State & Configuration
    initTheme();
    setupNavigation();
    setupMobileSidebar();
    refreshGlobalData();
    
    // Check if the user is on a specific hash route and switch to it
    const hash = window.location.hash;
    if (hash) {
        const tabId = `tab-${hash.substring(1)}`;
        const targetTab = document.getElementById(tabId);
        if (targetTab) {
            switchTab(tabId);
        }
    }
});

// --- Theme Management ---
function initTheme() {
    const themeToggle = document.getElementById("theme-toggle");
    if (!themeToggle) return;
    
    const savedTheme = localStorage.getItem("studyflow-theme") || "dark";
    document.documentElement.setAttribute("data-theme", savedTheme);
    updateThemeUI(savedTheme);
    
    themeToggle.addEventListener("click", () => {
        const currentTheme = document.documentElement.getAttribute("data-theme");
        const newTheme = currentTheme === "dark" ? "light" : "dark";
        document.documentElement.setAttribute("data-theme", newTheme);
        localStorage.setItem("studyflow-theme", newTheme);
        updateThemeUI(newTheme);
        showToast(`Switched to ${newTheme} mode!`, "info");
    });
}

function updateThemeUI(theme) {
    const themeText = document.querySelector(".theme-text");
    if (themeText) {
        themeText.textContent = theme === "dark" ? "Light Mode" : "Dark Mode";
    }
}

// --- SPA Tab Navigation ---
function setupNavigation() {
    const navItems = document.querySelectorAll(".nav-menu .nav-item");
    navItems.forEach(item => {
        item.addEventListener("click", (e) => {
            e.preventDefault();
            const tabId = item.getAttribute("data-tab");
            switchTab(tabId);
            
            // Close mobile menu if open
            const sidebar = document.querySelector(".sidebar");
            if (sidebar) sidebar.classList.remove("open");
        });
    });
}

function switchTab(tabId) {
    // 1. Deactivate all tabs & content panels
    document.querySelectorAll(".nav-menu .nav-item").forEach(item => {
        item.classList.remove("active");
    });
    document.querySelectorAll(".content-body .tab-panel").forEach(panel => {
        panel.classList.remove("active");
    });
    
    // 2. Activate target
    const targetLink = document.querySelector(`[data-tab="${tabId}"]`);
    const targetPanel = document.getElementById(tabId);
    
    if (targetLink && targetPanel) {
        targetLink.classList.add("active");
        targetPanel.classList.add("active");
        
        // Update browser hash silently
        const viewName = tabId.replace("tab-", "");
        window.history.pushState(null, null, `#${viewName}`);
        
        // Update header title
        const viewTitle = document.getElementById("view-title");
        if (viewTitle) {
            viewTitle.textContent = targetLink.querySelector("span").textContent;
        }
        
        // Trigger tab-specific refresh actions
        if (tabId === "tab-dashboard") {
            refreshDashboard();
            if (typeof loadPlannerTasks === "function") loadPlannerTasks();
            if (typeof loadAnalyticsData === "function") loadAnalyticsData();
        } else if (tabId === "tab-notes") {
            if (typeof loadNotesList === "function") loadNotesList();
        } else if (tabId === "tab-chat") {
            if (typeof refreshChatPDFDropdown === "function") refreshChatPDFDropdown();
        } else if (tabId === "tab-settings") {
            checkAPIKeyStatus();
        }
    }
}

// --- Mobile Navigation Handlers ---
function setupMobileSidebar() {
    const toggleBtn = document.getElementById("mobile-menu-toggle");
    const closeBtn = document.getElementById("mobile-close");
    const sidebar = document.querySelector(".sidebar");
    
    if (toggleBtn && sidebar) {
        toggleBtn.addEventListener("click", () => {
            sidebar.classList.add("open");
        });
    }
    
    if (closeBtn && sidebar) {
        closeBtn.addEventListener("click", () => {
            sidebar.classList.remove("open");
        });
    }
}

// --- Global Data Loading & Streaks ---
async function refreshGlobalData() {
    try {
        // Load Streak
        const streakRes = await fetch("/api/user-streak");
        const streakData = await streakRes.json();
        
        const streakValEl = document.getElementById("current-streak");
        const longestStreakEl = document.getElementById("longest-streak");
        const dashStreakEl = document.getElementById("dash-streak");
        
        if (streakValEl) streakValEl.textContent = streakData.current_streak || 0;
        if (longestStreakEl) longestStreakEl.textContent = streakData.longest_streak || 0;
        if (dashStreakEl) dashStreakEl.textContent = `${streakData.current_streak || 0} days`;
        
        // Refresh active dashboard data
        refreshDashboard();
        
        // Check API status
        checkAPIKeyStatus();
    } catch (err) {
        console.error("Error fetching global study data:", err);
    }
}

async function checkAPIKeyStatus() {
    try {
        const res = await fetch("/api/set-api-key");
        const data = await res.json();
        
        const badge = document.getElementById("api-status-badge");
        const dot = badge.querySelector(".badge-dot");
        const text = document.getElementById("api-status-text");
        const settingsKeyEl = document.getElementById("settings-api-key");
        const settingsEngineText = document.getElementById("settings-active-engine");
        
        if (data.has_key) {
            dot.className = "badge-dot"; // green
            if (text) text.textContent = "Gemini API Active";
            if (settingsEngineText) settingsEngineText.textContent = "Google Gemini API Mode";
        } else {
            dot.className = "badge-dot mock-mode"; // blue
            if (text) text.textContent = "Mock AI Mode";
            if (settingsEngineText) settingsEngineText.textContent = "Interactive Mock AI Engine (No Key)";
        }
    } catch (err) {
        console.error("Error setting API state indicators:", err);
    }
}

// --- Dashboard Specific Rendering ---
async function refreshDashboard() {
    try {
        const res = await fetch("/api/analytics");
        const data = await res.json();
        
        // Update stats summary count
        const notesCountEl = document.getElementById("dash-notes-count");
        const tasksCountEl = document.getElementById("dash-tasks-count");
        const quizzesCountEl = document.getElementById("dash-quizzes-count");
        
        if (notesCountEl) notesCountEl.textContent = `${data.notes_count || 0} files`;
        if (quizzesCountEl) quizzesCountEl.textContent = `${data.quizzes.length || 0} quizzes`;
        
        // Load compact planner items for today
        const plannerRes = await fetch("/api/planner");
        const tasks = await plannerRes.json();
        
        const total = tasks.length;
        const completed = tasks.filter(t => t.completed === 1).length;
        
        if (tasksCountEl) tasksCountEl.textContent = `${completed}/${total}`;
        
        const progressFill = document.getElementById("dash-planner-progress");
        if (progressFill) {
            const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
            progressFill.style.width = `${pct}%`;
        }
        
        // Render compact agenda
        const dashPlannerList = document.getElementById("dash-planner-list");
        if (dashPlannerList) {
            if (tasks.length === 0) {
                dashPlannerList.innerHTML = '<p class="empty-state">No study tasks. Add some in Study Planner!</p>';
            } else {
                dashPlannerList.innerHTML = tasks.slice(0, 4).map(t => `
                    <div class="planner-item-compact ${t.completed ? 'completed' : ''}">
                        <input type="checkbox" ${t.completed ? 'checked' : ''} onchange="handleCompactTaskToggle(${t.id}, this)">
                        <span>${t.task}</span>
                    </div>
                `).join('');
            }
        }
        
        // Render recent activities
        const timelineEl = document.getElementById("dash-timeline");
        if (timelineEl) {
            const events = data.timeline || [];
            if (events.length === 0) {
                timelineEl.innerHTML = '<p class="empty-state">No activities recorded yet.</p>';
            } else {
                timelineEl.innerHTML = events.slice(0, 5).map(e => {
                    let text = "";
                    if (e.event_type === "chat_sent") text = "Exchanged messages with AI Study Assistant";
                    else if (e.event_type === "pdf_uploaded") text = `Uploaded and summarized PDF notes: <strong>${e.details}</strong>`;
                    else if (e.event_type === "quiz_generated") text = `Generated an interactive quiz: <strong>${e.details}</strong>`;
                    else if (e.event_type === "quiz_taken") text = `Completed quiz: <strong>${e.details}</strong>`;
                    else if (e.event_type === "flashcards_generated") text = `Created custom study flashcards: <strong>${e.details}</strong>`;
                    else if (e.event_type === "task_added") text = `Added study schedule task: "${e.details}"`;
                    else if (e.event_type === "task_toggled") text = `Completed target planner task`;
                    else text = `Active study activity: ${e.event_type}`;
                    
                    const timeStr = new Date(e.timestamp + "Z").toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    
                    return `
                        <li class="activity-item">
                            <span>${text}</span>
                            <span class="time">${timeStr}</span>
                        </li>
                    `;
                }).join('');
            }
        }
    } catch (err) {
        console.error("Error refreshing dashboard components:", err);
    }
}

// Compact task checking helper
async function handleCompactTaskToggle(taskId, checkbox) {
    const completed = checkbox.checked ? 1 : 0;
    try {
        const res = await fetch(`/api/planner/${taskId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ completed })
        });
        if (res.ok) {
            checkbox.closest(".planner-item-compact").classList.toggle("completed", completed === 1);
            showToast("Planner updated!", "success");
            
            // Refresh streak UI dynamically
            const streakRes = await fetch("/api/user-streak");
            const streakData = await streakRes.json();
            const streakValEl = document.getElementById("current-streak");
            if (streakValEl) streakValEl.textContent = streakData.current_streak || 0;
            
            refreshDashboard();
        }
    } catch (err) {
        console.error("Error updating task from compact view:", err);
    }
}

// --- Save API Key Settings ---
const saveSettingsBtn = document.getElementById("btn-save-settings");
const clearSettingsBtn = document.getElementById("btn-clear-settings");

if (saveSettingsBtn) {
    saveSettingsBtn.addEventListener("click", async () => {
        const keyInput = document.getElementById("settings-api-key");
        const key = keyInput.value.trim();
        
        if (!key) {
            showToast("Please enter a valid Gemini API Key", "error");
            return;
        }
        
        try {
            const res = await fetch("/api/set-api-key", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ api_key: key })
            });
            const data = await res.json();
            if (data.status === "success") {
                showToast("Gemini API Key saved in session!", "success");
                keyInput.value = "";
                checkAPIKeyStatus();
            }
        } catch (err) {
            showToast("Failed to save settings.", "error");
        }
    });
}

if (clearSettingsBtn) {
    clearSettingsBtn.addEventListener("click", async () => {
        try {
            const res = await fetch("/api/set-api-key", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ api_key: "" })
            });
            const data = await res.json();
            if (data.status === "success") {
                showToast("Cleared API key. Using Mock AI mode.", "info");
                checkAPIKeyStatus();
            }
        } catch (err) {
            showToast("Failed to clear settings.", "error");
        }
    });
}

// --- Global Toast Notification Helper ---
function showToast(message, type = "info") {
    const toastBox = document.getElementById("toast-box");
    if (!toastBox) return;
    
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    
    let icon = "info";
    if (type === "success") icon = "check-circle";
    else if (type === "error") icon = "alert-circle";
    else if (type === "warning") icon = "alert-triangle";
    
    toast.innerHTML = `
        <i data-lucide="${icon}"></i>
        <span>${message}</span>
    `;
    
    toastBox.appendChild(toast);
    lucide.createIcons();
    
    // Auto-remove toast
    setTimeout(() => {
        toast.style.animation = "slideInRight 0.3s ease reverse";
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 3000);
}

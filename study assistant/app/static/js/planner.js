// ==========================================================================
// STUDYFLOW AI - DAILY STUDY PLANNER CONTROLLER (FOCUS QUEST BOARD)
// ==========================================================================

document.addEventListener("DOMContentLoaded", () => {
    setupPlannerInterface();
});

function setupPlannerInterface() {
    const plannerForm = document.getElementById("planner-form");
    if (!plannerForm) return;
    
    // Set default due date in form to today
    const dueInput = document.getElementById("planner-due-date");
    if (dueInput) {
        dueInput.value = new Date().toISOString().split("T")[0];
    }
    
    // Set Date subtitle in left widget
    const dateLabel = document.getElementById("current-date-label");
    if (dateLabel) {
        const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        dateLabel.textContent = new Date().toLocaleDateString(undefined, options);
    }
    
    loadPlannerTasks();
    
    plannerForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        
        const taskInput = document.getElementById("planner-task-name");
        const dateInput = document.getElementById("planner-due-date");
        const subjectInput = document.getElementById("planner-subject");
        const alarmInput = document.getElementById("planner-alarm-time");
        
        const task = taskInput.value.trim();
        const due_date = dateInput.value;
        const subject = subjectInput ? subjectInput.value : "General";
        const alarm_time = alarmInput ? alarmInput.value : "";
        
        if (!task || !due_date) return;
        
        try {
            const res = await fetch("/api/planner", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ task, due_date, subject, alarm_time })
            });
            
            if (res.ok) {
                showToast("Focus quest scheduled successfully!", "success");
                taskInput.value = "";
                if (alarmInput) alarmInput.value = "";
                if (subjectInput) subjectInput.value = "General";
                
                // Reload list and refresh streak logs
                await loadPlannerTasks();
                refreshGlobalData();
            } else {
                const data = await res.json();
                showToast(data.error || "Failed to schedule quest", "error");
            }
        } catch (err) {
            console.error("Error creating focus quest:", err);
            showToast("Network error scheduling quest.", "error");
        }
    });
}

// --- Load and Render Tasks ---
async function loadPlannerTasks() {
    const activeList = document.getElementById("planner-active-list");
    const completedList = document.getElementById("planner-completed-list");
    
    if (!activeList || !completedList) return;
    
    try {
        const res = await fetch("/api/planner");
        const tasks = await res.json();
        
        const activeTasks = tasks.filter(t => t.completed === 0);
        const completedTasks = tasks.filter(t => t.completed === 1);
        
        // Render Active Tasks
        if (activeTasks.length === 0) {
            activeList.innerHTML = '<p class="empty-state">No pending quests. Schedule one on the left to start!</p>';
        } else {
            activeList.innerHTML = activeTasks.map(t => {
                const isOverdue = new Date(t.due_date) < new Date(new Date().toDateString()) && t.completed === 0;
                const dateLabel = isOverdue ? `<span style="color:var(--accent-red);font-weight:600;">Overdue (${t.due_date})</span>` : t.due_date;
                const alarmBadge = t.alarm_time ? `
                    <span class="alarm-badge">
                        <i data-lucide="bell" style="width:12px;height:12px;display:inline-block;vertical-align:middle;margin-right:2px;"></i>
                        <span class="alarm-badge-text">Alarm at ${t.alarm_time}</span>
                    </span>
                ` : '';
                
                const subjectBadge = `
                    <span class="subject-badge ${t.subject ? t.subject.toLowerCase() : 'general'}">
                        ${t.subject || 'General'}
                    </span>
                `;
                
                return `
                    <div class="planner-item animate-slide-up" data-id="${t.id}" data-alarm="${t.alarm_time || ''}" data-subject="${t.subject || 'General'}">
                        <div class="quest-item-content">
                            <label class="task-checkbox-label">
                                <input type="checkbox" onchange="toggleTask(${t.id}, this)">
                                <span class="task-name-text">${t.task}</span>
                            </label>
                            <div class="quest-tags-row">
                                ${subjectBadge}
                                <span>${dateLabel}</span>
                                ${alarmBadge}
                            </div>
                        </div>
                        <div class="task-meta">
                            <button class="quest-play-btn" onclick="startQuestImmediately(${t.id}, '${t.subject || 'General'}', '${t.task.replace(/'/g, "\\'")}')" title="Start Focus Quest">
                                <i data-lucide="play" style="width:10px;height:10px;"></i>
                                <span>Start</span>
                            </button>
                            <button class="icon-btn btn-delete-task" onclick="deleteTask(${t.id})" title="Delete Task">
                                <i data-lucide="trash" style="width:14px;height:14px;"></i>
                            </button>
                        </div>
                    </div>
                `;
            }).join('');
        }
        
        // Render Completed Tasks
        if (completedTasks.length === 0) {
            completedList.innerHTML = '<p class="empty-state">No completed quests yet. Finish one to grow your streak!</p>';
        } else {
            completedList.innerHTML = completedTasks.map(t => {
                const subjectBadge = `
                    <span class="subject-badge ${t.subject ? t.subject.toLowerCase() : 'general'}">
                        ${t.subject || 'General'}
                    </span>
                `;
                
                return `
                    <div class="planner-item completed animate-slide-up" data-id="${t.id}">
                        <div class="quest-item-content">
                            <label class="task-checkbox-label">
                                <input type="checkbox" checked onchange="toggleTask(${t.id}, this)">
                                <span class="task-name-text">${t.task}</span>
                            </label>
                            <div class="quest-tags-row">
                                ${subjectBadge}
                                <span>Completed</span>
                            </div>
                        </div>
                        <div class="task-meta">
                            <button class="icon-btn btn-delete-task" onclick="deleteTask(${t.id})" title="Delete Task">
                                <i data-lucide="trash" style="width:14px;height:14px;"></i>
                            </button>
                        </div>
                    </div>
                `;
            }).join('');
        }
        
        lucide.createIcons();
    } catch (err) {
        console.error("Failed to load planner list:", err);
    }
}

// --- Toggle Completion ---
async function toggleTask(taskId, checkbox) {
    const completed = checkbox.checked ? 1 : 0;
    
    try {
        const res = await fetch(`/api/planner/${taskId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ completed })
        });
        
        if (res.ok) {
            showToast(completed ? "Quest checked off!" : "Quest set back to active.", "success");
            await loadPlannerTasks();
            
            // Trigger streak update check
            refreshGlobalData();
        } else {
            showToast("Failed to update task.", "error");
            checkbox.checked = !checkbox.checked; // revert
        }
    } catch (err) {
        console.error("Task toggle failed:", err);
        checkbox.checked = !checkbox.checked;
    }
}

// --- Delete Task ---
async function deleteTask(taskId) {
    if (!confirm("Are you sure you want to delete this study task?")) return;
    
    try {
        const res = await fetch(`/api/planner/${taskId}`, {
            method: "DELETE"
        });
        
        if (res.ok) {
            showToast("Quest deleted", "info");
            await loadPlannerTasks();
            refreshGlobalData();
        } else {
            showToast("Failed to delete task.", "error");
        }
    } catch (err) {
        console.error("Task deletion failed:", err);
    }
}

// --- Start Focus Quest Action ---
function startQuestImmediately(taskId, subject, taskName) {
    // 1. Play Focus Radio
    const playBtn = document.getElementById("music-play-btn");
    if (playBtn && !playBtn.classList.contains("hidden")) {
        playBtn.click();
    }
    
    // 2. Highlight card
    const card = document.querySelector(`.planner-item[data-id="${taskId}"]`);
    if (card) {
        document.querySelectorAll(".planner-item").forEach(c => c.classList.remove("focus-quest"));
        card.classList.add("focus-quest");
        
        // Auto scroll to center
        card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    
    showToast(`Focus session started: Studying ${subject}!`, "success");
}

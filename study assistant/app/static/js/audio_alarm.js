// ==========================================================================
// STUDYFLOW AI - AUDIO ENGINE (FOCUS MUSIC & SYNTHESIZED ALARMS)
// ==========================================================================

let activeMusicAudio = null;
let currentMusicChannel = "lofi";
let synthAudioContext = null;
let activeAlarmInterval = null;
let triggeredAlarms = new Set(); // Keep track of alarms rung in the current session

// Focus Music Channel Sources (Royalty-free public domain MP3 links)
const MUSIC_CHANNELS = {
    lofi: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
    deep: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3",
    chill: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3",
    noise: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-16.mp3"
};

document.addEventListener("DOMContentLoaded", () => {
    initAudioEngine();
    startAlarmClockDaemon();
});

// --- Initialization ---
function initAudioEngine() {
    // 1. Create hidden music audio element
    activeMusicAudio = new Audio();
    activeMusicAudio.loop = true;
    activeMusicAudio.volume = parseFloat(localStorage.getItem("studyflow-volume") || "0.5");
    
    // Set default channel
    setMusicChannel("lofi");
    
    // Setup Music Widget control listeners in UI
    setupMusicWidgetEvents();
    
    // Bind Settings Volume Control
    const volumeSlider = document.getElementById("settings-volume");
    if (volumeSlider) {
        volumeSlider.value = activeMusicAudio.volume;
        volumeSlider.addEventListener("input", (e) => {
            const vol = parseFloat(e.target.value);
            activeMusicAudio.volume = vol;
            localStorage.setItem("studyflow-volume", vol);
            // Update widget volume as well
            const widgetVol = document.getElementById("widget-volume");
            if (widgetVol) widgetVol.value = vol;
        });
    }
    
    // Bind audio configurations in settings
    setupAudioSettingsListeners();
}

function setupAudioSettingsListeners() {
    const muteCheckbox = document.getElementById("settings-mute-alarm");
    const ringtoneSelect = document.getElementById("settings-ringtone-type");
    
    if (muteCheckbox) {
        muteCheckbox.checked = localStorage.getItem("studyflow-mute-alarm") === "true";
        muteCheckbox.addEventListener("change", (e) => {
            localStorage.setItem("studyflow-mute-alarm", e.target.checked);
            showToast(e.target.checked ? "Alarm sounds muted" : "Alarm sounds unmuted", "info");
        });
    }
    
    if (ringtoneSelect) {
        ringtoneSelect.value = localStorage.getItem("studyflow-ringtone") || "chime";
        ringtoneSelect.addEventListener("change", (e) => {
            localStorage.setItem("studyflow-ringtone", e.target.value);
            showToast(`Alarm tone updated!`, "success");
        });
    }
}

// --- Music Controls ---
function setupMusicWidgetEvents() {
    const playBtn = document.getElementById("music-play-btn");
    const pauseBtn = document.getElementById("music-pause-btn");
    const channelSelect = document.getElementById("music-channel-select");
    const widgetVol = document.getElementById("widget-volume");
    const musicDisc = document.getElementById("music-spinning-disc");
    
    if (!playBtn) return;
    
    // Set initial volume slider
    if (widgetVol) {
        widgetVol.value = activeMusicAudio.volume;
        widgetVol.addEventListener("input", (e) => {
            const vol = parseFloat(e.target.value);
            activeMusicAudio.volume = vol;
            localStorage.setItem("studyflow-volume", vol);
            
            // Sync setting slider
            const settingsVol = document.getElementById("settings-volume");
            if (settingsVol) settingsVol.value = vol;
        });
    }
    
    playBtn.addEventListener("click", () => {
        activeMusicAudio.play().then(() => {
            playBtn.classList.add("hidden");
            pauseBtn.classList.remove("hidden");
            if (musicDisc) musicDisc.classList.add("playing");
            showToast("Focus music playing...", "success");
        }).catch(err => {
            showToast("Audio interaction required", "info");
        });
    });
    
    pauseBtn.addEventListener("click", () => {
        activeMusicAudio.pause();
        playBtn.classList.remove("hidden");
        pauseBtn.classList.add("hidden");
        if (musicDisc) musicDisc.classList.remove("playing");
    });
    
    if (channelSelect) {
        channelSelect.value = currentMusicChannel;
        channelSelect.addEventListener("change", (e) => {
            const isPlaying = !activeMusicAudio.paused;
            setMusicChannel(e.target.value);
            if (isPlaying) {
                activeMusicAudio.play();
            }
        });
    }
}

function setMusicChannel(channelKey) {
    if (!MUSIC_CHANNELS[channelKey]) return;
    currentMusicChannel = channelKey;
    activeMusicAudio.src = MUSIC_CHANNELS[channelKey];
    activeMusicAudio.load();
}

// --- Alarm Clock Polling Daemon ---
function startAlarmClockDaemon() {
    if (activeAlarmInterval) clearInterval(activeAlarmInterval);
    
    // Check every second
    activeAlarmInterval = setInterval(() => {
        const now = new Date();
        const HH = String(now.getHours()).padStart(2, '0');
        const MM = String(now.getMinutes()).padStart(2, '0');
        const currentTimeStr = `${HH}:${MM}`;
        
        // Also check if there's a digital clock in the UI to update
        const clockEl = document.getElementById("digital-clock-display");
        if (clockEl) {
            clockEl.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
        }
        
        // Query tasks from planner cards
        const alarmCards = document.querySelectorAll(".planner-item[data-alarm]");
        alarmCards.forEach(card => {
            const alarmTime = card.getAttribute("data-alarm"); // "18:30"
            const taskId = card.getAttribute("data-id");
            const isCompleted = card.classList.contains("completed");
            
            // Trigger alarm if current time matches, task isn't completed, and hasn't been triggered in this minute
            const triggerKey = `${taskId}-${currentTimeStr}`;
            if (alarmTime === currentTimeStr && !isCompleted && !triggeredAlarms.has(triggerKey)) {
                triggeredAlarms.add(triggerKey);
                triggerSubjectAlarm(card);
            }
        });
    }, 1000);
}

// --- Trigger Alarm Modal Screen ---
let alarmSoundLoop = null;

function triggerSubjectAlarm(taskCard) {
    const taskId = taskCard.getAttribute("data-id");
    const taskName = taskCard.querySelector(".task-name-text").textContent;
    const subject = taskCard.getAttribute("data-subject") || "General Study";
    
    // Update Modal contents
    const modal = document.getElementById("alarm-trigger-modal");
    const titleEl = document.getElementById("alarm-modal-subject");
    const descEl = document.getElementById("alarm-modal-quest");
    
    if (!modal) return;
    
    titleEl.textContent = subject.toUpperCase();
    titleEl.className = `subject-badge ${subject.toLowerCase()}`;
    descEl.textContent = taskName;
    
    modal.classList.remove("hidden");
    
    // Play Alarm Tone
    const ringtone = localStorage.getItem("studyflow-ringtone") || "chime";
    const muteAlarm = localStorage.getItem("studyflow-mute-alarm") === "true";
    
    if (!muteAlarm) {
        playAlarmRingtone(ringtone);
    }
    
    // Setup Modal Buttons
    const btnStart = document.getElementById("alarm-btn-start-quest");
    const btnSnooze = document.getElementById("alarm-btn-snooze");
    const btnDismiss = document.getElementById("alarm-btn-dismiss");
    
    btnStart.onclick = () => {
        stopAlarmRingtone();
        modal.classList.add("hidden");
        
        // Start study music
        const playBtn = document.getElementById("music-play-btn");
        if (playBtn) playBtn.click();
        
        // Switch tab to planner to view focus card
        switchTab("tab-planner");
        
        // Highlight active card
        taskCard.classList.add("focus-quest");
        showToast(`Focus Quest Started: ${subject}`, "success");
    };
    
    btnSnooze.onclick = () => {
        stopAlarmRingtone();
        modal.classList.add("hidden");
        
        // Reschedule alarm 5 mins later
        const now = new Date();
        now.setMinutes(now.getMinutes() + 5);
        const HH = String(now.getHours()).padStart(2, '0');
        const MM = String(now.getMinutes()).padStart(2, '0');
        const newTime = `${HH}:${MM}`;
        
        taskCard.setAttribute("data-alarm", newTime);
        const alarmIconText = taskCard.querySelector(".alarm-badge-text");
        if (alarmIconText) alarmIconText.textContent = `Alarm at ${newTime}`;
        
        showToast("Alarm snoozed for 5 minutes.", "info");
    };
    
    btnDismiss.onclick = () => {
        stopAlarmRingtone();
        modal.classList.add("hidden");
    };
}

// --- Synthesized Audio Tones (Web Audio API) ---
function playAlarmRingtone(type) {
    stopAlarmRingtone();
    
    if (!synthAudioContext) {
        synthAudioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    
    let step = 0;
    const intervalMs = type === "pulse" ? 600 : 350;
    
    alarmSoundLoop = setInterval(() => {
        if (!synthAudioContext) return;
        
        const osc = synthAudioContext.createOscillator();
        const gain = synthAudioContext.createGain();
        
        osc.connect(gain);
        gain.connect(synthAudioContext.destination);
        
        const now = synthAudioContext.currentTime;
        
        if (type === "beep") {
            // Triple beep alert
            osc.type = "sine";
            osc.frequency.setValueAtTime(880, now); // A5 note
            gain.gain.setValueAtTime(0.3, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
            osc.start(now);
            osc.stop(now + 0.18);
        } 
        else if (type === "pulse") {
            // Low synth pulse alarm
            osc.type = "triangle";
            osc.frequency.setValueAtTime(220, now); // A3 note
            gain.gain.setValueAtTime(0.5, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
            osc.start(now);
            osc.stop(now + 0.5);
        } 
        else {
            // Elegant chime sequence (default)
            const chimeNotes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
            const freq = chimeNotes[step % chimeNotes.length];
            
            osc.type = "sine";
            osc.frequency.setValueAtTime(freq, now);
            gain.gain.setValueAtTime(0.4, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
            osc.start(now);
            osc.stop(now + 0.35);
            
            step++;
        }
    }, intervalMs);
}

function stopAlarmRingtone() {
    if (alarmSoundLoop) {
        clearInterval(alarmSoundLoop);
        alarmSoundLoop = null;
    }
}

// Settings Alarm Ringtone Preview function
function testAlarmAudioOutput() {
    const ringtone = document.getElementById("settings-ringtone-type").value;
    playAlarmRingtone(ringtone);
    setTimeout(() => {
        stopAlarmRingtone();
    }, 1500);
}

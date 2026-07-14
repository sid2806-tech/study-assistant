// ==========================================================================
// STUDYFLOW AI - GRAPHICAL ANALYTICS CONTROLLER (DYNAMIC SVG CHART)
// ==========================================================================

document.addEventListener("DOMContentLoaded", () => {
    // If analytics tab is active directly on load
    if (window.location.hash === "#analytics") {
        loadAnalyticsData();
    }
});

async function loadAnalyticsData() {
    const metricChats = document.getElementById("metric-chats");
    const metricNotes = document.getElementById("metric-notes");
    const metricQuizzes = document.getElementById("metric-quizzes");
    const metricFC = document.getElementById("metric-fc");
    const metricPlannerPct = document.getElementById("metric-planner-pct");
    const tableBody = document.getElementById("analytics-table-body");
    
    try {
        const res = await fetch("/api/analytics");
        const data = await res.json();
        
        // 1. Populate Numeric Metrics if they exist
        if (metricChats) metricChats.textContent = data.chats_count || 0;
        if (metricNotes) metricNotes.textContent = data.notes_count || 0;
        if (metricQuizzes) metricQuizzes.textContent = data.quizzes.length || 0;
        if (metricFC) metricFC.textContent = data.fc_count || 0;
        
        // Calculate Planner percentage
        if (metricPlannerPct) {
            const totalTasks = data.planner.total;
            const completedTasks = data.planner.completed;
            const pct = totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);
            metricPlannerPct.textContent = `${pct}%`;
        }
        
        // 2. Draw SVG Chart for Quiz Scores (always draw if container is present)
        drawQuizPerformanceChart(data.quizzes || []);
        
        // 3. Populate Event History Table if present
        if (tableBody) {
            if (data.timeline && data.timeline.length > 0) {
                tableBody.innerHTML = data.timeline.map(event => {
                    let name = "";
                    let desc = event.details || "";
                    
                    if (event.event_type === "chat_sent") {
                        name = "AI Chat Assistant Message";
                        desc = "Exchanged study queries with AI";
                    } else if (event.event_type === "pdf_uploaded") {
                        name = "PDF Material Uploaded";
                        desc = `Uploaded file "${desc}"`;
                    } else if (event.event_type === "quiz_generated") {
                        name = "AI Quiz Created";
                        desc = `Generated quiz: ${desc}`;
                    } else if (event.event_type === "quiz_taken") {
                        name = "Quiz Attempt Completed";
                        desc = `Scored ${desc}`;
                    } else if (event.event_type === "flashcards_generated") {
                        name = "Flashcard Set Generated";
                        desc = `Topic: ${desc}`;
                    } else if (event.event_type === "task_added") {
                        name = "Planner Task Created";
                    } else if (event.event_type === "task_toggled") {
                        name = "Task Status Updated";
                    } else if (event.event_type === "streak_updated") {
                        name = "Daily Streak Counter Updated";
                    } else {
                        name = event.event_type.replace('_', ' ').toUpperCase();
                    }
                    
                    const time = new Date(event.timestamp + "Z").toLocaleString();
                    
                    return `
                        <tr>
                            <td><strong>${name}</strong></td>
                            <td>${desc}</td>
                            <td>${time}</td>
                        </tr>
                    `;
                }).join('');
            } else {
                tableBody.innerHTML = `
                    <tr>
                        <td colspan="3" class="center-text">No activity history recorded yet. Complete some study planner tasks or quizzes!</td>
                    </tr>
                `;
            }
        }
        
    } catch (err) {
        console.error("Failed to load analytics dashboard data:", err);
    }
}

// Draw a beautiful glassmorphic SVG line chart
function drawQuizPerformanceChart(quizzes) {
    const svg = document.getElementById("quiz-performance-svg");
    if (!svg) return;
    
    // Clear existing SVG
    svg.innerHTML = "";
    
    // Filter quizzes that have scores
    const scoredQuizzes = quizzes.filter(q => q.score !== null).slice(-6); // Last 6 quiz scores
    
    if (scoredQuizzes.length === 0) {
        svg.innerHTML = `
            <text x="250" y="100" text-anchor="middle" fill="var(--text-secondary)" font-size="14">
                Take AI quizzes to plot your score performance graph.
            </text>
        `;
        return;
    }
    
    // Chart geometry dimensions
    const width = 440;
    const height = 140;
    const paddingLeft = 40;
    const paddingBottom = 30;
    const paddingTop = 20;
    const paddingRight = 20;
    
    const chartWidth = width - paddingLeft - paddingRight;
    const chartHeight = height - paddingTop - paddingBottom;
    
    // Draw Y Axis gridlines (from score 0 to 5)
    for (let i = 0; i <= 5; i++) {
        const y = paddingTop + chartHeight - (i / 5) * chartHeight;
        
        // Line
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", paddingLeft);
        line.setAttribute("y1", y);
        line.setAttribute("x2", width - paddingRight);
        line.setAttribute("y2", y);
        line.setAttribute("stroke", "var(--border-color)");
        line.setAttribute("stroke-dasharray", "4,4");
        svg.appendChild(line);
        
        // Text label
        const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
        text.setAttribute("x", paddingLeft - 10);
        text.setAttribute("y", y + 4);
        text.setAttribute("text-anchor", "end");
        text.setAttribute("fill", "var(--text-muted)");
        text.setAttribute("font-size", "10");
        text.textContent = `${i * 20}%`;
        svg.appendChild(text);
    }
    
    // Generate data points
    const points = scoredQuizzes.map((q, idx) => {
        // Distribute X evenly
        const x = paddingLeft + (idx / Math.max(1, scoredQuizzes.length - 1)) * chartWidth;
        // Y proportional to score/5
        const maxScore = q.questions ? q.questions.length : 5;
        const scoreRatio = maxScore > 0 ? (q.score / maxScore) : 0;
        const y = paddingTop + chartHeight - scoreRatio * chartHeight;
        return { x, y, title: q.title, score: `${q.score}/${maxScore}` };
    });
    
    // Draw connecting path (line chart)
    if (points.length > 1) {
        let pathD = `M ${points[0].x} ${points[0].y}`;
        for (let i = 1; i < points.length; i++) {
            pathD += ` L ${points[i].x} ${points[i].y}`;
        }
        
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", pathD);
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", "url(#chart-glow-grad)");
        path.setAttribute("stroke-width", "3");
        path.setAttribute("stroke-linecap", "round");
        path.setAttribute("stroke-linejoin", "round");
        svg.appendChild(path);
        
        // Glow gradient definition
        const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
        defs.innerHTML = `
            <linearGradient id="chart-glow-grad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="var(--accent-indigo)" />
                <stop offset="100%" stop-color="var(--accent-purple)" />
            </linearGradient>
        `;
        svg.appendChild(defs);
    }
    
    // Draw dots and text tags
    points.forEach((p, idx) => {
        // Circular point dot
        const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        circle.setAttribute("cx", p.x);
        circle.setAttribute("cy", p.y);
        circle.setAttribute("r", "5");
        circle.setAttribute("fill", "var(--accent-purple)");
        circle.setAttribute("stroke", "var(--bg-primary)");
        circle.setAttribute("stroke-width", "2");
        
        // Tooltip score label on top of point
        const scoreLabel = document.createElementNS("http://www.w3.org/2000/svg", "text");
        scoreLabel.setAttribute("x", p.x);
        scoreLabel.setAttribute("y", p.y - 10);
        scoreLabel.setAttribute("text-anchor", "middle");
        scoreLabel.setAttribute("fill", "var(--text-primary)");
        scoreLabel.setAttribute("font-size", "9");
        scoreLabel.setAttribute("font-weight", "600");
        scoreLabel.textContent = p.score;
        
        // X-axis label (index or short title)
        const xLabel = document.createElementNS("http://www.w3.org/2000/svg", "text");
        xLabel.setAttribute("x", p.x);
        xLabel.setAttribute("y", height - 5);
        xLabel.setAttribute("text-anchor", "middle");
        xLabel.setAttribute("fill", "var(--text-muted)");
        xLabel.setAttribute("font-size", "9");
        
        // Truncate title
        const shortTitle = p.title.length > 8 ? p.title.substring(0, 7) + ".." : p.title;
        xLabel.textContent = shortTitle;
        
        svg.appendChild(circle);
        svg.appendChild(scoreLabel);
        svg.appendChild(xLabel);
    });
}

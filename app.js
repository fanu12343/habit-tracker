// ==========================================================================
// Aura Habits / Consistency Forge - Application Logic
// ==========================================================================

// --- Default Habits Configuration ---
const DEFAULT_HABITS = [
    {
        id: 'prayer',
        title: 'Pray 5 Times Daily',
        description: 'Complete the five daily prayers (Fajr, Dhuhr, Asr, Maghrib, Isha).',
        icon: 'activity',
        type: 'prayer',
        isSystem: true
    },
    {
        id: 'workout',
        title: 'Fitness & Workout',
        description: 'Physical activity to keep health in check (30+ minutes).',
        icon: 'heart',
        type: 'fitness',
        isSystem: true
    },
    {
        id: 'data-prep',
        title: 'Data Analyst Skill Prep',
        description: 'Build SQL, Python, PowerBI, stats skills or work on portfolio.',
        icon: 'code',
        type: 'data-prep',
        isSystem: true
    },
    {
        id: 'communication',
        title: 'Communication Training',
        description: 'Mock interviews, reading aloud, or public speaking practice.',
        icon: 'users',
        type: 'communication',
        isSystem: true
    },
    {
        id: 'job-search',
        title: 'Job Search & Outreach',
        description: 'Apply for roles, refine resume, or connect on LinkedIn.',
        icon: 'briefcase',
        type: 'job-search',
        isSystem: true
    }
];

// --- Application State ---
let state = {
    currentDate: getLocalDateString(new Date()),
    habits: [],
    logs: {} // Keyed by YYYY-MM-DD
};

// ==========================================================================
// Core Utilities
// ==========================================================================

// Safely generate local date string (YYYY-MM-DD) avoiding timezone shifts
function getLocalDateString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// Convert a YYYY-MM-DD string back into a friendly text display
function formatFriendlyDate(dateStr) {
    const parts = dateStr.split('-');
    const date = new Date(parts[0], parts[1] - 1, parts[2]);
    const options = { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' };
    return date.toLocaleDateString('en-US', options);
}

// Check if a date string is today
function isDateToday(dateStr) {
    return dateStr === getLocalDateString(new Date());
}

// Parse date string
function parseDate(dateStr) {
    const parts = dateStr.split('-');
    return new Date(parts[0], parts[1] - 1, parts[2]);
}

// Send Toast Alerts
function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    let iconName = 'check-circle';
    if (type === 'warning') iconName = 'alert-triangle';
    if (type === 'error') iconName = 'x-circle';
    
    toast.innerHTML = `<i data-lucide="${iconName}"></i> <span>${message}</span>`;
    container.appendChild(toast);
    
    lucide.createIcons({ attrs: { class: 'toast-icon' } });
    
    setTimeout(() => {
        toast.style.animation = 'fadeIn 0.3s ease reverse forwards';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// ==========================================================================
// Auth Helpers
// ==========================================================================
function getToken() { return localStorage.getItem('cf_token'); }
function getEmail() { return localStorage.getItem('cf_email') || 'User'; }
function authHeaders() { return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getToken() }; }

function logout() {
    localStorage.removeItem('cf_token');
    localStorage.removeItem('cf_email');
    window.location.href = '/auth.html';
}

// ==========================================================================
// API-Based Storage Handlers
// ==========================================================================
async function loadStateFromStorage() {
    try {
        const res = await fetch('/api/data', { headers: authHeaders() });
        if (res.status === 401) { logout(); return; }
        if (!res.ok) throw new Error('Server error');
        const data = await res.json();
        state.habits = (data.habits && data.habits.length > 0) ? data.habits : [...DEFAULT_HABITS];
        state.logs = data.logs || {};
    } catch (e) {
        console.error('Error loading state from server:', e);
        showToast('Error loading saved progress.', 'error');
        state.habits = [...DEFAULT_HABITS];
        state.logs = {};
    }
}

// Debounced auto-save to avoid hammering the server on rapid toggles
let _saveTimer = null;
function saveStateToStorage() {
    clearTimeout(_saveTimer);
    _saveTimer = setTimeout(async () => {
        try {
            const res = await fetch('/api/data', {
                method: 'POST',
                headers: authHeaders(),
                body: JSON.stringify({ habits: state.habits, logs: state.logs })
            });
            if (res.status === 401) logout();
        } catch (e) {
            console.error('Error saving state to server:', e);
            showToast('Could not save. Check connection.', 'error');
        }
    }, 600);
}

// Initialize logs structure for a specific date if it doesn't exist
function initLogForDate(dateStr) {
    if (!state.logs[dateStr]) {
        state.logs[dateStr] = {
            completedHabits: {},
            customData: {}
        };
    }
    
    // Ensure all active habits have a schema in the customData object
    state.habits.forEach(habit => {
        if (state.logs[dateStr].completedHabits[habit.id] === undefined) {
            state.logs[dateStr].completedHabits[habit.id] = false;
        }
        
        if (!state.logs[dateStr].customData[habit.id]) {
            if (habit.type === 'prayer') {
                state.logs[dateStr].customData[habit.id] = { fajr: false, dhuhr: false, asr: false, maghrib: false, isha: false };
            } else if (habit.type === 'fitness') {
                state.logs[dateStr].customData[habit.id] = { duration: 30, type: 'Strength' };
            } else if (habit.type === 'data-prep') {
                state.logs[dateStr].customData[habit.id] = { sql: false, python: false, bi: false, stats: false, portfolio: false, notes: '' };
            } else if (habit.type === 'communication') {
                state.logs[dateStr].customData[habit.id] = { mock: false, readAloud: false, record: false };
            } else if (habit.type === 'job-search') {
                state.logs[dateStr].customData[habit.id] = { appliedCount: 0, refinedResume: false, linkedinMsg: false };
            } else {
                state.logs[dateStr].customData[habit.id] = {};
            }
        }
    });
}

// Calculate the completion rate for a given date (returns percentage 0-100)
function getCompletionRateForDate(dateStr) {
    if (!state.logs[dateStr]) return 0;
    
    const dayLog = state.logs[dateStr];
    const activeHabitIds = state.habits.map(h => h.id);
    
    if (activeHabitIds.length === 0) return 0;
    
    let completedCount = 0;
    activeHabitIds.forEach(id => {
        if (dayLog.completedHabits[id] === true) {
            completedCount++;
        }
    });
    
    return Math.round((completedCount / activeHabitIds.length) * 100);
}

// ==========================================================================
// Statistics & Insights Engine
// ==========================================================================

// Calculate consistency streaks (completing at least 60% of active habits counts as consistent)
function calculateStreaks() {
    const dates = Object.keys(state.logs).sort();
    if (dates.length === 0) return { current: 0, best: 0 };
    
    const threshold = 50; // Need to complete at least 50% of habits to keep streak alive
    
    let bestStreak = 0;
    let currentStreak = 0;
    let runningStreak = 0;
    
    // Build a chronological mapping of completions
    const streakMap = {};
    dates.forEach(date => {
        streakMap[date] = getCompletionRateForDate(date) >= threshold;
    });
    
    // Sort dates to walk step-by-step
    const todayStr = getLocalDateString(new Date());
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = getLocalDateString(yesterday);
    
    let checkDate = new Date();
    // Start tracing back from today or yesterday
    let traceStr = getLocalDateString(checkDate);
    
    // If today hasn't met the goal, check if yesterday did to keep streak alive
    if (!streakMap[traceStr] && streakMap[yesterdayStr]) {
        checkDate.setDate(checkDate.getDate() - 1);
        traceStr = getLocalDateString(checkDate);
    }
    
    // Walk backwards to find current streak
    while (true) {
        if (streakMap[traceStr] === true) {
            currentStreak++;
            checkDate.setDate(checkDate.getDate() - 1);
            traceStr = getLocalDateString(checkDate);
        } else {
            break;
        }
    }
    
    // Walk forward chronologically to find the historical best streak
    let tempStreak = 0;
    // Calculate the start date of logs up to today
    const dateObjects = dates.map(d => parseDate(d));
    if (dateObjects.length > 0) {
        const minDate = new Date(Math.min(...dateObjects));
        const maxDate = new Date(); // Walk up to today
        
        let walkDate = new Date(minDate);
        while (walkDate <= maxDate) {
            const walkStr = getLocalDateString(walkDate);
            if (streakMap[walkStr] === true) {
                tempStreak++;
                if (tempStreak > bestStreak) {
                    bestStreak = tempStreak;
                }
            } else {
                tempStreak = 0;
            }
            walkDate.setDate(walkDate.getDate() + 1);
        }
    }
    
    // Ensure best streak is at least current streak
    if (currentStreak > bestStreak) {
        bestStreak = currentStreak;
    }
    
    return { current: currentStreak, best: bestStreak };
}

// Calculate weekly compliance relative to last week
function calculateWeeklyCompliance() {
    const today = new Date();
    let currentWeekCompletions = 0;
    let currentWeekDays = 0;
    let prevWeekCompletions = 0;
    let prevWeekDays = 0;
    
    for (let i = 0; i < 7; i++) {
        const dCurrent = new Date();
        dCurrent.setDate(today.getDate() - i);
        const rateCurrent = getCompletionRateForDate(getLocalDateString(dCurrent));
        currentWeekCompletions += rateCurrent;
        currentWeekDays++;
        
        const dPrev = new Date();
        dPrev.setDate(today.getDate() - 7 - i);
        const ratePrev = getCompletionRateForDate(getLocalDateString(dPrev));
        prevWeekCompletions += ratePrev;
        prevWeekDays++;
    }
    
    const curAverage = Math.round(currentWeekCompletions / currentWeekDays);
    const prevAverage = Math.round(prevWeekCompletions / prevWeekDays);
    const diff = curAverage - prevAverage;
    
    return {
        currentAvg: curAverage,
        prevAvg: prevAverage,
        diff: diff
    };
}

// Calculate monthly adherence
function calculateMonthlyAdherence() {
    const today = new Date();
    let completions = 0;
    let loggedDays = 0;
    
    for (let i = 0; i < 30; i++) {
        const d = new Date();
        d.setDate(today.getDate() - i);
        const rate = getCompletionRateForDate(getLocalDateString(d));
        completions += rate;
        loggedDays++;
    }
    
    return Math.round(completions / loggedDays);
}

// Refresh stats counters in UI
function refreshStatsUI() {
    const streaks = calculateStreaks();
    document.getElementById('current-streak-val').textContent = streaks.current;
    document.getElementById('best-streak-val').textContent = streaks.best;
    
    // Today progress ring
    const todayStr = getLocalDateString(new Date());
    initLogForDate(todayStr);
    const todayRate = getCompletionRateForDate(todayStr);
    
    // Update Ring Stroke
    const ringCircle = document.getElementById('today-progress-ring');
    const radius = ringCircle.r.baseVal.value;
    const circumference = radius * 2 * Math.PI;
    ringCircle.style.strokeDasharray = `${circumference} ${circumference}`;
    const offset = circumference - (todayRate / 100) * circumference;
    ringCircle.style.strokeDashoffset = offset;
    
    document.getElementById('today-progress-percentage').textContent = `${todayRate}%`;
    
    // Fractional completed count
    const completedCount = state.habits.filter(h => state.logs[todayStr].completedHabits[h.id] === true).length;
    document.getElementById('today-completed-fraction').textContent = `${completedCount}/${state.habits.length}`;
    
    // Weekly compliance
    const weeklyData = calculateWeeklyCompliance();
    document.getElementById('weekly-compliance-val').textContent = `${weeklyData.currentAvg}%`;
    
    const diffLabel = document.getElementById('weekly-diff-label');
    if (weeklyData.diff >= 0) {
        diffLabel.className = 'mini-trend-indicator positive';
        diffLabel.innerHTML = `<i data-lucide="trending-up"></i> +${weeklyData.diff}% vs last week`;
    } else {
        diffLabel.className = 'mini-trend-indicator negative';
        diffLabel.innerHTML = `<i data-lucide="trending-down"></i> ${weeklyData.diff}% vs last week`;
    }
    
    // Monthly Adherence
    const monthlyRate = calculateMonthlyAdherence();
    document.getElementById('monthly-adherence-val').textContent = `${monthlyRate}%`;
    document.getElementById('monthly-adherence-bar').style.width = `${monthlyRate}%`;
    
    // Footer overall rate
    const allDates = Object.keys(state.logs);
    let totalOverallRate = 0;
    if (allDates.length > 0) {
        const sum = allDates.reduce((acc, date) => acc + getCompletionRateForDate(date), 0);
        totalOverallRate = Math.round(sum / allDates.length);
    }
    document.getElementById('overall-rate-footer').textContent = `${totalOverallRate}%`;
    
    lucide.createIcons();
}

// ==========================================================================
// Custom SVG Chart Renderers
// ==========================================================================

// Renders a smooth line chart for the last 7 days of logs
function renderWeeklyChart() {
    const container = document.getElementById('weekly-chart-container');
    container.innerHTML = ''; // Clear container
    
    const width = container.clientWidth || 400;
    const height = container.clientHeight || 180;
    const paddingLeft = 35;
    const paddingRight = 15;
    const paddingTop = 15;
    const paddingBottom = 25;
    
    const chartWidth = width - paddingLeft - paddingRight;
    const chartHeight = height - paddingTop - paddingBottom;
    
    // Fetch last 7 days of data
    const last7Days = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
        const date = new Date(today);
        date.setDate(today.getDate() - i);
        const dateStr = getLocalDateString(date);
        
        // Short day label e.g., "Mon"
        const label = date.toLocaleDateString('en-US', { weekday: 'short' });
        const completion = getCompletionRateForDate(dateStr);
        last7Days.push({ label, value: completion, dateStr });
    }
    
    // Create SVG element
    const svgNamespace = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNamespace, "svg");
    svg.setAttribute("class", "chart-svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    
    // Add linear gradient for area fill
    const defs = document.createElementNS(svgNamespace, "defs");
    const gradient = document.createElementNS(svgNamespace, "linearGradient");
    gradient.setAttribute("id", "chart-gradient");
    gradient.setAttribute("x1", "0");
    gradient.setAttribute("y1", "0");
    gradient.setAttribute("x2", "0");
    gradient.setAttribute("y2", "1");
    
    const stop1 = document.createElementNS(svgNamespace, "stop");
    stop1.setAttribute("offset", "0%");
    stop1.setAttribute("stop-color", "var(--color-primary)");
    stop1.setAttribute("stop-opacity", "0.4");
    
    const stop2 = document.createElementNS(svgNamespace, "stop");
    stop2.setAttribute("offset", "100%");
    stop2.setAttribute("stop-color", "var(--color-primary)");
    stop2.setAttribute("stop-opacity", "0");
    
    gradient.appendChild(stop1);
    gradient.appendChild(stop2);
    defs.appendChild(gradient);
    svg.appendChild(defs);
    
    // Draw Y-Axis grids & labels (0%, 50%, 100%)
    const yGridValues = [0, 50, 100];
    yGridValues.forEach(val => {
        const y = paddingTop + chartHeight - (val / 100) * chartHeight;
        
        // Grid Line
        const line = document.createElementNS(svgNamespace, "line");
        line.setAttribute("class", "chart-grid-line");
        line.setAttribute("x1", paddingLeft);
        line.setAttribute("y1", y);
        line.setAttribute("x2", width - paddingRight);
        line.setAttribute("y2", y);
        svg.appendChild(line);
        
        // Label
        const text = document.createElementNS(svgNamespace, "text");
        text.setAttribute("class", "chart-text-y");
        text.setAttribute("x", paddingLeft - 8);
        text.setAttribute("y", y + 3);
        text.textContent = `${val}%`;
        svg.appendChild(text);
    });
    
    // Calculate points coordinates
    const points = [];
    const stepX = chartWidth / 6;
    
    last7Days.forEach((day, index) => {
        const x = paddingLeft + index * stepX;
        const y = paddingTop + chartHeight - (day.value / 100) * chartHeight;
        points.push({ x, y, ...day });
    });
    
    // Create fill area path
    if (points.length > 0) {
        let areaPathStr = `M ${points[0].x} ${paddingTop + chartHeight} `;
        let linePathStr = `M ${points[0].x} ${points[0].y} `;
        
        // Build smooth line with bezier curve or straight segments
        // We'll use simple line segments first to ensure clean plotting
        for (let i = 1; i < points.length; i++) {
            linePathStr += `L ${points[i].x} ${points[i].y} `;
        }
        
        areaPathStr += linePathStr.substring(2); // Skip initial M
        areaPathStr += `L ${points[points.length - 1].x} ${paddingTop + chartHeight} Z`;
        
        // Draw Area Fill
        const areaPath = document.createElementNS(svgNamespace, "path");
        areaPath.setAttribute("class", "chart-area");
        areaPath.setAttribute("d", areaPathStr);
        svg.appendChild(areaPath);
        
        // Draw Line Path
        const linePath = document.createElementNS(svgNamespace, "path");
        linePath.setAttribute("class", "chart-line");
        linePath.setAttribute("d", linePathStr);
        svg.appendChild(linePath);
        
        // Draw interactive nodes and X-Axis labels
        points.forEach(pt => {
            // X-Axis text
            const text = document.createElementNS(svgNamespace, "text");
            text.setAttribute("class", "chart-text-x");
            text.setAttribute("x", pt.x);
            text.setAttribute("y", height - 5);
            text.textContent = pt.label;
            svg.appendChild(text);
            
            // Dot Node
            const dot = document.createElementNS(svgNamespace, "circle");
            dot.setAttribute("class", "chart-dot");
            dot.setAttribute("cx", pt.x);
            dot.setAttribute("cy", pt.y);
            dot.setAttribute("r", "5");
            dot.setAttribute("title", `${pt.label}: ${pt.value}%`);
            
            // Interaction click: Switch view to this date!
            dot.addEventListener('click', () => {
                selectDate(pt.dateStr);
                showToast(`Switched view to ${formatFriendlyDate(pt.dateStr)}`);
            });
            svg.appendChild(dot);
        });
    }
    
    container.appendChild(svg);
}

// Calculate monthly consistency score
function getMonthlyConsistencyScore(year, month) {
    const today = new Date();
    const todayStr = getLocalDateString(today);
    const lastDayOfMonth = new Date(year, month + 1, 0).getDate();
    
    let totalRate = 0;
    let countedDays = 0;
    
    for (let day = 1; day <= lastDayOfMonth; day++) {
        const date = new Date(year, month, day);
        const dateStr = getLocalDateString(date);
        
        // Only count days up to today
        if (dateStr <= todayStr) {
            totalRate += getCompletionRateForDate(dateStr);
            countedDays++;
        }
    }
    
    if (countedDays === 0) return 0;
    return Math.round(totalRate / countedDays);
}

// Renders the monthly contribution calendars
// resetToCurrentMonth: true when switching tabs (always show current month),
//                      false when user changes the dropdown (keep their selection)
function renderContributionHeatmap(resetToCurrentMonth = true) {
    const container = document.getElementById('monthly-heatmaps-container');
    if (!container) return;
    container.innerHTML = ''; // Clear container
    
    const today = new Date();
    
    // App start date: June 2026 — don't show months before this
    const appStartYear = 2026;
    const appStartMonth = 5; // 0-indexed, 5 = June
    
    // Generate months from June 2026 up to the current month
    const months = [];
    let walkYear = appStartYear;
    let walkMonth = appStartMonth;
    while (walkYear < today.getFullYear() || (walkYear === today.getFullYear() && walkMonth <= today.getMonth())) {
        months.push({ year: walkYear, month: walkMonth });
        walkMonth++;
        if (walkMonth > 11) {
            walkMonth = 0;
            walkYear++;
        }
    }
    
    // Current month key for default selection
    const currentMonthKey = `${today.getFullYear()}-${today.getMonth()}`;
    
    // Populate the month selector dropdown
    const monthSelect = document.getElementById('heatmap-month-select');
    if (monthSelect) {
        const previousValue = monthSelect.value;
        monthSelect.innerHTML = '';
        
        // Month options (newest first for easy selection)
        [...months].reverse().forEach(({ year, month }) => {
            const opt = document.createElement('option');
            opt.value = `${year}-${month}`;
            const dateObj = new Date(year, month, 1);
            opt.textContent = dateObj.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
            monthSelect.appendChild(opt);
        });
        
        // When switching tabs, always reset to current month
        // When user changes dropdown, keep their selection
        if (!resetToCurrentMonth && previousValue && monthSelect.querySelector(`option[value="${previousValue}"]`)) {
            monthSelect.value = previousValue;
        } else {
            monthSelect.value = currentMonthKey;
        }
    }
    
    // Render only the selected month
    const selectedValue = monthSelect ? monthSelect.value : currentMonthKey;
    const [selYear, selMonth] = selectedValue.split('-').map(Number);
    const monthsToRender = months.filter(m => m.year === selYear && m.month === selMonth);
    
    monthsToRender.forEach(({ year, month }) => {
        const card = document.createElement('div');
        card.className = 'monthly-heatmap-card';
        
        // Month name
        const dateObj = new Date(year, month, 1);
        const monthName = dateObj.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
        
        // Month score
        const score = getMonthlyConsistencyScore(year, month);
        
        let scoreClass = 'low';
        if (score >= 80) scoreClass = 'high';
        else if (score >= 50) scoreClass = 'med';
        
        // Header HTML
        const headerHTML = `
            <div class="monthly-heatmap-header">
                <span class="monthly-heatmap-title">${monthName}</span>
                <span class="monthly-heatmap-score ${scoreClass}">${score}% Score</span>
            </div>
        `;
        
        // Weekday labels
        const weekdaysHTML = `
            <div class="monthly-heatmap-weekdays">
                <span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span>
            </div>
        `;
        
        card.innerHTML = headerHTML + weekdaysHTML;
        
        // Grid element
        const grid = document.createElement('div');
        grid.className = 'monthly-heatmap-grid';
        
        // 1st Day weekday offset
        const firstDayWeekday = new Date(year, month, 1).getDay();
        for (let i = 0; i < firstDayWeekday; i++) {
            const emptyCell = document.createElement('div');
            emptyCell.className = 'monthly-heatmap-cell empty';
            grid.appendChild(emptyCell);
        }
        
        // Days cells
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        for (let day = 1; day <= daysInMonth; day++) {
            const walkDate = new Date(year, month, day);
            const dateStr = getLocalDateString(walkDate);
            
            const cell = document.createElement('div');
            cell.className = 'monthly-heatmap-cell';
            
            if (walkDate > today) {
                cell.className += ' color-level-0';
                cell.style.opacity = '0.15';
                cell.style.pointerEvents = 'none';
            } else {
                const completion = getCompletionRateForDate(dateStr);
                let colorLevel = 0;
                
                if (completion > 0) {
                    if (completion <= 25) colorLevel = 1;
                    else if (completion <= 50) colorLevel = 2;
                    else if (completion <= 75) colorLevel = 3;
                    else colorLevel = 4;
                }
                
                cell.className += ` color-level-${colorLevel}`;
                
                const totalHabits = state.habits.length;
                const completedCount = state.logs[dateStr] ? state.habits.filter(h => state.logs[dateStr].completedHabits[h.id] === true).length : 0;
                
                const friendlyDate = walkDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                cell.setAttribute('data-tooltip', `${friendlyDate}: ${completion}% (${completedCount}/${totalHabits} completed)`);
                
                // Click handler to load dashboard view
                cell.addEventListener('click', () => {
                    document.getElementById('nav-dashboard-btn').click();
                    selectDate(dateStr);
                    showToast(`Loaded details for: ${friendlyDate}`);
                });
            }
            grid.appendChild(cell);
        }
        
        card.appendChild(grid);
        container.appendChild(card);
    });
}

// Initialize the month selector change listener (called once during init)
function initHeatmapMonthSelector() {
    const monthSelect = document.getElementById('heatmap-month-select');
    if (monthSelect) {
        monthSelect.addEventListener('change', () => {
            renderContributionHeatmap(false);
        });
    }
}

// Renders the historic completion ratios for the detailed analytics panel
function renderAnalyticsRatios() {
    const container = document.getElementById('habit-ratio-bars-container');
    container.innerHTML = '';
    
    const dates = Object.keys(state.logs);
    const totalDays = dates.length;
    
    if (totalDays === 0) {
        container.innerHTML = '<p class="text-muted">No historic data recorded yet. Complete habits to populate this breakdown.</p>';
        return;
    }
    
    state.habits.forEach(habit => {
        let completedCount = 0;
        dates.forEach(date => {
            if (state.logs[date] && state.logs[date].completedHabits[habit.id] === true) {
                completedCount++;
            }
        });
        
        const ratio = Math.round((completedCount / totalDays) * 100) || 0;
        
        const barItem = document.createElement('div');
        barItem.className = 'ratio-bar-item';
        
        barItem.innerHTML = `
            <div class="ratio-header">
                <div class="ratio-title-flex">
                    <i data-lucide="${habit.icon || 'star'}"></i>
                    <span>${habit.title}</span>
                </div>
                <span class="ratio-percentage">${ratio}% (${completedCount}/${totalDays} days)</span>
            </div>
            <div class="ratio-track">
                <div class="ratio-fill" style="width: ${ratio}%"></div>
            </div>
        `;
        
        container.appendChild(barItem);
    });
    
    lucide.createIcons();
}

// ==========================================================================
// Dashboard Logic & Habit Renderer
// ==========================================================================

// Setup event listeners for custom habit inputs and toggles
function setupHabitInteractiveListeners(habitCard, habit, dateStr) {
    const dayLog = state.logs[dateStr];
    
    // 1. Prayer Sub-Toggles
    if (habit.type === 'prayer') {
        const prayerBtns = habitCard.querySelectorAll('.prayer-btn');
        prayerBtns.forEach(btn => {
            const prayerName = btn.dataset.prayer;
            btn.addEventListener('click', () => {
                const isChecked = !btn.classList.contains('checked');
                btn.classList.toggle('checked', isChecked);
                
                dayLog.customData.prayer[prayerName] = isChecked;
                
                // If all 5 prayers checked, auto check the main prayer habit
                const prayers = dayLog.customData.prayer;
                const allChecked = prayers.fajr && prayers.dhuhr && prayers.asr && prayers.maghrib && prayers.isha;
                
                toggleHabitCompletionState(habit.id, allChecked, dateStr, false); // false = don't redraw immediately
                saveStateToStorage();
                refreshStatsUI();
            });
        });
    }
    
    // 2. Fitness Duration & Type Changes
    if (habit.type === 'fitness') {
        const typeSelect = habitCard.querySelector('.fitness-type-select');
        const durationInput = habitCard.querySelector('.fitness-duration-input');
        
        const updateFitnessData = () => {
            dayLog.customData.fitness.type = typeSelect.value;
            dayLog.customData.fitness.duration = parseInt(durationInput.value) || 0;
            saveStateToStorage();
        };
        
        typeSelect.addEventListener('change', updateFitnessData);
        durationInput.addEventListener('change', updateFitnessData);
        durationInput.addEventListener('keyup', updateFitnessData);
    }
    
    // 3. Data Analyst Prep sub-checklist
    if (habit.type === 'data-prep') {
        const tags = habitCard.querySelectorAll('.tag-checkbox input');
        const notes = habitCard.querySelector('.data-notes-input');
        
        tags.forEach(tag => {
            const skillName = tag.dataset.skill;
            tag.addEventListener('change', () => {
                dayLog.customData['data-prep'][skillName] = tag.checked;
                
                // If any technical checkmark is checked, auto check the main habit!
                const prepData = dayLog.customData['data-prep'];
                const anyChecked = prepData.sql || prepData.python || prepData.bi || prepData.stats || prepData.portfolio;
                
                if (anyChecked && !dayLog.completedHabits[habit.id]) {
                    toggleHabitCompletionState(habit.id, true, dateStr, false);
                } else if (!anyChecked && dayLog.completedHabits[habit.id]) {
                    toggleHabitCompletionState(habit.id, false, dateStr, false);
                }
                
                saveStateToStorage();
                refreshStatsUI();
            });
        });
        
        notes.addEventListener('input', () => {
            dayLog.customData['data-prep'].notes = notes.value;
            saveStateToStorage();
        });
    }
    
    // 4. Communication sub-checklist
    if (habit.type === 'communication') {
        const tags = habitCard.querySelectorAll('.tag-checkbox input');
        tags.forEach(tag => {
            const skillName = tag.dataset.skill;
            tag.addEventListener('change', () => {
                dayLog.customData.communication[skillName] = tag.checked;
                
                const commsData = dayLog.customData.communication;
                const anyChecked = commsData.mock || commsData.readAloud || commsData.record;
                
                if (anyChecked && !dayLog.completedHabits[habit.id]) {
                    toggleHabitCompletionState(habit.id, true, dateStr, false);
                } else if (!anyChecked && dayLog.completedHabits[habit.id]) {
                    toggleHabitCompletionState(habit.id, false, dateStr, false);
                }
                
                saveStateToStorage();
                refreshStatsUI();
            });
        });
    }
    
    // 5. Job Search controls
    if (habit.type === 'job-search') {
        const tags = habitCard.querySelectorAll('.tag-checkbox input');
        const appliedInput = habitCard.querySelector('.job-applied-count-input');
        
        tags.forEach(tag => {
            const skillName = tag.dataset.skill;
            tag.addEventListener('change', () => {
                dayLog.customData['job-search'][skillName] = tag.checked;
                
                const jsData = dayLog.customData['job-search'];
                const anyChecked = jsData.refinedResume || jsData.linkedinMsg || jsData.appliedCount > 0;
                
                if (anyChecked && !dayLog.completedHabits[habit.id]) {
                    toggleHabitCompletionState(habit.id, true, dateStr, false);
                }
                
                saveStateToStorage();
                refreshStatsUI();
            });
        });
        
        appliedInput.addEventListener('change', () => {
            const count = parseInt(appliedInput.value) || 0;
            dayLog.customData['job-search'].appliedCount = count;
            
            if (count > 0 && !dayLog.completedHabits[habit.id]) {
                toggleHabitCompletionState(habit.id, true, dateStr, false);
            }
            
            saveStateToStorage();
            refreshStatsUI();
        });
    }
    
    // 6. Main Action Trigger Checkbox
    const mainCheckBtn = habitCard.querySelector('.habit-check-trigger');
    mainCheckBtn.addEventListener('click', () => {
        const isCurrentlyCompleted = dayLog.completedHabits[habit.id];
        const targetCompletion = !isCurrentlyCompleted;
        
        toggleHabitCompletionState(habit.id, targetCompletion, dateStr, true);
    });
}

// Complete/Uncomplete a habit
function toggleHabitCompletionState(habitId, isCompleted, dateStr, redrawCard = true) {
    initLogForDate(dateStr);
    const dayLog = state.logs[dateStr];
    
    const wasCompleted = dayLog.completedHabits[habitId];
    const prevOverallRate = getCompletionRateForDate(dateStr);
    
    dayLog.completedHabits[habitId] = isCompleted;
    
    // Auto sync sub-habits if checked via main button
    if (isCompleted) {
        if (habitId === 'prayer') {
            dayLog.customData.prayer = { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true };
        }
    } else {
        if (habitId === 'prayer') {
            dayLog.customData.prayer = { fajr: false, dhuhr: false, asr: false, maghrib: false, isha: false };
        }
    }
    
    saveStateToStorage();
    
    const newOverallRate = getCompletionRateForDate(dateStr);
    
    // Trigger canvas confetti if complete 100% (and it's today!)
    if (newOverallRate === 100 && prevOverallRate < 100 && isDateToday(dateStr)) {
        triggerConfettiGlow();
        showToast("Incredible! You completed all habits today!", "success");
    } else if (isCompleted && !wasCompleted) {
        showToast(`Logged complete: ${state.habits.find(h => h.id === habitId).title}`);
    }
    
    if (redrawCard) {
        renderHabitsList(dateStr);
    }
    
    refreshStatsUI();
    renderWeeklyChart();
    renderContributionHeatmap();
    renderAnalyticsRatios();
}

// Render list of active habits on the dashboard for the currently selected date
function renderHabitsList(dateStr) {
    const listContainer = document.getElementById('habits-list-container');
    listContainer.innerHTML = '';
    
    initLogForDate(dateStr);
    const dayLog = state.logs[dateStr];
    
    if (state.habits.length === 0) {
        listContainer.innerHTML = `
            <div class="glass-card" style="text-align: center; padding: 2.5rem;">
                <p class="text-secondary" style="margin-bottom: 1rem;">No tracking habits found. Go to 'Manage Habits' to add one.</p>
                <button onclick="document.getElementById('nav-settings-btn').click()" class="btn btn-primary" style="margin: 0 auto;">Manage Habits</button>
            </div>
        `;
        return;
    }
    
    state.habits.forEach(habit => {
        const isCompleted = dayLog.completedHabits[habit.id] === true;
        const habitCard = document.createElement('article');
        habitCard.className = `habit-card ${isCompleted ? 'completed' : ''}`;
        habitCard.setAttribute('data-id', habit.id);
        
        // Build sub-panels content
        let subPanelHTML = '';
        
        if (habit.type === 'prayer') {
            const prayerData = dayLog.customData[habit.id];
            subPanelHTML = `
                <div class="habit-sub-panel">
                    <span class="sub-panel-title">Prayer Checklist</span>
                    <div class="prayer-toggles">
                        <button class="prayer-btn ${prayerData.fajr ? 'checked' : ''}" data-prayer="fajr">Fajr</button>
                        <button class="prayer-btn ${prayerData.dhuhr ? 'checked' : ''}" data-prayer="dhuhr">Dhuhr</button>
                        <button class="prayer-btn ${prayerData.asr ? 'checked' : ''}" data-prayer="asr">Asr</button>
                        <button class="prayer-btn ${prayerData.maghrib ? 'checked' : ''}" data-prayer="maghrib">Maghrib</button>
                        <button class="prayer-btn ${prayerData.isha ? 'checked' : ''}" data-prayer="isha">Isha</button>
                    </div>
                </div>
            `;
        } else if (habit.type === 'fitness') {
            const fitData = dayLog.customData[habit.id];
            subPanelHTML = `
                <div class="habit-sub-panel">
                    <span class="sub-panel-title">Workout Stats</span>
                    <div class="fitness-control-group">
                        <span class="form-label-inline">Type:</span>
                        <select class="form-select fitness-type-select">
                            <option value="Strength" ${fitData.type === 'Strength' ? 'selected' : ''}>🏋️ Strength</option>
                            <option value="Cardio" ${fitData.type === 'Cardio' ? 'selected' : ''}>🏃 Cardio/Run</option>
                            <option value="Yoga" ${fitData.type === 'Yoga' ? 'selected' : ''}>🧘 Yoga</option>
                            <option value="Stretching" ${fitData.type === 'Stretching' ? 'selected' : ''}>🤸 Stretching</option>
                            <option value="Walk" ${fitData.type === 'Walk' ? 'selected' : ''}>🚶 Walk</option>
                            <option value="Rest" ${fitData.type === 'Rest' ? 'selected' : ''}>🛌 Rest/Recovery</option>
                        </select>
                        <span class="form-label-inline">Duration:</span>
                        <input type="number" min="0" max="480" class="form-input-sm fitness-duration-input" value="${fitData.duration}">
                        <span class="form-label-inline">mins</span>
                    </div>
                </div>
            `;
        } else if (habit.type === 'data-prep') {
            const prepData = dayLog.customData[habit.id];
            subPanelHTML = `
                <div class="habit-sub-panel">
                    <span class="sub-panel-title">Prep Sub-skills Tracker</span>
                    <div class="sub-checklist-container">
                        <label class="tag-checkbox">
                            <input type="checkbox" data-skill="sql" ${prepData.sql ? 'checked' : ''}>
                            <span class="tag-label">🔍 SQL Prep</span>
                        </label>
                        <label class="tag-checkbox">
                            <input type="checkbox" data-skill="python" ${prepData.python ? 'checked' : ''}>
                            <span class="tag-label">🐍 Python/Pandas</span>
                        </label>
                        <label class="tag-checkbox">
                            <input type="checkbox" data-skill="bi" ${prepData.bi ? 'checked' : ''}>
                            <span class="tag-label">📊 PowerBI/Tableau</span>
                        </label>
                        <label class="tag-checkbox">
                            <input type="checkbox" data-skill="stats" ${prepData.stats ? 'checked' : ''}>
                            <span class="tag-label">📉 Stats & A/B Testing</span>
                        </label>
                        <label class="tag-checkbox">
                            <input type="checkbox" data-skill="portfolio" ${prepData.portfolio ? 'checked' : ''}>
                            <span class="tag-label">📂 Portfolio Project</span>
                        </label>
                    </div>
                    <div class="text-input-panel">
                        <textarea class="form-textarea-sm data-notes-input" placeholder="Notes: What did you build/study today? (e.g. solved 3 SQL questions)...">${prepData.notes || ''}</textarea>
                    </div>
                </div>
            `;
        } else if (habit.type === 'communication') {
            const commsData = dayLog.customData[habit.id];
            subPanelHTML = `
                <div class="habit-sub-panel">
                    <span class="sub-panel-title">Training Drills</span>
                    <div class="sub-checklist-container">
                        <label class="tag-checkbox">
                            <input type="checkbox" data-skill="mock" ${commsData.mock ? 'checked' : ''}>
                            <span class="tag-label">🗣️ Mock interview answers</span>
                        </label>
                        <label class="tag-checkbox">
                            <input type="checkbox" data-skill="readAloud" ${commsData.readAloud ? 'checked' : ''}>
                            <span class="tag-label">📖 Read aloud (15 mins)</span>
                        </label>
                        <label class="tag-checkbox">
                            <input type="checkbox" data-skill="record" ${commsData.record ? 'checked' : ''}>
                            <span class="tag-label">🎙️ Recorded speech check</span>
                        </label>
                    </div>
                </div>
            `;
        } else if (habit.type === 'job-search') {
            const jsData = dayLog.customData[habit.id];
            subPanelHTML = `
                <div class="habit-sub-panel">
                    <span class="sub-panel-title">Search Details</span>
                    <div class="fitness-control-group">
                        <span class="form-label-inline">Applied To:</span>
                        <input type="number" min="0" max="50" class="form-input-sm job-applied-count-input" value="${jsData.appliedCount || 0}">
                        <span class="form-label-inline">roles</span>
                    </div>
                    <div class="sub-checklist-container" style="margin-top: 0.4rem;">
                        <label class="tag-checkbox">
                            <input type="checkbox" data-skill="refinedResume" ${jsData.refinedResume ? 'checked' : ''}>
                            <span class="tag-label">📄 Refined Resume/Cover Letter</span>
                        </label>
                        <label class="tag-checkbox">
                            <input type="checkbox" data-skill="linkedinMsg" ${jsData.linkedinMsg ? 'checked' : ''}>
                            <span class="tag-label">✉️ LinkedIn Recruiter DM</span>
                        </label>
                    </div>
                </div>
            `;
        }

        habitCard.innerHTML = `
            <div class="habit-details-wrapper">
                <div class="habit-icon-box">
                    <i data-lucide="${habit.icon || 'star'}"></i>
                </div>
                <div class="habit-info-block">
                    <span class="habit-title">${habit.title}</span>
                    <span class="habit-description">${habit.description || ''}</span>
                    ${subPanelHTML}
                </div>
            </div>
            
            <button class="habit-check-trigger" aria-label="Toggle Complete" title="Toggle Complete">
                <i data-lucide="check"></i>
            </button>
        `;
        
        listContainer.appendChild(habitCard);
        setupHabitInteractiveListeners(habitCard, habit, dateStr);
    });
    
    lucide.createIcons();
}

// Confetti effects on perfect consistency
function triggerConfettiGlow() {
    try {
        confetti({
            particleCount: 100,
            spread: 70,
            origin: { y: 0.6 },
            colors: ['#6366f1', '#10b981', '#3b82f6', '#f59e0b']
        });
    } catch (e) {
        console.warn('Confetti module not fully loaded.');
    }
}

// ==========================================================================
// Date Picker & Switcher
// ==========================================================================
function selectDate(dateStr) {
    state.currentDate = dateStr;
    
    // Update Title text
    const dateTextEl = document.getElementById('current-date-text');
    dateTextEl.textContent = formatFriendlyDate(dateStr);
    
    // Update relative badge
    const badgeEl = document.getElementById('date-relative-tag');
    const todayStr = getLocalDateString(new Date());
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = getLocalDateString(yesterday);
    
    if (dateStr === todayStr) {
        badgeEl.textContent = 'Today';
        badgeEl.style.display = 'inline-block';
    } else if (dateStr === yesterdayStr) {
        badgeEl.textContent = 'Yesterday';
        badgeEl.style.display = 'inline-block';
    } else {
        badgeEl.style.display = 'none';
    }
    
    // Redraw list
    renderHabitsList(dateStr);
    
    // Sync actual input date picker value
    document.getElementById('hidden-date-picker').value = dateStr;
}

function initDateSwitcher() {
    const prevBtn = document.getElementById('prev-day-btn');
    const nextBtn = document.getElementById('next-day-btn');
    const calendarBtn = document.getElementById('calendar-trigger-btn');
    const dateInput = document.getElementById('hidden-date-picker');
    
    prevBtn.addEventListener('click', () => {
        const curDate = parseDate(state.currentDate);
        curDate.setDate(curDate.getDate() - 1);
        selectDate(getLocalDateString(curDate));
    });
    
    nextBtn.addEventListener('click', () => {
        const curDate = parseDate(state.currentDate);
        curDate.setDate(curDate.getDate() + 1);
        selectDate(getLocalDateString(curDate));
    });
    
    calendarBtn.addEventListener('click', () => {
        dateInput.showPicker();
    });
    
    dateInput.addEventListener('change', () => {
        if (dateInput.value) {
            selectDate(dateInput.value);
        }
    });
    
    selectDate(state.currentDate);
}

// ==========================================================================
// SPA Routing Logic
// ==========================================================================
function initRouting() {
    const navDashboard = document.getElementById('nav-dashboard-btn');
    const navHistory = document.getElementById('nav-history-btn');
    const navAnalytics = document.getElementById('nav-analytics-btn');
    const navSettings = document.getElementById('nav-settings-btn');
    
    const views = {
        dashboard: document.getElementById('view-dashboard'),
        history: document.getElementById('view-history'),
        analytics: document.getElementById('view-analytics'),
        settings: document.getElementById('view-settings')
    };
    
    const navBtns = [navDashboard, navHistory, navAnalytics, navSettings];
    
    function switchTab(viewName, activeBtn) {
        // Toggle view visibility
        Object.keys(views).forEach(k => {
            views[k].classList.toggle('active', k === viewName);
        });
        
        // Update nav active classes
        navBtns.forEach(btn => btn.classList.remove('active'));
        activeBtn.classList.add('active');
        
        // Trigger specific tab logic
        if (viewName === 'dashboard') {
            renderHabitsList(state.currentDate);
            renderWeeklyChart();
        } else if (viewName === 'history') {
            renderContributionHeatmap();
        } else if (viewName === 'analytics') {
            renderAnalyticsRatios();
        } else if (viewName === 'settings') {
            renderHabitsSettingsList();
        }
    }
    
    navDashboard.addEventListener('click', () => switchTab('dashboard', navDashboard));
    navHistory.addEventListener('click', () => switchTab('history', navHistory));
    navAnalytics.addEventListener('click', () => switchTab('analytics', navAnalytics));
    navSettings.addEventListener('click', () => switchTab('settings', navSettings));
}

// ==========================================================================
// Settings View / Custom Habits Editor
// ==========================================================================

let editingHabitId = null;

// Add/Edit Habit Submission
function initHabitsSettingsForm() {
    const form = document.getElementById('add-habit-form');
    const formTitle = document.getElementById('add-habit-form-title');
    const submitBtn = document.getElementById('add-custom-habit-btn');
    const cancelBtn = document.getElementById('cancel-edit-habit-btn');
    
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        
        const title = document.getElementById('new-habit-title').value.trim();
        const desc = document.getElementById('new-habit-desc').value.trim();
        const icon = document.getElementById('new-habit-icon').value;
        
        if (!title) return;
        
        if (editingHabitId) {
            // Edit existing habit
            const habit = state.habits.find(h => h.id === editingHabitId);
            if (habit) {
                const oldTitle = habit.title;
                habit.title = title;
                habit.description = desc;
                habit.icon = icon;
                
                saveStateToStorage();
                showToast(`Habit "${oldTitle}" updated to "${title}" successfully!`, 'success');
            }
            
            // Reset edit mode
            editingHabitId = null;
            formTitle.textContent = 'Add Custom Habit';
            submitBtn.textContent = 'Create Habit';
            cancelBtn.style.display = 'none';
        } else {
            // Create new custom habit
            const id = 'custom-' + Date.now();
            const newHabit = {
                id,
                title,
                description: desc,
                icon,
                type: 'custom',
                isCustom: true
            };
            
            state.habits.push(newHabit);
            saveStateToStorage();
            
            showToast(`Habit "${title}" created successfully!`, 'success');
            
            // Initialize log elements for this new habit across current state logs
            const todayStr = getLocalDateString(new Date());
            initLogForDate(todayStr);
        }
        
        form.reset();
        renderHabitsSettingsList();
        refreshStatsUI();
        renderHabitsList(state.currentDate);
    });
    
    cancelBtn.addEventListener('click', () => {
        editingHabitId = null;
        form.reset();
        formTitle.textContent = 'Add Custom Habit';
        submitBtn.textContent = 'Create Habit';
        cancelBtn.style.display = 'none';
        showToast('Edit cancelled.', 'warning');
    });
}

// Render settings habits manager list
function renderHabitsSettingsList() {
    const container = document.getElementById('active-habits-editor-list');
    container.innerHTML = '';
    
    state.habits.forEach(habit => {
        const item = document.createElement('div');
        item.className = 'active-habit-edit-item';
        
        const isSystem = habit.isSystem === true;
        const deleteButton = isSystem ? 
            `<span class="badge" style="border-color: rgba(255,255,255,0.06); color: var(--text-muted); background: transparent;">System</span>` : 
            `<button class="btn-delete-habit" data-id="${habit.id}" title="Delete Custom Habit">
                <i data-lucide="trash-2"></i>
             </button>`;
        
        item.innerHTML = `
            <div class="habit-edit-left">
                <i data-lucide="${habit.icon || 'star'}"></i>
                <div>
                    <span>${habit.title}</span>
                    <p style="font-size: 0.75rem; color: var(--text-secondary); margin-top: 0.15rem;">${habit.description || ''}</p>
                </div>
            </div>
            <div class="habit-edit-actions" style="display: flex; gap: 0.5rem; align-items: center;">
                <button class="btn-edit-habit" data-id="${habit.id}" title="Edit Habit">
                    <i data-lucide="edit-3"></i>
                </button>
                ${deleteButton}
            </div>
        `;
        
        // Add edit handler
        item.querySelector('.btn-edit-habit').addEventListener('click', () => {
            editingHabitId = habit.id;
            document.getElementById('new-habit-title').value = habit.title;
            document.getElementById('new-habit-desc').value = habit.description || '';
            document.getElementById('new-habit-icon').value = habit.icon || 'star';
            
            document.getElementById('add-habit-form-title').textContent = 'Edit Habit';
            document.getElementById('add-custom-habit-btn').textContent = 'Save Changes';
            document.getElementById('cancel-edit-habit-btn').style.display = 'inline-block';
            
            // Scroll form into view on mobile
            document.getElementById('add-habit-form').scrollIntoView({ behavior: 'smooth' });
        });
        
        // Add delete handler if custom
        if (!isSystem) {
            item.querySelector('.btn-delete-habit').addEventListener('click', () => {
                if (confirm(`Are you sure you want to delete the habit "${habit.title}"? This will clean up the habit settings.`)) {
                    state.habits = state.habits.filter(h => h.id !== habit.id);
                    saveStateToStorage();
                    renderHabitsSettingsList();
                    showToast(`Habit "${habit.title}" deleted.`);
                    
                    // Trigger stats update
                    refreshStatsUI();
                }
            });
        }
        
        container.appendChild(item);
    });
    
    lucide.createIcons();
}

// ==========================================================================
// Initialization entrypoint
// ==========================================================================
document.addEventListener('DOMContentLoaded', async () => {
    // 0. Auth guard — redirect to login if not authenticated
    const token = localStorage.getItem('cf_token');
    if (!token) { window.location.href = '/auth.html'; return; }

    // Verify token is valid
    try {
        const check = await fetch('/api/me', { headers: { 'Authorization': 'Bearer ' + token } });
        if (!check.ok) { logout(); return; }
    } catch { logout(); return; }

    // Show user email in sidebar
    const userNameEl = document.querySelector('.user-name');
    if (userNameEl) userNameEl.textContent = getEmail();

    // Add logout button to sidebar footer
    const sidebarFooter = document.querySelector('.sidebar-footer');
    if (sidebarFooter) {
        const logoutBtn = document.createElement('button');
        logoutBtn.className = 'nav-item';
        logoutBtn.style.cssText = 'margin-top:0.5rem;color:var(--color-danger);opacity:0.75;';
        logoutBtn.innerHTML = '<i data-lucide="log-out"></i> Sign Out';
        logoutBtn.addEventListener('click', logout);
        sidebarFooter.appendChild(logoutBtn);
        lucide.createIcons();
    }

    // 1. Fetch data from server
    await loadStateFromStorage();
    
    // 2. Setup active day structure
    initLogForDate(state.currentDate);
    
    // 3. Bind UI Modules
    initRouting();
    initDateSwitcher();
    initHabitsSettingsForm();
    initHeatmapMonthSelector();
    
    // 4. Render main layout
    renderHabitsList(state.currentDate);
    refreshStatsUI();
    renderWeeklyChart();
    
    // Handle window resize dynamically to adjust SVG width
    window.addEventListener('resize', () => {
        renderWeeklyChart();
    });
});

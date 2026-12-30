
const defaultCategories = ["Personal", "Work", "Study", "Health", "Other"];

let categories = JSON.parse(localStorage.getItem("taskflowCategories")) || [...defaultCategories];
let tasks = JSON.parse(localStorage.getItem("taskflowTasks")) || [];
let activePage = "dashboard";
let activeFilter = "all";
let selectedCategory = "Personal";
let selectedDate = dateKey(new Date());
let calendarDate = new Date();
let editingTaskId = null;
let toastTimer;

const $ = id => document.getElementById(id);

const pages = document.querySelectorAll(".page");
const navButtons = document.querySelectorAll("[data-page]");
const taskModal = $("taskModal");
const categoryModal = $("categoryModal");
const taskForm = $("taskForm");
const categoryForm = $("categoryForm");

function dateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function formatDate(value) {
    if (!value) return "No deadline";
    return new Date(value + "T00:00:00").toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });
}

function saveData() {
    localStorage.setItem("taskflowTasks", JSON.stringify(tasks));
    localStorage.setItem("taskflowCategories", JSON.stringify(categories));
}

function showToast(message) {
    const toast = $("toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}

function navigateTo(page) {
    if (!$(page + "Page")) return;

    activePage = page;

    pages.forEach(section => {
        section.classList.toggle("active-page", section.id === page + "Page");
    });

    navButtons.forEach(button => {
        button.classList.toggle("active", button.dataset.page === page);
    });

    $("breadcrumbPage").textContent =
        page.charAt(0).toUpperCase() + page.slice(1);

    renderCurrentPage();
    window.scrollTo({ top: 0, behavior: "smooth" });
}

navButtons.forEach(button => {
    button.addEventListener("click", event => {
        event.preventDefault();
        navigateTo(button.dataset.page);
    });
});

function isOverdue(task) {
    return !task.completed && task.deadline && task.deadline < dateKey(new Date());
}

function getStats() {
    const completed = tasks.filter(task => task.completed).length;
    const pending = tasks.length - completed;
    const overdue = tasks.filter(isOverdue).length;
    const percentage = tasks.length ? Math.round(completed / tasks.length * 100) : 0;

    return { total: tasks.length, completed, pending, overdue, percentage };
}

function updateHeader() {
    $("topbarDate").textContent = new Date().toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });

    $("navTaskCount").textContent = tasks.filter(task => !task.completed).length;
}

function renderDashboard() {
    const stats = getStats();

    $("dashTotal").textContent = stats.total;
    $("dashCompleted").textContent = stats.completed;
    $("dashPending").textContent = stats.pending;
    $("dashOverdue").textContent = stats.overdue;
    $("dashPercent").textContent = stats.percentage + "%";

    $("dashboardRing").style.background =
        `conic-gradient(var(--primary) ${stats.percentage}%, var(--border) ${stats.percentage}%)`;

    renderWeeklyChart("weeklyChart");

    const upcoming = tasks
        .filter(task => !task.completed)
        .sort((a, b) => {
            if (!a.deadline) return 1;
            if (!b.deadline) return -1;
            return a.deadline.localeCompare(b.deadline);
        })
        .slice(0, 5);

    renderTaskRows("dashboardUpcoming", upcoming, true);
}

function renderWeeklyChart(containerId) {
    const container = $(containerId);
    const today = new Date();
    const day = today.getDay();
    const mondayOffset = day === 0 ? -6 : 1 - day;
    const monday = new Date(today);
    monday.setDate(today.getDate() + mondayOffset);

    const days = [];

    for (let i = 0; i < 7; i++) {
        const date = new Date(monday);
        date.setDate(monday.getDate() + i);
        const key = dateKey(date);
        const count = tasks.filter(task =>
            task.completed && task.completedAt && task.completedAt.startsWith(key)
        ).length;

        days.push({ label: date.toLocaleDateString("en", { weekday: "short" }), count });
    }

    const max = Math.max(1, ...days.map(day => day.count));

    container.innerHTML = days.map(day => {
        const height = day.count ? Math.max(8, day.count / max * 100) : 3;

        return `
            <div class="chart-column">
                <div class="chart-track">
                    <div class="chart-fill" style="height:${height}%"></div>
                </div>
                <small>${day.label}</small>
            </div>
        `;
    }).join("");
}

function renderTaskRows(containerId, taskArray, showEmpty = true) {
    const container = $(containerId);
    container.innerHTML = "";

    if (!taskArray.length) {
        if (showEmpty) {
            container.innerHTML = `
                <div class="empty-state">
                    <span>✦</span>
                    <h3>No tasks here yet</h3>
                    <p>Create a task to start organizing your day.</p>
                </div>
            `;
        }
        return;
    }

    taskArray.forEach(task => {
        const row = document.createElement("div");
        row.className = "task-row" + (task.completed ? " is-completed" : "");

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.className = "task-check";
        checkbox.checked = task.completed;
        checkbox.setAttribute("aria-label", "Complete task");

        checkbox.addEventListener("change", () => {
            task.completed = checkbox.checked;
            task.completedAt = task.completed ? new Date().toISOString() : null;
            saveData();
            renderAll();
            showToast(task.completed ? "Task completed!" : "Task marked pending");
        });

        const main = document.createElement("div");
        main.className = "task-row-main";

        const title = document.createElement("h3");
        title.textContent = task.title;

        const description = document.createElement("p");
        description.textContent =
            `${task.category || "Personal"} · ${formatDate(task.deadline)}`;

        main.append(title, description);

        const actions = document.createElement("div");
        actions.className = "task-row-actions";

        const priority = document.createElement("span");
        priority.className = `priority-pill priority-${task.priority.toLowerCase()}`;
        priority.textContent = task.priority;

        const editButton = document.createElement("button");
        editButton.className = "action-btn";
        editButton.textContent = "✎";
        editButton.title = "Edit task";
        editButton.setAttribute("aria-label", "Edit task");
        editButton.addEventListener("click", () => openTaskModal(task.id));

        const deleteButton = document.createElement("button");
        deleteButton.className = "action-btn delete";
        deleteButton.textContent = "×";
        deleteButton.title = "Delete task";
        deleteButton.setAttribute("aria-label", "Delete task");
        deleteButton.addEventListener("click", () => deleteTask(task.id));

        actions.append(priority, editButton, deleteButton);
        row.append(checkbox, main, actions);
        container.appendChild(row);
    });
}

function renderTasksPage() {
    const stats = getStats();

    $("taskTotalCount").textContent = stats.total;
    $("taskPendingCount").textContent = stats.pending;
    $("taskCompletedCount").textContent = stats.completed;

    const search = $("taskSearch").value.trim().toLowerCase();
    const priority = $("priorityFilter").value;

    const filtered = tasks.filter(task => {
        const matchesFilter =
            activeFilter === "all" ||
            (activeFilter === "pending" && !task.completed) ||
            (activeFilter === "completed" && task.completed);

        const matchesSearch =
            task.title.toLowerCase().includes(search) ||
            (task.description || "").toLowerCase().includes(search);

        const matchesPriority = priority === "all" || task.priority === priority;

        return matchesFilter && matchesSearch && matchesPriority;
    });

    renderTaskRows("allTasksList", filtered);
}

document.querySelectorAll(".task-filter").forEach(button => {
    button.addEventListener("click", () => {
        activeFilter = button.dataset.filter;

        document.querySelectorAll(".task-filter").forEach(item => {
            item.classList.toggle("active", item === button);
        });

        renderTasksPage();
    });
});

$("taskSearch").addEventListener("input", renderTasksPage);
$("priorityFilter").addEventListener("change", renderTasksPage);

function openTaskModal(id = null) {
    editingTaskId = id;
    taskForm.reset();

    const categorySelect = $("taskCategory");
    categorySelect.innerHTML = categories.map(category =>
        `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`
    ).join("");

    if (id !== null) {
        const task = tasks.find(item => item.id === id);
        if (!task) return;

        $("modalTitle").textContent = "Edit Task";
        $("taskTitle").value = task.title;
        $("taskPriority").value = task.priority;
        $("taskDeadline").value = task.deadline || "";
        $("taskCategory").value = task.category || "Personal";
        $("taskDescription").value = task.description || "";
        $("saveTaskBtn").textContent = "Update Task";
    } else {
        $("modalTitle").textContent = "Create a Task";
        $("saveTaskBtn").textContent = "Save Task";
    }

    taskModal.classList.add("open");
    document.body.style.overflow = "hidden";
    setTimeout(() => $("taskTitle").focus(), 100);
}

function closeTaskModal() {
    taskModal.classList.remove("open");
    document.body.style.overflow = "";
    editingTaskId = null;
}

$("dashboardAddBtn").addEventListener("click", () => openTaskModal());
$("tasksAddBtn").addEventListener("click", () => openTaskModal());
$("calendarAddBtn").addEventListener("click", () => openTaskModal());
$("mobileAddBtn").addEventListener("click", () => openTaskModal());
$("closeTaskModal").addEventListener("click", closeTaskModal);
$("cancelTaskBtn").addEventListener("click", closeTaskModal);

taskModal.addEventListener("click", event => {
    if (event.target === taskModal) closeTaskModal();
});

taskForm.addEventListener("submit", event => {
    event.preventDefault();

    const title = $("taskTitle").value.trim();
    if (!title) return;

    const taskData = {
        title,
        priority: $("taskPriority").value,
        deadline: $("taskDeadline").value,
        category: $("taskCategory").value,
        description: $("taskDescription").value.trim()
    };

    if (editingTaskId !== null) {
        const task = tasks.find(item => item.id === editingTaskId);
        if (task) Object.assign(task, taskData);
        showToast("Task updated successfully");
    } else {
        tasks.push({
            id: Date.now(),
            ...taskData,
            completed: false,
            completedAt: null,
            createdAt: new Date().toISOString()
        });
        showToast("New task created");
    }

    saveData();
    closeTaskModal();
    renderAll();
});

function deleteTask(id) {
    const task = tasks.find(item => item.id === id);
    if (!task) return;

    if (!confirm(`Delete "${task.title}"?`)) return;

    tasks = tasks.filter(item => item.id !== id);
    saveData();
    renderAll();
    showToast("Task deleted");
}

function renderCalendar() {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();

    $("calendarMonth").textContent = calendarDate.toLocaleDateString("en", {
        month: "long",
        year: "numeric"
    });

    const firstDay = new Date(year, month, 1).getDay();
    const startOffset = (firstDay + 6) % 7;
    const startDate = new Date(year, month, 1 - startOffset);
    const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

    let html = weekdays.map(day =>
        `<div class="calendar-weekday">${day}</div>`
    ).join("");

    for (let i = 0; i < 42; i++) {
        const date = new Date(startDate);
        date.setDate(startDate.getDate() + i);
        const key = dateKey(date);
        const dayTasks = tasks.filter(task => task.deadline === key);
        const classes = [
            "calendar-day",
            date.getMonth() !== month ? "other-month" : "",
            key === dateKey(new Date()) ? "today" : "",
            key === selectedDate ? "selected" : ""
        ].filter(Boolean).join(" ");

        const dots = dayTasks.slice(0, 2).map(task =>
            `<span class="calendar-task-dot">${escapeHTML(task.title)}</span>`
        ).join("");

        const more = dayTasks.length > 2
            ? `<span class="calendar-task-dot">+${dayTasks.length - 2} more</span>`
            : "";

        html += `
            <button class="${classes}" data-date="${key}">
                <span class="day-number">${date.getDate()}</span>
                ${dots}${more}
            </button>
        `;
    }

    $("calendarGrid").innerHTML = html;

    $("calendarGrid").querySelectorAll(".calendar-day").forEach(button => {
        button.addEventListener("click", () => {
            selectedDate = button.dataset.date;
            renderCalendar();
            renderSelectedDateTasks();
        });
    });

    renderSelectedDateTasks();
}

function renderSelectedDateTasks() {
    const date = new Date(selectedDate + "T00:00:00");

    $("selectedDateTitle").textContent = date.toLocaleDateString("en", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
    });

    const dayTasks = tasks.filter(task => task.deadline === selectedDate);
    renderTaskRows("selectedDateTasks", dayTasks);
}

$("prevMonth").addEventListener("click", () => {
    calendarDate.setMonth(calendarDate.getMonth() - 1);
    renderCalendar();
});

$("nextMonth").addEventListener("click", () => {
    calendarDate.setMonth(calendarDate.getMonth() + 1);
    renderCalendar();
});

$("todayMonth").addEventListener("click", () => {
    calendarDate = new Date();
    selectedDate = dateKey(new Date());
    renderCalendar();
});

function renderAnalytics() {
    const stats = getStats();

    $("analyticsRate").textContent = stats.percentage + "%";
    $("analyticsCompleted").textContent = stats.completed;
    $("analyticsPending").textContent = stats.pending;
    $("analyticsHigh").textContent = tasks.filter(task => task.priority === "High" && !task.completed).length;

    renderWeeklyChart("analyticsChart");

    const priorities = [
        { name: "High Priority", value: tasks.filter(task => task.priority === "High").length, className: "fill-high" },
        { name: "Medium Priority", value: tasks.filter(task => task.priority === "Medium").length, className: "fill-medium" },
        { name: "Low Priority", value: tasks.filter(task => task.priority === "Low").length, className: "fill-low" }
    ];

    $("priorityBreakdown").innerHTML = priorities.map(item => {
        const percentage = tasks.length ? Math.round(item.value / tasks.length * 100) : 0;

        return `
            <div>
                <div class="breakdown-top">
                    <strong>${item.name}</strong>
                    <span>${item.value} · ${percentage}%</span>
                </div>
                <div class="breakdown-track">
                    <div class="breakdown-fill ${item.className}" style="width:${percentage}%"></div>
                </div>
            </div>
        `;
    }).join("");
}

function renderCategories() {
    const grid = $("categoryGrid");

    const icons = {
        Personal: "♡",
        Work: "▣",
        Study: "✎",
        Health: "✚",
        Other: "✦"
    };

    grid.innerHTML = categories.map(category => {
        const count = tasks.filter(task => task.category === category).length;

        return `
            <button class="category-card ${selectedCategory === category ? "selected" : ""}"
                data-category="${escapeHTML(category)}">
                <span class="category-symbol">${icons[category] || "✦"}</span>
                <h3>${escapeHTML(category)}</h3>
                <p>${count} ${count === 1 ? "task" : "tasks"}</p>
            </button>
        `;
    }).join("");

    grid.querySelectorAll(".category-card").forEach(button => {
        button.addEventListener("click", () => {
            selectedCategory = button.dataset.category;
            renderCategories();
            renderCategoryTasks();
        });
    });

    renderCategoryTasks();
}

function renderCategoryTasks() {
    $("categoryTasksTitle").textContent = selectedCategory + " Tasks";

    const selectedTasks = tasks.filter(task => task.category === selectedCategory);
    renderTaskRows("categoryTasksList", selectedTasks);
}

$("categoryAddBtn").addEventListener("click", () => {
    $("categoryName").value = "";
    categoryModal.classList.add("open");
    document.body.style.overflow = "hidden";
});

function closeCategoryModal() {
    categoryModal.classList.remove("open");
    document.body.style.overflow = "";
}

$("closeCategoryModal").addEventListener("click", closeCategoryModal);
$("cancelCategoryBtn").addEventListener("click", closeCategoryModal);

categoryModal.addEventListener("click", event => {
    if (event.target === categoryModal) closeCategoryModal();
});

categoryForm.addEventListener("submit", event => {
    event.preventDefault();

    const name = $("categoryName").value.trim();

    if (!name) return;

    if (categories.some(category => category.toLowerCase() === name.toLowerCase())) {
        showToast("This category already exists");
        return;
    }

    categories.push(name);
    selectedCategory = name;
    saveData();
    closeCategoryModal();
    renderAll();
    showToast("Category created");
});

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function renderCurrentPage() {
    if (activePage === "dashboard") renderDashboard();
    if (activePage === "tasks") renderTasksPage();
    if (activePage === "calendar") renderCalendar();
    if (activePage === "analytics") renderAnalytics();
    if (activePage === "categories") renderCategories();
}

function renderAll() {
    updateHeader();
    renderDashboard();
    renderTasksPage();
    renderCalendar();
    renderAnalytics();
    renderCategories();
}

function setTheme(isDark) {
    document.body.classList.toggle("dark-mode", isDark);
    $("darkModeToggle").checked = isDark;
    $("themeQuickBtn").textContent = isDark ? "☀" : "☾";
    localStorage.setItem("taskflowDarkMode", isDark ? "true" : "false");
}

const savedTheme = localStorage.getItem("taskflowDarkMode") === "true";
setTheme(savedTheme);

$("darkModeToggle").addEventListener("change", event => {
    setTheme(event.target.checked);
});

$("themeQuickBtn").addEventListener("click", () => {
    setTheme(!document.body.classList.contains("dark-mode"));
});

$("exportTasksBtn").addEventListener("click", () => {
    const data = {
        tasks,
        categories,
        exportedAt: new Date().toISOString()
    };

    const file = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json"
    });

    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "taskflow-backup.json";
    link.click();
    URL.revokeObjectURL(url);

    showToast("Your backup has been downloaded");
});

$("clearCompletedBtn").addEventListener("click", () => {
    const completedCount = tasks.filter(task => task.completed).length;

    if (!completedCount) {
        showToast("There are no completed tasks");
        return;
    }

    if (!confirm(`Delete ${completedCount} completed tasks?`)) return;

    tasks = tasks.filter(task => !task.completed);
    saveData();
    renderAll();
    showToast("Completed tasks cleared");
});

$("resetWorkspaceBtn").addEventListener("click", () => {
    if (!confirm("This will permanently delete all tasks and custom categories. Continue?")) return;

    tasks = [];
    categories = [...defaultCategories];
    selectedCategory = "Personal";
    saveData();
    renderAll();
    showToast("Workspace has been reset");
});

$("categoryAddBtn").addEventListener("click", () => {
    $("categoryName").value = "";
    categoryModal.classList.add("open");
    document.body.style.overflow = "hidden";
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeTaskModal();
        closeCategoryModal();
    }
});

$("dashboardUpcoming").addEventListener("click", event => {
    if (event.target.closest("[data-page='tasks']")) navigateTo("tasks");
});

document.querySelectorAll(".text-btn").forEach(button => {
    button.addEventListener("click", () => navigateTo(button.dataset.page));
});

function renderInitialDate() {
    calendarDate = new Date();
    selectedDate = dateKey(new Date());
}

renderInitialDate();
renderAll();
navigateTo("dashboard");

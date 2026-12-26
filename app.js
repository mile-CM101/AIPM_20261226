(() => {
  "use strict";

  const STORAGE_KEY = "minimal_kanban_tasks_v1";

  const VALID_STATUSES = ["todo", "process", "done"];
  const VALID_CATEGORIES = ["work", "life"];
  const VALID_PRIORITIES = ["high", "medium", "low"];

  const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

  const PRIORITY_LABELS = {
    high: "High",
    medium: "Medium",
    low: "Low",
  };

  const CATEGORY_LABELS = {
    work: "工作",
    life: "生活",
  };

  const summaryTextEl = document.getElementById("summary-text");
  const formEl = document.getElementById("todo-form");
  const inputEl = document.getElementById("todo-input");
  const categoryEl = document.getElementById("todo-category");
  const priorityEl = document.getElementById("todo-priority");
  const assigneeEl = document.getElementById("todo-assignee");

  const listEls = {
    todo: document.getElementById("todo-list-todo"),
    process: document.getElementById("todo-list-process"),
    done: document.getElementById("todo-list-done"),
  };

  const filterCountEls = {
    all: document.getElementById("count-all"),
    work: document.getElementById("count-work"),
    life: document.getElementById("count-life"),
  };

  const columnCountEls = {
    todo: document.getElementById("count-todo"),
    process: document.getElementById("count-process"),
    done: document.getElementById("count-done"),
  };

  const filterButtons = Array.from(document.querySelectorAll(".filter-btn"));
  const dropzones = Array.from(document.querySelectorAll("[data-dropzone]"));
  const columns = Array.from(document.querySelectorAll(".column"));

  const STATUS_LABELS = {
    todo: "To-do",
    process: "Process",
    done: "Done",
  };

  const state = {
    tasks: loadTasks(),
    filter: "all",
    editingTaskId: null,
  };

  let draggedTaskId = null;

  function generateId() {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function normalizeTask(raw) {
    if (!raw || typeof raw !== "object") {
      return null;
    }

    const text = typeof raw.text === "string" ? raw.text.trim().slice(0, 50) : "";
    if (!text) {
      return null;
    }

    const status = VALID_STATUSES.includes(raw.status) ? raw.status : "todo";
    const category = VALID_CATEGORIES.includes(raw.category) ? raw.category : "work";
    const priority = VALID_PRIORITIES.includes(raw.priority) ? raw.priority : "medium";
    const assignee = typeof raw.assignee === "string" ? raw.assignee.trim() : "";
    const createdAt =
      typeof raw.createdAt === "number" && Number.isFinite(raw.createdAt)
        ? raw.createdAt
        : Date.now();
    const id =
      typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : generateId();

    return { id, text, category, priority, assignee, status, createdAt };
  }

  function loadTasks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }
      return parsed.map(normalizeTask).filter(Boolean);
    } catch {
      return [];
    }
  }

  function saveTasks(tasks) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  function compareTasks(a, b) {
    const rankDiff = (PRIORITY_RANK[a.priority] ?? 1) - (PRIORITY_RANK[b.priority] ?? 1);
    if (rankDiff !== 0) {
      return rankDiff;
    }
    return b.createdAt - a.createdAt;
  }

  function addTask(text, category, priority, assignee) {
    const trimmedText = typeof text === "string" ? text.trim().slice(0, 50) : "";
    if (!trimmedText) {
      return false;
    }

    const task = {
      id: generateId(),
      text: trimmedText,
      category: VALID_CATEGORIES.includes(category) ? category : "work",
      priority: VALID_PRIORITIES.includes(priority) ? priority : "medium",
      assignee: typeof assignee === "string" ? assignee.trim() : "",
      status: "todo",
      createdAt: Date.now(),
    };

    state.tasks.push(task);
    saveTasks(state.tasks);
    render();
    return true;
  }

  function moveTask(id, nextStatus) {
    if (!id || !VALID_STATUSES.includes(nextStatus)) {
      return;
    }

    const task = state.tasks.find((item) => item.id === id);
    if (!task || task.status === nextStatus) {
      return;
    }

    task.status = nextStatus;
    if (state.editingTaskId === id) {
      state.editingTaskId = null;
    }
    saveTasks(state.tasks);
    render();
  }

  function startEditing(id) {
    if (!id || !state.tasks.some((item) => item.id === id)) {
      return;
    }

    state.editingTaskId = id;
    render();

    const activeCard = document.querySelector(`.task-card[data-id="${CSS.escape(id)}"]`);
    const titleInput = activeCard ? activeCard.querySelector(".edit-title-input") : null;
    if (titleInput) {
      titleInput.focus();
      titleInput.select();
    }
  }

  function cancelEditing() {
    if (state.editingTaskId === null) {
      return;
    }

    state.editingTaskId = null;
    render();
  }

  function updateTask(id, updates) {
    if (!id || !updates || typeof updates !== "object") {
      return false;
    }

    const trimmedText = typeof updates.text === "string" ? updates.text.trim().slice(0, 50) : "";
    if (!trimmedText) {
      return false;
    }

    const task = state.tasks.find((item) => item.id === id);
    if (!task) {
      return false;
    }

    task.text = trimmedText;
    if (VALID_CATEGORIES.includes(updates.category)) {
      task.category = updates.category;
    }
    if (VALID_PRIORITIES.includes(updates.priority)) {
      task.priority = updates.priority;
    }
    if (VALID_STATUSES.includes(updates.status)) {
      task.status = updates.status;
    }
    task.assignee = typeof updates.assignee === "string" ? updates.assignee.trim() : "";

    state.editingTaskId = null;
    saveTasks(state.tasks);
    render();
    return true;
  }

  function deleteTask(id) {
    const nextTasks = state.tasks.filter((item) => item.id !== id);
    if (nextTasks.length === state.tasks.length) {
      return;
    }

    if (state.editingTaskId === id) {
      state.editingTaskId = null;
    }
    state.tasks = nextTasks;
    saveTasks(state.tasks);
    render();
  }

  function setFilter(filter) {
    if (filter !== "all" && !VALID_CATEGORIES.includes(filter)) {
      return;
    }

    state.filter = filter;
    render();
  }

  function clearDragHighlights() {
    columns.forEach((col) => col.classList.remove("is-drag-over"));
  }

  function createBadge(className, text) {
    const badge = document.createElement("span");
    badge.className = className;
    badge.textContent = text;
    return badge;
  }

  function createSelectOptions(selectEl, values, labels, selectedValue) {
    values.forEach((val) => {
      const option = document.createElement("option");
      option.value = val;
      option.textContent = labels[val] ?? val;
      option.selected = val === selectedValue;
      selectEl.append(option);
    });
  }

  function createTaskEditForm(task) {
    const form = document.createElement("form");
    form.className = "task-edit-form";
    form.noValidate = true;

    const titleInput = document.createElement("input");
    titleInput.type = "text";
    titleInput.className = "edit-title-input";
    titleInput.value = task.text;
    titleInput.maxLength = 50;
    titleInput.required = true;
    titleInput.placeholder = "輸入待辦事項...";
    titleInput.setAttribute("aria-label", "編輯任務內容");

    const metaGrid = document.createElement("div");
    metaGrid.className = "edit-meta-grid";

    const categorySelect = document.createElement("select");
    categorySelect.className = "edit-category-select";
    categorySelect.setAttribute("aria-label", "編輯分類");
    createSelectOptions(categorySelect, VALID_CATEGORIES, CATEGORY_LABELS, task.category);

    const prioritySelect = document.createElement("select");
    prioritySelect.className = "edit-priority-select";
    prioritySelect.setAttribute("aria-label", "編輯優先程度");
    createSelectOptions(prioritySelect, VALID_PRIORITIES, PRIORITY_LABELS, task.priority);

    const statusSelect = document.createElement("select");
    statusSelect.className = "edit-status-select";
    statusSelect.setAttribute("aria-label", "編輯狀態");
    createSelectOptions(statusSelect, VALID_STATUSES, STATUS_LABELS, task.status);

    const assigneeInput = document.createElement("input");
    assigneeInput.type = "text";
    assigneeInput.className = "edit-assignee-input";
    assigneeInput.value = task.assignee;
    assigneeInput.placeholder = "負責人（選填）";
    assigneeInput.setAttribute("aria-label", "編輯負責人");

    metaGrid.append(categorySelect, prioritySelect, statusSelect, assigneeInput);

    const actions = document.createElement("div");
    actions.className = "edit-actions";

    const saveBtn = document.createElement("button");
    saveBtn.type = "submit";
    saveBtn.className = "btn-save";
    saveBtn.textContent = "儲存";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn-cancel";
    cancelBtn.textContent = "取消";
    cancelBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      cancelEditing();
    });

    actions.append(saveBtn, cancelBtn);
    form.append(titleInput, metaGrid, actions);

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const updated = updateTask(task.id, {
        text: titleInput.value,
        category: categorySelect.value,
        priority: prioritySelect.value,
        status: statusSelect.value,
        assignee: assigneeInput.value,
      });
      if (!updated) {
        titleInput.focus();
      }
    });

    form.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        cancelEditing();
      }
    });

    return form;
  }

  function createTaskCard(task) {
    const card = document.createElement("article");
    card.className = "task-card";
    card.dataset.id = task.id;
    card.dataset.priority = task.priority;

    if (state.editingTaskId === task.id) {
      card.classList.add("is-editing");
      card.draggable = false;
      card.append(createTaskEditForm(task));
      return card;
    }

    card.draggable = true;

    const top = document.createElement("div");
    top.className = "task-top";

    const textEl = document.createElement("p");
    textEl.className = "task-text";
    textEl.textContent = task.text;
    textEl.title = "點擊或雙擊編輯任務";
    textEl.tabIndex = 0;
    textEl.addEventListener("click", (event) => {
      event.stopPropagation();
      startEditing(task.id);
    });
    textEl.addEventListener("dblclick", (event) => {
      event.stopPropagation();
      startEditing(task.id);
    });
    textEl.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        startEditing(task.id);
      }
    });

    const actions = document.createElement("div");
    actions.className = "task-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "edit-btn";
    editBtn.setAttribute("aria-label", "編輯任務");
    editBtn.title = "編輯任務";
    editBtn.textContent = "✎";
    editBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      startEditing(task.id);
    });

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "delete-btn";
    deleteBtn.setAttribute("aria-label", "刪除任務");
    deleteBtn.textContent = "×";
    deleteBtn.addEventListener("click", () => deleteTask(task.id));

    actions.append(editBtn, deleteBtn);
    top.append(textEl, actions);

    const meta = document.createElement("div");
    meta.className = "task-meta";

    meta.append(
      createBadge(
        `badge badge-priority badge-priority-${task.priority}`,
        PRIORITY_LABELS[task.priority] ?? "Medium"
      )
    );
    meta.append(
      createBadge(
        `badge badge-category badge-category-${task.category}`,
        CATEGORY_LABELS[task.category] ?? "工作"
      )
    );

    const trimmedAssignee = task.assignee.trim();
    if (trimmedAssignee) {
      meta.append(createBadge("badge badge-assignee", `負責人：${trimmedAssignee}`));
    }

    card.append(top, meta);

    card.addEventListener("dragstart", (event) => {
      draggedTaskId = task.id;
      card.classList.add("is-dragging");
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", task.id);
      }
    });

    card.addEventListener("dragend", () => {
      draggedTaskId = null;
      card.classList.remove("is-dragging");
      clearDragHighlights();
    });

    return card;
  }

  function render() {
    const total = state.tasks.length;
    const totalWork = state.tasks.filter((t) => t.category === "work").length;
    const totalLife = state.tasks.filter((t) => t.category === "life").length;

    const totalByStatus = { todo: 0, process: 0, done: 0 };
    state.tasks.forEach((t) => {
      totalByStatus[t.status] += 1;
    });

    if (summaryTextEl) {
      summaryTextEl.textContent = `共 ${total} 項 · To-do ${totalByStatus.todo} · Process ${totalByStatus.process} · Done ${totalByStatus.done}`;
    }

    if (filterCountEls.all) filterCountEls.all.textContent = String(total);
    if (filterCountEls.work) filterCountEls.work.textContent = String(totalWork);
    if (filterCountEls.life) filterCountEls.life.textContent = String(totalLife);

    filterButtons.forEach((btn) => {
      const isActive = btn.dataset.filter === state.filter;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-pressed", String(isActive));
    });

    const filteredTasks =
      state.filter === "all"
        ? state.tasks
        : state.tasks.filter((t) => t.category === state.filter);

    VALID_STATUSES.forEach((status) => {
      const listEl = listEls[status];
      const countEl = columnCountEls[status];
      const columnTasks = filteredTasks
        .filter((t) => t.status === status)
        .sort(compareTasks);

      if (countEl) {
        countEl.textContent = String(columnTasks.length);
      }

      if (!listEl) {
        return;
      }

      listEl.replaceChildren();

      if (columnTasks.length === 0) {
        const hint = document.createElement("p");
        hint.className = "empty-hint";
        hint.textContent = "拖曳卡片至此";
        listEl.append(hint);
        return;
      }

      const fragment = document.createDocumentFragment();
      columnTasks.forEach((task) => {
        fragment.append(createTaskCard(task));
      });
      listEl.append(fragment);
    });
  }

  function bindEvents() {
    if (formEl) {
      formEl.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!inputEl) return;

        const added = addTask(
          inputEl.value,
          categoryEl ? categoryEl.value : "work",
          priorityEl ? priorityEl.value : "medium",
          assigneeEl ? assigneeEl.value : ""
        );

        if (added) {
          inputEl.value = "";
          if (assigneeEl) {
            assigneeEl.value = "";
          }
        }

        inputEl.focus();
      });
    }

    filterButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextFilter = btn.dataset.filter;
        if (nextFilter) {
          setFilter(nextFilter);
        }
      });
    });

    dropzones.forEach((zone) => {
      const column = zone.closest(".column");
      const targetStatus = zone.dataset.dropzone || (column ? column.dataset.status : "");

      zone.addEventListener("dragover", (event) => {
        event.preventDefault();
        if (event.dataTransfer) {
          event.dataTransfer.dropEffect = "move";
        }
        if (column) {
          column.classList.add("is-drag-over");
        }
      });

      zone.addEventListener("dragleave", (event) => {
        if (column && !column.contains(event.relatedTarget)) {
          column.classList.remove("is-drag-over");
        }
      });

      zone.addEventListener("drop", (event) => {
        event.preventDefault();
        clearDragHighlights();
        const transferredId = event.dataTransfer
          ? event.dataTransfer.getData("text/plain")
          : "";
        const taskId = transferredId || draggedTaskId;
        draggedTaskId = null;

        if (taskId && VALID_STATUSES.includes(targetStatus)) {
          moveTask(taskId, targetStatus);
        }
      });
    });
  }

  let toastContainerEl = null;

  function showToast(message, durationMs = 6000) {
    if (typeof message !== "string" || !message.trim()) {
      return;
    }

    if (!toastContainerEl) {
      toastContainerEl = document.createElement("div");
      toastContainerEl.className = "toast-container";
      toastContainerEl.setAttribute("role", "status");
      toastContainerEl.setAttribute("aria-live", "polite");
      document.body.append(toastContainerEl);
    }

    const toast = document.createElement("div");
    toast.className = "toast";

    const body = document.createElement("p");
    body.className = "toast-message";
    body.textContent = message;

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "toast-close";
    closeBtn.setAttribute("aria-label", "關閉提示");
    closeBtn.textContent = "×";

    const removeToast = () => toast.remove();
    closeBtn.addEventListener("click", removeToast);

    toast.append(body, closeBtn);
    toastContainerEl.append(toast);

    if (durationMs > 0) {
      window.setTimeout(removeToast, durationMs);
    }
  }

  // 供外部同步流程使用：讀取、覆寫任務並顯示提示
  window.kanbanSync = {
    getTasks() {
      return JSON.parse(JSON.stringify(state.tasks));
    },
    replaceTasks(tasks, toastMessage) {
      if (!Array.isArray(tasks)) {
        return false;
      }
      state.tasks = tasks.map(normalizeTask).filter(Boolean);
      state.editingTaskId = null;
      saveTasks(state.tasks);
      render();
      if (toastMessage) {
        showToast(toastMessage);
      }
      return true;
    },
    showToast,
  };

  const NOTION_SYNC_URL = "https://aipm-notion-sync.jason-cheng1001-tw.workers.dev";
  const notionSyncBtnEl = document.getElementById("notion-sync-btn");

  async function syncWithNotion() {
    if (!notionSyncBtnEl || notionSyncBtnEl.disabled) {
      return;
    }

    const defaultLabel = notionSyncBtnEl.textContent;
    notionSyncBtnEl.disabled = true;
    notionSyncBtnEl.textContent = "同步中...";

    try {
      const response = await fetch(NOTION_SYNC_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tasks: state.tasks }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !Array.isArray(data.tasks)) {
        throw new Error(data.error || `HTTP ${response.status}`);
      }

      const s = data.summary || {};
      window.kanbanSync.replaceTasks(
        data.tasks,
        [
          "Notion 同步完成",
          `看板新增 ${s.addedToBoard ?? 0} 筆`,
          `Notion 新增 ${s.addedToNotion ?? 0} 筆`,
          `以 Notion 為準更新 ${s.updatedOnBoard ?? 0} 筆`,
          `無變更 ${s.unchanged ?? 0} 筆`,
          `略過格式不符 ${s.skipped ?? 0} 筆`,
        ].join("\n")
      );
    } catch (error) {
      showToast(`Notion 同步失敗：${error.message}`, 8000);
    } finally {
      notionSyncBtnEl.disabled = false;
      notionSyncBtnEl.textContent = defaultLabel;
    }
  }

  if (notionSyncBtnEl) {
    notionSyncBtnEl.addEventListener("click", syncWithNotion);
  }

  bindEvents();
  render();
})();

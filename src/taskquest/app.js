/**
 * TASK QUEST — UI controller (vanilla JavaScript).
 * Call initTaskQuest(root) once the markup from template.html is in the page.
 * Returns a cleanup function that removes timers and listeners.
 */
import {
  XP_REWARDS,
  acceptMysteryQuest,
  achievementProgress,
  clearMysteryQuest,
  activeAlerts,
  addTask,
  collectReminders,
  completeTask,
  completionsByDay,
  computeStats,
  createTask,
  dueTime,
  editTask,
  filterTasks,
  isDueSoon,
  levelInfo,
  markNotified,
  mysteryEligibleTasks,
  pickMysteryTask,
  removeTask,
  taskStatus,
  validateTaskInput,
} from "./logic.js";
import { STORAGE_KEY, loadState, normalizeState, saveState } from "./storage.js";
import { hydrateIcons, icon } from "./icons.js";
import {
  BREAK_MS,
  FOCUS_STORAGE_KEY,
  STUDY_MS,
  beginFocus,
  createFocusState,
  focusDuration,
  focusStatsToday,
  loadFocusState,
  nextFocusPhase,
  pauseFocus,
  reconcileFocusTask,
  remainingFocusMs,
  resetFocus,
  saveFocusState,
  settleFocus,
} from "./focus.js";

const VIEW_META = {
  dashboard: { title: "Dashboard", sub: "Your academic quest at a glance" },
  tasks: { title: "My Tasks", sub: "Plan, tackle and conquer your coursework" },
  mystery: { title: "Mystery Quest", sub: "Don't know what to work on? Let your next quest choose you!" },
  focus: { title: "Focus Mode", sub: "Stay focused, complete your quests, and make every minute count." },
  achievements: { title: "Achievements", sub: "Badges you have earned along the way" },
  progress: { title: "Progress", sub: "XP, levels and productivity insights" },
};
const FILTERS = [
  ["all", "All Tasks"],
  ["pending", "Pending"],
  ["completed", "Completed"],
  ["overdue", "Overdue"],
];
const DIFF_LABEL = { easy: "Easy", medium: "Medium", hard: "Hard" };
const STATUS_LABEL = { pending: "Pending", completed: "Completed", overdue: "Overdue" };
const RING_RADIUS = 52;
const RING_CIRC = 2 * Math.PI * RING_RADIUS;

/* ---------- small helpers ---------- */

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const dateFmt = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
const shortDateFmt = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });
const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: "short" });

function formatDue(task) {
  const t = dueTime(task);
  return Number.isFinite(t) ? dateFmt.format(new Date(t)) : "No date";
}

function relative(ms, now = Date.now()) {
  if (!Number.isFinite(ms)) return "";
  const diff = ms - now;
  const abs = Math.abs(diff);
  const MIN = 60 * 1000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;
  let text;
  if (abs < MIN) text = "less than a minute";
  else if (abs < HOUR) {
    const n = Math.round(abs / MIN);
    text = `${n} min`;
  } else if (abs < DAY) {
    const n = Math.round(abs / HOUR);
    text = `${n} hour${n === 1 ? "" : "s"}`;
  } else {
    const n = Math.round(abs / DAY);
    text = `${n} day${n === 1 ? "" : "s"}`;
  }
  return diff >= 0 ? `in ${text}` : `${text} ago`;
}

function toLocalInputValue(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

function greeting(now = new Date()) {
  const h = now.getHours();
  if (h < 5) return "Burning the midnight oil";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/* ---------- main ---------- */

export function initTaskQuest(root) {
  const app = root.matches?.("[data-tq]") ? root : root.querySelector("[data-tq]");
  if (!app) throw new Error("TASK QUEST markup not found");

  let state = loadState();
  // A separate key protects existing task/XP saves from timer changes.
  let focus = reconcileFocusTask(settleFocus(loadFocusState()).focus, state.tasks);
  const ui = {
    view: "dashboard",
    filter: "all",
    editingId: null,
    deleteId: null,
    editingName: false,
    highlightId: null,
    shownXp: state.xp,
    raf: 0,
    bars: {},
    lastFocus: null,
    mysteryCandidateId: null,
    mysteryLastDrawnId: state.mysteryQuestId,
  };
  const timers = new Set();

  const slot = (name) => app.querySelector(`[data-slot="${name}"]`);
  const panel = (view) => app.querySelector(`[data-view-panel="${view}"]`);
  const taskForm = app.querySelector('[data-form="task"]');

  function later(fn, ms) {
    const id = setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
    return id;
  }

  function commit(next, { requireSave = false } = {}) {
    const saved = saveState(next);
    if (requireSave && !saved) return false;

    state = next;
    const aligned = reconcileFocusTask(focus, state.tasks);
    if (aligned !== focus) {
      focus = aligned;
      saveFocusState(focus);
    }
    renderAll();
    return saved;
  }

  function setFocus(next) {
    if (next === focus) return;
    focus = next;
    saveFocusState(focus);
    renderAll();
  }

  /* ---------- shared fragments ---------- */

  function bar(id, percent, variant = "") {
    const from = ui.bars[id] ?? 0;
    return `<div class="tq-bar ${variant}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}">
      <div class="tq-bar-fill" data-bar="${id}" data-target="${percent}" style="width:${from}%"></div>
    </div>`;
  }

  function ring(id, percent, level, size = "") {
    const from = ui.bars[id] ?? 0;
    const offset = RING_CIRC * (1 - from / 100);
    return `<div class="tq-ring ${size}">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle class="tq-ring-track" cx="60" cy="60" r="${RING_RADIUS}" />
        <circle class="tq-ring-fill" data-ring="${id}" data-target="${percent}" cx="60" cy="60" r="${RING_RADIUS}"
          stroke-dasharray="${RING_CIRC.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" />
      </svg>
      <div class="tq-ring-label"><small>Level</small><strong>${level}</strong></div>
    </div>`;
  }

  function animateMeters() {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        app.querySelectorAll("[data-bar]").forEach((el) => {
          const target = Number(el.dataset.target) || 0;
          el.style.width = `${target}%`;
          ui.bars[el.dataset.bar] = target;
        });
        app.querySelectorAll("[data-ring]").forEach((el) => {
          const target = Number(el.dataset.target) || 0;
          el.setAttribute("stroke-dashoffset", (RING_CIRC * (1 - target / 100)).toFixed(2));
          ui.bars[el.dataset.ring] = target;
        });
      });
    });
  }

  function animateXp() {
    const to = state.xp;
    const from = ui.shownXp;
    const paint = (v) =>
      app.querySelectorAll("[data-xp-counter]").forEach((el) => {
        el.textContent = String(v);
      });
    cancelAnimationFrame(ui.raf);
    if (from === to) {
      paint(to);
      return;
    }
    const start = performance.now();
    const duration = 900;
    const step = (t) => {
      const p = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      ui.shownXp = Math.round(from + (to - from) * eased);
      paint(ui.shownXp);
      if (p < 1) ui.raf = requestAnimationFrame(step);
    };
    paint(from);
    ui.raf = requestAnimationFrame(step);
  }

  function emptyState(iconName, title, text, withButton = true) {
    return `<div class="tq-empty">
      <div class="tq-empty-icon">${icon(iconName)}</div>
      <h3>${esc(title)}</h3>
      <p>${esc(text)}</p>
      ${
        withButton
          ? `<button type="button" class="tq-btn tq-btn--primary" data-action="new-task">${icon("plus")}Add a task</button>`
          : ""
      }
    </div>`;
  }

  function difficultyTag(task) {
    return `<span class="tq-diff tq-diff--${task.difficulty}">${DIFF_LABEL[task.difficulty]} · ${
      XP_REWARDS[task.difficulty]
    } XP</span>`;
  }

  /* ---------- chrome: sidebar, topbar, alerts ---------- */

  function renderChrome(now) {
    const info = levelInfo(state.xp);
    const stats = computeStats(state, now);
    const ach = achievementProgress(state);
    const unlockedCount = ach.filter((a) => a.unlocked).length;

    app.querySelectorAll('[data-action="nav"]').forEach((btn) => {
      const active = btn.dataset.view === ui.view;
      btn.classList.toggle("is-active", active);
      if (active) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });
    app.querySelectorAll("[data-view-panel]").forEach((p) => {
      p.classList.toggle("is-active", p.dataset.viewPanel === ui.view);
    });

    const meta = VIEW_META[ui.view];
    slot("page-title").textContent = meta.title;
    slot("page-sub").textContent = meta.sub;

    const open = stats.pending + stats.overdue;
    const navBadge = slot("nav-tasks-badge");
    navBadge.hidden = open === 0;
    navBadge.textContent = String(open);
    slot("nav-ach-badge").textContent = `${unlockedCount}/${ach.length}`;

    slot("sidebar-level").innerHTML = `
      <div class="tq-sidebar-level-top">
        <span class="tq-level-chip">${icon("star")}Level ${info.level}</span>
        <span class="tq-sidebar-xp"><span data-xp-counter>${ui.shownXp}</span> XP</span>
      </div>
      ${bar("sidebar", info.percent, "tq-bar--on-dark")}
      <p>${info.remaining} XP to Level ${info.level + 1}</p>`;

    renderAlerts(now);
  }

  function renderAlerts(now) {
    const alerts = activeAlerts(state, now);
    const dot = slot("alert-count");
    dot.hidden = alerts.length === 0;
    dot.textContent = alerts.length > 9 ? "9+" : String(alerts.length);

    const list = alerts
      .map(
        ({ task, kind }) => `
        <button type="button" class="tq-alert-item tq-alert-item--${kind}" data-action="goto-task" data-id="${esc(task.id)}">
          <span class="tq-alert-icon">${icon(kind === "overdue" ? "alert" : "clock")}</span>
          <span class="tq-alert-text">
            <strong>${esc(task.title)}</strong>
            <small>${kind === "overdue" ? "Overdue · was due" : "Due"} ${relative(dueTime(task), now)}</small>
          </span>
        </button>`,
      )
      .join("");

    slot("alerts-panel").innerHTML = `
      <div class="tq-alerts-head"><strong>Deadline alerts</strong><span>${plural(alerts.length, "alert")}</span></div>
      ${
        alerts.length
          ? `<div class="tq-alerts-list">${list}</div>`
          : `<div class="tq-alerts-empty">${icon("check")}<p>You're all caught up. No overdue or upcoming deadlines in the next 24 hours.</p></div>`
      }`;
  }

  /* ---------- dashboard ---------- */

  function renderDashboard(now) {
    const info = levelInfo(state.xp);
    const stats = computeStats(state, now);
    const upcoming = state.tasks
      .filter((t) => taskStatus(t, now) === "pending")
      .sort((a, b) => dueTime(a) - dueTime(b))
      .slice(0, 5);
    const recent = [...state.tasks]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 5);

    let summary;
    if (!stats.total) summary = "Your quest log is empty. Add your first task to start earning XP.";
    else if (!stats.pending && !stats.overdue) summary = "Every task is complete. Legendary work — add the next challenge!";
    else {
      summary = `You have ${plural(stats.pending + stats.overdue, "open task")}`;
      if (stats.dueSoon) summary += `, ${stats.dueSoon} due in the next 24 hours`;
      summary += ".";
    }

    const nameBlock = ui.editingName
      ? `<form class="tq-name-form" data-form="name">
          <input class="tq-input" name="name" maxlength="40" value="${esc(state.name)}" aria-label="Your name" />
          <button type="submit" class="tq-icon-btn tq-icon-btn--light" aria-label="Save name">${icon("check")}</button>
        </form>`
      : `<span class="tq-hero-name">${esc(state.name)}</span>
         <button type="button" class="tq-icon-btn tq-icon-btn--light tq-icon-btn--sm" data-action="edit-name" aria-label="Change your name">${icon("pencil")}</button>`;

    const statCard = (key, label, value, iconName, action, extra = "") => `
      <button type="button" class="tq-stat tq-stat--${key}" ${action}>
        <span class="tq-stat-icon">${icon(iconName)}</span>
        <span class="tq-stat-value">${value}</span>
        <span class="tq-stat-label">${label}</span>
        ${extra}
      </button>`;

    const upcomingList = upcoming.length
      ? `<ul class="tq-mini-list">${upcoming
          .map(
            (t) => `<li>
              <button type="button" class="tq-mini-item" data-action="goto-task" data-id="${esc(t.id)}">
                <span class="tq-mini-dot tq-mini-dot--${t.difficulty}"></span>
                <span class="tq-mini-text"><strong>${esc(t.title)}</strong><small>${icon("calendar")}${formatDue(t)}</small></span>
                <span class="tq-mini-when ${isDueSoon(t, now) ? "is-soon" : ""}">${relative(dueTime(t), now)}</span>
              </button>
            </li>`,
          )
          .join("")}</ul>`
      : emptyState("calendar", "No upcoming deadlines", "Pending tasks with deadlines will appear here.", false);

    const recentList = recent.length
      ? `<ul class="tq-mini-list">${recent
          .map((t) => {
            const status = taskStatus(t, now);
            return `<li>
              <button type="button" class="tq-mini-item" data-action="goto-task" data-id="${esc(t.id)}">
                <span class="tq-mini-dot tq-mini-dot--${t.difficulty}"></span>
                <span class="tq-mini-text"><strong>${esc(t.title)}</strong><small>${DIFF_LABEL[t.difficulty]} · ${
                  t.completed ? `+${t.xpAwarded} XP earned` : `${XP_REWARDS[t.difficulty]} XP reward`
                }</small></span>
                <span class="tq-pill tq-pill--${status}">${STATUS_LABEL[status]}</span>
              </button>
            </li>`;
          })
          .join("")}</ul>`
      : emptyState("inbox", "No tasks yet", "Tasks you add or update will show up here.", false);

    panel("dashboard").innerHTML = `
      <div class="tq-hero">
        <div class="tq-hero-text">
          <p class="tq-eyebrow">${icon("sparkles")}${greeting(new Date(now))}</p>
          <h2 class="tq-hero-title">Welcome back, ${nameBlock}</h2>
          <p class="tq-hero-sub">${esc(summary)}</p>
          <div class="tq-hero-actions">
            <button type="button" class="tq-btn tq-btn--gold" data-action="new-task">${icon("plus")}Add a task</button>
            <button type="button" class="tq-btn tq-btn--glass" data-action="nav" data-view="tasks">View my tasks${icon("chevron")}</button>
          </div>
        </div>
        <div class="tq-hero-level">
          ${ring("hero-ring", info.percent, info.level)}
          <div class="tq-hero-level-meta">
            <div class="tq-hero-xp"><span data-xp-counter>${ui.shownXp}</span><small>total XP</small></div>
            ${bar("hero", info.percent, "tq-bar--on-dark tq-bar--lg")}
            <div class="tq-bar-caption"><span>${info.current} / ${info.required} XP</span><span>${info.percent}%</span></div>
            <p class="tq-hero-next">${info.remaining} XP to reach Level ${info.level + 1}</p>
          </div>
        </div>
      </div>

      ${
        stats.overdue
          ? `<div class="tq-banner tq-banner--danger">
              ${icon("alert")}
              <div><strong>${plural(stats.overdue, "task")} overdue.</strong> Finish ${
                stats.overdue === 1 ? "it" : "them"
              } to keep your quest on track — you still earn XP.</div>
              <button type="button" class="tq-btn tq-btn--sm tq-btn--danger" data-action="filter-view" data-filter="overdue">Review</button>
            </div>`
          : ""
      }

      <div class="tq-stats">
        ${statCard("total", "Total tasks", stats.total, "tasks", 'data-action="filter-view" data-filter="all"')}
        ${statCard("pending", "Pending", stats.pending, "clock", 'data-action="filter-view" data-filter="pending"')}
        ${statCard("completed", "Completed", stats.completed, "check", 'data-action="filter-view" data-filter="completed"')}
        ${statCard("overdue", "Overdue", stats.overdue, "alert", 'data-action="filter-view" data-filter="overdue"')}
        ${statCard("xp", "Total XP", `<span data-xp-counter>${ui.shownXp}</span>`, "zap", 'data-action="nav" data-view="progress"')}
        ${statCard("level", "Current level", info.level, "star", 'data-action="nav" data-view="progress"', `<span class="tq-stat-note">${info.remaining} XP to next</span>`)}
      </div>

      <div class="tq-grid-2">
        <section class="tq-card">
          <header class="tq-card-head">
            <h3>${icon("clock")}Upcoming deadlines</h3>
            <button type="button" class="tq-link" data-action="filter-view" data-filter="pending">See all</button>
          </header>
          ${upcomingList}
        </section>
        <section class="tq-card">
          <header class="tq-card-head">
            <h3>${icon("sparkles")}Recent tasks</h3>
            <button type="button" class="tq-link" data-action="filter-view" data-filter="all">See all</button>
          </header>
          ${recentList}
        </section>
      </div>`;
  }

  /* ---------- tasks ---------- */

  function taskCard(task, now) {
    const status = taskStatus(task, now);
    const soon = isDueSoon(task, now);
    const highlight = ui.highlightId === task.id ? " is-highlight" : "";
    return `<article class="tq-task tq-task--${status}${highlight}" data-task-id="${esc(task.id)}">
      <button type="button" class="tq-check" data-action="complete-task" data-id="${esc(task.id)}"
        ${task.completed ? 'disabled aria-label="Task completed"' : `aria-label="Mark “${esc(task.title)}” as completed"`}
        title="${task.completed ? "Completed" : `Complete for +${XP_REWARDS[task.difficulty]} XP`}">
        ${icon("check")}
      </button>
      <div class="tq-task-body">
        <div class="tq-task-top">
          <h3 class="tq-task-title">${esc(task.title)}</h3>
          <span class="tq-pill tq-pill--${status}">${STATUS_LABEL[status]}</span>
        </div>
        ${task.description ? `<p class="tq-task-desc">${esc(task.description)}</p>` : ""}
        <div class="tq-task-meta">
          <span class="tq-meta">${icon("calendar")}${formatDue(task)}</span>
          <span class="tq-meta ${status === "overdue" ? "is-danger" : soon ? "is-warning" : ""}">${icon(
            status === "overdue" ? "alert" : "clock",
          )}${
            task.completed
              ? `Done ${relative(new Date(task.completedAt).getTime(), now)}`
              : status === "overdue"
                ? `Overdue by ${relative(dueTime(task), now).replace(" ago", "")}`
                : `Due ${relative(dueTime(task), now)}`
          }</span>
          ${difficultyTag(task)}
          ${task.completed ? `<span class="tq-earned">${icon("zap")}+${task.xpAwarded} XP earned</span>` : ""}
          ${soon && !task.completed ? `<span class="tq-soon-tag">Due soon</span>` : ""}
        </div>
      </div>
      <div class="tq-task-actions">
        <button type="button" class="tq-icon-btn" data-action="edit-task" data-id="${esc(task.id)}" aria-label="Edit “${esc(task.title)}”" title="Edit">${icon("pencil")}</button>
        <button type="button" class="tq-icon-btn tq-icon-btn--danger" data-action="delete-task" data-id="${esc(task.id)}" aria-label="Delete “${esc(task.title)}”" title="Delete">${icon("trash")}</button>
      </div>
    </article>`;
  }

  function renderTasks(now) {
    const stats = computeStats(state, now);
    const counts = { all: stats.total, pending: stats.pending, completed: stats.completed, overdue: stats.overdue };
    const list = filterTasks(state.tasks, ui.filter, now);

    const empties = {
      all: ["inbox", "No tasks yet", "Add your first assignment, exam or reading and start earning XP."],
      pending: ["check", "Nothing pending", "No upcoming tasks right now. Add one to keep the streak going."],
      completed: ["trophy", "No completed tasks yet", "Complete a task to earn XP — it will show up here."],
      overdue: ["shield", "No overdue tasks", "Great job staying on top of your deadlines!"],
    };
    const [ei, et, ex] = empties[ui.filter];

    panel("tasks").innerHTML = `
      <div class="tq-toolbar">
        <div class="tq-filters" role="tablist" aria-label="Filter tasks">
          ${FILTERS.map(
            ([key, label]) => `<button type="button" role="tab" class="tq-filter tq-filter--${key} ${
              ui.filter === key ? "is-active" : ""
            }" aria-selected="${ui.filter === key}" data-action="filter" data-filter="${key}">
              ${label}<span class="tq-filter-count">${counts[key]}</span>
            </button>`,
          ).join("")}
        </div>
        <p class="tq-xp-legend">${icon("zap")}Easy 10 · Medium 20 · Hard 30 XP</p>
      </div>
      <div class="tq-task-list">
        ${list.length ? list.map((t) => taskCard(t, now)).join("") : emptyState(ei, et, ex, ui.filter !== "overdue")}
      </div>`;
  }

  /* ---------- Mystery Quest ---------- */

  function renderMystery(now) {
    const pending = mysteryEligibleTasks(state.tasks);
    const accepted = pending.find((task) => task.id === state.mysteryQuestId) ?? null;
    const candidate = pending.find((task) => task.id === ui.mysteryCandidateId) ?? null;
    const task = accepted ?? candidate;

    let content;
    if (!pending.length) {
      content = `<div class="tq-mystery-empty">
        <div class="tq-mystery-emblem">${icon("trophy")}</div>
        <h3>All quests completed!</h3>
        <p>Add a new task to unlock your next Mystery Quest.</p>
        <button type="button" class="tq-btn tq-btn--primary" data-action="new-task">${icon("plus")}Add Task</button>
      </div>`;
    } else if (!task) {
      content = `<div class="tq-mystery-empty">
        <div class="tq-mystery-emblem">${icon("dice")}</div>
        <h3>Your next challenge is a mystery.</h3>
        <p>You have ${plural(pending.length, "unfinished task")} ready. Reveal one at random and get started.</p>
        <button type="button" class="tq-btn tq-btn--mystery" data-action="mystery-surprise">${icon("dice")}Surprise Me!</button>
      </div>`;
    } else {
      const overdue = taskStatus(task, now) === "overdue";
      content = `<div class="tq-mystery-reveal" aria-live="polite">
        <div class="tq-mystery-selected-top">
          <span class="tq-mystery-label">${icon(accepted ? "check" : "sparkles")}${accepted ? "Accepted quest" : "Mystery revealed"}</span>
          <span class="tq-mystery-status">${accepted ? "In progress" : "Ready to accept"}</span>
        </div>
        <h3 class="tq-mystery-title">${esc(task.title)}</h3>
        ${task.description ? `<p class="tq-mystery-desc">${esc(task.description)}</p>` : ""}
        <div class="tq-mystery-meta">
          ${difficultyTag(task)}
          <span class="tq-mystery-date">${icon("calendar")}${formatDue(task)}</span>
          ${overdue ? `<span class="tq-mystery-late">${icon("alert")}Overdue — still eligible</span>` : ""}
        </div>
        <div class="tq-mystery-reward">${icon("zap")}<strong>+${XP_REWARDS[task.difficulty]} XP</strong><span>normal task reward · earned once</span></div>
        <div class="tq-mystery-actions">
          ${accepted
            ? `<button type="button" class="tq-btn tq-btn--mystery" data-action="mystery-complete" data-id="${esc(task.id)}">${icon("check")}Complete Quest</button>
               <button type="button" class="tq-btn tq-btn--glass" data-action="goto-task" data-id="${esc(task.id)}">View in My Tasks</button>`
            : `<button type="button" class="tq-btn tq-btn--mystery" data-action="mystery-accept" data-id="${esc(task.id)}">${icon("check")}Accept Quest</button>`}
          <button type="button" class="tq-btn tq-btn--glass" data-action="mystery-another" ${pending.length < 2 ? "disabled" : ""}>${icon("dice")}Try Another Quest</button>
        </div>
        ${pending.length === 1 ? `<p class="tq-mystery-note">This is your only unfinished task. Add another task to unlock a different challenge.</p>` : ""}
      </div>`;
    }

    panel("mystery").innerHTML = `<div class="tq-mystery-shell">
      <div class="tq-mystery-heading">
        <span class="tq-mystery-eyebrow">${icon("sparkles")}A NEW CHALLENGE AWAITS</span>
        <h2>Let fate pick your next quest.</h2>
        <p>Choose a surprise from your existing tasks — no extra work, no extra XP rules.</p>
      </div>
      <div class="tq-mystery-panel">${content}</div>
      <div class="tq-mystery-footnote">${icon("shield")}Your tasks, deadlines, achievements and XP stay exactly where they are.</div>
    </div>`;
  }

  function drawMystery({ another = false } = {}) {
    const pending = mysteryEligibleTasks(state.tasks);
    if (!pending.length) {
      ui.mysteryCandidateId = null;
      renderAll();
      toast({ type: "info", title: "No unfinished tasks", message: "Add a task to start a Mystery Quest." });
      return;
    }
    if (another && pending.length === 1) {
      toast({ type: "info", title: "Only one quest available", message: "Add another task to get a different surprise." });
      return;
    }
    if (state.mysteryQuestId && another) {
      // An accepted quest is never replaced without the student's permission.
      if (!window.confirm("Replace your accepted Mystery Quest? Your task and XP will remain unchanged.")) return;
    }
    const previousId = ui.mysteryCandidateId ?? ui.mysteryLastDrawnId ?? state.mysteryQuestId;
    const picked = pickMysteryTask(pending, previousId);
    if (!picked) return;
    ui.mysteryCandidateId = picked.id;
    ui.mysteryLastDrawnId = picked.id;
    if (state.mysteryQuestId) commit(clearMysteryQuest(state));
    else renderAll();
  }

  function acceptMystery(id) {
    if (ui.mysteryCandidateId !== id) return;
    const accepted = acceptMysteryQuest(state, id);
    if (accepted === state) return;
    ui.mysteryCandidateId = null;
    commit(accepted);
    toast({ type: "success", title: "Quest accepted!", message: "Time to complete your challenge.", iconName: "dice" });
  }

  function completeMystery(id, button) {
    if (!state.mysteryQuestId || id !== state.mysteryQuestId) return;
    if (!state.tasks.some((task) => task.id === id && !task.completed)) return;
    complete(id, button, true);
  }

  /* ---------- achievements ---------- */

  function renderAchievements() {
    const list = achievementProgress(state);
    const unlocked = list.filter((a) => a.unlocked).length;
    const percent = Math.round((unlocked / list.length) * 100);

    panel("achievements").innerHTML = `
      <div class="tq-card tq-ach-summary">
        <div class="tq-ach-summary-icon">${icon("trophy")}</div>
        <div class="tq-ach-summary-body">
          <h3>${unlocked} of ${list.length} badges unlocked</h3>
          <p>${
            unlocked === list.length
              ? "You've collected every badge. True quest champion!"
              : "Complete tasks and level up to unlock the rest."
          }</p>
          ${bar("ach-summary", percent, "tq-bar--gold")}
        </div>
      </div>
      <div class="tq-ach-grid">
        ${list
          .map(
            (a) => `<article class="tq-badge ${a.unlocked ? "is-unlocked" : "is-locked"}">
              <div class="tq-badge-medal">${icon(a.icon)}${a.unlocked ? "" : `<span class="tq-badge-lock">${icon("lock")}</span>`}</div>
              <h3>${esc(a.title)}</h3>
              <p>${esc(a.description)}</p>
              ${
                a.unlocked
                  ? `<span class="tq-badge-status">${icon("check")}Unlocked ${shortDateFmt.format(new Date(a.unlockedAt))}</span>`
                  : `<div class="tq-badge-progress">
                      ${bar(`ach-${a.id}`, Math.round((a.value / a.target) * 100))}
                      <small>${a.unit === "level" ? `Level ${levelInfo(state.xp).level} / ${a.target}` : `${a.value} / ${a.target} ${a.unit}`}</small>
                    </div>`
              }
            </article>`,
          )
          .join("")}
      </div>`;
  }

  /* ---------- Focus Mode — task-linked 25/5 study timer ---------- */

  function timeLabel(ms) {
    const seconds = Math.ceil(Math.max(0, ms) / 1000);
    return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function focusPercent(now = Date.now()) {
    return Math.max(0, Math.min(100, (remainingFocusMs(focus, now) / focusDuration(focus.mode)) * 100));
  }

  function paintFocusClock(now = Date.now()) {
    if (ui.view !== "focus") return;
    const clock = panel("focus").querySelector("[data-focus-time]");
    const progress = panel("focus").querySelector("[data-focus-progress]");
    const ringEl = panel("focus").querySelector("[data-focus-ring]");
    if (!clock || !progress || !ringEl) return;
    const remaining = remainingFocusMs(focus, now);
    const percent = focusPercent(now);
    clock.textContent = timeLabel(remaining);
    progress.setAttribute("aria-valuenow", String(Math.round(percent)));
    progress.setAttribute("aria-valuetext", `${timeLabel(remaining)} remaining`);
    ringEl.style.strokeDashoffset = String((2 * Math.PI * 94 * (1 - percent / 100)).toFixed(2));
  }

  function renderFocus(now) {
    const pending = mysteryEligibleTasks(state.tasks);
    const selected = pending.find((task) => task.id === focus.selectedTaskId);
    const stats = focusStatsToday(focus, now);
    const isBreak = focus.mode === "break";
    const waitingBreak = focus.status === "ready-break";
    const waitingStudy = focus.status === "ready-study";
    const running = focus.status === "running";
    const disabled = !isBreak && !selected;
    const progressCirc = (2 * Math.PI * 94).toFixed(2);
    const modes = {
      idle: isBreak ? "Ready for a short break" : "Ready to study",
      running: isBreak ? "Break in progress" : "Focus session in progress",
      paused: "Timer paused",
      "ready-break": "Focus session complete!",
      "ready-study": "Break complete!",
    };

    panel("focus").innerHTML = `<div class="tq-focus-shell">
      <div class="tq-focus-heading">
        <span class="tq-mystery-eyebrow">${icon("sparkles")} MAKE EVERY MINUTE COUNT</span>
        <h2>Your study space</h2>
        <p>One task, one focused session, one step closer to your goal.</p>
      </div>
      <section class="tq-focus-panel" aria-label="Focus timer">
        <div class="tq-focus-column">
          <div class="tq-focus-mode-label">${icon(isBreak ? "coffee" : "timer")} ${isBreak ? "SHORT BREAK · 5 MIN" : "STUDY SESSION · 25 MIN"}</div>
          <div class="tq-focus-dial" role="progressbar" data-focus-progress aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(focusPercent(now))}" aria-label="Time remaining">
            <svg class="tq-focus-svg" viewBox="0 0 220 220" aria-hidden="true">
              <circle class="tq-focus-ring-track" cx="110" cy="110" r="94" />
              <circle class="tq-focus-ring-fill" data-focus-ring cx="110" cy="110" r="94" stroke-dasharray="${progressCirc}" stroke-dashoffset="${(Number(progressCirc) * (1 - focusPercent(now) / 100)).toFixed(2)}" />
            </svg>
            <div class="tq-focus-dial-content">
              <span class="tq-focus-clock" data-focus-time aria-live="off">${timeLabel(remainingFocusMs(focus, now))}</span>
              <span class="tq-focus-clock-caption">${isBreak ? "Time to recharge" : "Time to concentrate"}</span>
            </div>
          </div>
          <div class="tq-focus-status" role="status">${esc(modes[focus.status])}</div>
          <div class="tq-focus-buttons">
            ${waitingBreak
              ? `<button class="tq-btn tq-btn--focus" type="button" data-action="focus-next">${icon("coffee")}Start 5-Minute Break</button>`
              : waitingStudy
                ? `<button class="tq-btn tq-btn--focus" type="button" data-action="focus-next" ${disabled ? "disabled" : ""}>${icon("play")}Start Next Study Session</button>`
                : running
                  ? `<button class="tq-btn tq-btn--focus" type="button" data-action="focus-pause">${icon("pause")}Pause</button>`
                  : `<button class="tq-btn tq-btn--focus" type="button" data-action="focus-start" ${disabled ? "disabled" : ""}>${icon("play")}${focus.status === "paused" ? "Resume" : "Start"}</button>`}
            <button type="button" class="tq-btn tq-btn--focus-reset" data-action="focus-reset">${icon("refresh")}Reset</button>
          </div>
        </div>
        <div class="tq-focus-details">
          <div class="tq-focus-section-title">${icon("target")} Your active quest</div>
          <label class="tq-focus-field" for="tq-focus-task">Choose a pending task</label>
          <select id="tq-focus-task" class="tq-focus-select" data-focus-task ${running ? "disabled" : ""}>
            <option value="">${pending.length ? "Select a task to focus on" : "No pending tasks"}</option>
            ${pending.map((task) => `<option value="${esc(task.id)}" ${task.id === focus.selectedTaskId ? "selected" : ""}>${esc(task.title)} · ${esc(DIFF_LABEL[task.difficulty])}</option>`).join("")}
          </select>
          ${selected
            ? `<div class="tq-focus-task-card"><span>SELECTED QUEST</span><strong>${esc(selected.title)}</strong><small>${difficultyTag(selected)} ${formatDue(selected)}</small></div>`
            : `<div class="tq-focus-help">${pending.length ? "Choose a task before starting a study session." : "Your task list is empty. Add a quest to begin studying."}</div>`}
          ${!pending.length ? `<button type="button" class="tq-btn tq-btn--glass tq-focus-new-task" data-action="new-task">${icon("plus")}Add Task</button>` : ""}
          <div class="tq-focus-session-stats" aria-label="Today's focus statistics">
            <div class="tq-focus-stat"><span>${icon("check")} Sessions today</span><strong>${stats.sessions}</strong></div>
            <div class="tq-focus-stat"><span>${icon("clock")} Focus minutes today</span><strong>${stats.minutes}</strong></div>
          </div>
          <p class="tq-focus-footnote">${icon("shield")} Finishing a focus session does not complete the selected task or award XP. Your task rewards stay unchanged.</p>
        </div>
      </section>
      ${waitingBreak ? `<p class="tq-focus-completed">${icon("star")} Great work! You've completed your focus session. Take a short break.</p>` : ""}
      ${waitingStudy ? `<p class="tq-focus-completed">${icon("star")} Break completed! Ready for your next quest?</p>` : ""}
    </div>`;
  }

  function updateFocusTimer() {
    const now = Date.now();
    const { focus: next, finished } = settleFocus(focus, now);
    if (finished) {
      setFocus(next);
      toast({ type: "success", title: finished === "study" ? "Focus session complete!" : "Break completed!",
        message: finished === "study" ? "Great work! Take a 5-minute break." : "Ready for your next quest?",
        iconName: finished === "study" ? "star" : "coffee" });
    } else {
      paintFocusClock(now);
    }
  }

  /* ---------- progress ---------- */

  function renderProgress(now) {
    const info = levelInfo(state.xp);
    const stats = computeStats(state, now);
    const days = completionsByDay(state, 7, now);
    const maxDay = Math.max(1, ...days.map((d) => d.count));
    const maxXp = Math.max(1, ...Object.values(stats.xpByDifficulty));

    panel("progress").innerHTML = `
      <div class="tq-progress-hero tq-card">
        ${ring("progress-ring", info.percent, info.level, "tq-ring--lg")}
        <div class="tq-progress-main">
          <p class="tq-eyebrow tq-eyebrow--dark">${icon("zap")}Experience</p>
          <h3><span data-xp-counter>${ui.shownXp}</span> XP total</h3>
          ${bar("progress", info.percent, "tq-bar--lg")}
          <div class="tq-bar-caption tq-bar-caption--dark"><span>${info.current} / ${info.required} XP this level</span><span>${info.percent}%</span></div>
          <p class="tq-muted">You need <strong>${info.remaining} XP</strong> to reach Level ${info.level + 1} (at ${info.nextLevelAt} XP). Every 50 XP is one level.</p>
        </div>
      </div>

      <div class="tq-stats tq-stats--4">
        <div class="tq-stat tq-stat--completed is-static"><span class="tq-stat-icon">${icon("check")}</span><span class="tq-stat-value">${state.stats.completed}</span><span class="tq-stat-label">Tasks completed</span></div>
        <div class="tq-stat tq-stat--total is-static"><span class="tq-stat-icon">${icon("target")}</span><span class="tq-stat-value">${stats.completionRate}%</span><span class="tq-stat-label">Completion rate</span></div>
        <div class="tq-stat tq-stat--pending is-static"><span class="tq-stat-icon">${icon("clock")}</span><span class="tq-stat-value">${stats.onTimeRate}%</span><span class="tq-stat-label">Finished on time</span></div>
        <div class="tq-stat tq-stat--overdue is-static"><span class="tq-stat-icon">${icon("flame")}</span><span class="tq-stat-value">${state.stats.hardCompleted}</span><span class="tq-stat-label">Hard tasks done</span></div>
      </div>

      <div class="tq-grid-2">
        <section class="tq-card">
          <header class="tq-card-head"><h3>${icon("zap")}XP by difficulty</h3></header>
          <div class="tq-breakdown">
            ${["easy", "medium", "hard"]
              .map(
                (d) => `<div class="tq-breakdown-row">
                  <div class="tq-breakdown-label"><span class="tq-diff tq-diff--${d}">${DIFF_LABEL[d]}</span><small>${plural(
                    stats.doneByDifficulty[d],
                    "task",
                  )}</small></div>
                  ${bar(`xp-${d}`, Math.round((stats.xpByDifficulty[d] / maxXp) * 100), `tq-bar--${d}`)}
                  <strong>${stats.xpByDifficulty[d]} XP</strong>
                </div>`,
              )
              .join("")}
          </div>
        </section>
        <section class="tq-card">
          <header class="tq-card-head"><h3>${icon("progress")}Last 7 days</h3><span class="tq-muted">${plural(
            days.reduce((s, d) => s + d.count, 0),
            "task",
          )} completed</span></header>
          <div class="tq-chart">
            ${days
              .map(
                (d, i) => `<div class="tq-chart-col">
                  <span class="tq-chart-value">${d.count}</span>
                  <div class="tq-chart-track"><div class="tq-chart-bar" style="height:${Math.round((d.count / maxDay) * 100)}%"></div></div>
                  <small>${i === days.length - 1 ? "Today" : dayFmt.format(d.date)}</small>
                </div>`,
              )
              .join("")}
          </div>
        </section>
      </div>

      <section class="tq-card">
        <header class="tq-card-head"><h3>${icon("target")}Productivity overview</h3></header>
        <div class="tq-overview">
          <div><strong>${stats.total}</strong><span>tasks in your log</span></div>
          <div><strong>${stats.pending}</strong><span>pending</span></div>
          <div><strong>${stats.overdue}</strong><span>overdue</span></div>
          <div><strong>${stats.dueSoon}</strong><span>due within 24h</span></div>
          <div><strong>${Object.keys(state.achievements).length}</strong><span>badges earned</span></div>
        </div>
      </section>`;
  }

  /* ---------- render orchestration ---------- */

  function renderView(now) {
    if (ui.view === "dashboard") renderDashboard(now);
    else if (ui.view === "tasks") renderTasks(now);
    else if (ui.view === "mystery") renderMystery(now);
    else if (ui.view === "focus") renderFocus(now);
    else if (ui.view === "achievements") renderAchievements();
    else renderProgress(now);
  }

  function renderAll() {
    const now = Date.now();
    renderChrome(now);
    renderView(now);
    animateMeters();
    animateXp();
  }

  function setView(view, { scroll = true } = {}) {
    if (!VIEW_META[view]) return;
    ui.view = view;
    ui.editingName = false;
    app.classList.remove("sidebar-open");
    renderAll();
    if (scroll) app.querySelector(".tq-content")?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  /* ---------- toasts ---------- */

  function toast({ type = "info", title, message = "", iconName, action }) {
    const box = slot("toasts");
    const icons = { success: "check", info: "bell", warning: "clock", danger: "alert", achievement: "trophy", level: "star" };
    const el = document.createElement("div");
    el.className = `tq-toast tq-toast--${type}`;
    el.setAttribute("role", type === "danger" ? "alert" : "status");
    el.innerHTML = `
      <span class="tq-toast-icon">${icon(iconName ?? icons[type] ?? "bell")}</span>
      <div class="tq-toast-body"><strong>${esc(title)}</strong>${message ? `<p>${esc(message)}</p>` : ""}
        ${
          action
            ? `<button type="button" class="tq-toast-action" data-action="${action.action}" data-filter="${action.filter ?? ""}">${esc(
                action.label,
              )}</button>`
            : ""
        }
      </div>
      <button type="button" class="tq-toast-close" aria-label="Dismiss">${icon("x")}</button>`;
    const dismiss = () => {
      el.classList.remove("is-in");
      el.classList.add("is-out");
      later(() => el.remove(), 300);
    };
    el.querySelector(".tq-toast-close").addEventListener("click", dismiss);
    el.querySelector(".tq-toast-action")?.addEventListener("click", dismiss);
    box.appendChild(el);
    while (box.children.length > 4) box.firstElementChild?.remove();
    requestAnimationFrame(() => el.classList.add("is-in"));
    later(dismiss, type === "achievement" || type === "level" ? 6500 : 4500);
  }

  function xpBurst(rect, amount) {
    if (!rect) return;
    const el = document.createElement("div");
    el.className = "tq-xp-burst";
    el.textContent = `+${amount} XP`;
    el.style.left = `${rect.left + rect.width / 2}px`;
    el.style.top = `${rect.top}px`;
    app.appendChild(el);
    later(() => el.remove(), 1300);
  }

  /* ---------- reminders ---------- */

  function runReminders() {
    const now = Date.now();
    const reminders = collectReminders(state, now);
    if (!reminders.length) return;
    const overdue = reminders.filter((r) => r.kind === "overdue");
    const soon = reminders.filter((r) => r.kind === "soon");

    if (overdue.length === 1) {
      const t = overdue[0].task;
      toast({
        type: "danger",
        title: "Task overdue",
        message: `“${t.title}” was due ${relative(dueTime(t), now)}.`,
        action: { label: "View overdue", action: "filter-view", filter: "overdue" },
      });
    } else if (overdue.length > 1) {
      toast({
        type: "danger",
        title: `${overdue.length} tasks are overdue`,
        message: "Catch up on them to keep your quest on track.",
        action: { label: "View overdue", action: "filter-view", filter: "overdue" },
      });
    }

    if (soon.length === 1) {
      const t = soon[0].task;
      toast({
        type: "warning",
        title: "Deadline approaching",
        message: `“${t.title}” is due ${relative(dueTime(t), now)}.`,
        action: { label: "View pending", action: "filter-view", filter: "pending" },
      });
    } else if (soon.length > 1) {
      toast({
        type: "warning",
        title: `${soon.length} deadlines in the next 24 hours`,
        message: "Plan your time — these tasks are coming up soon.",
        action: { label: "View pending", action: "filter-view", filter: "pending" },
      });
    }

    commit(markNotified(state, reminders));
  }

  /* ---------- modals ---------- */

  function openModal(name) {
    ui.lastFocus = document.activeElement;
    const modal = app.querySelector(`[data-modal="${name}"]`);
    modal.hidden = false;
    requestAnimationFrame(() => modal.classList.add("is-open"));
    return modal;
  }

  function closeModals() {
    app.querySelectorAll("[data-modal]").forEach((m) => {
      if (m.hidden) return;
      m.classList.remove("is-open");
      later(() => {
        m.hidden = true;
      }, 180);
    });
    ui.editingId = null;
    ui.deleteId = null;
    if (ui.lastFocus && typeof ui.lastFocus.focus === "function" && app.contains(ui.lastFocus)) {
      ui.lastFocus.focus();
    }
  }

  function clearErrors() {
    taskForm.querySelectorAll("[data-error]").forEach((el) => {
      el.textContent = "";
    });
    taskForm.querySelectorAll(".is-invalid").forEach((el) => el.classList.remove("is-invalid"));
  }

  function openTaskModal(id = null) {
    const task = id ? state.tasks.find((t) => t.id === id) : null;
    ui.editingId = task ? task.id : null;
    clearErrors();
    taskForm.reset();

    const now = new Date();
    const fallbackDue = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    fallbackDue.setMinutes(0, 0, 0);

    taskForm.elements.namedItem("title").value = task?.title ?? "";
    taskForm.elements.namedItem("description").value = task?.description ?? "";
    const due = taskForm.elements.namedItem("due");
    due.value = task?.due ?? toLocalInputValue(fallbackDue);
    if (task) due.removeAttribute("min");
    else due.min = toLocalInputValue(now);

    const difficulty = task?.difficulty ?? "medium";
    taskForm.querySelectorAll('input[name="difficulty"]').forEach((r) => {
      r.checked = r.value === difficulty;
      r.disabled = Boolean(task?.completed);
    });
    slot("diff-locked").hidden = !task?.completed;

    slot("task-modal-title").textContent = task ? "Edit task" : "New task";
    slot("task-modal-sub").textContent = task
      ? "Update the details of your task."
      : "Every completed task earns you XP.";
    slot("task-submit").textContent = task ? "Save changes" : "Add task";

    openModal("task");
    later(() => taskForm.elements.namedItem("title").focus(), 50);
  }

  function handleTaskSubmit(event) {
    event.preventDefault();
    const fd = new FormData(taskForm);
    const existing = ui.editingId ? state.tasks.find((t) => t.id === ui.editingId) : null;
    const input = {
      title: String(fd.get("title") ?? ""),
      description: String(fd.get("description") ?? ""),
      due: String(fd.get("due") ?? ""),
      difficulty: existing?.completed ? existing.difficulty : String(fd.get("difficulty") ?? ""),
    };
    const now = Date.now();
    const errors = validateTaskInput(input, { now, isNew: !existing });
    clearErrors();
    const keys = Object.keys(errors);
    if (keys.length) {
      for (const key of keys) {
        const holder = taskForm.querySelector(`[data-error="${key}"]`);
        if (holder) holder.textContent = errors[key];
        taskForm.elements.namedItem(key)?.classList?.add("is-invalid");
      }
      const first = taskForm.elements.namedItem(keys[0]);
      if (first && typeof first.focus === "function") first.focus();
      return;
    }

    if (existing) {
      commit(editTask(state, existing.id, input, now));
      toast({ type: "info", title: "Task updated", message: `“${input.title.trim()}” has been saved.`, iconName: "pencil" });
    } else {
      const task = createTask(input, now);
      const saved = commit(addTask(state, task), { requireSave: true });
      if (!saved) {
        toast({
          type: "danger",
          title: "Task could not be saved",
          message: "Please check your browser storage and try again.",
        });
        return;
      }
      toast({
        type: "success",
        title: "Task added",
        message: `“${task.title}” is worth +${XP_REWARDS[task.difficulty]} XP when completed.`,
        iconName: "plus",
      });
    }
    closeModals();
    later(runReminders, 400);
  }

  function openConfirm(id) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    ui.deleteId = id;
    slot("confirm-text").textContent = task.completed
      ? `“${task.title}” will be removed from your list. XP and badges you've earned stay with you.`
      : `“${task.title}” will be permanently removed. This can't be undone.`;
    openModal("confirm");
    later(() => app.querySelector('[data-action="confirm-delete"]')?.focus(), 50);
  }

  function confirmDelete() {
    const task = state.tasks.find((t) => t.id === ui.deleteId);
    if (!task) return closeModals();
    if (ui.mysteryCandidateId === task.id) ui.mysteryCandidateId = null;
    commit(removeTask(state, task.id));
    closeModals();
    toast({ type: "info", title: "Task deleted", message: `“${task.title}” was removed.`, iconName: "trash" });
  }

  /* ---------- actions ---------- */

  function complete(id, button, fromMystery = false) {
    const rect = button?.getBoundingClientRect();
    if (button) button.disabled = true;
    const result = completeTask(state, id, Date.now());
    if (!result.awarded) {
      toast({ type: "info", title: "Already completed", message: "XP for this task has already been awarded." });
      return;
    }
    const task = result.state.tasks.find((t) => t.id === id);
    if (ui.mysteryCandidateId === id) ui.mysteryCandidateId = null;
    xpBurst(rect, result.awarded);
    commit(result.state);
    toast({
      type: "success",
      title: fromMystery ? "Mystery Quest completed! Great work!" : "Quest complete!",
      message: `+${result.awarded} XP for “${task?.title ?? "task"}”.`,
      iconName: fromMystery ? "dice" : "zap",
    });
    if (result.leveledUp) {
      later(
        () =>
          toast({
            type: "level",
            title: `Level up! You're now Level ${result.level}`,
            message: `Keep going — ${levelInfo(state.xp).remaining} XP to Level ${result.level + 1}.`,
          }),
        350,
      );
    }
    result.unlocked.forEach((a, i) =>
      later(
        () =>
          toast({
            type: "achievement",
            title: `Achievement unlocked: ${a.title}`,
            message: `Congratulations! ${a.description}`,
            iconName: a.icon,
          }),
        700 + i * 350,
      ),
    );
  }

  function gotoTask(id) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    closeAlerts();
    ui.filter = "all";
    ui.highlightId = id;
    setView("tasks", { scroll: false });
    later(() => {
      app.querySelector(`[data-task-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 60);
    later(() => {
      ui.highlightId = null;
      app.querySelector(".tq-task.is-highlight")?.classList.remove("is-highlight");
    }, 2200);
  }

  function toggleAlerts(force) {
    const panelEl = slot("alerts-panel");
    const btn = app.querySelector('[data-action="toggle-alerts"]');
    const open = typeof force === "boolean" ? force : panelEl.hidden;
    panelEl.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
  }
  const closeAlerts = () => toggleAlerts(false);

  function startEditName() {
    ui.editingName = true;
    renderView(Date.now());
    const input = app.querySelector('[data-form="name"] input');
    input?.focus();
    input?.select();
  }

  function saveName(value) {
    const name = String(value ?? "").trim().slice(0, 40);
    ui.editingName = false;
    commit({ ...state, name: name || "Student" });
  }

  /* ---------- event wiring ---------- */

  function onClick(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    if (!target.closest(".tq-notify")) closeAlerts();

    const el = target.closest("[data-action]");
    if (!el || !app.contains(el)) return;
    const { action, id, view, filter } = el.dataset;

    switch (action) {
      case "nav":
        setView(view);
        break;
      case "open-sidebar":
        app.classList.add("sidebar-open");
        break;
      case "close-sidebar":
        app.classList.remove("sidebar-open");
        break;
      case "new-task":
        openTaskModal();
        break;
      case "edit-task":
        openTaskModal(id);
        break;
      case "delete-task":
        openConfirm(id);
        break;
      case "confirm-delete":
        confirmDelete();
        break;
      case "complete-task":
        complete(id, el);
        break;
      case "mystery-surprise":
        drawMystery();
        break;
      case "mystery-another":
        drawMystery({ another: true });
        break;
      case "mystery-accept":
        acceptMystery(id);
        break;
      case "mystery-complete":
        completeMystery(id, el);
        break;
      case "focus-start":
        if (focus.mode === "study" && !state.tasks.some((task) => task.id === focus.selectedTaskId && !task.completed)) break;
        setFocus(beginFocus(focus));
        break;
      case "focus-pause":
        setFocus(pauseFocus(focus));
        break;
      case "focus-reset":
        setFocus(resetFocus(focus));
        break;
      case "focus-next":
        if (focus.status === "ready-study" && !state.tasks.some((task) => task.id === focus.selectedTaskId && !task.completed)) break;
        setFocus(nextFocusPhase(focus));
        break;
      case "close-modal":
        closeModals();
        break;
      case "filter":
        ui.filter = filter;
        renderAll();
        break;
      case "filter-view":
        ui.filter = filter || "all";
        setView("tasks");
        break;
      case "toggle-alerts":
        toggleAlerts();
        break;
      case "goto-task":
        gotoTask(id);
        break;
      case "edit-name":
        startEditName();
        break;
      default:
        break;
    }
  }

  function onSubmit(event) {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.dataset.form === "task") handleTaskSubmit(event);
    if (form.dataset.form === "name") {
      event.preventDefault();
      saveName(new FormData(form).get("name"));
    }
  }

  function onInput(event) {
    const field = event.target;
    if (field instanceof Element && field.matches("[data-focus-task]")) {
      if (focus.status !== "running") {
        const selected = field.value;
        const valid = state.tasks.some((task) => task.id === selected && !task.completed);
        setFocus({ ...focus, selectedTaskId: valid ? selected : null });
      }
      return;
    }
    if (!(field instanceof Element) || !taskForm.contains(field)) return;
    const name = field.getAttribute("name");
    if (!name) return;
    field.classList.remove("is-invalid");
    const holder = taskForm.querySelector(`[data-error="${name}"]`);
    if (holder) holder.textContent = "";
  }

  function onFocusOut(event) {
    const form = event.target instanceof Element ? event.target.closest('[data-form="name"]') : null;
    if (!form) return;
    if (event.relatedTarget instanceof Node && form.contains(event.relatedTarget)) return;
    saveName(form.querySelector("input")?.value);
  }

  function onKeydown(event) {
    if (event.key !== "Escape") return;
    if (ui.editingName) {
      ui.editingName = false;
      renderView(Date.now());
      return;
    }
    closeModals();
    closeAlerts();
    app.classList.remove("sidebar-open");
  }

  function onStorage(event) {
    if (event.key === FOCUS_STORAGE_KEY) {
      focus = reconcileFocusTask(settleFocus(loadFocusState()).focus, state.tasks);
      renderAll();
      return;
    }
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      state = normalizeState(JSON.parse(event.newValue));
      focus = reconcileFocusTask(focus, state.tasks);
      // Reconcile a revealed quest when another tab edits or finishes the task.
      if (!state.tasks.some((task) => task.id === ui.mysteryCandidateId && !task.completed)) {
        ui.mysteryCandidateId = null;
      }
      renderAll();
    } catch {
      /* ignore malformed data from other tabs */
    }
  }

  app.addEventListener("click", onClick);
  app.addEventListener("submit", onSubmit);
  app.addEventListener("input", onInput);
  app.addEventListener("change", onInput);
  app.addEventListener("focusout", onFocusOut);
  document.addEventListener("keydown", onKeydown);
  window.addEventListener("storage", onStorage);

  hydrateIcons(app);
  saveState(state);
  saveFocusState(focus);
  renderAll();
  app.classList.add("is-ready");

  later(runReminders, 900);
  const tick = setInterval(() => {
    if (!ui.editingName) renderAll();
    runReminders();
  }, 30 * 1000);
  // Wall-clock deadline prevents timer drift when the tab is backgrounded.
  const focusTick = setInterval(updateFocusTimer, 250);

  return function destroy() {
    clearInterval(tick);
    clearInterval(focusTick);
    timers.forEach((t) => clearTimeout(t));
    timers.clear();
    cancelAnimationFrame(ui.raf);
    app.removeEventListener("click", onClick);
    app.removeEventListener("submit", onSubmit);
    app.removeEventListener("input", onInput);
    app.removeEventListener("change", onInput);
    app.removeEventListener("focusout", onFocusOut);
    document.removeEventListener("keydown", onKeydown);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * ============================================================================
 * INTERACTIVE JAVASCRIPT TO-DO LIST APPLICATION
 * Pure Vanilla JavaScript (ES6+) Implementation
 * Author: hemabala-bfs
 *
 * Core Concepts Demonstrated:
 * - State Management & Immutability Patterns
 * - Dynamic DOM Manipulation (querySelector, createElement, appendChild)
 * - Event Delegation on Parent Containers
 * - LocalStorage Serialization & Robust Safe Parsing
 * - Array Higher-Order Methods (filter, find, map, reduce)
 * - Accessible Modal Dialog & Toast Notification Logic
 * ============================================================================
 */

'use strict';

// ============================================================================
// 1. CONSTANTS & APPLICATION STATE
// ============================================================================

/** Storage key for persisting tasks in window.localStorage */
const STORAGE_KEY = 'todo_app_tasks_v1';

/**
 * Task Data Structure:
 * @typedef {Object} Task
 * @property {string} id - Unique identifier (e.g., 'task-1718293847291-abc')
 * @property {string} text - Description of the task
 * @property {boolean} completed - Whether the task is completed
 * @property {number} createdAt - Timestamp of task creation
 */

/** @type {Task[]} Master task list representing application state */
let tasks = [];

/** @type {'all' | 'active' | 'completed'} Active filter tab */
let currentFilter = 'all';

/** @type {string | null} ID of task currently undergoing inline edit */
let editingTaskId = null;

/** @type {Function | null} Callback to execute on modal confirmation */
let pendingConfirmAction = null;

// ============================================================================
// 2. DOM ELEMENT REFERENCES
// ============================================================================

const DOM = {
  // Task Creation Form
  taskForm: document.querySelector('#taskForm'),
  taskInput: document.querySelector('#taskInput'),
  inputGroup: document.querySelector('.input-group'),
  inputError: document.querySelector('#inputError'),
  addTaskBtn: document.querySelector('#addTaskBtn'),

  // Filters & Action Toolbar
  filterTabs: document.querySelectorAll('.filter-tab'),
  badgeAll: document.querySelector('#badgeAll'),
  badgeActive: document.querySelector('#badgeActive'),
  badgeCompleted: document.querySelector('#badgeCompleted'),
  clearCompletedBtn: document.querySelector('#clearCompletedBtn'),

  // Metrics & Progress
  totalTasksCount: document.querySelector('#totalTasksCount'),
  completedTasksCount: document.querySelector('#completedTasksCount'),
  progressPercentage: document.querySelector('#progressPercentage'),
  progressBarFill: document.querySelector('#progressBarFill'),
  progressBarTrack: document.querySelector('#progressBarTrack'),
  statActiveCount: document.querySelector('#statActiveCount'),
  statDoneCount: document.querySelector('#statDoneCount'),

  // Task List & Empty State
  taskList: document.querySelector('#taskList'),
  emptyState: document.querySelector('#emptyState'),
  emptyStateTitle: document.querySelector('#emptyStateTitle'),
  emptyStateSubtitle: document.querySelector('#emptyStateSubtitle'),

  // Confirmation Modal
  confirmModal: document.querySelector('#confirmModal'),
  modalTitle: document.querySelector('#modalTitle'),
  modalDescription: document.querySelector('#modalDescription'),
  modalCancelBtn: document.querySelector('#modalCancelBtn'),
  modalConfirmBtn: document.querySelector('#modalConfirmBtn'),

  // Toast Container
  toastContainer: document.querySelector('#toastContainer')
};

// ============================================================================
// 3. UTILITY FUNCTIONS
// ============================================================================

/**
 * Generates a collision-resistant unique identifier.
 * Uses crypto.randomUUID when available with fallback to timestamp + random string.
 * @returns {string} Unique identifier
 */
function generateUniqueId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `task-${crypto.randomUUID()}`;
  }
  const timestamp = Date.now().toString(36);
  const randomSuffix = Math.random().toString(36).substring(2, 9);
  return `task-${timestamp}-${randomSuffix}`;
}

/**
 * Formats a Unix timestamp into a readable date string.
 * @param {number} timestamp - Unix epoch in milliseconds
 * @returns {string} Formatted date label
 */
function formatTimestamp(timestamp) {
  if (!timestamp) return 'Recently';
  const date = new Date(timestamp);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();

  const timeString = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (isToday) {
    return `Today at ${timeString}`;
  }
  return `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })} at ${timeString}`;
}

/**
 * Escapes HTML strings to prevent Cross-Site Scripting (XSS).
 * @param {string} str - Raw user string
 * @returns {string} Sanitized string safe for HTML insertion
 */
function escapeHTML(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ============================================================================
// 4. LOCAL STORAGE PERSISTENCE
// ============================================================================

/**
 * Loads tasks safely from window.localStorage.
 * Validates data integrity and handles parsing errors gracefully.
 * @returns {Task[]} Parsed array of task objects
 */
function loadTasks() {
  try {
    const rawData = window.localStorage.getItem(STORAGE_KEY);
    if (!rawData) {
      return [];
    }
    const parsedData = JSON.parse(rawData);
    if (Array.isArray(parsedData)) {
      // Validate that items conform to task structure
      return parsedData.filter(item => (
        item &&
        typeof item.id === 'string' &&
        typeof item.text === 'string' &&
        typeof item.completed === 'boolean'
      ));
    }
    return [];
  } catch (error) {
    console.error('Failed to load tasks from localStorage:', error);
    showToast('Failed to load saved tasks. Storage reset.', 'warning');
    return [];
  }
}

/**
 * Serializes and persists current tasks array to window.localStorage.
 */
function saveTasks() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (error) {
    console.error('Failed to save tasks to localStorage:', error);
    showToast('Storage limit reached or access denied.', 'warning');
  }
}

// ============================================================================
// 5. TOAST NOTIFICATIONS & MODAL DIALOGS
// ============================================================================

/**
 * Displays a non-intrusive feedback toast message.
 * @param {string} message - Text to display
 * @param {'success' | 'info' | 'warning'} [type='info'] - Severity variant
 */
function showToast(message, type = 'info') {
  if (!DOM.toastContainer) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.setAttribute('role', 'status');

  const icons = {
    success: '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>',
    info: '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>',
    warning: '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>'
  };

  toast.innerHTML = `
    ${icons[type] || icons.info}
    <span>${escapeHTML(message)}</span>
  `;

  DOM.toastContainer.appendChild(toast);

  // Auto-dismiss after 3 seconds
  setTimeout(() => {
    toast.classList.add('toast-hide');
    toast.addEventListener('transitionend', () => toast.remove(), { once: true });
  }, 3000);
}

/**
 * Displays the accessible confirmation modal dialog.
 * @param {string} title - Heading text
 * @param {string} description - Explanation text
 * @param {Function} onConfirm - Action callback executed when user confirms
 */
function showConfirmationModal(title, description, onConfirm) {
  if (!DOM.confirmModal) {
    if (window.confirm(`${title}\n\n${description}`)) {
      onConfirm();
    }
    return;
  }

  DOM.modalTitle.textContent = title;
  DOM.modalDescription.textContent = description;
  pendingConfirmAction = onConfirm;

  DOM.confirmModal.removeAttribute('hidden');
  DOM.modalConfirmBtn.focus();
}

/**
 * Closes the confirmation modal dialog.
 */
function hideConfirmationModal() {
  if (DOM.confirmModal) {
    DOM.confirmModal.setAttribute('hidden', '');
  }
  pendingConfirmAction = null;
}

// ============================================================================
// 6. CORE CRUD OPERATIONS
// ============================================================================

/**
 * Adds a new task to state, saves to localStorage, and updates UI.
 * Validates against empty and whitespace-only submissions.
 * @param {string} text - Task content
 */
function addTask(text) {
  const trimmed = (text || '').trim();

  // Validate input
  if (!trimmed) {
    showInputError('Task title cannot be empty.');
    return;
  }

  // Clear any existing input error
  clearInputError();

  const newTask = {
    id: generateUniqueId(),
    text: trimmed,
    completed: false,
    createdAt: Date.now()
  };

  // Add task to front of array (most recent first)
  tasks.unshift(newTask);
  saveTasks();
  renderTasks();

  // Reset input form
  DOM.taskInput.value = '';
  DOM.taskInput.focus();

  showToast('Task added successfully!', 'success');
}

/**
 * Updates text of an existing task.
 * @param {string} id - Task unique identifier
 * @param {string} newText - Updated description
 */
function editTask(id, newText) {
  const trimmed = (newText || '').trim();

  if (!trimmed) {
    showToast('Task description cannot be empty.', 'warning');
    return;
  }

  const taskIndex = tasks.findIndex(t => t.id === id);
  if (taskIndex !== -1) {
    tasks[taskIndex].text = trimmed;
    saveTasks();
    editingTaskId = null;
    renderTasks();
    showToast('Task updated successfully.', 'success');
  }
}

/**
 * Deletes an individual task by its ID with confirmation.
 * @param {string} id - Task unique identifier
 */
function deleteTask(id) {
  const targetTask = tasks.find(t => t.id === id);
  const taskLabel = targetTask ? `"${targetTask.text.slice(0, 30)}${targetTask.text.length > 30 ? '...' : ''}"` : 'this task';

  showConfirmationModal(
    'Delete Task?',
    `Are you sure you want to permanently delete ${taskLabel}? This action cannot be undone.`,
    () => {
      tasks = tasks.filter(t => t.id !== id);
      saveTasks();
      renderTasks();
      showToast('Task deleted.', 'info');
    }
  );
}

/**
 * Toggles a task's status between active and completed.
 * @param {string} id - Task unique identifier
 */
function toggleTask(id) {
  const task = tasks.find(t => t.id === id);
  if (task) {
    task.completed = !task.completed;
    saveTasks();
    renderTasks();
    showToast(task.completed ? 'Task completed! Great work!' : 'Task marked as active.', 'info');
  }
}

/**
 * Filters tasks according to the selected view mode ('all' | 'active' | 'completed').
 * Does not modify or delete underlying task records.
 * @param {'all' | 'active' | 'completed'} filterName - Filter mode
 */
function filterTasks(filterName) {
  currentFilter = filterName;

  // Update active tab styles & aria attributes
  DOM.filterTabs.forEach(tab => {
    const isTarget = tab.dataset.filter === filterName;
    tab.classList.toggle('active', isTarget);
    tab.setAttribute('aria-selected', isTarget ? 'true' : 'false');
  });

  renderTasks();
}

/**
 * Removes all completed tasks from storage with user confirmation.
 */
function clearCompletedTasks() {
  const completedCount = tasks.filter(t => t.completed).length;
  if (completedCount === 0) return;

  showConfirmationModal(
    'Clear Completed Tasks?',
    `Are you sure you want to remove all ${completedCount} completed ${completedCount === 1 ? 'task' : 'tasks'}?`,
    () => {
      tasks = tasks.filter(t => !t.completed);
      saveTasks();
      renderTasks();
      showToast(`Cleared ${completedCount} completed ${completedCount === 1 ? 'task' : 'tasks'}.`, 'info');
    }
  );
}

// ============================================================================
// 7. RENDERING & DOM UPDATES
// ============================================================================

/**
 * Updates metrics, badges, and progress bar based on current task list state.
 */
function updateStats() {
  const total = tasks.length;
  const completed = tasks.filter(t => t.completed).length;
  const active = total - completed;
  const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);

  // Numbers & text
  DOM.totalTasksCount.textContent = total;
  DOM.completedTasksCount.textContent = completed;
  DOM.statActiveCount.textContent = active;
  DOM.statDoneCount.textContent = completed;

  // Badges in filter tabs
  DOM.badgeAll.textContent = total;
  DOM.badgeActive.textContent = active;
  DOM.badgeCompleted.textContent = completed;

  // Progress Bar
  DOM.progressPercentage.textContent = `${percentage}%`;
  DOM.progressBarFill.style.width = `${percentage}%`;
  DOM.progressBarTrack.setAttribute('aria-valuenow', percentage);

  // Clear completed button state
  DOM.clearCompletedBtn.disabled = completed === 0;
}

/**
 * Renders empty state graphics and descriptive text matching active filter.
 * @param {Task[]} filteredTasks - Sliced tasks matching current filter
 */
function renderEmptyState(filteredTasks) {
  if (filteredTasks.length === 0) {
    DOM.emptyState.classList.add('visible');

    if (tasks.length === 0) {
      DOM.emptyStateTitle.textContent = 'Your list is empty';
      DOM.emptyStateSubtitle.textContent = 'Organize your day! Type a task above and press "Add Task" or Enter.';
    } else if (currentFilter === 'active') {
      DOM.emptyStateTitle.textContent = 'No active tasks';
      DOM.emptyStateSubtitle.textContent = 'Awesome! You have completed every task on your list.';
    } else if (currentFilter === 'completed') {
      DOM.emptyStateTitle.textContent = 'No completed tasks yet';
      DOM.emptyStateSubtitle.textContent = 'Check off a task to track your progress and see it here.';
    }
  } else {
    DOM.emptyState.classList.remove('visible');
  }
}

/**
 * Constructs a task card DOM element for normal display view.
 * @param {Task} task - The task record
 * @returns {HTMLLIElement} Rendered list item element
 */
function createTaskElement(task) {
  const li = document.createElement('li');
  li.className = `task-card ${task.completed ? 'is-completed' : ''}`;
  li.dataset.id = task.id;

  const checkboxId = `chk-${task.id}`;
  const formattedDate = formatTimestamp(task.createdAt);

  li.innerHTML = `
    <div class="task-main">
      <label class="task-checkbox-wrap" for="${checkboxId}" title="Mark as ${task.completed ? 'active' : 'completed'}">
        <input
          type="checkbox"
          id="${checkboxId}"
          class="task-checkbox-native"
          data-action="toggle"
          ${task.completed ? 'checked' : ''}
          aria-label="Mark task '${escapeHTML(task.text)}' as ${task.completed ? 'active' : 'completed'}"
        >
        <span class="task-checkbox-custom" aria-hidden="true">
          <svg class="task-check-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        </span>
      </label>

      <div class="task-details">
        <span class="task-text">${escapeHTML(task.text)}</span>
        <div class="task-meta">
          <span>${formattedDate}</span>
          <span class="task-badge-status ${task.completed ? 'status-badge-completed' : 'status-badge-active'}">
            ${task.completed ? 'Completed' : 'Active'}
          </span>
        </div>
      </div>
    </div>

    <div class="task-actions">
      <button
        type="button"
        class="btn-action btn-action-edit"
        data-action="edit"
        title="Edit task"
        aria-label="Edit task '${escapeHTML(task.text)}'"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
        </svg>
      </button>

      <button
        type="button"
        class="btn-action btn-action-delete"
        data-action="delete"
        title="Delete task"
        aria-label="Delete task '${escapeHTML(task.text)}'"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="3 6 5 6 21 6"></polyline>
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          <line x1="10" y1="11" x2="10" y2="17"></line>
          <line x1="14" y1="11" x2="14" y2="17"></line>
        </svg>
      </button>
    </div>
  `;

  return li;
}

/**
 * Constructs an inline edit element allowing modification of a task.
 * @param {Task} task - The task record
 * @returns {HTMLLIElement} Rendered list item element with edit controls
 */
function createEditElement(task) {
  const li = document.createElement('li');
  li.className = 'task-card is-editing';
  li.dataset.id = task.id;

  li.innerHTML = `
    <form class="edit-task-form" data-action="submit-edit">
      <input
        type="text"
        class="edit-task-input"
        value="${escapeHTML(task.text)}"
        maxlength="200"
        aria-label="Edit task description"
        required
      >
      <div class="edit-actions">
        <button type="button" class="btn btn-save-edit" data-action="save-edit" title="Save changes (Enter)">
          Save
        </button>
        <button type="button" class="btn btn-cancel-edit" data-action="cancel-edit" title="Cancel editing (Esc)">
          Cancel
        </button>
      </div>
    </form>
  `;

  return li;
}

/**
 * Renders all tasks in the list according to the active filter.
 * Uses DocumentFragment for performant DOM batch updates.
 */
function renderTasks() {
  updateStats();

  // Filter tasks based on currentFilter
  let filteredTasks = tasks;
  if (currentFilter === 'active') {
    filteredTasks = tasks.filter(t => !t.completed);
  } else if (currentFilter === 'completed') {
    filteredTasks = tasks.filter(t => t.completed);
  }

  // Clear existing rendered list items
  DOM.taskList.innerHTML = '';

  // Append task elements via DocumentFragment
  const fragment = document.createDocumentFragment();
  filteredTasks.forEach(task => {
    if (task.id === editingTaskId) {
      const editEl = createEditElement(task);
      fragment.appendChild(editEl);
    } else {
      const taskEl = createTaskElement(task);
      fragment.appendChild(taskEl);
    }
  });

  DOM.taskList.appendChild(fragment);

  // Handle empty state visibility
  renderEmptyState(filteredTasks);

  // If in edit mode, auto-focus input
  if (editingTaskId) {
    const editInput = DOM.taskList.querySelector('.edit-task-input');
    if (editInput) {
      editInput.focus();
      // Move cursor to end of text
      editInput.selectionStart = editInput.selectionEnd = editInput.value.length;
    }
  }
}

// ============================================================================
// 8. FORM VALIDATION HELPERS
// ============================================================================

/**
 * Shows an error message below the main task input field with a shake animation.
 * @param {string} message - Validation message
 */
function showInputError(message) {
  DOM.inputError.textContent = message;
  DOM.inputError.classList.add('visible');
  DOM.inputGroup.classList.add('has-error');
  DOM.taskInput.focus();
}

/**
 * Clears the error message below the task input field.
 */
function clearInputError() {
  DOM.inputError.textContent = '';
  DOM.inputError.classList.remove('visible');
  DOM.inputGroup.classList.remove('has-error');
}

// ============================================================================
// 9. EVENT DELEGATION & USER INTERACTIONS
// ============================================================================

/**
 * Sets up Event Delegation on the task list container.
 * Rather than attaching separate event listeners to every dynamic item,
 * a single event listener is attached to the parent `#taskList` container.
 */
function setupEventDelegation() {
  // 1. Click delegation on parent container
  DOM.taskList.addEventListener('click', event => {
    const actionBtn = event.target.closest('[data-action]');
    if (!actionBtn) return;

    const taskCard = actionBtn.closest('.task-card');
    if (!taskCard) return;

    const taskId = taskCard.dataset.id;
    const action = actionBtn.dataset.action;

    switch (action) {
      case 'edit':
        editingTaskId = taskId;
        renderTasks();
        break;

      case 'delete':
        deleteTask(taskId);
        break;

      case 'save-edit': {
        const input = taskCard.querySelector('.edit-task-input');
        if (input) {
          editTask(taskId, input.value);
        }
        break;
      }

      case 'cancel-edit':
        editingTaskId = null;
        renderTasks();
        break;

      default:
        break;
    }
  });

  // 2. Change delegation for task completion checkboxes
  DOM.taskList.addEventListener('change', event => {
    if (event.target.dataset.action === 'toggle') {
      const taskCard = event.target.closest('.task-card');
      if (taskCard) {
        toggleTask(taskCard.dataset.id);
      }
    }
  });

  // 3. Keydown delegation for inline edit input (Enter = Save, Escape = Cancel)
  DOM.taskList.addEventListener('keydown', event => {
    if (event.target.classList.contains('edit-task-input')) {
      const taskCard = event.target.closest('.task-card');
      if (!taskCard) return;

      const taskId = taskCard.dataset.id;

      if (event.key === 'Enter') {
        event.preventDefault();
        editTask(taskId, event.target.value);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        editingTaskId = null;
        renderTasks();
      }
    }
  });
}

/**
 * Initializes global event listeners for the application.
 */
function setupEventListeners() {
  // Task input form submission (Handles button click and Enter key press)
  DOM.taskForm.addEventListener('submit', event => {
    event.preventDefault();
    addTask(DOM.taskInput.value);
  });

  // Live input error clearing on user typing
  DOM.taskInput.addEventListener('input', () => {
    if (DOM.inputError.classList.contains('visible')) {
      clearInputError();
    }
  });

  // Filter tabs click
  DOM.filterTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      filterTasks(tab.dataset.filter);
    });
  });

  // Clear completed tasks button
  DOM.clearCompletedBtn.addEventListener('click', () => {
    clearCompletedTasks();
  });

  // Modal Cancel button
  DOM.modalCancelBtn.addEventListener('click', hideConfirmationModal);

  // Modal Confirm button
  DOM.modalConfirmBtn.addEventListener('click', () => {
    if (typeof pendingConfirmAction === 'function') {
      pendingConfirmAction();
    }
    hideConfirmationModal();
  });

  // Close modal when clicking outside card (backdrop)
  DOM.confirmModal.addEventListener('click', event => {
    if (event.target === DOM.confirmModal) {
      hideConfirmationModal();
    }
  });

  // Keyboard accessibility: Escape key closes modal
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !DOM.confirmModal.hasAttribute('hidden')) {
      hideConfirmationModal();
    }
  });
}

// ============================================================================
// 10. APPLICATION INITIALIZATION
// ============================================================================

/**
 * Boots the application on DOMContentLoaded.
 */
function init() {
  // Load persisted tasks from localStorage
  tasks = loadTasks();

  // Attach event delegation and listeners
  setupEventDelegation();
  setupEventListeners();

  // Initial render
  renderTasks();

  console.info('To-Do List Application initialized successfully.');
}

// Start application when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

// Export for Node.js / testing environments if applicable
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    get tasks() { return tasks; },
    get currentFilter() { return currentFilter; },
    generateUniqueId,
    loadTasks,
    saveTasks,
    addTask,
    editTask,
    deleteTask,
    toggleTask,
    filterTasks,
    clearCompletedTasks,
    STORAGE_KEY
  };
}

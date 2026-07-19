// State Management
const state = {
    tasks: [],
    filteredTasks: [],
    assignees: [], // Stores leads (Người chủ trì)
    activeTab: 'dashboard',
    loading: false,
    theme: 'dark', // 'dark' or 'light'
    isLoggedIn: false,
    currentEditingTaskId: null, // null, 'new', or STT
    currentEditingCollaborators: [], // array of names for dynamic collab edit tags
    settings: {
        adminEmail: 'admin@example.com',
        reminderDaysBefore: 3,
        smtpHost: '',
        smtpPort: 587,
        smtpUser: '',
        smtpSecure: false
    },
    pagination: {
        currentPage: 1,
        rowsPerPage: 10
    },
    filters: {
        search: '',
        status: 'all',
        priority: 'all',
        assignee: 'all', // Represents Lead (Người chủ trì)
        timeframe: 'all'
    },
    charts: {
        statusChart: null,
        assigneeChart: null,
        priorityChart: null
    }
};

let lastSyncTimestamp = null;

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    loadSettings();
    applyTheme();
    setupEventListeners();
    initApp();
});

// Load Settings from API Backend
async function loadSettings() {
    const savedTheme = localStorage.getItem('task_manager_theme');
    if (savedTheme) {
        state.theme = savedTheme;
    } else {
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        state.theme = prefersDark ? 'dark' : 'light';
    }

    if (!state.isLoggedIn) return;

    try {
        const response = await fetch('/api/settings', {
            headers: getAuthHeader()
        });
        if (response.ok) {
            const config = await response.json();
            state.settings = { ...state.settings, ...config };
            
            // Populate form inputs
            const emailInput = document.getElementById('setting-admin-email');
            if (emailInput) emailInput.value = state.settings.adminEmail || '';

            const reminderDaysInput = document.getElementById('setting-reminder-days');
            if (reminderDaysInput) reminderDaysInput.value = state.settings.reminderDaysBefore || 3;

            const smtpHostInput = document.getElementById('setting-smtp-host');
            if (smtpHostInput) smtpHostInput.value = state.settings.smtpHost || '';

            const smtpPortInput = document.getElementById('setting-smtp-port');
            if (smtpPortInput) smtpPortInput.value = state.settings.smtpPort || 587;

            const smtpUserInput = document.getElementById('setting-smtp-user');
            if (smtpUserInput) smtpUserInput.value = state.settings.smtpUser || '';

            const smtpSecureInput = document.getElementById('setting-smtp-secure');
            if (smtpSecureInput) smtpSecureInput.checked = state.settings.smtpSecure || false;
            
            // Clear passwords
            const newPassInput = document.getElementById('setting-new-password');
            if (newPassInput) newPassInput.value = '';
            
            const smtpPassInput = document.getElementById('setting-smtp-pass');
            if (smtpPassInput) smtpPassInput.value = '';
        }
    } catch (err) {
        console.error('Error fetching settings:', err);
    }
}

// Save Admin Settings to API Backend
async function saveSettings(e) {
    if (e) e.preventDefault();
    const adminEmail = document.getElementById('setting-admin-email').value.trim();
    const reminderDaysBefore = parseInt(document.getElementById('setting-reminder-days').value, 10) || 3;
    const newPassword = document.getElementById('setting-new-password').value;

    const payload = {
        adminEmail,
        reminderDaysBefore,
        newPassword
    };

    try {
        const response = await fetch('/api/settings', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...getAuthHeader()
            },
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            showToast('Đã lưu cấu hình tài khoản và cảnh báo thành công!', 'success');
            loadSettings();
        } else {
            const err = await response.json();
            showToast(`Lỗi: ${err.error}`, 'error');
        }
    } catch (err) {
        showToast('Lỗi kết nối máy chủ.', 'error');
    }
}

// Save SMTP Settings to API Backend
async function saveSmtpSettings(e) {
    if (e) e.preventDefault();
    const smtpHost = document.getElementById('setting-smtp-host').value.trim();
    const smtpPort = parseInt(document.getElementById('setting-smtp-port').value, 10) || 587;
    const smtpUser = document.getElementById('setting-smtp-user').value.trim();
    const smtpPass = document.getElementById('setting-smtp-pass').value;
    const smtpSecure = document.getElementById('setting-smtp-secure').checked;

    const payload = {
        adminEmail: state.settings.adminEmail,
        reminderDaysBefore: state.settings.reminderDaysBefore,
        smtpHost,
        smtpPort,
        smtpUser,
        smtpPass: smtpPass.trim() !== '' ? smtpPass : undefined,
        smtpSecure
    };

    try {
        const response = await fetch('/api/settings', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...getAuthHeader()
            },
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            showToast('Đã lưu cấu hình máy chủ SMTP thành công!', 'success');
            loadSettings();
        } else {
            const err = await response.json();
            showToast(`Lỗi: ${err.error}`, 'error');
        }
    } catch (err) {
        showToast('Lỗi kết nối máy chủ.', 'error');
    }
}

// Toggle & Apply Theme
function applyTheme() {
    const body = document.body;
    const themeIcon = document.getElementById('theme-icon');
    const themeText = document.getElementById('theme-text');

    if (state.theme === 'light') {
        body.classList.add('light-theme');
        if (themeIcon) themeIcon.className = 'lucide-sun';
        if (themeText) themeText.textContent = 'Giao diện Sáng';
    } else {
        body.classList.remove('light-theme');
        if (themeIcon) themeIcon.className = 'lucide-moon';
        if (themeText) themeText.textContent = 'Giao diện Tối';
    }
    localStorage.setItem('task_manager_theme', state.theme);
    
    // Re-render charts to pick up theme color changes
    if (state.tasks.length > 0) {
        setTimeout(renderCharts, 100);
    }
}

function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
}

// Event Listeners
function setupEventListeners() {
    // Sidebar Navigation
    const navItems = document.querySelectorAll('.nav-item');
    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const tabId = item.getAttribute('data-tab');
            switchTab(tabId);
        });
    });

    // Manual Refresh Button
    const refreshBtn = document.getElementById('btn-refresh');
    if (refreshBtn) {
        refreshBtn.addEventListener('click', () => {
            fetchData(true);
        });
    }

    // Theme Toggle Button
    const themeToggleBtn = document.getElementById('theme-toggle-btn');
    if (themeToggleBtn) {
        themeToggleBtn.addEventListener('click', toggleTheme);
    }

    // Settings Form Submit (Admin & Alert settings)
    const settingsForm = document.getElementById('settings-form');
    if (settingsForm) {
        settingsForm.addEventListener('submit', (e) => {
            saveSettings(e);
        });
    }

    // SMTP Settings Form Submit
    const smtpSettingsForm = document.getElementById('smtp-settings-form');
    if (smtpSettingsForm) {
        smtpSettingsForm.addEventListener('submit', (e) => {
            saveSmtpSettings(e);
        });
    }

    // Filter Controls
    const searchInput = document.getElementById('filter-search');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            state.filters.search = e.target.value;
            state.pagination.currentPage = 1;
            applyFilters();
        });
    }

    const filterStatus = document.getElementById('filter-status');
    if (filterStatus) {
        filterStatus.addEventListener('change', (e) => {
            state.filters.status = e.target.value;
            state.pagination.currentPage = 1;
            applyFilters();
        });
    }

    const filterPriority = document.getElementById('filter-priority');
    if (filterPriority) {
        filterPriority.addEventListener('change', (e) => {
            state.filters.priority = e.target.value;
            state.pagination.currentPage = 1;
            applyFilters();
        });
    }

    const filterAssignee = document.getElementById('filter-assignee');
    if (filterAssignee) {
        filterAssignee.addEventListener('change', (e) => {
            state.filters.assignee = e.target.value;
            state.pagination.currentPage = 1;
            applyFilters();
        });
    }

    const filterTimeframe = document.getElementById('filter-timeframe');
    if (filterTimeframe) {
        filterTimeframe.addEventListener('change', (e) => {
            state.filters.timeframe = e.target.value;
            state.pagination.currentPage = 1;
            applyFilters();
        });
    }

    // Clear Filters Button
    const clearFiltersBtn = document.getElementById('btn-clear-filters');
    if (clearFiltersBtn) {
        clearFiltersBtn.addEventListener('click', clearFilters);
    }

    // Table Pagination Events
    const prevPageBtn = document.getElementById('btn-prev-page');
    if (prevPageBtn) {
        prevPageBtn.addEventListener('click', () => {
            if (state.pagination.currentPage > 1) {
                state.pagination.currentPage--;
                renderTable();
            }
        });
    }

    const nextPageBtn = document.getElementById('btn-next-page');
    if (nextPageBtn) {
        nextPageBtn.addEventListener('click', () => {
            const maxPage = Math.ceil(state.filteredTasks.length / state.pagination.rowsPerPage);
            if (state.pagination.currentPage < maxPage) {
                state.pagination.currentPage++;
                renderTable();
            }
        });
    }

    // Add task button click
    const addTaskBtn = document.getElementById('btn-add-task');
    if (addTaskBtn) {
        addTaskBtn.addEventListener('click', () => {
            if (!state.isLoggedIn) {
                showToast('Bạn phải đăng nhập để thực hiện chức năng này', 'warning');
                openLoginModal();
                return;
            }
            openAddTaskModal();
        });
    }

    // Login/Logout Trigger Button
    const loginTriggerBtn = document.getElementById('btn-login-trigger');
    if (loginTriggerBtn) {
        loginTriggerBtn.addEventListener('click', () => {
            if (state.isLoggedIn) {
                sessionStorage.removeItem('admin_token');
                updateLoginUI(false);
                showToast('Đã đăng xuất tài khoản quản trị!', 'info');
            } else {
                openLoginModal();
            }
        });
    }

    // Close Login Modal Button
    const closeLoginBtn = document.getElementById('btn-close-login');
    if (closeLoginBtn) {
        closeLoginBtn.addEventListener('click', closeLoginModal);
    }

    // Login Form Submit handler
    const loginForm = document.getElementById('admin-login-form');
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const passwordInput = document.getElementById('login-password-input');
            const password = passwordInput.value;
            
            try {
                const response = await fetch('/api/auth/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ password })
                });
                
                if (response.ok) {
                    const data = await response.json();
                    sessionStorage.setItem('admin_token', data.token);
                    updateLoginUI(true);
                    closeLoginModal();
                    showToast('Đăng nhập quản trị thành công!', 'success');
                    passwordInput.value = '';
                } else {
                    const err = await response.json();
                    showToast(err.error || 'Sai mật khẩu!', 'error');
                }
            } catch (err) {
                showToast('Lỗi kết nối máy chủ', 'error');
            }
        });
    }

    // Edit button click in modal
    const editTaskBtn = document.getElementById('btn-edit-task');
    if (editTaskBtn) {
        editTaskBtn.addEventListener('click', () => {
            if (!state.isLoggedIn) {
                showToast('Bạn phải đăng nhập để chỉnh sửa công việc', 'warning');
                openLoginModal();
                return;
            }
            enterEditMode();
        });
    }

    // Cancel edit button click in modal
    const cancelEditBtn = document.getElementById('btn-cancel-edit');
    if (cancelEditBtn) {
        cancelEditBtn.addEventListener('click', () => {
            exitEditMode();
        });
    }

    // Save button click in modal
    const saveTaskBtn = document.getElementById('btn-save-task');
    if (saveTaskBtn) {
        saveTaskBtn.addEventListener('click', () => {
            saveTaskEdits();
        });
    }

    // Modal Close Event
    const modalCloseBtn = document.querySelector('.modal-close');
    if (modalCloseBtn) {
        modalCloseBtn.addEventListener('click', closeModal);
    }

    // Delete task button click event delegation
    document.addEventListener('click', (e) => {
        const targetBtn = e.target.closest('#btn-delete-task');
        if (targetBtn) {
            e.preventDefault();
            deleteTask();
        }
    });

    // Add Collaborator tag button inside modal
    const addCollabBtn = document.getElementById('btn-add-collab');
    if (addCollabBtn) {
        addCollabBtn.addEventListener('click', () => {
            addCollaboratorTag();
        });
    }

    const collabInput = document.getElementById('modal-input-collab-add');
    if (collabInput) {
        collabInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                addCollaboratorTag();
            }
        });
    }
}

// Helper to get Authorization Header
function getAuthHeader() {
    const token = sessionStorage.getItem('admin_token');
    return token ? { 'Authorization': `Bearer ${token}` } : {};
}

// Check admin login status
async function checkLoginStatus() {
    const token = sessionStorage.getItem('admin_token');
    if (!token) {
        updateLoginUI(false);
        return;
    }

    try {
        const response = await fetch('/api/auth/check', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (response.ok) {
            updateLoginUI(true);
        } else {
            sessionStorage.removeItem('admin_token');
            updateLoginUI(false);
        }
    } catch (e) {
        console.error('Check login error:', e);
        updateLoginUI(false);
    }
}

// Update login state and toggle elements visibility
function updateLoginUI(isLoggedIn) {
    state.isLoggedIn = isLoggedIn;
    const body = document.body;
    const loginText = document.getElementById('login-btn-text');
    const loginIcon = document.querySelector('#btn-login-trigger i');

    if (isLoggedIn) {
        body.classList.add('logged-in');
        if (loginText) loginText.textContent = 'Đăng xuất';
        if (loginIcon) {
            loginIcon.className = 'lucide-unlock';
        }
        
        const adminPanel = document.getElementById('settings-admin-panel');
        if (adminPanel) adminPanel.style.display = 'grid';
        
        const lockNotice = document.getElementById('settings-lock-notice');
        if (lockNotice) lockNotice.style.display = 'none';
        
        loadSettings();
    } else {
        body.classList.remove('logged-in');
        if (loginText) loginText.textContent = 'Đăng nhập';
        if (loginIcon) {
            loginIcon.className = 'lucide-lock';
        }
        
        const adminPanel = document.getElementById('settings-admin-panel');
        if (adminPanel) adminPanel.style.display = 'none';
        
        const lockNotice = document.getElementById('settings-lock-notice');
        if (lockNotice) lockNotice.style.display = 'flex';
    }
    
    // Refresh task lists
    applyFilters();
}

function openLoginModal() {
    const modal = document.getElementById('login-modal');
    if (modal) modal.classList.add('active');
}

function closeLoginModal() {
    const modal = document.getElementById('login-modal');
    if (modal) modal.classList.remove('active');
}

// Initialize Application Data
async function initApp() {
    await checkLoginStatus();
    fetchData();
}

// Fetch Tasks from PostgreSQL REST API
async function fetchData(isManual = false) {
    if (state.loading) return;
    setLoadingState(true);

    const syncStatusEl = document.getElementById('sync-status-text');
    const syncDot = document.getElementById('sync-dot');
    const refreshBtnIcon = document.querySelector('#btn-refresh i');

    if (syncDot) syncDot.className = 'sync-dot syncing';
    if (refreshBtnIcon) refreshBtnIcon.classList.add('rotate-icon');
    if (syncStatusEl) syncStatusEl.textContent = 'Đang tải dữ liệu...';

    try {
        const response = await fetch('/api/tasks');
        if (!response.ok) throw new Error('Không thể tải danh sách công việc');
        
        const tasks = await response.json();
        
        const today = new Date();
        today.setHours(0,0,0,0);
        
        state.tasks = tasks.map(t => {
            const startDate = t.startDate ? parseDate(t.startDate) : null;
            const dueDate = t.dueDate ? parseDate(t.dueDate) : null;
            let isOverdue = false;
            if (dueDate && t.status !== 'Hoàn thành') {
                isOverdue = dueDate < today;
            }
            return {
                ...t,
                startDate,
                dueDate,
                startDateStr: startDate ? formatDateStr(startDate) : '',
                dueDateStr: dueDate ? formatDateStr(dueDate) : '',
                isOverdue
            };
        });

        // Rebuild Leads dropdown options list
        const leadsSet = new Set();
        state.tasks.forEach(t => {
            if (t.lead) leadsSet.add(t.lead.trim());
        });
        state.assignees = Array.from(leadsSet).sort();

        lastSyncTimestamp = new Date();
        updateSyncStatusUI();
        
        populateFilterDropdowns();
        applyFilters();

        if (isManual) {
            showToast('Đồng bộ cơ sở dữ liệu thành công!', 'success');
        }

    } catch (error) {
        console.error('Fetch error:', error);
        if (syncDot) syncDot.className = 'sync-dot error';
        if (syncStatusEl) syncStatusEl.textContent = 'Lỗi kết nối';
        showToast(`Kết nối thất bại: ${error.message}`, 'error');
    } finally {
        setLoadingState(false);
        if (refreshBtnIcon) {
            refreshBtnIcon.classList.remove('rotate-icon');
        }
    }
}



// Flexible Date Parser (supports YYYY-MM-DD, DD/MM/YYYY, etc.)
function parseDate(dateStr) {
    if (!dateStr) return null;
    if (dateStr instanceof Date) return dateStr;
    
    // Try YYYY-MM-DD or YYYY-MM-DDT... (forces parsing using local timezone parameters)
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || /^\d{4}-\d{2}-\d{2}T/.test(dateStr)) {
        const clean = dateStr.substring(0, 10);
        const parts = clean.split('-');
        const year = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);
        return new Date(year, month, day);
    }
    
    // Try DD/MM/YYYY
    const parts = dateStr.split(/[\/\-]/);
    if (parts.length === 3) {
        // If year is parts[2]
        if (parts[2].length === 4) {
            const day = parseInt(parts[0], 10);
            const month = parseInt(parts[1], 10) - 1; // 0-indexed month
            const year = parseInt(parts[2], 10);
            return new Date(year, month, day);
        }
        // If year is parts[0]
        if (parts[0].length === 4) {
            const year = parseInt(parts[0], 10);
            const month = parseInt(parts[1], 10) - 1;
            const day = parseInt(parts[2], 10);
            return new Date(year, month, day);
        }
    }
    
    const parsed = Date.parse(dateStr);
    return isNaN(parsed) ? null : new Date(parsed);
}

// Helper function to format Date object into DD/MM/YYYY
function formatDateStr(date) {
    if (!date) return '-';
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
}

// Helper function to format Date object into local YYYY-MM-DD
function formatLocalDateToISO(date) {
    if (!date) return null;
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// Helper function to format date for display (supports Date object or raw string fallback)
function formatDateDisplay(date, rawStr) {
    if (date) return formatDateStr(date);
    if (!rawStr) return '-';
    const parsed = parseDate(rawStr);
    if (parsed) return formatDateStr(parsed);
    return rawStr;
}

// Populating filter lists
function populateFilterDropdowns() {
    const filterAssignee = document.getElementById('filter-assignee');

    if (filterAssignee) {
        filterAssignee.innerHTML = '<option value="all">Tất cả Người chủ trì</option>';
        state.assignees.forEach(lead => {
            const option = document.createElement('option');
            option.value = lead;
            option.textContent = lead;
            filterAssignee.appendChild(option);
        });
    }
}

// Filter and Sort Application Logic
function applyFilters() {
    const { search, status, priority, assignee, timeframe } = state.filters;
    const searchLower = search.toLowerCase().trim();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    state.filteredTasks = state.tasks.filter(task => {
        // 1. Text Search (Matches Task Name, description, notes, lead, collaborators)
        const matchesSearch = !searchLower || 
            task.taskName.toLowerCase().includes(searchLower) ||
            (task.description && task.description.toLowerCase().includes(searchLower)) ||
            (task.notes && task.notes.toLowerCase().includes(searchLower)) ||
            task.lead.toLowerCase().includes(searchLower) ||
            (Array.isArray(task.collaborators) && task.collaborators.some(c => c.toLowerCase().includes(searchLower)));

        // 2. Status filter
        const matchesStatus = status === 'all' || task.status === status;

        // 3. Priority filter
        const matchesPriority = priority === 'all' || task.priority === priority;

        // 4. Lead (Assignee) filter
        const matchesAssignee = assignee === 'all' || 
            task.lead.toLowerCase().includes(assignee.toLowerCase());

        // 5. Timeframe Filter
        let matchesTimeframe = true;
        if (timeframe === 'overdue') {
            matchesTimeframe = task.isOverdue;
        } else if (timeframe === 'today' && task.dueDate) {
            const taskDue = new Date(task.dueDate);
            taskDue.setHours(0,0,0,0);
            matchesTimeframe = taskDue.getTime() === today.getTime();
        } else if (timeframe === 'week' && task.dueDate) {
            const oneWeekLater = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
            matchesTimeframe = task.dueDate >= today && task.dueDate <= oneWeekLater;
        } else if (timeframe === 'month' && task.dueDate) {
            const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
            matchesTimeframe = task.dueDate >= today && task.dueDate <= endOfMonth;
        }

        return matchesSearch && matchesStatus && matchesPriority && matchesAssignee && matchesTimeframe;
    });

    renderFiltersBadges();
    renderActiveTabContent();
}

// Render selected filters as badges for user convenience
function renderFiltersBadges() {
    const badgeRow = document.getElementById('filter-badge-row');
    if (!badgeRow) return;

    badgeRow.innerHTML = '';
    const { status, priority, assignee, timeframe, search } = state.filters;

    const createBadge = (label, key, value) => {
        const badge = document.createElement('div');
        badge.className = 'filter-badge';
        badge.innerHTML = `
            <span>${label}: <strong>${value}</strong></span>
            <i class="lucide-x" data-key="${key}"></i>
        `;
        badge.querySelector('i').addEventListener('click', () => {
            removeFilter(key);
        });
        badgeRow.appendChild(badge);
    };

    if (search) createBadge('Tìm kiếm', 'search', search);
    if (status !== 'all') createBadge('Trạng thái', 'status', status);
    if (priority !== 'all') createBadge('Độ ưu tiên', 'priority', priority);
    if (assignee !== 'all') createBadge('Chủ trì', 'assignee', assignee);
    
    if (timeframe !== 'all') {
        const labels = { overdue: 'Quá hạn', today: 'Hôm nay', week: 'Trong tuần', month: 'Trong tháng' };
        createBadge('Thời hạn', 'timeframe', labels[timeframe]);
    }

    lucide.createIcons();
}

function removeFilter(key) {
    state.filters[key] = key === 'search' ? '' : 'all';
    
    // Sync UI elements
    const el = document.getElementById(`filter-${key}`);
    if (el) {
        if (key === 'search') el.value = '';
        else el.value = 'all';
    }
    
    state.pagination.currentPage = 1;
    applyFilters();
}

function clearFilters() {
    state.filters = {
        search: '',
        status: 'all',
        priority: 'all',
        assignee: 'all',
        timeframe: 'all'
    };

    // Reset UI controls
    ['search', 'status', 'priority', 'assignee', 'timeframe'].forEach(id => {
        const el = document.getElementById(`filter-${id}`);
        if (el) {
            if (id === 'search') el.value = '';
            else el.value = 'all';
        }
    });

    state.pagination.currentPage = 1;
    applyFilters();
}

// Render dynamic content based on selected tab
function renderActiveTabContent() {
    // Render static parts like KPI summary counters
    renderKpiSummary();

    if (state.activeTab === 'dashboard') {
        renderCharts();
    } else if (state.activeTab === 'kanban') {
        renderKanban();
    } else if (state.activeTab === 'table') {
        renderTable();
    } else if (state.activeTab === 'timeline') {
        renderTimeline();
    }
}

// Switch between tabs
function switchTab(tabId) {
    state.activeTab = tabId;
    
    // Update Sidebar Navigation state
    const navItems = document.querySelectorAll('.nav-item');
    navItems.forEach(item => {
        if (item.getAttribute('data-tab') === tabId) {
            item.classList.add('active');
        } else {
            item.classList.remove('active');
        }
    });

    // Update visibility of content sections
    const sections = document.querySelectorAll('.tab-section');
    sections.forEach(sec => {
        if (sec.id === `tab-${tabId}`) {
            sec.classList.add('active');
        } else {
            sec.classList.remove('active');
        }
    });

    // Apply filters which triggers actual render for selected view
    applyFilters();
}

// Render KPI Summary Cards
function renderKpiSummary() {
    const totalTasksVal = document.getElementById('kpi-total-val');
    const inProgressVal = document.getElementById('kpi-inprogress-val');
    const completedVal = document.getElementById('kpi-completed-val');
    const overdueVal = document.getElementById('kpi-overdue-val');
    const completionRateVal = document.getElementById('kpi-rate-val');

    const total = state.tasks.length;
    const completed = state.tasks.filter(t => t.status === 'Hoàn thành').length;
    const inProgress = state.tasks.filter(t => t.status === 'Đang thực hiện').length;
    const overdue = state.tasks.filter(t => t.isOverdue).length;
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;

    if (totalTasksVal) totalTasksVal.textContent = total;
    if (inProgressVal) inProgressVal.textContent = inProgress;
    if (completedVal) completedVal.textContent = completed;
    
    if (overdueVal) {
        overdueVal.textContent = overdue;
        // Glow danger card if there are overdue items
        const card = overdueVal.closest('.kpi-card');
        if (overdue > 0) {
            card.style.borderColor = 'var(--status-failed)';
            card.style.boxShadow = '0 0 10px rgba(239, 68, 68, 0.2)';
        } else {
            card.style.borderColor = '';
            card.style.boxShadow = '';
        }
    }
    
    if (completionRateVal) completionRateVal.textContent = `${rate}%`;
}

// Render KPI & Distribution Charts
function renderCharts() {
    if (state.tasks.length === 0) return;

    const ctxStatus = document.getElementById('chart-status');
    const ctxAssignee = document.getElementById('chart-assignee');
    const ctxPriority = document.getElementById('chart-priority');

    if (!ctxStatus || !ctxAssignee || !ctxPriority) return;

    // Destroy existing charts to reload with clean canvases
    if (state.charts.statusChart) state.charts.statusChart.destroy();
    if (state.charts.assigneeChart) state.charts.assigneeChart.destroy();
    if (state.charts.priorityChart) state.charts.priorityChart.destroy();

    // Chart Options & Palette adaptation
    const isDark = state.theme === 'dark';
    const textColor = isDark ? '#94a3b8' : '#64748b';
    const gridColor = isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(100, 116, 139, 0.08)';
    
    const statusData = {
        'Đang thực hiện': 0,
        'Hoàn thành': 0,
        'Quá hạn': 0
    };
    
    state.filteredTasks.forEach(t => {
        if (statusData[t.status] !== undefined) {
            statusData[t.status]++;
        } else {
            if (t.status.includes('thực hiện')) statusData['Đang thực hiện']++;
            else if (t.status.includes('thành')) statusData['Hoàn thành']++;
            else statusData['Quá hạn']++;
        }
    });

    const statusColors = {
        'Đang thực hiện': 'rgb(245, 158, 11)',   // Amber
        'Hoàn thành': 'rgb(16, 185, 129)',       // Green
        'Quá hạn': 'rgb(239, 68, 68)'            // Red
    };

    // 1. Status Doughnut Chart
    state.charts.statusChart = new Chart(ctxStatus, {
        type: 'doughnut',
        data: {
            labels: Object.keys(statusData),
            datasets: [{
                data: Object.values(statusData),
                backgroundColor: Object.keys(statusData).map(k => statusColors[k]),
                borderWidth: isDark ? 2 : 1,
                borderColor: isDark ? '#1e293b' : '#ffffff'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: textColor, font: { family: 'Plus Jakarta Sans', weight: 500 } }
                }
            },
            cutout: '65%'
        }
    });

    // 2. Lead (Assignee) Stacked Bar Chart
    const assigneeStats = {};
    state.assignees.forEach(lead => {
        assigneeStats[lead] = { 'Đang thực hiện': 0, 'Hoàn thành': 0, 'Quá hạn': 0 };
    });

    state.filteredTasks.forEach(t => {
        state.assignees.forEach(lead => {
            if (t.lead.toLowerCase().includes(lead.toLowerCase())) {
                const status = statusData[t.status] !== undefined ? t.status : 'Quá hạn';
                assigneeStats[lead][status]++;
            }
        });
    });

    const activeAssignees = state.assignees.filter(lead => {
        return Object.values(assigneeStats[lead]).reduce((a, b) => a + b, 0) > 0;
    });

    state.charts.assigneeChart = new Chart(ctxAssignee, {
        type: 'bar',
        data: {
            labels: activeAssignees,
            datasets: [
                {
                    label: 'Đang thực hiện',
                    data: activeAssignees.map(a => assigneeStats[a]['Đang thực hiện']),
                    backgroundColor: 'rgba(245, 158, 11, 0.85)',
                },
                {
                    label: 'Hoàn thành',
                    data: activeAssignees.map(a => assigneeStats[a]['Hoàn thành']),
                    backgroundColor: 'rgba(16, 185, 129, 0.85)',
                },
                {
                    label: 'Quá hạn',
                    data: activeAssignees.map(a => assigneeStats[a]['Quá hạn']),
                    backgroundColor: 'rgba(239, 68, 68, 0.85)',
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: {
                    stacked: true,
                    grid: { color: gridColor },
                    ticks: { color: textColor, font: { family: 'Plus Jakarta Sans' } }
                },
                y: {
                    stacked: true,
                    grid: { color: gridColor },
                    ticks: { color: textColor, font: { family: 'Plus Jakarta Sans' }, precision: 0 }
                }
            },
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: textColor, font: { family: 'Plus Jakarta Sans', weight: 500 } }
                }
            }
        }
    });

    // 3. Priority Pie Chart (Khẩn & Thường)
    const priData = { 'Khẩn': 0, 'Thường': 0 };
    state.filteredTasks.forEach(t => {
        const p = t.priority;
        if (priData[p] !== undefined) priData[p]++;
        else if (p.toLowerCase().includes('khẩn') || p.toLowerCase().includes('cao')) priData['Khẩn']++;
        else priData['Thường']++;
    });

    const priorityColors = {
        'Khẩn': 'rgb(239, 68, 68)',
        'Thường': 'rgb(59, 130, 246)' // Sleek blue color matching style.css --priority-medium
    };

    state.charts.priorityChart = new Chart(ctxPriority, {
        type: 'pie',
        data: {
            labels: Object.keys(priData),
            datasets: [{
                data: Object.values(priData),
                backgroundColor: Object.keys(priData).map(k => priorityColors[k]),
                borderWidth: isDark ? 2 : 1,
                borderColor: isDark ? '#1e293b' : '#ffffff'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: textColor, font: { family: 'Plus Jakarta Sans', weight: 500 } }
                }
            }
        }
    });
}

// Render Kanban Column Views
function renderKanban() {
    const kanbanBoard = document.querySelector('.kanban-board');
    if (!kanbanBoard) return;

    // Define columns (Removed Planned)
    const columns = {
        'inprogress': { title: 'Đang thực hiện', countEl: 'count-inprogress', containerEl: 'kanban-inprogress', status: 'Đang thực hiện' },
        'completed': { title: 'Hoàn thành', countEl: 'count-completed', containerEl: 'kanban-completed', status: 'Hoàn thành' },
        'failed': { title: 'Quá hạn', countEl: 'count-failed', containerEl: 'kanban-failed', status: 'Quá hạn' }
    };

    // Group items into columns
    const grouped = { 'Đang thực hiện': [], 'Hoàn thành': [], 'Quá hạn': [] };
    state.filteredTasks.forEach(task => {
        if (grouped[task.status] !== undefined) {
            grouped[task.status].push(task);
        } else {
            grouped['Đang thực hiện'].push(task);
        }
    });

    // Render cards for each column
    Object.keys(columns).forEach(colKey => {
        const col = columns[colKey];
        const container = document.getElementById(col.containerEl);
        const countSpan = document.getElementById(col.countEl);

        const tasksInCol = grouped[col.status];
        
        if (countSpan) countSpan.textContent = tasksInCol.length;
        if (!container) return;

        container.innerHTML = '';

        if (tasksInCol.length === 0) {
            container.innerHTML = `
                <div class="blank-state" style="padding: 24px; min-height: 120px;">
                    <p style="font-size: 12px; color: var(--text-muted);">Không có nhiệm vụ</p>
                </div>
            `;
            return;
        }

        tasksInCol.forEach(task => {
            const card = document.createElement('div');
            card.className = 'kanban-card';
            card.draggable = true;
            card.dataset.id = task.id;

            // Class and styling variables based on priority
            let priBadgeClass = 'badge-pri-medium'; // Thường
            if (task.priority === 'Khẩn') priBadgeClass = 'badge-pri-high'; // Khẩn

            const formattedDate = formatDateDisplay(task.dueDate, task.dueDateStr) === '-' ? 'Chưa định hạn' : formatDateDisplay(task.dueDate, task.dueDateStr);
            const dateOverdueClass = task.isOverdue ? 'overdue' : '';

            card.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <span class="card-tag ${priBadgeClass}">${task.priority}</span>
                </div>
                <div class="card-title">${task.taskName}</div>
                <div class="card-desc">${task.description || 'Không có mô tả chi tiết'}</div>
                <div class="card-footer">
                    <div class="card-date ${dateOverdueClass}">
                        <i class="lucide-calendar" style="width:12px; height:12px;"></i>
                        <span>${formattedDate}</span>
                    </div>
                    <div class="card-assignee" title="${task.lead}">
                        <i class="lucide-user" style="width:11px; height:11px;"></i>
                        <span>${task.lead}</span>
                    </div>
                </div>
            `;

            // Card Click event to view full details
            card.addEventListener('click', () => {
                openTaskDetail(task);
            });

            // Drag and Drop functionality
            card.addEventListener('dragstart', (e) => {
                e.dataTransfer.setData('text/plain', task.id);
                card.style.opacity = '0.5';
            });

            card.addEventListener('dragend', () => {
                card.style.opacity = '1';
            });

            container.appendChild(card);
        });
    });

    lucide.createIcons();
    setupKanbanDragDrop(columns);
}

// Kanban Drag and Drop listeners
function setupKanbanDragDrop(columns) {
    Object.keys(columns).forEach(colKey => {
        const col = columns[colKey];
        const container = document.getElementById(col.containerEl);
        if (!container) return;

        container.addEventListener('dragover', (e) => {
            e.preventDefault();
            container.style.backgroundColor = 'rgba(255,255,255,0.01)';
        });

        container.addEventListener('dragleave', () => {
            container.style.backgroundColor = '';
        });

        container.addEventListener('drop', async (e) => {
            e.preventDefault();
            container.style.backgroundColor = '';
            
            const taskId = e.dataTransfer.getData('text/plain');
            const task = state.tasks.find(t => String(t.id) === String(taskId));
            
            if (task && task.status !== col.status) {
                if (!state.isLoggedIn) {
                    showToast('Bạn phải đăng nhập để thay đổi trạng thái công việc', 'warning');
                    openLoginModal();
                    return;
                }

                // Sync status change directly to PostgreSQL DB
                try {
                    const response = await fetch(`/api/tasks/${task.stt}`, {
                        method: 'PUT',
                        headers: {
                            'Content-Type': 'application/json',
                            ...getAuthHeader()
                        },
                        body: JSON.stringify({
                            ...task,
                            status: col.status,
                            startDate: formatLocalDateToISO(task.startDate),
                            dueDate: formatLocalDateToISO(task.dueDate)
                        })
                    });

                    if (response.ok) {
                        showToast(`Đã chuyển "${task.taskName}" sang trạng thái "${col.status}"!`, 'success');
                        fetchData();
                    } else {
                        const err = await response.json();
                        showToast(`Lỗi đồng bộ trạng thái: ${err.error}`, 'error');
                        fetchData();
                    }
                } catch (err) {
                    showToast('Lỗi kết nối máy chủ', 'error');
                    fetchData();
                }
            }
        });
    });
}

// Helper to calculate time remaining or overdue days
function getRemainingTimeInfo(task) {
    if (task.status === 'Hoàn thành') {
        return { text: 'Đã hoàn thành', class: 'completed' };
    }
    if (!task.dueDate) {
        return { text: 'Chưa định hạn', class: 'completed' };
    }

    const today = new Date();
    today.setHours(0,0,0,0);
    const dueDate = new Date(task.dueDate);
    dueDate.setHours(0,0,0,0);

    const diffTime = dueDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
        return { text: `Quá hạn ${Math.abs(diffDays)} ngày`, class: 'overdue' };
    } else if (diffDays === 0) {
        return { text: 'Hết hạn hôm nay', class: 'warning' };
    } else if (diffDays <= 3) {
        return { text: `Còn ${diffDays} ngày`, class: 'warning' };
    } else {
        return { text: `Còn ${diffDays} ngày`, class: 'remaining' };
    }
}

// Render Paginated Task Table List
function renderTable() {
    const tbody = document.getElementById('table-body');
    const paginationInfo = document.getElementById('pagination-info');
    if (!tbody) return;

    tbody.innerHTML = '';

    if (state.filteredTasks.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="9">
                    <div class="blank-state">
                        <i class="lucide-clipboard-list"></i>
                        <h3>Không tìm thấy kết quả</h3>
                        <p>Vui lòng thử cấu hình lại các điều kiện lọc hoặc từ khóa tìm kiếm.</p>
                    </div>
                </td>
            </tr>
        `;
        if (paginationInfo) paginationInfo.textContent = 'Hiển thị 0 của 0';
        updatePaginationButtons(1, 1);
        return;
    }

    const { currentPage, rowsPerPage } = state.pagination;
    const startIndex = (currentPage - 1) * rowsPerPage;
    const endIndex = Math.min(startIndex + rowsPerPage, state.filteredTasks.length);
    const paginatedItems = state.filteredTasks.slice(startIndex, endIndex);

    paginatedItems.forEach((task, index) => {
        const row = document.createElement('tr');
        row.dataset.id = task.id;

        const remainingInfo = getRemainingTimeInfo(task);

        // Class determinations
        let statusBadgeClass = 'badge-inprogress';
        if (task.status === 'Hoàn thành') statusBadgeClass = 'badge-completed';
        if (task.status === 'Quá hạn') statusBadgeClass = 'badge-failed';

        let priBadgeClass = 'badge-pri-medium'; // Thường
        if (task.priority === 'Khẩn') priBadgeClass = 'badge-pri-high'; // Khẩn

        const dueDateText = formatDateDisplay(task.dueDate, task.dueDateStr);
        const dateOverdueStyle = task.isOverdue ? 'color: var(--status-failed); font-weight: 700;' : '';

        row.innerHTML = `
            <td><strong>${startIndex + index + 1}</strong></td>
            <td><div class="cell-task-name" title="${task.taskName}">${task.taskName}</div></td>
            <td><div class="cell-desc" title="${task.description}">${task.description || '-'}</div></td>
            <td><span class="badge ${statusBadgeClass}">${task.status}</span></td>
            <td><span class="badge ${priBadgeClass}">${task.priority}</span></td>
            <td>${formatDateDisplay(task.startDate, task.startDateStr)}</td>
            <td><span style="${dateOverdueStyle}">${dueDateText}</span></td>
            <td><span class="cell-remaining ${remainingInfo.class}">${remainingInfo.text}</span></td>
            <td style="text-align: center; width: 60px;">
                <button class="btn-delete-row admin-only" title="Hủy bỏ công việc" style="background: none; border: none; color: var(--status-failed); cursor: pointer; padding: 4px; display: inline-flex; align-items: center; justify-content: center; transition: opacity 0.2s;" data-stt="${task.stt}">
                    <i data-lucide="trash-2" style="width: 15px; height: 15px;"></i>
                </button>
            </td>
        `;

        row.addEventListener('click', () => {
            openTaskDetail(task);
        });

        const deleteRowBtn = row.querySelector('.btn-delete-row');
        if (deleteRowBtn) {
            deleteRowBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                deleteTaskByStt(task.stt);
            });
        }

        tbody.appendChild(row);
    });

    // Update Pagination Texts
    if (paginationInfo) {
        paginationInfo.textContent = `Hiển thị ${startIndex + 1} - ${endIndex} của ${state.filteredTasks.length} nhiệm vụ`;
    }

    const maxPage = Math.ceil(state.filteredTasks.length / rowsPerPage);
    updatePaginationButtons(currentPage, maxPage);
    lucide.createIcons();
}

function updatePaginationButtons(current, max) {
    const prevBtn = document.getElementById('btn-prev-page');
    const nextBtn = document.getElementById('btn-next-page');

    if (prevBtn) prevBtn.disabled = current <= 1;
    if (nextBtn) nextBtn.disabled = current >= max;
}

// Render Timeline / Gantt chart
function renderTimeline() {
    const container = document.getElementById('timeline-container');
    const monthsGrid = document.getElementById('timeline-months');
    if (!container) return;

    container.innerHTML = '';

    const validDateTasks = state.filteredTasks.filter(t => t.startDate && t.dueDate);

    if (validDateTasks.length === 0) {
        container.innerHTML = `
            <div class="blank-state">
                <i class="lucide-calendar-days"></i>
                <h3>Thiếu thông tin tiến độ</h3>
                <p>Không có nhiệm vụ nào có đủ thông tin ngày giao việc và ngày hết hạn để lập sơ đồ tiến độ.</p>
            </div>
        `;
        if (monthsGrid) monthsGrid.style.display = 'none';
        return;
    }

    if (monthsGrid) monthsGrid.style.display = '';

    // Find overall date range
    const startTimes = validDateTasks.map(t => t.startDate.getTime());
    const dueTimes = validDateTasks.map(t => t.dueDate.getTime());
    
    const minTime = Math.min(...startTimes);
    const maxTime = Math.max(...dueTimes);
    
    // Add small buffer to start/end dates (e.g. 2 days)
    const timeBuffer = 2 * 24 * 60 * 60 * 1000;
    const timelineStart = minTime - timeBuffer;
    const timelineEnd = maxTime + timeBuffer;
    const timelineRange = timelineEnd - timelineStart;

    // Render Month Headers dynamically
    renderTimelineMonthHeaders(timelineStart, timelineEnd);

    validDateTasks.forEach(task => {
        const item = document.createElement('div');
        item.className = 'timeline-item';

        const taskStart = task.startDate.getTime();
        const taskDue = task.dueDate.getTime();

        const offsetPercent = ((taskStart - timelineStart) / timelineRange) * 100;
        let widthPercent = ((taskDue - taskStart) / timelineRange) * 100;

        // Ensure visible width for zero-duration tasks
        if (widthPercent < 2) widthPercent = 2;

        let statusClass = 'inprogress';
        if (task.status === 'Hoàn thành') statusClass = 'completed';
        if (task.status === 'Quá hạn') statusClass = 'failed';

        // Calculate progress text
        const durationDays = Math.ceil((taskDue - taskStart) / (24 * 60 * 60 * 1000));
        const durationText = `${durationDays} ngày`;

        item.innerHTML = `
            <div class="timeline-task-info">
                <div class="timeline-task-name" title="${task.taskName}">${task.taskName}</div>
                <div class="timeline-task-meta">Chủ trì: ${task.lead}</div>
            </div>
            <div class="timeline-bar-wrapper">
                <div class="timeline-bar ${statusClass}" 
                     style="--timeline-start: ${offsetPercent}%; --timeline-width: ${widthPercent}%;"></div>
                <div class="timeline-bar-label" style="--timeline-start: ${offsetPercent}%">
                    ${formatDateDisplay(task.startDate, task.startDateStr)} → ${formatDateDisplay(task.dueDate, task.dueDateStr)} (${durationText})
                </div>
            </div>
        `;

        item.addEventListener('click', () => {
            openTaskDetail(task);
        });

        container.appendChild(item);
    });
}

function renderTimelineMonthHeaders(startMs, endMs) {
    const monthsGrid = document.getElementById('timeline-months');
    if (!monthsGrid) return;

    monthsGrid.innerHTML = '';
    
    const startDate = new Date(startMs);
    const endDate = new Date(endMs);
    
    const monthsList = [];
    const currDate = new Date(startDate.getFullYear(), startDate.getMonth(), 1);

    while (currDate <= endDate) {
        monthsList.push(new Date(currDate));
        currDate.setMonth(currDate.getMonth() + 1);
    }

    if (monthsList.length === 0) return;

    monthsList.forEach((date, index) => {
        const el = document.createElement('div');
        el.className = 'timeline-month-label';
        // Format as "Tháng MM/YYYY"
        const formatted = `Tháng ${(date.getMonth() + 1).toString().padStart(2, '0')}/${date.getFullYear().toString().substr(-2)}`;
        el.textContent = formatted;
        monthsGrid.appendChild(el);
    });

    // Make space matches grid columns
    monthsGrid.style.display = 'grid';
    monthsGrid.style.gridTemplateColumns = `repeat(${monthsList.length}, 1fr)`;
}

// Open Detail View Modal
function openTaskDetail(task) {
    const modal = document.getElementById('detail-modal');
    if (!modal) return;

    // Reset edit mode UI
    const container = document.getElementById('modal-container-box');
    if (container) container.classList.remove('is-editing');
    state.currentEditingTaskId = task.id;

    // Load values into modal HTML (Read-only view)
    document.getElementById('modal-task-name').textContent = task.taskName;
    document.getElementById('modal-stt').textContent = task.stt;
    document.getElementById('modal-status').textContent = task.status;
    document.getElementById('modal-priority').textContent = task.priority;
    document.getElementById('modal-start-date').textContent = formatDateDisplay(task.startDate, task.startDateStr) || 'Chưa cập nhật';
    document.getElementById('modal-due-date').textContent = formatDateDisplay(task.dueDate, task.dueDateStr) || 'Chưa cập nhật';
    document.getElementById('modal-lead').textContent = task.lead;
    document.getElementById('modal-desc').textContent = task.description || 'Không có tóm tắt trích yếu.';
    document.getElementById('modal-notes').textContent = task.notes || 'Không có ghi chú chỉ đạo.';

    // Render Collaborators tags (Read-only)
    const collabListContainer = document.getElementById('modal-collaborators-list');
    if (collabListContainer) {
        collabListContainer.innerHTML = '';
        const collabs = Array.isArray(task.collaborators) ? task.collaborators : [];
        if (collabs.length === 0) {
            collabListContainer.innerHTML = '<span style="color: var(--text-muted); font-size:13px; font-style:italic;">Không có người phối hợp</span>';
        } else {
            collabs.forEach(c => {
                const tag = document.createElement('span');
                tag.className = 'collab-tag';
                tag.textContent = c;
                collabListContainer.appendChild(tag);
            });
        }
    }

    // Style badge classes dynamically inside modal
    const statusPill = document.getElementById('modal-status');
    let statusClass = 'badge-inprogress';
    if (task.status === 'Hoàn thành') statusClass = 'badge-completed';
    if (task.status === 'Quá hạn') statusClass = 'badge-failed';
    statusPill.className = `badge ${statusClass}`;

    const priorityPill = document.getElementById('modal-priority');
    let priClass = 'badge-pri-medium'; // Thường
    if (task.priority === 'Khẩn') priClass = 'badge-pri-high'; // Khẩn
    priorityPill.className = `badge ${priClass}`;

    // Populate Form Inputs for editing
    document.getElementById('modal-input-task-name').value = task.taskName;
    document.getElementById('modal-input-status').value = task.status;
    document.getElementById('modal-input-priority').value = task.priority;
    document.getElementById('modal-input-start-date').value = formatLocalDateToISO(task.startDate) || '';
    document.getElementById('modal-input-due-date').value = formatLocalDateToISO(task.dueDate) || '';
    document.getElementById('modal-input-lead').value = task.lead || '';
    document.getElementById('modal-input-desc').value = task.description || '';
    document.getElementById('modal-input-notes').value = task.notes || '';

    // Store current collaborators list for editing
    state.currentEditingCollaborators = [...(Array.isArray(task.collaborators) ? task.collaborators : [])];
    renderCollaboratorEditTags();

    // Show modal overlay
    modal.classList.add('active');
    
    lucide.createIcons();
}

function renderCollaboratorEditTags() {
    const container = document.getElementById('modal-input-collaborators-tags');
    if (!container) return;

    container.innerHTML = '';
    
    if (state.currentEditingCollaborators.length === 0) {
        container.innerHTML = '<span style="color: var(--text-muted); font-size:12px; font-style:italic; padding: 4px;">Chưa chọn người phối hợp</span>';
        return;
    }

    state.currentEditingCollaborators.forEach((c, idx) => {
        const tag = document.createElement('span');
        tag.className = 'collab-tag';
        tag.innerHTML = `
            <span>${c}</span>
            <button class="btn-remove-tag" type="button" onclick="removeCollaboratorTag(${idx})">&times;</button>
        `;
        container.appendChild(tag);
    });
}

function addCollaboratorTag() {
    const input = document.getElementById('modal-input-collab-add');
    if (!input) return;

    const val = input.value.trim();
    if (!val) return;

    if (state.currentEditingCollaborators.includes(val)) {
        showToast('Người phối hợp này đã có trong danh sách!', 'warning');
        return;
    }

    state.currentEditingCollaborators.push(val);
    input.value = '';
    renderCollaboratorEditTags();
}

window.removeCollaboratorTag = function(idx) {
    state.currentEditingCollaborators.splice(idx, 1);
    renderCollaboratorEditTags();
};

function enterEditMode() {
    if (!state.isLoggedIn) {
        showToast('Bạn phải đăng nhập để chỉnh sửa công việc', 'warning');
        openLoginModal();
        return;
    }
    const container = document.getElementById('modal-container-box');
    if (container) container.classList.add('is-editing');
}

function exitEditMode() {
    if (state.currentEditingTaskId === 'new') {
        closeModal();
    } else {
        const container = document.getElementById('modal-container-box');
        if (container) container.classList.remove('is-editing');
    }
}

function openAddTaskModal() {
    if (!state.isLoggedIn) {
        showToast('Bạn phải đăng nhập để thực hiện chức năng này', 'warning');
        openLoginModal();
        return;
    }

    const modal = document.getElementById('detail-modal');
    if (!modal) return;

    state.currentEditingTaskId = 'new';
    state.currentEditingCollaborators = [];
    renderCollaboratorEditTags();
    
    // Reset STT display (will be auto assigned by PostgreSQL database)
    document.getElementById('modal-stt').textContent = 'Tự động cấp';

    // Reset Form Inputs
    document.getElementById('modal-input-task-name').value = '';
    document.getElementById('modal-input-status').value = 'Đang thực hiện';
    document.getElementById('modal-input-priority').value = 'Thường';
    
    const todayISO = formatLocalDateToISO(new Date());
    document.getElementById('modal-input-start-date').value = todayISO;
    document.getElementById('modal-input-due-date').value = todayISO;
    
    document.getElementById('modal-input-lead').value = '';
    document.getElementById('modal-input-collab-add').value = '';
    document.getElementById('modal-input-desc').value = '';
    document.getElementById('modal-input-notes').value = '';

    const container = document.getElementById('modal-container-box');
    if (container) container.classList.add('is-editing');

    modal.classList.add('active');
    lucide.createIcons();
}

async function saveTaskEdits() {
    if (!state.isLoggedIn) {
        showToast('Bạn phải đăng nhập để thực hiện chức năng này', 'error');
        return;
    }

    const taskName = document.getElementById('modal-input-task-name').value.trim();
    if (!taskName) {
        showToast('Tên công việc không được để trống!', 'warning');
        return;
    }

    const stt = parseInt(document.getElementById('modal-stt').textContent, 10);
    const status = document.getElementById('modal-input-status').value;
    const priority = document.getElementById('modal-input-priority').value;
    const startDateStr = document.getElementById('modal-input-start-date').value.trim();
    const dueDateStr = document.getElementById('modal-input-due-date').value.trim();
    const lead = document.getElementById('modal-input-lead').value.trim();
    const collaborators = state.currentEditingCollaborators;
    const description = document.getElementById('modal-input-desc').value.trim();
    const notes = document.getElementById('modal-input-notes').value.trim();

    if (!lead) {
        showToast('Người chủ trì không được để trống!', 'warning');
        return;
    }

    const payload = {
        taskName,
        description,
        status,
        priority,
        startDate: startDateStr || null,
        dueDate: dueDateStr || null,
        lead,
        collaborators,
        notes
    };

    setLoadingState(true);
    try {
        const isNew = state.currentEditingTaskId === 'new';
        const url = isNew ? '/api/tasks' : `/api/tasks/${stt}`;
        const method = isNew ? 'POST' : 'PUT';

        const response = await fetch(url, {
            method,
            headers: {
                'Content-Type': 'application/json',
                ...getAuthHeader()
            },
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            const resData = await response.json();
            showToast(isNew ? 'Thêm công việc mới thành công!' : 'Đã cập nhật công việc thành công!', 'success');
            
            // Set loading state to false before fetching to prevent early return guard in fetchData
            setLoadingState(false);

            // Refresh data in background
            await fetchData();
            
            // Find the saved task and keep the modal open in read-only mode showing the new details
            const savedStt = isNew ? resData.stt : stt;
            const savedTask = state.tasks.find(t => Number(t.stt) === Number(savedStt));
            if (savedTask) {
                openTaskDetail(savedTask);
            } else {
                closeModal();
            }
        } else {
            const err = await response.json();
            showToast(`Lỗi lưu công việc: ${err.error}`, 'error');
        }
    } catch (e) {
        console.error('Error saving task:', e);
        showToast('Lỗi kết nối máy chủ', 'error');
    } finally {
        setLoadingState(false);
    }
}

function closeModal() {
    const modal = document.getElementById('detail-modal');
    if (modal) {
        modal.classList.remove('active');
    }
    state.currentEditingTaskId = null;
}

async function deleteTaskByStt(stt) {
    if (!state.isLoggedIn) {
        showToast('Bạn phải đăng nhập để thực hiện chức năng này', 'error');
        return;
    }

    const task = state.tasks.find(t => Number(t.stt) === stt);
    if (!task) return;

    if (!confirm(`Bạn có chắc chắn muốn xóa/hủy bỏ công việc "${task.taskName}" khỏi danh sách? Thao tác này sẽ đồng bộ xóa trong cơ sở dữ liệu.`)) {
        return;
    }

    setLoadingState(true);
    try {
        const response = await fetch(`/api/tasks/${stt}`, {
            method: 'DELETE',
            headers: getAuthHeader()
        });

        if (response.ok) {
            showToast('Đã xóa công việc khỏi danh sách thành công!', 'success');
            closeModal();
            fetchData();
        } else {
            const err = await response.json();
            showToast(`Lỗi: ${err.error}`, 'error');
        }
    } catch (err) {
        console.error('Delete error:', err);
        showToast('Lỗi kết nối máy chủ', 'error');
    } finally {
        setLoadingState(false);
    }
}

async function deleteTask() {
    const sttEl = document.getElementById('modal-stt');
    if (!sttEl) return;
    
    const stt = parseInt(sttEl.textContent, 10);
    if (isNaN(stt)) return;

    await deleteTaskByStt(stt);
}

function updateSyncStatusUI() {
    const syncStatusEl = document.getElementById('sync-status-text');
    const syncDot = document.getElementById('sync-dot');

    if (syncDot) syncDot.className = 'sync-dot';
    
    if (syncStatusEl && lastSyncTimestamp) {
        const hours = lastSyncTimestamp.getHours().toString().padStart(2, '0');
        const minutes = lastSyncTimestamp.getMinutes().toString().padStart(2, '0');
        const seconds = lastSyncTimestamp.getSeconds().toString().padStart(2, '0');
        syncStatusEl.textContent = `Đồng bộ lúc ${hours}:${minutes}:${seconds}`;
    }
}

function setLoadingState(isLoading) {
    state.loading = isLoading;
    const loaders = document.querySelectorAll('.loader-container');
    const tabContents = document.querySelectorAll('.tab-section-content');

    loaders.forEach(loader => {
        loader.style.display = isLoading ? 'flex' : 'none';
    });

    tabContents.forEach(content => {
        content.style.opacity = isLoading ? '0.3' : '1';
        content.style.pointerEvents = isLoading ? 'none' : 'auto';
    });
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    let iconName = 'lucide-info';
    if (type === 'success') iconName = 'lucide-check-circle';
    if (type === 'error') iconName = 'lucide-alert-triangle';
    if (type === 'warning') iconName = 'lucide-alert-circle';

    toast.innerHTML = `
        <i class="${iconName}"></i>
        <span>${message}</span>
    `;

    container.appendChild(toast);
    lucide.createIcons();

    setTimeout(() => {
        toast.classList.add('show');
    }, 10);

    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 4000);
}

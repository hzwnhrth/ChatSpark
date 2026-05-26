/**
 * ChatSpark — Main JavaScript Application
 * 
 * Real-time chat with rooms, reactions, typing indicators,
 * emoji picker, and smooth animations.
 */

const API_BASE = 'api/chat.php';

// ─── State ───
let currentUser = null;
let currentRoom = 'general';
let messages = [];
let lastMessageTimestamp = null;
let pollInterval = null;
let typingTimeout = null;
let isTyping = false;

// ─── Emoji Set ───
const EMOJIS = [
    '😀', '😂', '😍', '🤔', '😎',
    '👍', '❤️', '🎉', '🔥', '💯',
    '😢', '😮', '🤣', '🥳', '✨',
    '👀', '💪', '🙏', '🚀', '💬',
];

const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '🎉'];

// ─── DOM Elements ───
const loginOverlay = document.getElementById('login-overlay');
const appLayout = document.getElementById('app-layout');
const loginInput = document.getElementById('login-input');
const loginBtn = document.getElementById('login-btn');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const sendBtn = document.getElementById('btn-send');
const emojiBtn = document.getElementById('btn-emoji');
const emojiPicker = document.getElementById('emoji-picker');
const roomList = document.getElementById('room-list');
const onlineList = document.getElementById('online-list');
const typingIndicator = document.getElementById('typing-indicator');
const chatRoomName = document.getElementById('chat-room-name');
const chatRoomIcon = document.getElementById('chat-room-icon');
const chatRoomDesc = document.getElementById('chat-room-desc');
const memberCount = document.getElementById('member-count');

// ─── Init ───
document.addEventListener('DOMContentLoaded', () => {
    setupLogin();
    setupEmojiPicker();
    setupInput();
    setupMobileToggle();

    // Check if user was already logged in
    const savedUser = localStorage.getItem('cs_username');
    if (savedUser) {
        loginAs(savedUser);
    }
});

// ─── Login ───
function setupLogin() {
    loginBtn.addEventListener('click', handleLogin);
    loginInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') handleLogin();
    });
}

function handleLogin() {
    const username = loginInput.value.trim();
    if (username.length < 2) {
        loginInput.style.borderColor = '#ef4444';
        loginInput.placeholder = 'Enter at least 2 characters';
        setTimeout(() => {
            loginInput.style.borderColor = '';
            loginInput.placeholder = 'Enter your username...';
        }, 2000);
        return;
    }
    loginAs(username);
}

async function loginAs(username) {
    currentUser = username;
    localStorage.setItem('cs_username', username);

    // Join the chat
    await apiCall('join', 'POST', { username, room: currentRoom });

    // Show chat UI
    loginOverlay.classList.add('hidden');
    appLayout.classList.add('visible');

    // Render user panel
    renderUserPanel();

    // Load rooms and messages
    await loadRooms();
    await loadMessages();
    loadOnlineUsers();

    // Start polling
    startPolling();
}

// ─── API Calls ───
async function apiCall(action, method = 'GET', data = null, params = {}) {
    let url = `${API_BASE}?action=${action}`;
    Object.entries(params).forEach(([k, v]) => {
        url += `&${k}=${encodeURIComponent(v)}`;
    });

    const options = {
        method,
        headers: { 'Content-Type': 'application/json' },
    };

    if (data && method === 'POST') {
        options.body = JSON.stringify(data);
    }

    try {
        const response = await fetch(url, options);
        return await response.json();
    } catch (error) {
        console.error('API Error:', error);
        return null;
    }
}

// ─── Rooms ───
async function loadRooms() {
    const result = await apiCall('rooms');
    if (result && result.success) {
        renderRooms(result.data);
    }
}

function renderRooms(rooms) {
    roomList.innerHTML = rooms.map(room => `
        <li class="room-item ${room.id === currentRoom ? 'active' : ''}" data-room="${room.id}">
            <span class="room-icon">${room.icon}</span>
            <div>
                <div class="room-name">${room.name}</div>
                <div class="room-desc">${room.description}</div>
            </div>
        </li>
    `).join('');

    // Update header
    const activeRoom = rooms.find(r => r.id === currentRoom);
    if (activeRoom) {
        chatRoomIcon.textContent = activeRoom.icon;
        chatRoomName.textContent = activeRoom.name;
        chatRoomDesc.textContent = activeRoom.description;
    }

    // Room click handlers
    roomList.querySelectorAll('.room-item').forEach(item => {
        item.addEventListener('click', () => switchRoom(item.dataset.room));
    });
}

async function switchRoom(roomId) {
    if (roomId === currentRoom) return;

    currentRoom = roomId;
    lastMessageTimestamp = null;
    messages = [];

    // Update UI
    roomList.querySelectorAll('.room-item').forEach(item => {
        item.classList.toggle('active', item.dataset.room === roomId);
    });

    // Update join
    await apiCall('join', 'POST', { username: currentUser, room: roomId });

    // Load new room data
    await loadMessages();
    loadOnlineUsers();
    loadRooms();

    // Close mobile sidebar
    document.querySelector('.sidebar').classList.remove('open');
}

// ─── Messages ───
async function loadMessages() {
    const params = { room: currentRoom };
    if (lastMessageTimestamp) params.after = lastMessageTimestamp;

    const result = await apiCall('messages', 'GET', null, params);
    if (result && result.success && result.data.length > 0) {
        if (!lastMessageTimestamp) {
            messages = result.data;
        } else {
            // Only add new messages
            const existingIds = new Set(messages.map(m => m.id));
            const newMessages = result.data.filter(m => !existingIds.has(m.id));
            messages.push(...newMessages);
        }

        if (messages.length > 0) {
            lastMessageTimestamp = messages[messages.length - 1].timestamp;
        }

        renderMessages();
    } else if (!lastMessageTimestamp) {
        renderMessages(); // Render empty state
    }
}

function renderMessages() {
    if (messages.length === 0) {
        chatMessages.innerHTML = `
            <div class="system-message">
                <div class="system-message-text">👋 Welcome to the chat! Be the first to say something.</div>
            </div>
        `;
        return;
    }

    let html = '';
    let lastUser = null;
    let lastDate = null;

    messages.forEach((msg, i) => {
        // Date separator
        const msgDate = new Date(msg.timestamp).toLocaleDateString();
        if (msgDate !== lastDate) {
            html += `
                <div class="date-separator">
                    <span>${formatDateSeparator(msg.timestamp)}</span>
                </div>
            `;
            lastDate = msgDate;
            lastUser = null;
        }

        // System message
        if (msg.type === 'system') {
            html += `
                <div class="system-message">
                    <div class="system-message-text">${escapeHtml(msg.content)}</div>
                </div>
            `;
            lastUser = null;
            return;
        }

        // Check if consecutive message from same user
        const isConsecutive = lastUser === msg.username;
        const avatarColor = getUserColor(msg.username);
        const initials = getInitials(msg.username);

        html += `
            <div class="message ${isConsecutive ? 'consecutive' : ''}" data-id="${msg.id}">
                <div class="message-avatar" style="background: ${avatarColor}">${initials}</div>
                <div class="message-body">
                    <div class="message-header">
                        <span class="message-username" style="color: ${avatarColor}">${escapeHtml(msg.username)}</span>
                        <span class="message-time">${formatTime(msg.timestamp)}</span>
                    </div>
                    <div class="message-content">${formatContent(msg.content)}</div>
                    <div class="message-reactions">
                        ${renderReactions(msg)}
                        <button class="reaction-add" data-id="${msg.id}" title="Add reaction">➕</button>
                    </div>
                </div>
            </div>
        `;

        lastUser = msg.username;
    });

    chatMessages.innerHTML = html;

    // Scroll to bottom
    chatMessages.scrollTop = chatMessages.scrollHeight;

    // Attach reaction handlers
    attachReactionHandlers();
}

function renderReactions(msg) {
    if (!msg.reactions || msg.reactions.length === 0) return '';

    return msg.reactions.map(r => {
        const isReacted = r.users && r.users.includes(currentUser);
        return `
            <button class="reaction-badge ${isReacted ? 'reacted' : ''}" 
                    data-msg-id="${msg.id}" 
                    data-emoji="${r.emoji}">
                <span>${r.emoji}</span>
                <span class="reaction-count">${r.count}</span>
            </button>
        `;
    }).join('');
}

function attachReactionHandlers() {
    // Existing reaction badges
    chatMessages.querySelectorAll('.reaction-badge').forEach(badge => {
        badge.addEventListener('click', () => {
            toggleReaction(badge.dataset.msgId, badge.dataset.emoji);
        });
    });

    // Add reaction buttons
    chatMessages.querySelectorAll('.reaction-add').forEach(btn => {
        btn.addEventListener('click', (e) => {
            showReactionPicker(e, btn.dataset.id);
        });
    });
}

function showReactionPicker(event, messageId) {
    // Remove existing picker
    document.querySelectorAll('.reaction-picker-popup').forEach(el => el.remove());

    const picker = document.createElement('div');
    picker.className = 'emoji-picker active';
    picker.style.position = 'absolute';
    picker.style.gridTemplateColumns = 'repeat(5, 1fr)';
    picker.style.bottom = 'auto';
    picker.style.top = `${event.target.getBoundingClientRect().top - 60}px`;
    picker.style.left = `${event.target.getBoundingClientRect().left}px`;
    picker.classList.add('reaction-picker-popup');

    REACTION_EMOJIS.forEach(emoji => {
        const btn = document.createElement('button');
        btn.className = 'emoji-btn';
        btn.textContent = emoji;
        btn.addEventListener('click', () => {
            toggleReaction(messageId, emoji);
            picker.remove();
        });
        picker.appendChild(btn);
    });

    document.body.appendChild(picker);

    // Remove on click outside
    setTimeout(() => {
        document.addEventListener('click', function handler(e) {
            if (!picker.contains(e.target)) {
                picker.remove();
                document.removeEventListener('click', handler);
            }
        });
    }, 10);
}

async function toggleReaction(messageId, emoji) {
    await apiCall('react', 'POST', {
        message_id: messageId,
        emoji,
        username: currentUser,
    });

    // Refresh messages
    lastMessageTimestamp = null;
    messages = [];
    await loadMessages();
}

// ─── Send Message ───
function setupInput() {
    sendBtn.addEventListener('click', sendMessage);

    chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });

    // Auto-resize textarea
    chatInput.addEventListener('input', () => {
        chatInput.style.height = 'auto';
        chatInput.style.height = Math.min(chatInput.scrollHeight, 120) + 'px';

        // Typing indicator
        if (!isTyping) {
            isTyping = true;
            apiCall('typing', 'POST', { username: currentUser, room: currentRoom, typing: true });
        }

        clearTimeout(typingTimeout);
        typingTimeout = setTimeout(() => {
            isTyping = false;
            apiCall('typing', 'POST', { username: currentUser, room: currentRoom, typing: false });
        }, 2000);
    });
}

async function sendMessage() {
    const content = chatInput.value.trim();
    if (!content) return;

    chatInput.value = '';
    chatInput.style.height = 'auto';

    // Stop typing indicator
    isTyping = false;
    apiCall('typing', 'POST', { username: currentUser, room: currentRoom, typing: false });

    const result = await apiCall('send', 'POST', {
        username: currentUser,
        content,
        room: currentRoom,
        type: 'text',
    });

    if (result && result.success) {
        messages.push(result.data);
        lastMessageTimestamp = result.data.timestamp;
        renderMessages();
    }
}

// ─── Emoji Picker ───
function setupEmojiPicker() {
    // Populate emojis
    emojiPicker.innerHTML = EMOJIS.map(emoji =>
        `<button class="emoji-btn" data-emoji="${emoji}">${emoji}</button>`
    ).join('');

    // Toggle picker
    emojiBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        emojiPicker.classList.toggle('active');
    });

    // Emoji selection
    emojiPicker.querySelectorAll('.emoji-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            chatInput.value += btn.dataset.emoji;
            chatInput.focus();
            emojiPicker.classList.remove('active');
        });
    });

    // Close on outside click
    document.addEventListener('click', (e) => {
        if (!emojiPicker.contains(e.target) && e.target !== emojiBtn) {
            emojiPicker.classList.remove('active');
        }
    });
}

// ─── Online Users ───
async function loadOnlineUsers() {
    const result = await apiCall('online', 'GET', null, { room: currentRoom });
    if (result && result.success) {
        renderOnlineUsers(result.data);
        memberCount.textContent = `${result.count} online`;
    }
}

function renderOnlineUsers(users) {
    if (users.length === 0) {
        onlineList.innerHTML = '<li class="online-user"><span class="online-username" style="color: var(--text-muted)">No one online</span></li>';
        return;
    }

    onlineList.innerHTML = users.map(user => `
        <li class="online-user">
            <div class="user-status"></div>
            <span class="online-username">${escapeHtml(user.username)}</span>
        </li>
    `).join('');
}

// ─── Typing Indicator ───
async function checkTyping() {
    const result = await apiCall('typing_status', 'GET', null, {
        room: currentRoom,
        exclude: currentUser,
    });

    if (result && result.success && result.data.length > 0) {
        const names = result.data.slice(0, 3);
        const text = names.length === 1
            ? `${names[0]} is typing`
            : `${names.join(', ')} are typing`;

        typingIndicator.innerHTML = `
            <span>${text}</span>
            <div class="typing-dots">
                <div class="typing-dot"></div>
                <div class="typing-dot"></div>
                <div class="typing-dot"></div>
            </div>
        `;
    } else {
        typingIndicator.innerHTML = '';
    }
}

// ─── User Panel ───
function renderUserPanel() {
    const avatarColor = getUserColor(currentUser);
    const initials = getInitials(currentUser);

    document.getElementById('user-avatar').style.background = avatarColor;
    document.getElementById('user-avatar').textContent = initials;
    document.getElementById('user-panel-name').textContent = currentUser;
}

// ─── Mobile Toggle ───
function setupMobileToggle() {
    const toggle = document.getElementById('mobile-toggle');
    const sidebar = document.querySelector('.sidebar');

    if (toggle) {
        toggle.addEventListener('click', () => {
            sidebar.classList.toggle('open');
        });
    }
}

// ─── Polling ───
function startPolling() {
    // Poll for new messages every 2 seconds
    pollInterval = setInterval(async () => {
        await loadMessages();
        await checkTyping();
    }, 2000);

    // Poll online users less frequently
    setInterval(() => {
        loadOnlineUsers();
        // Keep presence alive
        apiCall('join', 'POST', { username: currentUser, room: currentRoom });
    }, 15000);
}

// ─── Helpers ───
function getUserColor(username) {
    let hash = 0;
    for (let i = 0; i < username.length; i++) {
        hash = username.charCodeAt(i) + ((hash << 5) - hash);
    }
    const hue = Math.abs(hash) % 360;
    return `hsl(${hue}, 65%, 55%)`;
}

function getInitials(username) {
    return username.slice(0, 2).toUpperCase();
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function formatContent(content) {
    // Convert URLs to links
    let formatted = escapeHtml(content);
    formatted = formatted.replace(
        /(https?:\/\/[^\s<]+)/g,
        '<a href="$1" target="_blank" rel="noopener" style="color: var(--accent-light); text-decoration: underline;">$1</a>'
    );
    return formatted;
}

function formatTime(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;

    if (diff < 60000) return 'just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;

    return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function formatDateSeparator(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === now.toDateString()) return 'Today';
    if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';

    return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

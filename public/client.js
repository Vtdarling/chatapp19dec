let currentChatPartner = null;
let chatInterval = null;
let updateInterval = null;
let chatModalObj = null;

let knownMatches = [];
let knownReceived = [];

document.addEventListener('DOMContentLoaded', () => {
    const modalEl = document.getElementById('chatModal');
    chatModalObj = new bootstrap.Modal(modalEl, { backdrop: 'static', keyboard: false });

    // Initial load state
    document.querySelectorAll('#matches-list .fw-bold').forEach(el => knownMatches.push(el.innerText));
    document.querySelectorAll('#received-list .fw-bold').forEach(el => knownReceived.push(el.innerText));

    // Auto Refresh every 4s
    updateInterval = setInterval(checkForUpdates, 4000);
});

// --- UPDATES ---
async function checkForUpdates() {
    try {
        const res = await fetch(`/api/updates/${myNickname}`);
        const data = await res.json();
        
        // 1. Matches
        if (data.matches.length > knownMatches.length) {
            const newM = data.matches.filter(m => !knownMatches.includes(m));
            knownMatches = [...data.matches];
            renderMatches(data.matches);
            showNotification(`🎉 Match! You & ${newM[0]}`, 'success');
            document.getElementById('match-badge').classList.remove('d-none');
        }

        // 2. Received
        const currentRecNames = data.receivedLikes;
        const newLikes = currentRecNames.filter(n => !knownReceived.includes(n));
        
        if (newLikes.length > 0) {
            knownReceived = [...currentRecNames];
            renderReceived(data.receivedLikes);
            showNotification(`💘 ${newLikes[0]} liked you!`, 'love');
            const badge = document.getElementById('received-badge');
            badge.innerText = data.receivedLikes.length;
            badge.classList.remove('d-none');
        } else if (currentRecNames.length !== knownReceived.length) {
            knownReceived = [...currentRecNames];
            renderReceived(data.receivedLikes);
        }

        // 3. Sent
        const currentSentCount = document.querySelectorAll('#sent-list .list-item-custom').length;
        if (data.sentLikes.length !== currentSentCount) renderSent(data.sentLikes);

        // 4. Explore
        const currentCards = Array.from(document.querySelectorAll('.glass-card h3')).map(el => el.innerText);
        const reallyNew = data.newPeople.filter(u => !currentCards.includes(u.nickname));
        if (reallyNew.length > 0) renderExplore(reallyNew);

    } catch (e) { console.error(e); }
}

// --- RENDERERS (Updated with new classes) ---
function renderMatches(matches) {
    const list = document.getElementById('matches-list');
    list.innerHTML = matches.length ? '' : '<div class="text-center mt-5 text-muted"><p>No matches yet.</p></div>';
    matches.forEach(name => {
        list.insertAdjacentHTML('beforeend', `
            <button onclick="openChat('${name}')" class="list-item-custom list-group-item-action d-flex justify-content-between align-items-center p-3 w-100 text-start">
                <div class="d-flex align-items-center">
                    <div class="avatar-small" style="background: #00b894;">${name.charAt(0).toUpperCase()}</div>
                    <span class="fw-bold fs-5">${name}</span>
                </div>
                <i class="bi bi-chat-dots-fill text-primary"></i>
            </button>
        `);
    });
}

function renderReceived(users) {
    const list = document.getElementById('received-list');
    list.innerHTML = users.length ? '' : '<div class="text-center mt-5 text-muted"><p>No likes yet.</p></div>';
    users.forEach(name => {
        list.insertAdjacentHTML('beforeend', `
            <div class="list-item-custom d-flex justify-content-between align-items-center p-3">
                <div class="d-flex align-items-center">
                    <div class="avatar-small bg-danger">${name.charAt(0).toUpperCase()}</div>
                    <span class="fw-bold fs-5">${name}</span>
                </div>
                <button class="btn btn-grad-danger btn-sm px-3" onclick="likeUser('${name}')">Like Back</button>
            </div>
        `);
    });
}

function renderSent(users) {
    const list = document.getElementById('sent-list');
    list.innerHTML = users.length ? '' : '<div class="text-center mt-5 text-muted"><p>Empty list.</p></div>';
    users.forEach(name => {
        list.insertAdjacentHTML('beforeend', `
            <div class="list-item-custom d-flex justify-content-between align-items-center p-3">
                <div class="d-flex align-items-center">
                    <div class="avatar-small" style="background: #a29bfe;">${name.charAt(0).toUpperCase()}</div>
                    <span class="fw-bold fs-5">${name}</span>
                </div>
                <span class="badge bg-light text-muted border rounded-pill">Pending</span>
            </div>
        `);
    });
}

function renderExplore(users) {
    const container = document.getElementById('explore-container');
    if(container.querySelector('.empty-msg')) container.innerHTML = '';
    users.forEach(user => {
        container.insertAdjacentHTML('beforeend', `
            <div class="col-md-4 col-sm-6" id="card-${user.nickname}">
                <div class="glass-card h-100 text-center p-4">
                    <div class="avatar-circle">${user.nickname.charAt(0).toUpperCase()}</div>
                    <h3 class="fw-bold mb-1">${user.nickname}</h3>
                    <p class="text-muted small mb-4">New here</p>
                    <div class="d-flex justify-content-center gap-2">
                        <button class="btn btn-pass w-50 py-2" onclick="removeCard('${user.nickname}')"><i class="bi bi-x-lg"></i></button>
                        <button class="btn btn-grad-primary w-50 py-2" onclick="likeUser('${user.nickname}')"><i class="bi bi-heart-fill"></i></button>
                    </div>
                </div>
            </div>
        `);
    });
}

// --- ACTIONS ---
async function likeUser(target) {
    removeCard(target);
    // Optimistic Update
    const sentList = document.getElementById('sent-list');
    if(sentList.querySelector('.empty-msg')) sentList.innerHTML = '';
    sentList.insertAdjacentHTML('beforeend', `
        <div class="list-item-custom d-flex justify-content-between align-items-center p-3">
            <div class="d-flex align-items-center">
                <div class="avatar-small" style="background: #a29bfe;">${target.charAt(0).toUpperCase()}</div>
                <span class="fw-bold fs-5">${target}</span>
            </div>
            <span class="badge bg-light text-muted border rounded-pill">Pending</span>
        </div>
    `);

    const res = await fetch('/api/like', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ myNickname, targetNickname: target })
    });
    
    // Refresh to sync everything
    checkForUpdates(); 
}

function removeCard(name) {
    const card = document.getElementById(`card-${name}`);
    if (card) {
        card.style.transform = 'scale(0.8)';
        card.style.opacity = '0';
        setTimeout(() => card.remove(), 300);
    }
}

function showNotification(msg, type) {
    const area = document.getElementById('notification-area');
    const bg = type === 'love' ? 'linear-gradient(45deg, #ff9a9e, #fad0c4)' : 'linear-gradient(45deg, #84fab0, #8fd3f4)';
    const textCol = type === 'love' ? '#d63031' : '#00b894';
    
    const toast = document.createElement('div');
    toast.className = 'custom-toast';
    toast.style.background = bg;
    toast.style.color = '#333';
    toast.innerHTML = `<i class="bi bi-bell-fill" style="color:${textCol}"></i> ${msg}`;
    
    area.appendChild(toast);
    setTimeout(() => {
        toast.style.marginTop = '-100px';
        setTimeout(() => toast.remove(), 500);
    }, 3500);
}

// Chat logic
function openChat(partner) {
    currentChatPartner = partner;
    document.getElementById('chatModalLabel').innerText = `Chatting with ${partner}`;
    document.getElementById('messages-area').innerHTML = '<div class="text-center mt-5 text-muted small">Loading history...</div>';
    chatModalObj.show();
    fetchMessages();
    if (chatInterval) clearInterval(chatInterval);
    chatInterval = setInterval(fetchMessages, 2000);
}
function closeChat() { chatModalObj.hide(); clearInterval(chatInterval); currentChatPartner = null; }
async function fetchMessages() {
    if (!currentChatPartner) return;
    const res = await fetch(`/api/messages/${myNickname}/${currentChatPartner}`);
    const msgs = await res.json();
    const html = msgs.map(m => `<div class="msg ${m.from === myNickname ? 'me' : 'them'}">${m.text}</div>`).join('');
    const area = document.getElementById('messages-area');
    if (area.innerHTML !== html) { area.innerHTML = html; area.scrollTop = area.scrollHeight; }
}
async function sendMessage() {
    const input = document.getElementById('msg-input');
    if (!input.value.trim()) return;
    await fetch('/api/message', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ from: myNickname, to: currentChatPartner, text: input.value }) });
    input.value = ''; fetchMessages();
}
document.getElementById('msg-input').addEventListener('keypress', (e) => { if(e.key === 'Enter') sendMessage(); });
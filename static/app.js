// State Management
let currentPlan = null;
let activeMode = 'live'; // default is live mode
let activeTab = 'itinerary';
let envKeyLoaded = false; // true when API key is loaded from server .env
let isGroqKey = false; // true when the server key is a Groq key (starts with gsk_)
let currentPage = 'home'; // Track current page
let loadedTrips = []; // Cache loaded trips for detail replaying



// User Account Management
let currentUser = {
    name: localStorage.getItem("user_name") || "Sarah Anderson",
    email: localStorage.getItem("user_email") || "sarah@smarttrip.com"
};

// Initialize user display on load
function initializeUser() {
    // Update all avatar displays
    const initial = currentUser.name.charAt(0).toUpperCase();
    
    // Update avatar circles
    document.querySelectorAll('.avatar-circle, .avatar-circle-large, .dropdown-avatar-circle').forEach(el => {
        el.textContent = initial;
    });
    
    // Update user info displays
    document.querySelectorAll('#profile-username, #dropdown-username, #dropdown-username2, #dropdown-username3').forEach(el => {
        if (el) el.textContent = currentUser.name;
    });
    
    document.querySelectorAll('#profile-email, #dropdown-email, #dropdown-email2, #dropdown-email3').forEach(el => {
        if (el) el.textContent = currentUser.email;
    });
}

// Toggle profile dropdown menu
function toggleProfileMenu() {
    const dropdowns = ['profile-dropdown', 'profile-dropdown2', 'profile-dropdown3'];
    dropdowns.forEach(id => {
        const dropdown = document.getElementById(id);
        if (dropdown) {
            dropdown.style.display = dropdown.style.display === 'none' ? 'block' : 'none';
        }
    });
}

// Close dropdown when clicking outside
document.addEventListener("click", function(event) {
    const profileAvatars = document.querySelectorAll('.profile-avatar');
    const isClickInsideAvatar = Array.from(profileAvatars).some(avatar => avatar.contains(event.target));
    
    if (!isClickInsideAvatar) {
        document.querySelectorAll('.profile-dropdown').forEach(dropdown => {
            dropdown.style.display = 'none';
        });
    }
});

// Logout function
function logoutAccount() {
    if (confirm('Are you sure you want to logout?')) {
        localStorage.removeItem("user_name");
        localStorage.removeItem("user_email");
        currentUser = {
            name: "Guest User",
            email: "guest@smarttrip.com"
        };
        initializeUser();
        navigateTo('home');
        showToast('Logged out successfully', false);
    }
}

// Update user profile
function updateUserProfile(name, email) {
    currentUser.name = name;
    currentUser.email = email;
    localStorage.setItem("user_name", name);
    localStorage.setItem("user_email", email);
    initializeUser();
}

// Save profile changes from profile page
function saveProfileChanges() {
    const name = document.getElementById("edit-name").value.trim();
    const email = document.getElementById("edit-email").value.trim();
    
    if (!name) {
        showToast("Please enter your name", true);
        return;
    }
    if (!email || !email.includes('@')) {
        showToast("Please enter a valid email", true);
        return;
    }
    
    updateUserProfile(name, email);
    showToast("Profile updated successfully!", false);
}

// Toggle Read More for pitch paragraph
function toggleReadMore() {
    const full = document.getElementById('pitch-full');
    const btn = document.getElementById('readmore-toggle');
    if (!full || !btn) return;
    const isHidden = full.style.display === 'none' || full.style.display === '';
    if (isHidden) {
        full.style.display = 'block';
        btn.innerText = 'Read less';
        btn.setAttribute('aria-expanded', 'true');
    } else {
        full.style.display = 'none';
        btn.innerText = 'Read more';
        btn.setAttribute('aria-expanded', 'false');
    }
}

// Navigation function
function navigateTo(page) {
    // Hide all screens
    document.getElementById("input-screen").classList.remove("active");
    document.getElementById("dashboard-screen").classList.remove("active");
    document.getElementById("mytrips-screen").classList.remove("active");
    document.getElementById("profile-screen").classList.remove("active");
    
    // Show requested page
    currentPage = page;
    if (page === 'home') {
        document.getElementById("input-screen").classList.add("active");
    } else if (page === 'dashboard') {
        if (!currentPlan) {
            showToast("No active trip plan to display. Please plan a trip first.", true);
            navigateTo('home');
            return;
        }
        document.getElementById("dashboard-screen").classList.add("active");
    } else if (page === 'mytrips') {
        document.getElementById("mytrips-screen").classList.add("active");
        // Load trips for current user
        loadMyTrips();
    } else if (page === 'profile') {
        document.getElementById("profile-screen").classList.add("active");
        // Update profile form values
        setTimeout(() => {
            const nameInput = document.getElementById("edit-name");
            const emailInput = document.getElementById("edit-email");
            if (nameInput) nameInput.value = currentUser.name;
            if (emailInput) emailInput.value = currentUser.email;
        }, 0);
    }
    
    // Update active nav links in all headers
    document.querySelectorAll(".nav-link").forEach(link => {
        link.classList.remove("active");
    });
    
    // Mark the correct nav links as active
    document.querySelectorAll(".nav-link").forEach(link => {
        const href = link.getAttribute("onclick");
        if (href && href.includes(`navigateTo('${page}')`)) {
            link.classList.add("active");
        }
    });
}

// Load saved trips from backend and render
function loadMyTrips() {
    const grid = document.querySelector('.trips-grid');
    if (!grid) return;
    grid.innerHTML = '<div style="grid-column:1/-1; text-align:center; color:#9ca3af; padding:18px;">Loading your trips...</div>';
    const email = currentUser.email || '';
    fetch(`/api/mytrips?user_email=${encodeURIComponent(email)}`)
        .then(res => res.json())
        .then(data => {
            const trips = data.trips || [];
            loadedTrips = trips; // Cache trips for detail viewing
            if (trips.length === 0) {
                grid.innerHTML = '<div class="empty-state" style="display:block"><i class="fa-solid fa-suitcase-rolling" style="font-size: 4rem; color: #d1d5db; margin-bottom: 20px;"></i><h3>No trips yet</h3><p>Start planning your first trip to see it saved here!</p><button class="btn-primary-plan" onclick="navigateTo(\'home\'); return false;" style="margin-top: 20px;"><i class="fa-solid fa-plus"></i> Create First Trip</button></div>';
                return;
            }

            grid.innerHTML = '';
            trips.forEach(trip => {
                const card = document.createElement('div');
                card.className = 'trip-card';
                card.innerHTML = `
                    <div class="trip-image" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);"></div>
                    <div class="trip-content">
                        <h3>${trip.destination || 'Trip'}</h3>
                        <p class="trip-meta"><i class="fa-solid fa-calendar"></i> ${trip.days || '-'} Days • <i class="fa-solid fa-wallet"></i> ${trip.budget || '-'} PKR</p>
                        <p class="trip-desc">${(trip.plan && trip.plan.summary && trip.plan.summary.status_text) ? trip.plan.summary.status_text : (trip.plan && trip.plan.itinerary ? trip.plan.itinerary[0].title : '')}</p>
                        <button class="btn-trip-view" onclick='viewTrip("${trip.id}")'>View Details</button>
                    </div>
                `;
                grid.appendChild(card);
            });
        })
        .catch(err => {
            grid.innerHTML = '<div style="grid-column:1/-1; text-align:center; color:#9ca3af; padding:18px;">Failed to load trips</div>';
            console.error('Failed to load trips', err);
        });
}

function viewTrip(id) {
    const trip = loadedTrips.find(t => t.id === id);
    if (!trip) {
        showToast("Trip details could not be found.", true);
        return;
    }
    currentPlan = trip.plan;
    renderDashboard(currentPlan);
    navigateTo('dashboard');
    switchTab('itinerary');
    showToast("Successfully loaded trip details!", false);
}

// Load stored settings on start
document.addEventListener("DOMContentLoaded", () => {
    // Initialize user profile
    initializeUser();
    
    // Check local storage for API key
    const savedKey = localStorage.getItem("openai_api_key");
    if (savedKey) {
        document.getElementById("input-api-key").value = savedKey;
    }
    
    // Default to Live Mode
    setMode('live');
    
    // Check if we already have configuration from backend
    fetchConfig();
    
    // Add real-time event listener to API Key input to dynamically update Groq/OpenAI badge
    const keyInput = document.getElementById("input-api-key");
    if (keyInput) {
        keyInput.addEventListener("input", () => {
            const val = keyInput.value.trim();
            const isGroq = isGroqKey || val.startsWith("gsk_");
            const badge = document.getElementById("active-mode-badge");
            if (badge && activeMode === 'live') {
                badge.innerText = isGroq ? "Live Mode (Groq)" : "Live Mode (OpenAI)";
            }
        });
    }

    // Ensure Read More collapsed by default
    const full = document.getElementById('pitch-full');
    const btn = document.getElementById('readmore-toggle');
    if (full && btn) {
        full.style.display = 'none';
        btn.innerText = 'Read more';
        btn.setAttribute('aria-expanded', 'false');
    }
});

// Fetch current configuration from backend
function fetchConfig() {
    fetch('/api/config')
        .then(res => res.json())
        .then(data => {
            isGroqKey = !!data.is_groq;
            if (data.env_key_loaded) {
                envKeyLoaded = true;
                // Hide the manual API key input — key is already on the server
                const container = document.getElementById("api-key-container");
                if (container) {
                    container.innerHTML = `
                        <div id="env-key-badge" style="
                            display:flex; align-items:center; gap:8px;
                            background: linear-gradient(135deg,#d1fae5,#a7f3d0);
                            border: 1.5px solid #10b981;
                            border-radius: 10px;
                            padding: 10px 16px;
                            font-size: 0.9rem;
                            color: #065f46;
                            font-weight: 600;
                        ">
                            <i class="fa-solid fa-circle-check" style="color:#10b981;font-size:1.1rem;"></i>
                            API key loaded from <code style="background:#bbf7d0;padding:2px 6px;border-radius:4px;">.env</code> &mdash; ready to use!
                        </div>
                    `;
                }
            }
            setMode('live');

            if (data.has_key && !envKeyLoaded && !localStorage.getItem("openai_api_key")) {
                const keyInput = document.getElementById("input-api-key");
                if (keyInput) keyInput.placeholder = "Key configured on server";
            }
        })
        .catch(err => console.error("Error fetching config:", err));
}

// Set Active Mode (Always Live Mode)
function setMode(mode) {
    activeMode = 'live';
    localStorage.setItem("agent_mode", 'live');
    
    const apiKeyContainer = document.getElementById("api-key-container");
    const badge = document.getElementById("active-mode-badge");

    if (apiKeyContainer) {
        apiKeyContainer.style.display = "block";
    }
    
    if (badge) {
        badge.className = "agent-badge-live";
        const manualKey = document.getElementById("input-api-key")?.value.trim() || "";
        const isGroq = isGroqKey || manualKey.startsWith("gsk_");
        badge.innerText = isGroq ? "Live Mode (Groq)" : "Live Mode (OpenAI)";
    }
    
    // Sync mode with backend
    fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'live' })
    });
}

// Save API Key locally
function saveApiKey() {
    const key = document.getElementById("input-api-key").value.trim();
    localStorage.setItem("openai_api_key", key);
    
    // Sync API key with backend
    fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: key })
    });
}

// Generate Travel Plan
function generateTravelPlan() {
    const departure = document.getElementById("input-departure").value.trim();
    const destination = document.getElementById("input-destination").value.trim();
    const budgetRaw = document.getElementById("input-budget").value.trim();
    const days = parseInt(document.getElementById("input-days").value);

    if (!departure) {
        showToast("Please enter a departure city.", true);
        return;
    }
    if (!destination) {
        showToast("Please enter a destination.", true);
        return;
    }
    if (!budgetRaw) {
        showToast("Please enter a budget.", true);
        return;
    }
    if (isNaN(days) || days < 1) {
        showToast("Please enter a valid number of days (at least 1).", true);
        return;
    }

    // Parse clean number from budget (e.g. "20,000" -> 20000)
    const budget = parseFloat(budgetRaw.replace(/,/g, ''));
    if (isNaN(budget) || budget <= 0) {
        showToast("Please enter a valid budget amount.", true);
        return;
    }

    // If live mode and no env key loaded, ensure we have a manually entered API key
    const apiKey = envKeyLoaded ? null : document.getElementById("input-api-key")?.value.trim();
    if (activeMode === 'live' && !envKeyLoaded && !apiKey) {
        showToast("Please enter an API Key for Live Mode.", true);
        return;
    }

    // Show loading overlay
    const overlay = document.getElementById("loading-overlay");
    const loaderText = document.getElementById("loading-text");
    overlay.classList.add("active");
    loaderText.innerText = `Agent is planning your trip to ${destination}...`;

    // Make API Call
    const payload = {
        origin: departure,
        destination: destination,
        budget: budget,
        days: days,
        mode: 'live'
    };
    // Attach simple user info so server can save per-user trips
    if (currentUser && currentUser.email) {
        payload.user_email = currentUser.email;
        payload.user_name = currentUser.name;
    }
    if (apiKey) {
        payload.api_key = apiKey;
    }

    fetch('/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    })
    .then(res => {
        return res.json().then(data => {
            if (!res.ok) {
                throw new Error(data.error || "Server error");
            }
            return data;
        });
    })
    .then(plan => {
        if (!plan || !Array.isArray(plan.itinerary)) {
            throw new Error(plan?.error || 'Received invalid plan response from server.');
        }
        currentPlan = plan;
        renderDashboard(plan);
        
        // Transition to Dashboard view
        document.getElementById("input-screen").classList.remove("active");
        document.getElementById("dashboard-screen").classList.add("active");
        switchTab('itinerary');
    })
    .catch(err => {
        showToast("Planning Failed: " + err.message, true);
        console.error("Plan error:", err);
    })
    .finally(() => {
        overlay.classList.remove("active");
    });
}

// Switch between dashboard tabs
function switchTab(tabId) {
    activeTab = tabId;
    
    // Toggle active link class
    const links = document.querySelectorAll(".sidebar-link");
    links.forEach(link => {
        if (link.getAttribute("onclick").includes(tabId)) {
            link.classList.add("active");
        } else {
            link.classList.remove("active");
        }
    });

    // Toggle active tab content view
    const tabViews = document.querySelectorAll(".tab-view");
    tabViews.forEach(view => {
        if (view.id === `tab-${tabId}`) {
            view.classList.add("active");
        } else {
            view.classList.remove("active");
        }
    });
}

// Switch back to input form screen
function resetToInputScreen() {
    document.getElementById("dashboard-screen").classList.remove("active");
    document.getElementById("input-screen").classList.add("active");
}

// Clear stored conversation memory on the server
function clearMemory() {
    fetch('/api/clear', { method: 'POST' })
        .then(res => res.json())
        .then(data => {
            showToast(data.message || 'Memory cleared successfully.');
        })
        .catch(err => {
            showToast('Could not clear memory: ' + err.message, true);
        });
}

function showToast(message, isError = false) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = 'toast-card' + (isError ? ' toast-error' : '');
    toast.innerHTML = `
        <div class="toast-icon"><i class="fa-solid ${isError ? 'fa-circle-exclamation' : 'fa-circle-check'}"></i></div>
        <div class="toast-text">${message}</div>
    `;

    container.appendChild(toast);
    setTimeout(() => {
        toast.classList.add('toast-hide');
        setTimeout(() => container.removeChild(toast), 400);
    }, 2200);
}

// Render dynamic destination-aware transport cards
function renderTransportCards(plan) {
    const grid = document.querySelector(".transport-grid");
    if (!grid || !plan.transport) return;
    
    grid.innerHTML = "";
    
    const dest = plan.destination || "";
    const isIntl = !!plan.is_international;
    
    // Options for the three cards
    const cards = [
        {
            key: "to_destination",
            data: plan.transport.to_destination,
            badgeClass: "badge-popular",
            defaultBadge: "Recommended",
            defaultIcon: "fa-plane"
        },
        {
            key: "local",
            data: plan.transport.local,
            badgeClass: "badge-families",
            defaultBadge: "Local Transit",
            defaultIcon: "fa-train"
        },
        {
            key: "return_trip",
            data: plan.transport.return_trip,
            badgeClass: "badge-sightseeing",
            defaultBadge: "Return Trip",
            defaultIcon: "fa-arrow-rotate-left"
        }
    ];
    
    cards.forEach(card => {
        if (!card.data) return;

        let type = card.data.type || "Transport";
        let details = card.data.details || "";
        let fare = card.data.fare || "Varies";
        let isRecommended = card.data.recommended;
        const dataClassification = card.data.classification || null;

        // Determine icon & gradient based on type
        let iconClass = card.defaultIcon;
        let gradStart = "#6366f1";
        let gradEnd = "#4f46e5";

        const t = type.toLowerCase();
        if (t.includes("flight") || t.includes("air")) {
            iconClass = "fa-plane";
            gradStart = "#3b82f6";
            gradEnd = "#1d4ed8";
        } else if (t.includes("bus") || t.includes("coaster") || t.includes("van") || t.includes("shuttle")) {
            iconClass = "fa-bus";
            gradStart = "#14b8a6";
            gradEnd = "#0f766e";
        } else if (t.includes("taxi") || t.includes("cab") || t.includes("car") || t.includes("ride-sharing") || t.includes("uber") || t.includes("jeep")) {
            iconClass = "fa-car";
            gradStart = "#f97316";
            gradEnd = "#ea580c";
        } else if (t.includes("train") || t.includes("metro") || t.includes("subway") || t.includes("tube")) {
            iconClass = "fa-train";
            gradStart = "#8b5cf6";
            gradEnd = "#6d28d9";
        } else if (t.includes("walk") || t.includes("foot")) {
            iconClass = "fa-person-walking";
            gradStart = "#10b981";
            gradEnd = "#047857";
        } else if (t.includes("mrt") || t.includes("metro") || t.includes("underground")) {
            iconClass = "fa-train-subway";
            gradStart = "#7c3aed";
            gradEnd = "#4c1d95";
        }

        // Check if we should use local Murree images
        let imageHtml = "";
        const isMurree = dest.toLowerCase().includes("murree");

        if (isMurree) {
            let imgPath = "";
            if (card.key === "to_destination") imgPath = "/images/murree_arrival.png";
            else if (card.key === "local") imgPath = "/images/murree_return.png";
            else imgPath = "/images/patriata_chairlift.png";
            imageHtml = `<img src="${imgPath}" alt="${type}" onerror="this.style.display='none'">`;
        } else {
            imageHtml = `
                <div style="background: linear-gradient(135deg, ${gradStart}, ${gradEnd}); height: 100%; width: 100%; display: flex; align-items: center; justify-content: center; color: white; font-size: 3.2rem;">
                    <i class="fa-solid ${iconClass}"></i>
                </div>
            `;
        }

        const showBadge = isRecommended || card.key !== "to_destination";
        const badgeText = isRecommended ? "Recommended" : card.defaultBadge;

        // Classification badge matching F. FRONTEND HONESTY
        let classificationBadge = '';
        if (dataClassification === 'API Verified' || dataClassification === 'LIVE') {
            classificationBadge = `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;font-size:0.7rem;font-weight:700;background:#d1fae5;color:#065f46;border:1px solid #a7f3d0;">
                  <i class="fa-solid fa-circle-check"></i> API Verified
               </span>`;
        } else if (dataClassification === 'ESTIMATED') {
            classificationBadge = `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;font-size:0.7rem;font-weight:700;background:#dbeafe;color:#1e40af;border:1px solid #93c5fd;">
                  <i class="fa-solid fa-chart-line"></i> Estimated
               </span>`;
        } else {
            classificationBadge = '';
        }

        const cardHtml = `
            <div class="transport-card">
                ${showBadge ? `
                    <div class="transport-card-header-badge">
                        <span class="transport-pill ${card.badgeClass}">${badgeText}</span>
                    </div>
                ` : ""}
                <div class="transport-card-img" style="height:160px; overflow:hidden;">
                    ${imageHtml}
                </div>
                <div class="transport-card-body">
                    <div class="transport-card-title-row">
                        <i class="fa-solid ${iconClass}" style="color:${gradStart}"></i>
                        <h4>${type}</h4>
                    </div>
                    <ul class="transport-bullets">
                        <li><i class="fa-solid fa-circle-info" style="color:${gradStart}"></i> <span>${details}</span></li>
                        <li><i class="fa-solid fa-coins" style="color:${gradStart}"></i> <span>Estimated fare: <strong>${fare}</strong></span></li>
                    </ul>
                    <div class="transport-price-wrapper" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        <span class="transport-price-tag" style="background-color:${gradStart}15; color:${gradStart}; border: 1px solid ${gradStart}30;">
                            ${fare}
                        </span>
                        ${classificationBadge}
                    </div>
                </div>
            </div>
        `;
        grid.innerHTML += cardHtml;
    });
    
    // Fallback: If no cards were rendered (e.g. OSRM routing was down or geocoding failed)
    if (grid.children.length === 0) {
        grid.innerHTML = `
            <div class="transport-card" style="grid-column: 1/-1; max-width: 600px; margin: 20px auto; text-align: center; padding: 40px var(--space-md); background: rgba(255, 255, 255, 0.4); border: 1.5px solid var(--border-color); border-radius: var(--radius-lg); box-shadow: var(--shadow-sm); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);">
                <div style="background: rgba(239, 68, 68, 0.1); width: 70px; height: 70px; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px; color: #ef4444; font-size: 2.2rem;">
                    <i class="fa-solid fa-triangle-exclamation"></i>
                </div>
                <h4 style="margin-bottom: 12px; font-size: 1.25rem; font-weight: 700; color: var(--text-main);">Live Transport Information Unavailable</h4>
                <p style="color: var(--text-muted); font-size: 0.9rem; line-height: 1.6; margin-bottom: 24px;">
                    We couldn't retrieve live driving routes or transit fares between Islamabad and ${dest}. This usually happens if live OSRM routing is temporarily restricted or geocoding failed.
                </p>
                <div style="display: flex; gap: 12px; justify-content: center; flex-wrap: wrap;">
                    <a href="https://www.google.com/maps/dir/Islamabad/${encodeURIComponent(dest)}" target="_blank" class="btn-trip-view" style="padding: 10px 24px; text-decoration: none; display: inline-flex; align-items: center; gap: 8px; font-weight: 600; font-size: 0.9rem; background: var(--gradient-primary); color: white; border: none; border-radius: var(--radius-md); box-shadow: var(--shadow-sm); transition: all 0.2s ease;">
                        <i class="fa-solid fa-map-location-dot"></i> View Route on Google Maps
                    </a>
                </div>
            </div>
        `;
    }
}

// Render values into dashboard components
function renderDashboard(plan) {
    // 1. Meta Titles
    document.getElementById("trip-title").innerText = `Your Trip to ${plan.destination}`;
    document.getElementById("trip-meta").innerText = `${plan.days} Days • Budget: ${formatCurrency(plan.budget, plan.currency)}`;

    if (plan.warning) {
        showToast(plan.warning, true);
    }
    
    // 2. Render Itinerary
    const itineraryContainer = document.getElementById("itinerary-cards-container");
    itineraryContainer.innerHTML = '';
    plan.itinerary.forEach((item, idx) => {
        const dayNumber = item.day !== undefined ? item.day : (idx + 1);
        const detailsList = item.details.map(detail => `<li>${detail}</li>`).join('');
        const cardHtml = `
            <div class="itinerary-card">
                <div class="day-badge">
                    DAY <span>${dayNumber}</span>
                </div>
                <div class="day-info">
                    <h4>${item.title}</h4>
                    <ul class="day-bullets">
                        ${detailsList}
                    </ul>
                </div>
                <div class="itinerary-card-image">
                    <img src="${item.image}" alt="Day ${dayNumber} image" onerror="this.src='/images/murree_arrival.png'">
                </div>
            </div>
        `;
        itineraryContainer.innerHTML += cardHtml;
    });

    // 3. Render Hotels
    renderHotelsList(plan.hotels, plan.selected_hotel, plan.currency);

    // 4. Render Transport
    renderTransportCards(plan);

    // 5. Render Packing List
    const packingContainer = document.getElementById("packing-container");
    packingContainer.innerHTML = '';
    
    // Categorize items dynamically based on keywords
    const clothingItems = [];
    const electronicsItems = [];
    const toiletriesItems = [];
    const documentsItems = [];
    const childrenItems = [];
    const moneyItems = [];
    const miscItems = [];
    const accessoriesItems = [];

    // Keyword sorting helper
    const sortItemIntoBuckets = (item, originalKey) => {
        const itemLower = item.toLowerCase();
        if (itemLower.includes("shirt") || itemLower.includes("pant") || itemLower.includes("jacket") || 
            itemLower.includes("sweater") || itemLower.includes("hoodie") || itemLower.includes("shoes") || 
            itemLower.includes("sock") || itemLower.includes("wear") || itemLower.includes("cap") || 
            itemLower.includes("hat") || itemLower.includes("scarf") || itemLower.includes("glove") || 
            itemLower.includes("cloth") || itemLower.includes("jeans") || itemLower.includes("t-shirt") ||
            itemLower.includes("windcheater") || itemLower.includes("pajamas") || itemLower.includes("sleepwear")) {
            clothingItems.push(item);
        } else if (itemLower.includes("phone") || itemLower.includes("charger") || itemLower.includes("bank") || 
                   itemLower.includes("camera") || itemLower.includes("earbud") || itemLower.includes("watch") || 
                   itemLower.includes("laptop") || itemLower.includes("tablet") || itemLower.includes("adapter") || 
                   itemLower.includes("cable") || itemLower.includes("plug") || itemLower.includes("electronic") ||
                   itemLower.includes("headphones") || itemLower.includes("earphone") || itemLower.includes("memory")) {
            electronicsItems.push(item);
        } else if (itemLower.includes("toothbrush") || itemLower.includes("toothpaste") || itemLower.includes("shampoo") || 
                   itemLower.includes("soap") || itemLower.includes("wash") || itemLower.includes("deodorant") || 
                   itemLower.includes("cleanser") || itemLower.includes("brush") || itemLower.includes("comb") || 
                   itemLower.includes("razor") || itemLower.includes("sunscreen") || itemLower.includes("lotion") || 
                   itemLower.includes("sanitizer") || itemLower.includes("toilet") || itemLower.includes("deodorant") ||
                   itemLower.includes("conditioner")) {
            toiletriesItems.push(item);
        } else if (itemLower.includes("passport") || itemLower.includes("ticket") || itemLower.includes("booking") || 
                   itemLower.includes("insurance") || itemLower.includes("contact") || itemLower.includes("cnic") || 
                   itemLower.includes("identity") || itemLower.includes("document") || itemLower.includes("license") || 
                   itemLower.includes("reservation") || itemLower.includes("vaccination") || itemLower.includes("records")) {
            documentsItems.push(item);
        } else if (itemLower.includes("cash") || itemLower.includes("pkr") || itemLower.includes("dollar") || 
                   itemLower.includes("debit") || itemLower.includes("credit") || itemLower.includes("wallet") || 
                   itemLower.includes("purse") || itemLower.includes("check") || itemLower.includes("payment") || 
                   itemLower.includes("money") || itemLower.includes("coin") || itemLower.includes("rupee") ||
                   itemLower.includes("upi") || itemLower.includes("digital payment")) {
            moneyItems.push(item);
        } else if (itemLower.includes("toy") || itemLower.includes("diaper") || itemLower.includes("kid") || 
                   itemLower.includes("baby") || itemLower.includes("child") || itemLower.includes("children") ||
                   itemLower.includes("coloring") || itemLower.includes("teddy")) {
            childrenItems.push(item);
        } else if (itemLower.includes("sunglasses") || itemLower.includes("glasses") || itemLower.includes("umbrella") || 
                   itemLower.includes("raincoat") || itemLower.includes("lock") || itemLower.includes("notebook") || 
                   itemLower.includes("journal") || itemLower.includes("pen") || itemLower.includes("snack") || 
                   itemLower.includes("bottle") || itemLower.includes("food") || itemLower.includes("water bottle")) {
            miscItems.push(item);
        } else {
            if (originalKey === 'clothing') clothingItems.push(item);
            else if (originalKey === 'essentials') documentsItems.push(item);
            else if (originalKey === 'accessories') accessoriesItems.push(item);
            else miscItems.push(item);
        }
    };

    // Sort items
    if (plan.packing_list) {
        Object.keys(plan.packing_list).forEach(key => {
            const list = plan.packing_list[key] || [];
            list.forEach(item => sortItemIntoBuckets(item, key));
        });
    }

    // Default lists for visual mockups as seen in image
    const defaultItems = {
        clothing: ["T-shirts / Casual shirts", "Jeans / Casual pants", "Sweater / Hoodie", "Jacket / Windcheater", "Underwear & Socks", "Sleepwear / Pajamas", "Cap / Hat", "Scarf / Gloves"],
        electronics: ["Phone & Charger", "Power Bank", "Camera / Charger", "Headphones / Earbuds", "Smart Watch", "Laptop / Tablet", "Universal Adapter", "Extra Memory Cards"],
        toiletries: ["Toothbrush / Toothpaste", "Shampoo / Conditioner", "Soap / Body Wash", "Deodorant", "Face Wash / Cleanser", "Hair Brush / Comb", "Razor / Shaving Kit", "Sunscreen / Lotion"],
        documents: ["CNIC / Identity Card", "Passport (if any)", "Travel Tickets", "Hotel Booking", "Travel Insurance", "Emergency Contacts", "Vaccination Records", "Cash / Cards"],
        children: ["Favorite Toy", "Children's Books", "Coloring Books", "Snacks & Water Bottle", "Wet Wipes / Tissues", "Extra Clothes", "Diapers (if needed)", "Tablet with Games"],
        money: ["Cash (PKR)", "Debit / Credit Cards", "Wallet / Purse", "Traveler's Checks", "Emergency Cash", "UPI / Digital Payment"],
        misc: ["Sunglasses", "Watch", "Umbrella / Raincoat", "Travel Lock", "Water Bottle", "Snacks", "Notebook / Journal", "Pen"],
        accessories: ["Backpack / Day Bag", "Camera Accessories", "Extra Batteries", "Earplugs", "Neck Pillow", "Travel Pillow", "Tissue Pack", "Hand Sanitizer"]
    };

    // Reordered exactly to:
    // Clothing | Electronics | Toiletries | Documents
    // Money | Miscellaneous | Accessories | Children
    const dashboardCategories = [
        {
            title: 'Clothing',
            items: clothingItems.length > 0 ? clothingItems : defaultItems.clothing,
            icon: 'fa-shirt',
            class: 'pack-clothing',
            illustration: `
                <svg class="pack-illustration" viewBox="0 0 100 60" width="100%" height="45">
                    <path d="M20 40 h60 v10 a5 5 0 0 1 -5 5 h-50 a5 5 0 0 1 -5 -5 z" fill="#93c5fd" opacity="0.8"/>
                    <path d="M25 30 h50 v10 a4 4 0 0 1 -4 4 h-42 a4 4 0 0 1 -4 -4 z" fill="#60a5fa" opacity="0.9"/>
                    <path d="M30 15 h40 l15 15 l-10 5 l-5 -10 v25 h-30 v-25 l-5 10 l-10 -5 z" fill="#2563eb"/>
                    <path d="M48 15 v35" stroke="#1d4ed8" stroke-width="2"/>
                    <circle cx="48" cy="22" r="2" fill="#fff"/>
                    <circle cx="48" cy="30" r="2" fill="#fff"/>
                    <circle cx="48" cy="38" r="2" fill="#fff"/>
                </svg>
            `
        },
        {
            title: 'Electronics',
            items: electronicsItems.length > 0 ? electronicsItems : defaultItems.electronics,
            icon: 'fa-plug',
            class: 'pack-electronics',
            illustration: `
                <svg class="pack-illustration" viewBox="0 0 100 60" width="100%" height="45">
                    <rect x="15" y="10" width="20" height="40" rx="3" fill="#34d399"/>
                    <rect x="18" y="14" width="14" height="32" rx="1" fill="#1e293b"/>
                    <circle cx="25" cy="48" r="1.5" fill="#fff"/>
                    <rect x="45" y="20" width="40" height="28" rx="4" fill="#059669"/>
                    <rect x="55" y="14" width="20" height="6" rx="2" fill="#047857"/>
                    <circle cx="65" cy="34" r="10" fill="#1e293b"/>
                    <circle cx="65" cy="34" r="6" fill="#64748b"/>
                    <rect x="75" y="23" width="6" height="4" fill="#fbbf24"/>
                </svg>
            `
        },
        {
            title: 'Toiletries',
            items: toiletriesItems.length > 0 ? toiletriesItems : defaultItems.toiletries,
            icon: 'fa-pump-soap',
            class: 'pack-toiletries',
            illustration: `
                <svg class="pack-illustration" viewBox="0 0 100 60" width="100%" height="45">
                    <rect x="25" y="15" width="14" height="35" rx="3" fill="#c084fc"/>
                    <path d="M29 15 v-4 h6 v4" fill="none" stroke="#7c3aed" stroke-width="2"/>
                    <rect x="48" y="25" width="24" height="25" rx="4" fill="#a78bfa"/>
                    <rect x="46" y="20" width="28" height="6" rx="2" fill="#7c3aed"/>
                    <path d="M80 15 l-5 35 h10 z" fill="#ddd"/>
                    <path d="M80 15 l-4 8 h8 z" fill="#ef4444"/>
                </svg>
            `
        },
        {
            title: 'Documents',
            items: documentsItems.length > 0 ? documentsItems : defaultItems.documents,
            icon: 'fa-address-card',
            class: 'pack-docs',
            illustration: `
                <svg class="pack-illustration" viewBox="0 0 100 60" width="100%" height="45">
                    <g transform="rotate(-10 30 30)">
                        <rect x="20" y="10" width="26" height="38" rx="2" fill="#ea580c"/>
                        <rect x="23" y="13" width="20" height="32" fill="none" stroke="#ffedd5" stroke-width="1"/>
                        <circle cx="33" cy="26" r="5" fill="none" stroke="#ffedd5" stroke-width="1"/>
                        <text x="26" y="40" fill="#ffedd5" font-size="4" font-family="sans-serif" font-weight="bold">PASS</text>
                    </g>
                    <g transform="rotate(15 70 30)">
                        <rect x="55" y="15" width="30" height="20" rx="1" fill="#fff" stroke="#fdba74" stroke-width="1.5"/>
                        <line x1="58" y1="20" x2="70" y2="20" stroke="#ea580c" stroke-width="2"/>
                        <line x1="58" y1="25" x2="75" y2="25" stroke="#94a3b8" stroke-width="1"/>
                        <line x1="58" y1="30" x2="65" y2="30" stroke="#94a3b8" stroke-width="1"/>
                        <circle cx="80" cy="25" r="2" fill="#ea580c"/>
                    </g>
                </svg>
            `
        },
        {
            title: 'Money',
            items: moneyItems.length > 0 ? moneyItems : defaultItems.money,
            icon: 'fa-wallet',
            class: 'pack-money',
            illustration: `
                <svg class="pack-illustration" viewBox="0 0 100 60" width="100%" height="45">
                    <rect x="25" y="20" width="45" height="30" rx="5" fill="#d97706"/>
                    <rect x="30" y="12" width="30" height="12" rx="1" fill="#10b981" transform="rotate(-5 30 12)"/>
                    <rect x="35" y="14" width="28" height="12" rx="1" fill="#34d399" transform="rotate(5 35 14)"/>
                    <path d="M50 20 h20 v12 h-20 z" fill="#b45309"/>
                    <circle cx="64" cy="26" r="2" fill="#fbbf24"/>
                    <circle cx="78" cy="42" r="6" fill="#fbbf24" stroke="#d97706" stroke-width="1"/>
                    <circle cx="82" cy="45" r="5" fill="#fbbf24" stroke="#d97706" stroke-width="1"/>
                </svg>
            `
        },
        {
            title: 'Miscellaneous',
            items: miscItems.length > 0 ? miscItems : defaultItems.misc,
            icon: 'fa-compass',
            class: 'pack-misc',
            illustration: `
                <svg class="pack-illustration" viewBox="0 0 100 60" width="100%" height="45">
                    <g transform="translate(15, 12)">
                        <rect x="5" y="10" width="22" height="16" rx="8" fill="#1e293b"/>
                        <rect x="31" y="10" width="22" height="16" rx="8" fill="#1e293b"/>
                        <path d="M25 14 h8" stroke="#475569" stroke-width="3" fill="none"/>
                        <path d="M3 12 c0 -2 3 -4 6 -4 h42 c3 0 6 2 6 4" stroke="#475569" stroke-width="2" fill="none"/>
                    </g>
                    <g transform="translate(68, 8)">
                        <path d="M0 24 a12 12 0 0 1 24 0 z" fill="#0d9488"/>
                        <line x1="12" y1="24" x2="12" y2="40" stroke="#0f766e" stroke-width="2.5"/>
                        <path d="M12 40 a3 3 0 0 0 6 0" fill="none" stroke="#0f766e" stroke-width="2.5"/>
                    </g>
                </svg>
            `
        },
        {
            title: 'Accessories',
            items: accessoriesItems.length > 0 ? accessoriesItems : defaultItems.accessories,
            icon: 'fa-suitcase',
            class: 'pack-accessories',
            illustration: `
                <svg class="pack-illustration" viewBox="0 0 100 60" width="100%" height="45">
                    <rect x="35" y="15" width="30" height="38" rx="6" fill="#4f46e5"/>
                    <rect x="40" y="32" width="20" height="16" rx="3" fill="#6366f1"/>
                    <path d="M43 15 c0 -5 14 -5 14 0" fill="none" stroke="#4338ca" stroke-width="3"/>
                    <path d="M35 22 h-4 v15 h4" fill="none" stroke="#4338ca" stroke-width="2"/>
                    <line x1="43" y1="36" x2="57" y2="36" stroke="#1e293b" stroke-width="1.5"/>
                </svg>
            `
        },
        {
            title: 'Children Items',
            items: childrenItems.length > 0 ? childrenItems : defaultItems.children,
            icon: 'fa-baby',
            class: 'pack-children',
            illustration: `
                <svg class="pack-illustration" viewBox="0 0 100 60" width="100%" height="45">
                    <circle cx="40" cy="20" r="6" fill="#f472b6"/>
                    <circle cx="60" cy="20" r="6" fill="#f472b6"/>
                    <circle cx="40" cy="20" r="3" fill="#fbcfe8"/>
                    <circle cx="60" cy="20" r="3" fill="#fbcfe8"/>
                    <circle cx="50" cy="26" r="11" fill="#f472b6"/>
                    <ellipse cx="50" cy="29" rx="5" ry="3.5" fill="#fbcfe8"/>
                    <polygon points="49,27 51,27 50,29" fill="#db2777"/>
                    <circle cx="46" cy="24" r="1.5" fill="#000"/>
                    <circle cx="54" cy="24" r="1.5" fill="#000"/>
                    <ellipse cx="50" cy="45" rx="13" ry="11" fill="#f472b6"/>
                    <ellipse cx="50" cy="45" rx="8" ry="7" fill="#fbcfe8"/>
                </svg>
            `
        }
    ];

    // Expose togglePackingItem to window object
    window.togglePackingItem = function(checkbox) {
        const itemRow = checkbox.closest('.packing-item-row');
        if (checkbox.checked) {
            itemRow.classList.add('checked');
        } else {
            itemRow.classList.remove('checked');
        }
        
        // Update progress bar of this column
        const column = checkbox.closest('.packing-column');
        if (column) {
            const checkboxes = column.querySelectorAll('.packing-checkbox');
            const checked = column.querySelectorAll('.packing-checkbox:checked');
            const total = checkboxes.length;
            const checkedCount = checked.length;
            const pct = total > 0 ? (checkedCount / total) * 100 : 0;
            
            const progressLabel = column.querySelector('.packing-progress-count');
            if (progressLabel) {
                progressLabel.innerText = `${checkedCount}/${total}`;
            }
            const progressFill = column.querySelector('.progress-fill');
            if (progressFill) {
                progressFill.style.width = `${pct}%`;
            }
        }
    };

    dashboardCategories.forEach(cat => {
        const totalItems = cat.items.length;
        const itemsList = cat.items.map((item, index) => `
            <li class="packing-item-row">
                <label class="packing-item-label">
                    <input type="checkbox" class="packing-checkbox" onchange="window.togglePackingItem(this)">
                    <span class="packing-item-text">${item}</span>
                </label>
            </li>
        `).join('');
        
        const colHtml = `
            <div class="packing-column ${cat.class}">
                <div class="packing-column-header">
                    <h4><i class="fa-solid ${cat.icon}"></i> ${cat.title}</h4>
                </div>
                <ul class="packing-items">
                    ${itemsList}
                </ul>
                
                <div class="packing-footer-illustration">
                    ${cat.illustration}
                </div>

                <div class="packing-progress">
                    <div class="packing-progress-label">
                        <span>Progress</span>
                        <span class="packing-progress-count">0/${totalItems}</span>
                    </div>
                    <div class="progress-bar">
                        <div class="progress-fill" style="width: 0%;"></div>
                    </div>
                </div>
            </div>
        `;
        packingContainer.innerHTML += colHtml;
    });

    // Render Weather Tab
    const weatherContainer = document.getElementById("weather-card-container");
    if (weatherContainer) {
        if (plan.weather) {
            const w = plan.weather;
            const isMock = w.warning ? `<div class="api-warning-badge" style="background:#fffbeb; border:1px solid #fef3c7; color:#b45309; padding:8px 12px; border-radius:8px; font-size:0.85rem; margin-bottom:12px; display:flex; align-items:center; gap:8px;"><i class="fa-solid fa-triangle-exclamation"></i> ${w.warning}</div>` : '';
            weatherContainer.innerHTML = `
                <div class="weather-display-card" style="background:white; border:1px solid var(--border-color); border-radius:var(--radius-lg); padding:24px; box-shadow:var(--shadow-sm); max-width:500px;">
                    ${isMock}
                    <div class="weather-main-row" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px;">
                        <div class="weather-temp-info">
                            <span class="weather-temp-value" style="font-size:2.8rem; font-weight:700; color:var(--text-main); display:block; line-height:1;">${w.temp}°C</span>
                            <span class="weather-desc-text" style="font-size:1.1rem; color:var(--text-muted); text-transform:capitalize; font-weight:500;">${w.description}</span>
                        </div>
                        <div class="weather-icon-box" style="background:var(--primary-light); width:80px; height:80px; border-radius:50%; display:flex; align-items:center; justify-content:center;">
                            <img src="https://openweathermap.org/img/wn/${w.icon}@2x.png" alt="Weather icon" style="width:70px; height:70px;" onerror="this.src='https://openweathermap.org/img/wn/02d@2x.png'">
                        </div>
                    </div>
                    <div class="weather-stats-grid" style="display:grid; grid-template-columns:1fr 1fr; gap:16px; border-top:1px solid var(--border-color); border-bottom:1px solid var(--border-color); padding:16px 0; margin-bottom:20px;">
                        <div class="weather-stat-item">
                            <span class="weather-stat-label" style="font-size:0.8rem; color:var(--text-muted); display:block; font-weight:500;">Humidity</span>
                            <span class="weather-stat-val" style="font-size:1.2rem; font-weight:700; color:var(--text-main);">${w.humidity}%</span>
                        </div>
                        <div class="weather-stat-item">
                            <span class="weather-stat-label" style="font-size:0.8rem; color:var(--text-muted); display:block; font-weight:500;">Wind Speed</span>
                            <span class="weather-stat-val" style="font-size:1.2rem; font-weight:700; color:var(--text-main);">${w.wind_speed} m/s</span>
                        </div>
                    </div>
                    <div class="weather-rec-box" style="background:#f8fafc; border-radius:var(--radius-md); padding:16px; border:1px solid #f1f5f9;">
                        <h5 style="font-size:0.9rem; font-weight:600; margin-bottom:6px; color:var(--text-main); display:flex; align-items:center; gap:8px;"><i class="fa-solid fa-shirt" style="color:var(--primary);"></i> Clothes & Packing Advice:</h5>
                        <p style="font-size:0.88rem; color:var(--text-muted); line-height:1.5;">${w.recommendation}</p>
                    </div>
                </div>
            `;
        } else {
            weatherContainer.innerHTML = `<div class="empty-log">No weather details available.</div>`;
        }
    }

    // Render Flights Tab
    const flightsContainer = document.getElementById("flights-cards-container");
    if (flightsContainer) {
        flightsContainer.innerHTML = '';
        if (plan.flights && plan.flights.length > 0) {
            const hasLive = plan.flights.some(f => f.source && f.source.includes("Live"));
            const bannerBg = hasLive ? '#d1fae5' : '#dbeafe';
            const bannerColor = hasLive ? '#065f46' : '#1e40af';
            const bannerBorder = hasLive ? '#a7f3d0' : '#93c5fd';
            const bannerText = hasLive ? 'Live Flight Data' : 'Estimated Flight Options (Live API Offline)';
            flightsContainer.innerHTML = `
                <div class="flights-honesty-banner" style="background:${bannerBg}; color:${bannerColor}; border:1px solid ${bannerBorder}; padding:12px 16px; border-radius:10px; margin-bottom:16px; font-weight:700; font-size:0.9rem; display:flex; align-items:center; gap:8px;">
                    <i class="fa-solid fa-plane-departure"></i> ${bannerText}
                </div>
            `;
            plan.flights.forEach((flight, idx) => {
                const logoUrl = flight.logo || (`/images/airline_placeholder.png`);
                const stopsText = flight.stops && (flight.stops.toLowerCase().includes('non-stop') || flight.stops.toLowerCase().includes('direct') || flight.stops === '0 stop(s)' || flight.stops === '0') ? 'Direct' : flight.stops;
                const stopsClass = stopsText === 'Direct' ? 'badge-direct' : 'badge-connecting';
                const badgeHtml = flight.badge ? `<span class="flight-badge">${flight.badge}</span>` : '';
                
                // Get airline color code (brand-aligned)
                let airlineColor = '#2563eb';
                let airlineLetter = 'A';
                if (flight.airline) {
                    airlineLetter = flight.airline.charAt(0).toUpperCase();
                    if (flight.airline.includes('Emirates')) airlineColor = '#dc2626';
                    else if (flight.airline.includes('FlyDubai')) airlineColor = '#0284c7';
                    else if (flight.airline.includes('British')) airlineColor = '#1e293b';
                    else if (flight.airline.includes('Air Arabia')) airlineColor = '#d97706';
                    else if (flight.airline.includes('Turkish')) airlineColor = '#e11d48';
                    else if (flight.airline.includes('PIA')) airlineColor = '#15803d';
                    else if (flight.airline.includes('Qatar')) airlineColor = '#701a75';
                    else if (flight.airline.includes('Singapore')) airlineColor = '#0891b2';
                    else if (flight.airline.includes('Airblue')) airlineColor = '#1e3a8a';
                    else if (flight.airline.includes('Fly Jinnah')) airlineColor = '#e11d48';
                }
                
                const flightCardHtml = `
                    <div class="flight-card modern" data-index="${idx}">
                        <div class="flight-left">
                            <div class="airline-logo" style="background: linear-gradient(135deg, ${airlineColor} 0%, ${airlineColor}dd 100%);">
                                ${airlineLetter}
                            </div>
                            <div class="airline-info">
                                <div class="airline-name">${flight.airline || 'Airline'} ${badgeHtml}</div>
                                <div class="flight-meta">${flight.flight_number || 'N/A'}</div>
                            </div>
                        </div>
                        <div class="flight-center">
                            <div class="route-row">
                                <div class="airport-block">
                                    <div class="airport-code">${flight.departure_airport || flight.from || 'ISB'}</div>
                                    <div class="airport-city">Depart</div>
                                </div>
                                <div class="route-visual">
                                    <svg class="route-svg" viewBox="0 0 200 40" preserveAspectRatio="none">
                                        <defs>
                                            <linearGradient id="ggrad${idx}" x1="0%" y1="0%" x2="100%" y2="0%">
                                                <stop offset="0%" stop-color="#60a5fa" />
                                                <stop offset="100%" stop-color="#2563eb" />
                                            </linearGradient>
                                        </defs>
                                        <path d="M10 20 L190 20" stroke="url(#ggrad${idx})" stroke-width="3" stroke-linecap="round" stroke-dasharray="8,4" fill="none" opacity="0.8" />
                                        <circle cx="10" cy="20" r="5" fill="#60a5fa" opacity="0.8" />
                                        <circle cx="190" cy="20" r="5" fill="#2563eb" />
                                    </svg>
                                    <span class="route-badge ${stopsClass}">${stopsText}</span>
                                </div>
                                <div class="airport-block">
                                    <div class="airport-code">${flight.arrival_airport || flight.to || 'DXB'}</div>
                                    <div class="airport-city">Arrive</div>
                                </div>
                            </div>
                            <div class="time-row">
                                <div class="time-item">
                                    <div class="time-val">${flight.departure_time || '--:--'}</div>
                                    <div class="time-label">Departure</div>
                                </div>
                                <div class="time-item" style="flex:1; text-align:center;">
                                    <div style="font-size:0.85rem; color:#64748b; font-weight:600;"><i class="fa-regular fa-clock"></i> ${flight.duration || 'N/A'}</div>
                                </div>
                                <div class="time-item">
                                    <div class="time-val">${flight.arrival_time || '--:--'}</div>
                                    <div class="time-label">Arrival</div>
                                </div>
                            </div>
                        </div>
                        <div class="flight-right">
                            <div class="price-block">
                                <span class="price-badge">${flight.price || 'N/A'}</span>
                                <div class="price-note" style="margin-top:4px;">per person</div>
                            </div>
                            <a href="${flight.booking_link || '#'}" target="_blank" class="btn-book-flight">✈ Book Now</a>
                        </div>
                    </div>
                `;
                flightsContainer.innerHTML += flightCardHtml;
            });
        } else {
            const destination = plan.destination || "destination";
            const isDomesticNoAirport = destination.toLowerCase().includes("murree") || destination.toLowerCase().includes("rawalpindi");
            let emptyStateHtml = "";
            
            const flightsBannerHtml = `
                <div class="flights-honesty-banner" style="background:#fee2e2; color:#991b1b; border:1px solid #fca5a5; padding:12px 16px; border-radius:10px; margin-bottom:16px; font-weight:700; font-size:0.9rem; display:flex; align-items:center; gap:8px;">
                    <i class="fa-solid fa-triangle-exclamation"></i> No Verified Flights Found
                </div>
            `;
            
            if (isDomesticNoAirport) {
                emptyStateHtml = flightsBannerHtml + `
                    <div class="flights-empty-card-container">
                        <div class="flights-empty-card">
                            <div class="flights-empty-left">
                                <div class="sad-suitcase-illustration">
                                    <svg viewBox="0 0 100 120" width="120" height="140">
                                        <defs>
                                            <linearGradient id="suitcase-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                                                <stop offset="0%" stop-color="#3b82f6" />
                                                <stop offset="100%" stop-color="#1e40af" />
                                            </linearGradient>
                                        </defs>
                                        <rect x="15" y="25" width="70" height="75" rx="15" fill="url(#suitcase-grad)" stroke="#1e3a8a" stroke-width="3.5"/>
                                        <circle cx="28" cy="103" r="7.5" fill="#1e293b"/>
                                        <circle cx="72" cy="103" r="7.5" fill="#1e293b"/>
                                        <path d="M35 25V10c0-2.2 1.8-4 4-4h22c2.2 0 4 1.8 4 4v15" fill="none" stroke="#1d4ed8" stroke-width="4.5"/>
                                    </svg>
                                </div>
                            </div>
                            <div class="flights-empty-right">
                                <h3>✈ No commercial flights available.</h3>
                                <p class="flights-empty-desc" style="font-weight:700; color:#1e40af; margin-bottom:8px;">Nearest airport: Islamabad (ISB)</p>
                                <p class="flights-empty-desc">Road transfer from Islamabad to ${destination}. Use the transport options tab to see coaster/van, private car, and taxi details!</p>
                            </div>
                        </div>
                    </div>
                `;
            } else {
                emptyStateHtml = flightsBannerHtml + `
                    <div class="flights-empty-card-container">
                        <div class="flights-empty-card">
                            <div class="flights-empty-left">
                                <div class="sad-suitcase-illustration">
                                    <svg viewBox="0 0 100 120" width="120" height="140">
                                        <defs>
                                            <linearGradient id="suitcase-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                                                <stop offset="0%" stop-color="#3b82f6" />
                                                <stop offset="100%" stop-color="#1e40af" />
                                            </linearGradient>
                                        </defs>
                                        <rect x="15" y="25" width="70" height="75" rx="15" fill="url(#suitcase-grad)" stroke="#1e3a8a" stroke-width="3.5"/>
                                        <circle cx="28" cy="103" r="7.5" fill="#1e293b"/>
                                        <circle cx="72" cy="103" r="7.5" fill="#1e293b"/>
                                        <path d="M35 25V10c0-2.2 1.8-4 4-4h22c2.2 0 4 1.8 4 4v15" fill="none" stroke="#1d4ed8" stroke-width="4.5"/>
                                    </svg>
                                </div>
                            </div>
                            <div class="flights-empty-right">
                                <h3>✈ No Flights Found</h3>
                                <p class="flights-empty-desc">Flights for ${destination} couldn't be retrieved. If this is a domestic destination, check transport options instead!</p>
                            </div>
                        </div>
                    </div>
                `;
            }
            flightsContainer.innerHTML = emptyStateHtml;
        }
    }

    // 6. Render Summary Tab
    document.getElementById("kpi-budget").innerText = formatCurrency(plan.budget, plan.currency);
    document.getElementById("kpi-days").innerText = `${plan.days} Days`;
    document.getElementById("kpi-est-cost").innerText = formatCurrency(plan.estimated_cost, plan.currency);
    document.getElementById("kpi-destination").innerText = plan.destination;

    const statusBadge = document.getElementById("kpi-status-badge");
    statusBadge.innerText = plan.summary.status_text || `(${plan.status})`;
    if (plan.status === 'within budget') {
        statusBadge.className = 'kpi-status-ok';
    } else {
        statusBadge.className = 'kpi-status-err'; // styling for exceeding budget
        statusBadge.style.color = '#dc2626';
    }

    // Cost Breakdown — null-safe
    const breakdown = (plan.summary && plan.summary.cost_breakdown) ? plan.summary.cost_breakdown : {};
    document.getElementById("breakdown-transport").innerText = formatCurrency(breakdown.transport, plan.currency);
    document.getElementById("breakdown-hotels").innerText = formatCurrency(breakdown.hotels, plan.currency);
    document.getElementById("breakdown-food").innerText = formatCurrency(breakdown.food, plan.currency);
    document.getElementById("breakdown-total").innerText = formatCurrency(breakdown.total, plan.currency);

    // 7. Render Reasoning Log (if provided)
    if (plan.reasoning) {
        renderReasoning(plan.reasoning);
    } else {
        renderReasoning([]);
    }

    // 8. Render Agent Meta summary banner
    if (plan.agent_meta) {
        renderAgentMeta(plan.agent_meta);
    }

    // 9. Display warning banner if present
    if (plan.warning) {
        displayWarningBanner(plan.warning);
    }
}

// Node type → icon + color map
const NODE_META = {
    'MemoryNode':     { icon: 'fa-memory',      color: '#8b5cf6', label: 'Memory' },
    'PlannerNode':    { icon: 'fa-brain',        color: '#3b82f6', label: 'Planner (ReAct)' },
    'ToolNode':       { icon: 'fa-gear',         color: '#10b981', label: 'Tool Execution' },
    'ReflectionNode': { icon: 'fa-magnifying-glass', color: '#f59e0b', label: 'Reflection' },
    'SynthesizerNode':{ icon: 'fa-wand-magic-sparkles', color: '#ec4899', label: 'Synthesizer' },
};

// Classification badge colors
const CLASS_COLORS = {
    'API Verified': { bg: '#d1fae5', color: '#065f46', icon: 'fa-circle-check' },
    'Heuristic':    { bg: '#fef3c7', color: '#92400e', icon: 'fa-triangle-exclamation' },
    'Estimated':    { bg: '#dbeafe', color: '#1e40af', icon: 'fa-info-circle' },
    'Unknown':      { bg: '#f1f5f9', color: '#475569', icon: 'fa-question-circle' },
};

// Render the real LangGraph ReAct agent reasoning log
function renderReasoning(reasoning) {
    const container = document.getElementById('reasoning-log-container');
    if (!container) return;
    if (!reasoning || reasoning.length === 0) {
        container.innerHTML = '<div class="empty-log"><i class="fa-solid fa-circle-info"></i> No agent reasoning steps recorded for this plan.</div>';
        return;
    }

    let html = '<div class="react-log-header"><i class="fa-solid fa-robot"></i> SmartTrip ReAct Agent Execution Log</div>';

    reasoning.forEach((step, idx) => {
        const nodeName = step.node || 'Unknown';
        const nodeMeta = NODE_META[nodeName] || { icon: 'fa-circle', color: '#64748b', label: nodeName };
        const thought = step.thought || '(no thought recorded)';

        // Action: could be string (new format) or object (old format)
        let actionName = 'None';
        let actionInput = '';
        if (step.action) {
            if (typeof step.action === 'string') {
                actionName = step.action;
            } else if (step.action.name) {
                actionName = step.action.name;
                actionInput = step.action.input || '';
            }
        }
        if (!actionInput && step.action_input) actionInput = step.action_input;

        // Observation
        const obs = step.observation
            ? (typeof step.observation === 'string' ? step.observation : JSON.stringify(step.observation, null, 2))
            : '(pending)';
        const obsShort = obs.length > 300 ? obs.substring(0, 300) + '...' : obs;

        // Classification badge
        const classification = step.classification || '';
        const classMeta = CLASS_COLORS[classification] || CLASS_COLORS['Unknown'];
        const classBadge = classification
            ? `<span style="display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:999px;font-size:0.75rem;font-weight:700;background:${classMeta.bg};color:${classMeta.color};margin-left:8px;"><i class="fa-solid ${classMeta.icon}"></i>${classification}</span>`
            : '';

        // Source label
        const sourceLabel = step.source
            ? `<span style="font-size:0.78rem;color:#64748b;margin-left:8px;"><i class="fa-solid fa-database"></i> ${step.source}</span>`
            : '';

        // Confidence bar
        const confidence = step.confidence !== undefined ? Math.round(step.confidence * 100) : null;
        const confBar = confidence !== null ? `
            <div style="display:flex;align-items:center;gap:8px;margin-top:6px;">
                <span style="font-size:0.75rem;color:#64748b;min-width:80px;">Confidence:</span>
                <div style="flex:1;background:#e2e8f0;border-radius:999px;height:6px;">
                    <div style="width:${confidence}%;background:${confidence>80?'#10b981':confidence>50?'#f59e0b':'#ef4444'};border-radius:999px;height:6px;"></div>
                </div>
                <span style="font-size:0.75rem;color:#64748b;min-width:35px;">${confidence}%</span>
            </div>` : '';

        // Timestamp
        const ts = step.timestamp ? `<span style="font-size:0.72rem;color:#94a3b8;margin-left:auto;">${step.timestamp.replace('T',' ').substring(0,19)}</span>` : '';

        // Source, classification and execution time metadata row (F. FRONTEND HONESTY)
        const stepSource = step.source || 'Unknown Engine';
        const stepClass = step.classification || 'REAL';
        const stepTime = step.execution_time !== undefined ? `${step.execution_time} ms` : 'N/A';

        // Reflection block (specifically highlighted for ReflectionNode, or if reflection field is present)
        const reflectionVal = (step.node === 'ReflectionNode') ? step.thought : '';
        const reflectionBlock = reflectionVal
            ? `<div class="reasoning-field" style="border-left: 2px solid var(--warning); padding-left: 10px; margin-top: 8px;">
                  <div class="field-label" style="color:var(--warning);"><i class="fa-solid fa-magnifying-glass"></i> Reflection</div>
                  <div class="field-value" style="font-style: italic; color:var(--text-muted);">${escapeHtml(reflectionVal)}</div>
               </div>`
            : '';

        html += `
            <div class="reasoning-step" style="border-left:4px solid ${nodeMeta.color};">
                <div class="reasoning-header" style="background:${nodeMeta.color}12;">
                    <span class="step-number" style="background:${nodeMeta.color};color:#fff;">Step ${idx+1}</span>
                    <span style="display:inline-flex;align-items:center;gap:6px;font-weight:700;font-size:0.85rem;color:${nodeMeta.color};"><i class="fa-solid ${nodeMeta.icon}"></i>${nodeMeta.label}</span>
                    ${classBadge}
                    ${ts}
                </div>
                <div class="reasoning-body">
                    <div class="reasoning-field">
                        <div class="field-label" style="color:${nodeMeta.color};"><i class="fa-solid fa-brain"></i> Thought</div>
                        <div class="field-value">${escapeHtml(thought)}</div>
                    </div>
                    <div class="reasoning-field">
                        <div class="field-label"><i class="fa-solid fa-gear"></i> Action / Tool</div>
                        <div class="field-value">
                            <span class="action-tool" style="background:${nodeMeta.color}18;color:${nodeMeta.color};border:1px solid ${nodeMeta.color}40;">${escapeHtml(actionName)}</span>
                            ${actionInput ? `<div class="action-input" style="margin-top:6px;">Input: <code>${escapeHtml(String(actionInput).substring(0,200))}</code></div>` : ''}
                        </div>
                    </div>
                    <div class="reasoning-field">
                        <div class="field-label"><i class="fa-solid fa-glasses"></i> Observation</div>
                        <div class="field-value obs-box"><code>${escapeHtml(obsShort)}</code></div>
                        ${confBar}
                    </div>
                    ${reflectionBlock}
                    
                    <!-- Metadata row rendering execution details -->
                    <div class="reasoning-meta-grid" style="display:grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 10px; margin-top: 12px; border-top: 1px solid var(--border-color); padding-top: 8px; font-size: 0.75rem; color: var(--text-muted);">
                        <div><strong>Tool:</strong> <code>${escapeHtml(actionName)}</code></div>
                        <div><strong>Source:</strong> <code>${escapeHtml(stepSource)}</code></div>
                        <div><strong>Classification:</strong> <code>${escapeHtml(stepClass)}</code></div>
                        <div><strong>Execution Time:</strong> <code>${stepTime}</code></div>
                    </div>
                </div>
            </div>
        `;
    });

    container.innerHTML = html;
}

// Render agent metadata summary banner (tools completed, iterations, reflection)
function renderAgentMeta(meta) {
    const container = document.getElementById('reasoning-log-container');
    if (!container || !meta) return;

    const tools = meta.completed_tools || [];
    const iterations = meta.iterations || 0;
    const reflection = meta.reflection || '';
    const totalSteps = meta.total_steps || 0;

    const toolChips = tools.map(t => {
        const isVerified = ['weather_tool','hotel_tool','attraction_tool'].includes(t);
        return `<span style="display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:999px;font-size:0.75rem;font-weight:600;background:${isVerified?'#d1fae5':'#dbeafe'};color:${isVerified?'#065f46':'#1e40af'};border:1px solid ${isVerified?'#a7f3d0':'#bfdbfe'};"><i class="fa-solid ${isVerified?'fa-circle-check':'fa-circle-dot'}"></i>${t.replace('_tool','')}</span>`;
    }).join(' ');

    const metaHtml = `
        <div style="background:linear-gradient(135deg,#1e1b4b,#312e81);border-radius:16px;padding:20px 24px;margin-bottom:20px;color:#e0e7ff;">
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;">
                <i class="fa-solid fa-robot" style="font-size:1.4rem;color:#a5b4fc;"></i>
                <h4 style="font-size:1rem;font-weight:700;margin:0;color:#e0e7ff;">SmartTrip ReAct Agent — Execution Summary</h4>
            </div>
            <div style="display:flex;gap:24px;flex-wrap:wrap;margin-bottom:14px;">
                <div style="text-align:center;"><div style="font-size:1.8rem;font-weight:800;color:#a5b4fc;">${totalSteps}</div><div style="font-size:0.75rem;color:#93c5fd;">Total Steps</div></div>
                <div style="text-align:center;"><div style="font-size:1.8rem;font-weight:800;color:#34d399;">${tools.length}</div><div style="font-size:0.75rem;color:#93c5fd;">Tools Executed</div></div>
                <div style="text-align:center;"><div style="font-size:1.8rem;font-weight:800;color:#f9a8d4;">${iterations}</div><div style="font-size:0.75rem;color:#93c5fd;">Iterations</div></div>
            </div>
            <div style="margin-bottom:12px;">
                <div style="font-size:0.78rem;color:#93c5fd;font-weight:600;margin-bottom:6px;">TOOLS CALLED (in order):</div>
                <div style="display:flex;flex-wrap:wrap;gap:6px;">${toolChips}</div>
            </div>
            ${reflection ? `<div style="background:rgba(255,255,255,0.08);border-radius:10px;padding:12px 14px;font-size:0.82rem;color:#c7d2fe;line-height:1.5;"><i class="fa-solid fa-magnifying-glass" style="margin-right:6px;color:#fbbf24;"></i><strong>Agent Reflection:</strong> ${escapeHtml(reflection)}</div>` : ''}
        </div>
    `;

    container.innerHTML = metaHtml + container.innerHTML;
}

// Display warning banner if APIs failed
function displayWarningBanner(warningMsg) {
    const dashboard = document.getElementById('dashboard-screen');
    if (!dashboard) return;

    const existingBanner = document.getElementById('api-warning-banner');
    if (existingBanner) existingBanner.remove();

    const banner = document.createElement('div');
    banner.id = 'api-warning-banner';
    banner.className = 'api-warning-banner';
    banner.innerHTML = `
        <div class="warning-content">
            <i class="fa-solid fa-triangle-exclamation"></i>
            <div>
                <strong>API Fallback Active</strong>
                <p>${warningMsg}</p>
            </div>
            <button class="close-banner" onclick="this.parentElement.parentElement.remove()">
                <i class="fa-solid fa-times"></i>
            </button>
        </div>
    `;
    dashboard.insertBefore(banner, dashboard.firstChild);
}

// Helper: Escape HTML to prevent injection
function escapeHtml(text) {
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, m => map[m]);
}

// Render Hotels supporting sorting
function renderHotelsList(hotels, selectedHotel, currency) {
    const container = document.getElementById("hotels-cards-container");
    container.innerHTML = '';

    if (!hotels || hotels.length === 0) {
        container.innerHTML = '<div class="empty-log"><i class="fa-solid fa-hotel"></i> No hotel data available for this destination.</div>';
        return;
    }

    hotels.forEach(hotel => {
        const isSelected = selectedHotel && hotel.name === selectedHotel.name;

        // ── Amenity tags ──
        const amenityTags = (hotel.amenities || []).map(tag => `<span class="amenity-tag">${tag}</span>`).join('');

        // ── Stars: null-safe ──
        const starsCount = hotel.stars ? parseInt(hotel.stars) : 0;
        const starsHtml = starsCount > 0
            ? '<i class="fa-solid fa-star"></i>'.repeat(starsCount)
            : '';
        const ratingStatus = hotel.rating_status || (hotel.stars ? null : 'Unavailable');
        const ratingDisplay = ratingStatus === 'Unavailable'
            ? `<span style="display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border-radius:999px;background:#fef3c7;color:#92400e;font-size:0.75rem;font-weight:700;"><i class="fa-solid fa-triangle-exclamation"></i> Rating Unavailable</span>`
            : ratingStatus === 'Estimated'
            ? `<div class="hotel-rating-pill" style="display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border-radius:999px;background:rgba(59,130,246,0.12);color:#1e40af;font-size:0.85rem;font-weight:700;"><i class="fa-solid fa-star"></i> ${hotel.stars}.0 Stars <span style="font-size:0.7rem;opacity:0.7;">(Est.)</span></div>`
            : `<div class="hotel-rating-pill" style="display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border-radius:999px;background:rgba(34,197,94,0.12);color:#166534;font-size:0.85rem;font-weight:700;"><i class="fa-solid fa-star"></i> ${hotel.stars}.0 Stars</div>`;

        // ── Price: null-safe ──
        const priceStatus = hotel.price_status || (hotel.price_val != null ? null : 'Unavailable');
        const priceDisplay = priceStatus === 'Unavailable'
            ? `<div class="hotel-price" style="color:#92400e;"><span style="display:inline-flex;align-items:center;gap:5px;background:#fef3c7;padding:6px 12px;border-radius:8px;font-size:0.82rem;font-weight:700;"><i class="fa-solid fa-triangle-exclamation"></i> Price Unavailable</span><span style="font-size:0.75rem;color:#6b7280;display:block;margin-top:4px;">Live pricing not fetched — check hotel directly</span></div>`
            : priceStatus === 'Estimated'
            ? `<div class="hotel-price" style="color:#1e40af;"><span style="font-size:1.3rem;font-weight:800;">${formatCurrency(hotel.price_val, currency)}</span><span style="font-size:0.78rem;color:#6b7280;"> per night</span><span style="display:block;font-size:0.7rem;color:#3b82f6;margin-top:2px;"><i class="fa-solid fa-info-circle"></i> Estimated avg. rate</span></div>`
            : `<div class="hotel-price">${formatCurrency(hotel.price_val, currency)}<span>per night</span></div>`;

        // ── Image: null-safe ──
        const imgSrc = hotel.image || '/images/hotel_pine_view.png';
        const imageStatusBadge = (hotel.image_status === 'Unavailable' || !hotel.image)
            ? `<div style="position:absolute;top:8px;left:8px;background:rgba(0,0,0,0.55);color:#fbbf24;font-size:0.7rem;font-weight:700;padding:3px 8px;border-radius:6px;display:flex;align-items:center;gap:4px;"><i class="fa-solid fa-image"></i> Representative</div>`
            : '';

        // ── Recommended badge ──
        const recommendedBadge = isSelected
            ? `<span class="badge-recommended"><i class="fa-solid fa-check-circle"></i> Recommended</span>`
            : '';

        // ── Source badge ──
        const sourceBadge = hotel.source
            ? `<div style="margin-top:8px;font-size:0.72rem;color:#64748b;display:flex;align-items:center;gap:4px;"><i class="fa-solid fa-database"></i> ${hotel.source}</div>`
            : '';

        // ── Honesty badge (Live Data vs Estimated vs Unavailable) ──
        const isHotelLive = hotel.classification === 'LIVE' || hotel.classification === 'API Verified';
        const isEstimated = hotel.classification === 'ESTIMATED' || hotel.price_status === 'Estimated';
        const hotelHonestyBadge = isHotelLive
            ? `<span class="hotel-honesty-badge live" style="display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:999px;font-size:0.75rem;font-weight:700;background:#d1fae5;color:#065f46;border:1px solid #a7f3d0;"><i class="fa-solid fa-circle-check"></i> Live Data</span>`
            : isEstimated
            ? `<span class="hotel-honesty-badge estimated" style="display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:999px;font-size:0.75rem;font-weight:700;background:#dbeafe;color:#1e40af;border:1px solid #93c5fd;"><i class="fa-solid fa-chart-line"></i> Estimated</span>`
            : `<span class="hotel-honesty-badge unavailable" style="display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:999px;font-size:0.75rem;font-weight:700;background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;"><i class="fa-solid fa-circle-xmark"></i> Unavailable</span>`;

        const cardHtml = `
            <div class="hotel-card" ${isSelected ? 'style="box-shadow: 0 25px 70px rgba(0, 102, 255, 0.15); border-color: rgba(0, 102, 255, 0.3);"' : ''}>
                <div class="hotel-image" style="position:relative;">
                    <img src="${imgSrc}" alt="${hotel.name}" onerror="this.src='/images/hotel_pine_view.png'">
                    ${imageStatusBadge}
                </div>
                <div class="hotel-info-block">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:8px; flex-wrap:wrap; gap:8px;">
                        <h4>${hotel.name}</h4>
                        <div style="display:flex; gap:6px; align-items:center;">
                            ${recommendedBadge}
                            ${hotelHonestyBadge}
                        </div>
                    </div>
                    <div class="stars" style="color:#f59e0b; font-size:0.95rem; margin-bottom:6px; display:inline-flex; gap:2px; min-height:18px;">
                        ${starsHtml}
                    </div>
                    <p class="hotel-location" style="font-size:0.9rem; color:#475569; margin-bottom:14px;"><i class="fa-solid fa-map-pin"></i> ${hotel.area || 'City Center'}</p>
                    <div class="hotel-amenities">
                        ${amenityTags}
                    </div>
                    ${sourceBadge}
                </div>
                <div class="hotel-action-block">
                    ${priceDisplay}
                    ${ratingDisplay}
                    <button class="btn-hotel-detail" onclick="viewHotelDetails('${hotel.name}')">Book Now</button>
                </div>
            </div>
        `;
        container.innerHTML += cardHtml;
    });
}

// Sort hotel listings on select dropdown change
function sortHotels() {
    if (!currentPlan) return;
    
    const sortVal = document.getElementById("hotel-sort").value;
    let hotels = [...currentPlan.hotels];

    if (sortVal === 'price-low') {
        // null prices go to end
        hotels.sort((a, b) => {
            if (a.price_val == null && b.price_val == null) return 0;
            if (a.price_val == null) return 1;
            if (b.price_val == null) return -1;
            return a.price_val - b.price_val;
        });
    } else if (sortVal === 'price-high') {
        hotels.sort((a, b) => {
            if (a.price_val == null && b.price_val == null) return 0;
            if (a.price_val == null) return 1;
            if (b.price_val == null) return -1;
            return b.price_val - a.price_val;
        });
    } else if (sortVal === 'stars') {
        hotels.sort((a, b) => (b.stars || 0) - (a.stars || 0));
    }

    renderHotelsList(hotels, currentPlan.selected_hotel, currentPlan.currency);
}

// View Hotel Details click handler
function viewHotelDetails(hotelName) {
    const query = encodeURIComponent(`${hotelName} booking`);
    window.open(`https://www.google.com/search?q=${query}`, '_blank');
    showToast(`Opening booking/search page for ${hotelName}...`, false);
}

// Helper formatting function
function formatCurrency(amount, currency) {
    // Null / undefined → show 'N/A' (academically honest: don't show 0 when we don't know)
    if (amount === null || amount === undefined) return 'N/A';
    const num = Number(amount);
    if (isNaN(num)) return String(amount);
    return `${num.toLocaleString()} ${currency || 'PKR'}`;
}

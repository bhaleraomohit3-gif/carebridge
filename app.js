/**
 * CareBridge Main Application Controller
 * Connects Healthcare Services & Appointment Booking, Medical Assistance & Blood Requests,
 * and Community Support & Volunteer Assistance across Patient, Provider/Donor, and Volunteer views.
 */
(function (global) {
  "use strict";

  const DB = global.CareBridgeDB;

  const uiState = {
    role: "patient", // "patient" | "provider" | "volunteer"
    activeTab: "overview", // "overview" | "services" | "medical" | "community"
    hubFilter: "all",
    volunteerSubtab: "all",
    lastFocusedElement: null,
    activeDonorPledgeName: "Kabir Verma (O- Donor)"
  };

  // Blood compatibility helper: donorBlood -> can donate red cells to recipientBlood
  const BLOOD_COMPATIBILITY = {
    "O-": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
    "O+": ["O+", "A+", "B+", "AB+"],
    "A-": ["A-", "A+", "AB-", "AB+"],
    "A+": ["A+", "AB+"],
    "B-": ["B-", "B+", "AB-", "AB+"],
    "B+": ["B+", "AB+"],
    "AB-": ["AB-", "AB+"],
    "AB+": ["AB+"]
  };

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatTime(iso) {
    try {
      const d = new Date(iso);
      return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    } catch (e) {
      return "";
    }
  }

  function announce(message) {
    const region = document.getElementById("sr-announcer");
    if (region) {
      region.textContent = "";
      window.setTimeout(function () {
        region.textContent = message;
      }, 30);
    }
  }

  function showToast(title, body) {
    const region = document.getElementById("toast-region");
    if (!region) return;
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.innerHTML = "<strong>" + escapeHtml(title) + "</strong><span>" + escapeHtml(body) + "</span>";
    region.appendChild(toast);
    announce(title + ". " + body);
    window.setTimeout(function () {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 5200);
  }

  function statusBadgeClass(status) {
    const s = String(status || "").toLowerCase();
    if (s.includes("confirm") && !s.includes("pending")) return "badge-mint";
    if (s.includes("completed") || s.includes("fulfilled")) return "badge-mint";
    if (s.includes("matched") || s.includes("accepted") || s.includes("in progress")) return "badge-blue";
    if (s.includes("critical")) return "badge-crimson";
    if (s.includes("urgent") || s.includes("pending")) return "badge-amber";
    return "badge-teal";
  }

  // ---------------- Navigation & Role Views ----------------

  function setRole(role) {
    uiState.role = role;
    document.querySelectorAll(".role-btn").forEach(function (btn) {
      const active = btn.dataset.role === role;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });

    // Guide user to the most relevant workspace when switching into Provider or Volunteer
    if (role === "volunteer" && uiState.activeTab !== "community") {
      setActiveTab("community");
    } else if (role === "provider" && uiState.activeTab === "community") {
      setActiveTab("medical");
    } else if (role === "provider" && uiState.activeTab === "overview") {
      setActiveTab("medical");
    }

    renderAll();
    announce("Switched to " + role + " view.");
  }

  function setActiveTab(tabName) {
    uiState.activeTab = tabName;
    document.querySelectorAll(".nav-tab").forEach(function (tab) {
      const isSelected = tab.dataset.tab === tabName;
      tab.classList.toggle("is-active", isSelected);
      tab.setAttribute("aria-selected", isSelected ? "true" : "false");
    });

    document.querySelectorAll(".tab-panel").forEach(function (panel) {
      const match = panel.id === "panel-" + tabName;
      panel.hidden = !match;
      panel.classList.toggle("is-active", match);
    });
  }

  function renderRoleBanner() {
    const banner = document.getElementById("role-banner");
    if (!banner) return;

    const copy = {
      patient: {
        label: "Patient / Citizen View",
        text: "Explore doctors and clinics, book appointment slots, submit blood or medicine requests, and ask volunteers for practical help.",
        ctaLabel: "Switch to Volunteer View",
        ctaRole: "volunteer"
      },
      provider: {
        label: "Provider & Donor View",
        text: "Review incoming appointment bookings, match with blood or medicine assistance requests, and update fulfillment status.",
        ctaLabel: "Back to Patient View",
        ctaRole: "patient"
      },
      volunteer: {
        label: "Volunteer View",
        text: "Browse open community support requests, accept a task under your volunteer profile, and update progress to Completed.",
        ctaLabel: "Back to Patient View",
        ctaRole: "patient"
      }
    }[uiState.role];

    banner.innerHTML =
      "<p><strong>Active Role: " + escapeHtml(copy.label) + "</strong> — " + escapeHtml(copy.text) + "</p>" +
      '<button type="button" class="btn btn-outline btn-sm" id="role-banner-switch">' + escapeHtml(copy.ctaLabel) + "</button>";

    const btn = document.getElementById("role-banner-switch");
    if (btn) {
      btn.addEventListener("click", function () {
        setRole(copy.ctaRole);
      });
    }
  }

  // ---------------- Dropdown Population ----------------

  function populateFilterOptions() {
    const specs = DB.getUniqueSpecializations();
    const locs = DB.getUniqueLocations();

    const specSel = document.getElementById("service-spec");
    if (specSel) {
      const prev = specSel.value || "all";
      specSel.innerHTML = '<option value="all">All Specializations</option>' +
        specs.map(function (sp) { return '<option value="' + escapeHtml(sp) + '">' + escapeHtml(sp) + "</option>"; }).join("");
      specSel.value = specs.includes(prev) ? prev : "all";
    }

    ["service-loc", "donor-loc-filter"].forEach(function (id) {
      const sel = document.getElementById(id);
      if (!sel) return;
      const prev = sel.value || "all";
      sel.innerHTML = '<option value="all">All Locations</option>' +
        locs.map(function (l) { return '<option value="' + escapeHtml(l) + '">' + escapeHtml(l) + "</option>"; }).join("");
      sel.value = locs.includes(prev) ? prev : "all";
    });

    ["med-location", "vol-location"].forEach(function (id) {
      const sel = document.getElementById(id);
      if (!sel) return;
      const prev = sel.value;
      sel.innerHTML = locs.map(function (l) {
        return '<option value="' + escapeHtml(l) + '">' + escapeHtml(l) + "</option>";
      }).join("");
      if (prev && locs.includes(prev)) sel.value = prev;
    });
  }

  function populateLinkedBookingSelects(state) {
    const optionsHtml = '<option value="">None — Standalone request</option>' +
      state.bookings.map(function (b) {
        return '<option value="' + escapeHtml(b.id) + '">' +
          escapeHtml(b.id + " · " + b.serviceName + " (" + b.slot + ")") +
          "</option>";
      }).join("");

    const medSel = document.getElementById("med-linked-booking");
    const volSel = document.getElementById("vol-linked-booking");
    if (medSel) {
      const prev = medSel.value;
      medSel.innerHTML = optionsHtml;
      if (prev) medSel.value = prev;
    }
    if (volSel) {
      const prev = volSel.value;
      volSel.innerHTML = optionsHtml;
      if (prev) volSel.value = prev;
    }
  }

  // ---------------- Hub / Overview Rendering ----------------

  function renderHub(state) {
    const navSummary = document.getElementById("nav-summary");
    const openVolCount = state.volunteerTasks.filter(function (t) { return t.status === "Open"; }).length;
    const pendingMedCount = state.medicalRequests.filter(function (r) { return r.status !== "Fulfilled"; }).length;
    if (navSummary) {
      navSummary.textContent = state.bookings.length + " Bookings · " + pendingMedCount + " Active Med Aid · " + openVolCount + " Open Volunteer Tasks";
    }

    const metricsEl = document.getElementById("hub-metrics");
    if (metricsEl) {
      const activeVol = state.volunteerTasks.filter(function (t) { return t.status === "Accepted" || t.status === "In Progress"; }).length;
      const completedVol = state.volunteerTasks.filter(function (t) { return t.status === "Completed"; }).length;
      metricsEl.innerHTML = [
        { val: state.services.length, label: "Verified Doctors & Clinics" },
        { val: state.bookings.length, label: "Appointments Tracked" },
        { val: state.donors.length, label: "Registered Donors & Aid" },
        { val: activeVol + " / " + completedVol, label: "Active / Completed Support" }
      ].map(function (m) {
        return '<div class="metric-box"><span class="metric-value">' + escapeHtml(m.val) + '</span><span class="metric-label">' + escapeHtml(m.label) + "</span></div>";
      }).join("");
    }

    const listEl = document.getElementById("hub-tracker-list");
    if (!listEl) return;

    const items = [];
    if (uiState.hubFilter === "all" || uiState.hubFilter === "bookings") {
      state.bookings.forEach(function (b) {
        items.push({
          kind: "Appointment",
          id: b.id,
          title: b.serviceName + " — " + b.patientName,
          meta: b.facility + " · " + b.location + " · " + b.slot,
          status: b.status,
          next: b.status === "Completed" ? "Visit completed." : "Arrive 15 mins early or link transport/medical aid.",
          jumpTab: "services"
        });
      });
    }
    if (uiState.hubFilter === "all" || uiState.hubFilter === "medical") {
      state.medicalRequests.forEach(function (r) {
        items.push({
          kind: r.category === "Blood" ? "Blood Request" : "Medical Aid",
          id: r.id,
          title: r.item + " — " + r.patientName,
          meta: r.location + " · Urgency: " + r.urgency + (r.linkedBookingId ? " · Linked: " + r.linkedBookingId : ""),
          status: r.status,
          next: r.matchedProviderName ? "Matched with " + r.matchedProviderName : "Visible to registered donors & pharmacies.",
          jumpTab: "medical"
        });
      });
    }
    if (uiState.hubFilter === "all" || uiState.hubFilter === "volunteer") {
      state.volunteerTasks.forEach(function (t) {
        items.push({
          kind: "Community Support",
          id: t.id,
          title: t.supportType + " — " + t.requesterName,
          meta: t.location + " · " + t.preferredTime + (t.volunteerName ? " · Volunteer: " + t.volunteerName : ""),
          status: t.status,
          next: t.progressNote,
          jumpTab: "community"
        });
      });
    }

    if (!items.length) {
      listEl.innerHTML = '<div class="empty-state">No records match this filter yet.</div>';
      return;
    }

    listEl.innerHTML = items.map(function (it) {
      return '<article class="record-card">' +
        '<div class="record-top">' +
          '<span class="record-id">' + escapeHtml(it.kind + " · " + it.id) + "</span>" +
          '<span class="badge ' + statusBadgeClass(it.status) + '">' + escapeHtml(it.status) + "</span>" +
        "</div>" +
        "<h4>" + escapeHtml(it.title) + "</h4>" +
        '<p class="muted small">' + escapeHtml(it.meta) + "</p>" +
        '<p class="small"><strong>Next:</strong> ' + escapeHtml(it.next) + "</p>" +
        '<button type="button" class="text-link" data-jump-tab="' + escapeHtml(it.jumpTab) + '">Open in module →</button>' +
      "</article>";
    }).join("");
  }

  // ---------------- Feature 1: Healthcare Services & Booking ----------------

  function renderServices(state) {
    const query = (document.getElementById("service-search")?.value || "").trim().toLowerCase();
    const typeFilter = document.getElementById("service-type")?.value || "all";
    const specFilter = document.getElementById("service-spec")?.value || "all";
    const locFilter = document.getElementById("service-loc")?.value || "all";

    const filtered = state.services.filter(function (s) {
      if (typeFilter !== "all" && s.type !== typeFilter) return false;
      if (specFilter !== "all" && s.specialization !== specFilter) return false;
      if (locFilter !== "all" && s.location !== locFilter) return false;
      if (query) {
        const hay = [s.name, s.facility, s.specialization, s.location, s.address, s.fee].join(" ").toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    const countEl = document.getElementById("services-count");
    if (countEl) {
      countEl.textContent = "Showing " + filtered.length + " of " + state.services.length + " healthcare services";
    }

    const listEl = document.getElementById("services-list");
    if (!listEl) return;

    if (!filtered.length) {
      listEl.innerHTML = '<div class="empty-state">No healthcare services match these filters. Try clearing filters to view all doctors and clinics.</div>';
      return;
    }

    listEl.innerHTML = filtered.map(function (s) {
      const slotsHtml = s.slots.length
        ? s.slots.map(function (sl) {
            return '<button type="button" class="slot-chip" data-book-service="' + escapeHtml(s.id) + '" data-book-slot="' + escapeHtml(sl) + '">' + escapeHtml(sl) + "</button>";
          }).join("")
        : '<span class="muted small">All slots booked today.</span>';

      return '<article class="service-card">' +
        '<div class="service-top">' +
          "<div>" +
            '<span class="badge badge-teal">' + escapeHtml(s.type) + " · " + escapeHtml(s.specialization) + "</span>" +
            '<h3 style="margin-top:8px;">' + escapeHtml(s.name) + "</h3>" +
            '<p class="muted small">' + escapeHtml(s.facility) + "</p>" +
          "</div>" +
          (s.verified ? '<span class="badge badge-mint">Verified</span>' : "") +
        "</div>" +
        '<div class="service-meta">' +
          "<span><strong>Location:</strong> " + escapeHtml(s.location) + " (" + escapeHtml(s.address) + ")</span>" +
          "<span><strong>Hours:</strong> " + escapeHtml(s.hours) + "</span>" +
          "<span><strong>Fee / Welfare:</strong> " + escapeHtml(s.fee) + "</span>" +
          "<span><strong>Languages:</strong> " + escapeHtml(s.languages.join(", ")) + "</span>" +
        "</div>" +
        "<div>" +
          '<span class="small" style="font-weight:700;">Available Slots (click to book):</span>' +
          '<div class="slot-list">' + slotsHtml + "</div>" +
        "</div>" +
        (s.slots.length
          ? '<div class="record-actions"><button type="button" class="btn btn-primary btn-sm" data-book-service="' + escapeHtml(s.id) + '">Book Appointment</button></div>'
          : "") +
      "</article>";
    }).join("");
  }

  function renderBookings(state) {
    const badge = document.getElementById("bookings-count-badge");
    if (badge) badge.textContent = String(state.bookings.length);

    const listEl = document.getElementById("bookings-list");
    if (!listEl) return;

    if (!state.bookings.length) {
      listEl.innerHTML = '<div class="empty-state">No appointments booked yet. Select an available slot to book.</div>';
      return;
    }

    listEl.innerHTML = state.bookings.map(function (b) {
      const isDone = b.status === "Completed";
      const isConfirmed = b.status === "Confirmed" || isDone;
      const isProvider = uiState.role === "provider";

      const stepsHtml = '<div class="step-track" aria-label="Booking progress">' +
        '<span class="step-pip is-done">1. Requested</span>' +
        '<span class="step-pip ' + (isConfirmed ? "is-done" : "is-current") + '">2. Confirmed</span>' +
        '<span class="step-pip ' + (isDone ? "is-done" : (isConfirmed ? "is-current" : "")) + '">3. Visit</span>' +
      "</div>";

      const providerControls = isProvider
        ? '<div class="record-actions">' +
            (b.status !== "Confirmed" && b.status !== "Completed"
              ? '<button type="button" class="btn btn-secondary btn-sm" data-booking-status="Confirmed" data-booking-id="' + escapeHtml(b.id) + '">Confirm Slot</button>'
              : "") +
            (b.status !== "Completed"
              ? '<button type="button" class="btn btn-outline btn-sm" data-booking-status="Completed" data-booking-id="' + escapeHtml(b.id) + '">Mark Completed</button>'
              : "") +
          "</div>"
        : '<div class="record-actions">' +
            '<button type="button" class="btn btn-outline btn-sm" data-link-medical="' + escapeHtml(b.id) + '">+ Request Blood/Meds</button>' +
            '<button type="button" class="btn btn-outline btn-sm" data-link-volunteer="' + escapeHtml(b.id) + '">+ Request Ride</button>' +
          "</div>";

      return '<article class="record-card">' +
        '<div class="record-top">' +
          '<span class="record-id">' + escapeHtml(b.id) + "</span>" +
          '<span class="badge ' + statusBadgeClass(b.status) + '">' + escapeHtml(b.status) + "</span>" +
        "</div>" +
        "<h4>" + escapeHtml(b.serviceName) + "</h4>" +
        '<p class="small"><strong>Patient:</strong> ' + escapeHtml(b.patientName) + " · <strong>Slot:</strong> " + escapeHtml(b.slot) + "</p>" +
        '<p class="muted small">' + escapeHtml(b.facility + " (" + b.location + ") · " + b.reason) + "</p>" +
        stepsHtml +
        providerControls +
      "</article>";
    }).join("");
  }

  function openBookingModal(serviceId, preselectedSlot) {
    const state = DB.getState();
    const service = state.services.find(function (s) { return s.id === serviceId; });
    if (!service || !service.slots.length) return;

    uiState.lastFocusedElement = document.activeElement;
    document.getElementById("booking-service-id").value = service.id;
    document.getElementById("booking-modal-title").textContent = "Book with " + service.name;
    document.getElementById("booking-service-summary").innerHTML =
      "<strong>" + escapeHtml(service.name) + "</strong> · " + escapeHtml(service.specialization) + "<br>" +
      '<span class="muted small">' + escapeHtml(service.facility + " · " + service.address + " · " + service.fee) + "</span>";

    const slotSel = document.getElementById("booking-slot");
    slotSel.innerHTML = service.slots.map(function (sl) {
      return '<option value="' + escapeHtml(sl) + '">' + escapeHtml(sl) + "</option>";
    }).join("");
    if (preselectedSlot && service.slots.includes(preselectedSlot)) {
      slotSel.value = preselectedSlot;
    }

    document.getElementById("booking-need-transport").checked = false;
    document.getElementById("booking-need-meds").checked = false;

    const modal = document.getElementById("booking-modal");
    modal.hidden = false;
    slotSel.focus();
  }

  function closeBookingModal() {
    const modal = document.getElementById("booking-modal");
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    if (uiState.lastFocusedElement && typeof uiState.lastFocusedElement.focus === "function") {
      uiState.lastFocusedElement.focus();
    }
  }

  // ---------------- Feature 2: Medical Assistance & Blood Requests ----------------

  function renderDonors(state) {
    const typeFilter = document.getElementById("donor-type-filter")?.value || "all";
    const bloodFilter = document.getElementById("donor-blood-filter")?.value || "all";
    const locFilter = document.getElementById("donor-loc-filter")?.value || "all";

    const filtered = state.donors.filter(function (d) {
      if (typeFilter !== "all" && d.providerType !== typeFilter) return false;
      if (locFilter !== "all" && d.location !== locFilter) return false;
      if (bloodFilter !== "all") {
        if (d.providerType !== "Blood Donor") return false;
        const canDonateTo = BLOOD_COMPATIBILITY[d.bloodGroup] || [d.bloodGroup];
        if (!canDonateTo.includes(bloodFilter) && d.bloodGroup !== bloodFilter) return false;
      }
      return true;
    });

    const badge = document.getElementById("donors-count-badge");
    if (badge) badge.textContent = String(filtered.length);

    const listEl = document.getElementById("donors-list");
    if (!listEl) return;

    if (!filtered.length) {
      listEl.innerHTML = '<div class="empty-state">No registered donors or providers match those filters. Try widening Location or Blood Group.</div>';
      return;
    }

    const openMedRequests = state.medicalRequests.filter(function (r) { return r.status !== "Fulfilled"; });

    listEl.innerHTML = filtered.map(function (d) {
      const isExact = bloodFilter !== "all" && d.bloodGroup === bloodFilter;
      const isCompat = bloodFilter !== "all" && !isExact && (BLOOD_COMPATIBILITY[d.bloodGroup] || []).includes(bloodFilter);
      const matchBadge = d.bloodGroup !== "N/A"
        ? '<span class="badge ' + (isExact ? "badge-crimson" : "badge-teal") + '">Blood: ' + escapeHtml(d.bloodGroup) + (isCompat ? " (Compatible)" : "") + "</span>"
        : '<span class="badge badge-blue">' + escapeHtml(d.providerType) + "</span>";

      const quickMatchBtn = openMedRequests.length
        ? '<button type="button" class="btn btn-outline btn-sm" data-match-donor="' + escapeHtml(d.name + (d.bloodGroup !== "N/A" ? " (" + d.bloodGroup + ")" : "")) + '" data-target-req="' + escapeHtml(openMedRequests[0].id) + '">Match to ' + escapeHtml(openMedRequests[0].id) + "</button>"
        : "";

      return '<article class="record-card">' +
        '<div class="record-top">' +
          matchBadge +
          '<span class="badge badge-mint">' + escapeHtml(d.availability) + "</span>" +
        "</div>" +
        "<h4>" + escapeHtml(d.name) + "</h4>" +
        '<p class="small"><strong>Location:</strong> ' + escapeHtml(d.location) + " · " + escapeHtml(d.contactMask) + "</p>" +
        '<p class="muted small">' + escapeHtml(d.details) + "</p>" +
        (quickMatchBtn ? '<div class="record-actions">' + quickMatchBtn + "</div>" : "") +
      "</article>";
    }).join("");
  }

  function renderMedicalRequests(state) {
    const badge = document.getElementById("medical-requests-badge");
    if (badge) badge.textContent = String(state.medicalRequests.length);

    const listEl = document.getElementById("medical-requests-list");
    if (!listEl) return;

    if (!state.medicalRequests.length) {
      listEl.innerHTML = '<div class="empty-state">No medical assistance requests yet. Use the form above to submit a blood, medicine, or aid request.</div>';
      return;
    }

    const isProvider = uiState.role === "provider";

    listEl.innerHTML = state.medicalRequests.map(function (r) {
      const matched = r.status === "Matched with Donor" || r.status === "Fulfilled";
      const fulfilled = r.status === "Fulfilled";

      const stepsHtml = '<div class="step-track" aria-label="Request progress">' +
        '<span class="step-pip is-done">1. Submitted</span>' +
        '<span class="step-pip ' + (matched ? "is-done" : "is-current") + '">2. Matched</span>' +
        '<span class="step-pip ' + (fulfilled ? "is-done" : (matched ? "is-current" : "")) + '">3. Fulfilled</span>' +
      "</div>";

      const actionHtml = isProvider
        ? '<div class="record-actions">' +
            (!matched
              ? '<button type="button" class="btn btn-primary btn-sm" data-med-action="Matched with Donor" data-med-id="' + escapeHtml(r.id) + '">Pledge &amp; Match Request</button>'
              : "") +
            (!fulfilled
              ? '<button type="button" class="btn btn-secondary btn-sm" data-med-action="Fulfilled" data-med-id="' + escapeHtml(r.id) + '">Mark Fulfilled</button>'
              : "") +
          "</div>"
        : '<div class="record-actions">' +
            '<button type="button" class="btn btn-outline btn-sm" data-filter-matching-donors="' + escapeHtml(r.bloodGroup) + '" data-filter-matching-loc="' + escapeHtml(r.location) + '">Show Matching Donors/Providers</button>' +
          "</div>";

      return '<article class="record-card">' +
        '<div class="record-top">' +
          '<span class="record-id">' + escapeHtml(r.id + " · " + r.category) + (r.bloodGroup !== "N/A" ? " (" + escapeHtml(r.bloodGroup) + ")" : "") + "</span>" +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<span class="badge ' + statusBadgeClass(r.urgency) + '">' + escapeHtml(r.urgency) + "</span>" +
            '<span class="badge ' + statusBadgeClass(r.status) + '">' + escapeHtml(r.status) + "</span>" +
          "</div>" +
        "</div>" +
        "<h4>" + escapeHtml(r.item) + "</h4>" +
        '<p class="small"><strong>Patient:</strong> ' + escapeHtml(r.patientName) + " · <strong>Location:</strong> " + escapeHtml(r.location) +
          (r.linkedBookingId ? " · <strong>Linked Booking:</strong> " + escapeHtml(r.linkedBookingId) : "") + "</p>" +
        (r.notes ? '<p class="muted small">' + escapeHtml(r.notes) + "</p>" : "") +
        '<p class="small"><strong>Coordination Status:</strong> ' +
          (r.matchedProviderName
            ? "Matched with <strong>" + escapeHtml(r.matchedProviderName) + "</strong>."
            : "Awaiting donor or pharmacy response.") +
        "</p>" +
        stepsHtml +
        actionHtml +
      "</article>";
    }).join("");
  }

  // ---------------- Feature 3: Community Support & Volunteer Assistance ----------------

  function renderVolunteerTasks(state) {
    const openList = state.volunteerTasks.filter(function (t) { return t.status === "Open"; });
    const activeList = state.volunteerTasks.filter(function (t) { return t.status === "Accepted" || t.status === "In Progress"; });
    const completedList = state.volunteerTasks.filter(function (t) { return t.status === "Completed"; });

    document.getElementById("vol-count-all").textContent = String(state.volunteerTasks.length);
    document.getElementById("vol-count-open").textContent = String(openList.length);
    document.getElementById("vol-count-active").textContent = String(activeList.length);
    document.getElementById("vol-count-completed").textContent = String(completedList.length);

    let visible = state.volunteerTasks;
    if (uiState.volunteerSubtab === "open") visible = openList;
    else if (uiState.volunteerSubtab === "active") visible = activeList;
    else if (uiState.volunteerSubtab === "completed") visible = completedList;

    const listEl = document.getElementById("volunteer-tasks-list");
    if (!listEl) return;

    if (!visible.length) {
      listEl.innerHTML = '<div class="empty-state">No tasks in this category right now.</div>';
      return;
    }

    const canActAsVolunteer = uiState.role === "volunteer";

    listEl.innerHTML = visible.map(function (t) {
      const accepted = t.status === "Accepted" || t.status === "In Progress" || t.status === "Completed";
      const inProgress = t.status === "In Progress" || t.status === "Completed";
      const completed = t.status === "Completed";

      const stepsHtml = '<div class="step-track" aria-label="Volunteer task progress">' +
        '<span class="step-pip ' + (accepted ? "is-done" : "is-current") + '">1. Open</span>' +
        '<span class="step-pip ' + (completed ? "is-done" : (accepted ? "is-current" : "")) + '">2. Active</span>' +
        '<span class="step-pip ' + (completed ? "is-done" : "") + '">3. Completed</span>' +
      "</div>";

      let controlsHtml = "";
      if (canActAsVolunteer && !completed) {
        if (t.status === "Open") {
          controlsHtml = '<div class="record-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" data-vol-accept="' + escapeHtml(t.id) + '">Accept Task</button>' +
          "</div>";
        } else {
          controlsHtml = '<div class="record-actions">' +
            (t.status !== "In Progress"
              ? '<button type="button" class="btn btn-outline btn-sm" data-vol-progress="In Progress" data-vol-id="' + escapeHtml(t.id) + '">Mark In Progress</button>'
              : "") +
            '<button type="button" class="btn btn-secondary btn-sm" data-vol-progress="Completed" data-vol-id="' + escapeHtml(t.id) + '">Mark Completed</button>' +
          "</div>";
        }
      } else if (!canActAsVolunteer && t.status !== "Completed") {
        controlsHtml = '<div class="record-actions">' +
          '<button type="button" class="text-link" data-switch-role="volunteer">Switch to Volunteer View to accept/update →</button>' +
        "</div>";
      }

      return '<article class="record-card">' +
        '<div class="record-top">' +
          '<span class="record-id">' + escapeHtml(t.id + " · " + t.supportType) + "</span>" +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<span class="badge ' + statusBadgeClass(t.urgency) + '">' + escapeHtml(t.urgency) + "</span>" +
            '<span class="badge ' + statusBadgeClass(t.status) + '">' + escapeHtml(t.status) + "</span>" +
          "</div>" +
        "</div>" +
        "<h4>" + escapeHtml(t.requesterName) + " · " + escapeHtml(t.location) + "</h4>" +
        '<p class="small"><strong>Time:</strong> ' + escapeHtml(t.preferredTime) +
          (t.linkedBookingId ? " · <strong>Linked Booking:</strong> " + escapeHtml(t.linkedBookingId) : "") + "</p>" +
        '<p class="muted small">' + escapeHtml(t.details) + "</p>" +
        '<p class="small"><strong>Progress:</strong> ' +
          (t.volunteerName ? "Assigned to <strong>" + escapeHtml(t.volunteerName) + "</strong> — " : "") +
          escapeHtml(t.progressNote) +
        "</p>" +
        stepsHtml +
        controlsHtml +
      "</article>";
    }).join("");
  }

  function applyRoleVisibility() {
    const isPatient = uiState.role === "patient";
    const isVolunteer = uiState.role === "volunteer";

    const medCard = document.getElementById("medical-request-card");
    if (medCard) medCard.classList.toggle("is-hidden-for-role", !isPatient);

    const volFormCol = document.getElementById("volunteer-form-col");
    if (volFormCol) volFormCol.classList.toggle("is-hidden-for-role", !isPatient);

    const communityLayout = document.getElementById("community-layout");
    if (communityLayout) communityLayout.classList.toggle("is-single-col", !isPatient);

    const volIdentityWrap = document.getElementById("volunteer-identity-wrap");
    if (volIdentityWrap) volIdentityWrap.classList.toggle("is-hidden-for-role", !isVolunteer);
  }

  function renderAll() {
    const state = DB.getState();
    populateFilterOptions();
    populateLinkedBookingSelects(state);
    renderRoleBanner();
    applyRoleVisibility();
    renderHub(state);
    renderServices(state);
    renderBookings(state);
    renderDonors(state);
    renderMedicalRequests(state);
    renderVolunteerTasks(state);
  }

  // ---------------- Event Wiring ----------------

  function bindEvents() {
    // Role switcher
    document.querySelectorAll(".role-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setRole(btn.dataset.role);
      });
    });

    // Primary tabs
    document.querySelectorAll(".nav-tab").forEach(function (tab) {
      tab.addEventListener("click", function () {
        setActiveTab(tab.dataset.tab);
        renderAll();
      });
    });

    // Accessibility controls
    document.getElementById("toggle-text-size")?.addEventListener("click", function (e) {
      const enabled = document.body.classList.toggle("large-text");
      e.currentTarget.setAttribute("aria-pressed", enabled ? "true" : "false");
      announce(enabled ? "Large text mode enabled." : "Large text mode disabled.");
    });

    document.getElementById("toggle-contrast")?.addEventListener("click", function (e) {
      const enabled = document.body.classList.toggle("high-contrast");
      e.currentTarget.setAttribute("aria-pressed", enabled ? "true" : "false");
      announce(enabled ? "High contrast mode enabled." : "High contrast mode disabled.");
    });

    document.getElementById("reset-demo-btn")?.addEventListener("click", function () {
      DB.reset();
      renderAll();
      showToast("Demo Data Reset", "Restored sample hospitals, doctors, donors, bookings, and volunteer tasks.");
    });

    // Hub filter pills
    document.querySelectorAll("[data-hub-filter]").forEach(function (pill) {
      pill.addEventListener("click", function () {
        uiState.hubFilter = pill.dataset.hubFilter;
        document.querySelectorAll("[data-hub-filter]").forEach(function (p) {
          p.classList.toggle("is-active", p === pill);
        });
        renderHub(DB.getState());
      });
    });

    // Volunteer subtabs
    document.querySelectorAll("[data-vol-tab]").forEach(function (tab) {
      tab.addEventListener("click", function () {
        uiState.volunteerSubtab = tab.dataset.volTab;
        document.querySelectorAll("[data-vol-tab]").forEach(function (t) {
          const active = t === tab;
          t.classList.toggle("is-active", active);
          t.setAttribute("aria-selected", active ? "true" : "false");
        });
        renderVolunteerTasks(DB.getState());
      });
    });

    // Service filters
    ["service-search", "service-type", "service-spec", "service-loc"].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener(id === "service-search" ? "input" : "change", function () {
          renderServices(DB.getState());
        });
      }
    });

    document.getElementById("reset-service-filters")?.addEventListener("click", function () {
      document.getElementById("service-search").value = "";
      document.getElementById("service-type").value = "all";
      document.getElementById("service-spec").value = "all";
      document.getElementById("service-loc").value = "all";
      renderServices(DB.getState());
    });

    // Donor filters
    ["donor-type-filter", "donor-blood-filter", "donor-loc-filter"].forEach(function (id) {
      document.getElementById(id)?.addEventListener("change", function () {
        renderDonors(DB.getState());
      });
    });

    // Medical request form category toggle & smart matching
    const medCategory = document.getElementById("med-category");
    const bloodWrap = document.getElementById("med-blood-group-wrap");
    const medBloodSel = document.getElementById("med-blood-group");
    const medLocSel = document.getElementById("med-location");

    function syncDonorMatchingFromForm() {
      if (!medCategory) return;
      const cat = medCategory.value;
      if (cat === "Blood") {
        bloodWrap.style.display = "";
        document.getElementById("donor-type-filter").value = "Blood Donor";
        document.getElementById("donor-blood-filter").value = medBloodSel.value;
      } else {
        bloodWrap.style.display = "none";
        document.getElementById("donor-blood-filter").value = "all";
        document.getElementById("donor-type-filter").value = cat === "Medicines" ? "Medicine Provider" : "Equipment Aid";
      }
      if (medLocSel && medLocSel.value) {
        document.getElementById("donor-loc-filter").value = medLocSel.value;
      }
      renderDonors(DB.getState());
    }

    medCategory?.addEventListener("change", syncDonorMatchingFromForm);
    medBloodSel?.addEventListener("change", syncDonorMatchingFromForm);
    medLocSel?.addEventListener("change", syncDonorMatchingFromForm);

    // Booking modal handlers
    document.getElementById("close-booking-modal")?.addEventListener("click", closeBookingModal);
    document.getElementById("cancel-booking-modal")?.addEventListener("click", closeBookingModal);
    document.getElementById("booking-modal")?.addEventListener("click", function (e) {
      if (e.target === e.currentTarget) closeBookingModal();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeBookingModal();
    });

    // Submit Booking Form
    document.getElementById("booking-form")?.addEventListener("submit", function (e) {
      e.preventDefault();
      const serviceId = document.getElementById("booking-service-id").value;
      const slot = document.getElementById("booking-slot").value;
      const patientName = document.getElementById("booking-patient-name").value;
      const patientPhone = document.getElementById("booking-patient-phone").value;
      const reason = document.getElementById("booking-reason").value;
      const needTransport = document.getElementById("booking-need-transport").checked;
      const needMeds = document.getElementById("booking-need-meds").checked;

      const result = DB.createBooking({
        serviceId: serviceId,
        slot: slot,
        patientName: patientName,
        patientPhone: patientPhone,
        reason: reason,
        needTransport: needTransport
      });

      e.target.reset();
      closeBookingModal();
      renderAll();

      const msg = result.linkedVolunteerTask
        ? "Confirmed " + result.booking.id + " (" + result.booking.slot + ") + created transport request " + result.linkedVolunteerTask.id + "."
        : "Confirmed " + result.booking.id + " with " + result.booking.serviceName + " (" + result.booking.slot + ").";
      showToast("Appointment Confirmed", msg);

      if (needMeds) {
        setActiveTab("medical");
        const linkSel = document.getElementById("med-linked-booking");
        if (linkSel) linkSel.value = result.booking.id;
        document.getElementById("med-patient").value = result.booking.patientName;
        document.getElementById("med-contact").value = result.booking.patientPhone;
        document.getElementById("med-location").value = result.booking.location;
        syncDonorMatchingFromForm();
      }
    });

    // Submit Medical Assistance / Blood Request Form
    document.getElementById("medical-request-form")?.addEventListener("submit", function (e) {
      e.preventDefault();
      const category = document.getElementById("med-category").value;
      const bloodGroup = document.getElementById("med-blood-group").value;
      const urgency = document.getElementById("med-urgency").value;
      const location = document.getElementById("med-location").value;
      const item = document.getElementById("med-item").value;
      const patientName = document.getElementById("med-patient").value;
      const contact = document.getElementById("med-contact").value;
      const linkedBookingId = document.getElementById("med-linked-booking").value;
      const notes = document.getElementById("med-notes").value;

      const created = DB.createMedicalRequest({
        category: category,
        bloodGroup: bloodGroup,
        urgency: urgency,
        location: location,
        item: item,
        patientName: patientName,
        contact: contact,
        linkedBookingId: linkedBookingId,
        notes: notes
      });

      e.target.reset();
      syncDonorMatchingFromForm();
      renderAll();
      showToast("Medical Request Submitted", created.id + " (" + created.item + ") is now live and matched against nearby donors/providers.");
    });

    // Submit Volunteer Community Support Request Form
    document.getElementById("volunteer-request-form")?.addEventListener("submit", function (e) {
      e.preventDefault();
      const created = DB.createVolunteerRequest({
        supportType: document.getElementById("vol-type").value,
        location: document.getElementById("vol-location").value,
        preferredTime: document.getElementById("vol-when").value,
        urgency: document.getElementById("vol-urgency").value,
        requesterName: document.getElementById("vol-requester").value,
        contact: document.getElementById("vol-contact").value,
        linkedBookingId: document.getElementById("vol-linked-booking").value,
        details: document.getElementById("vol-details").value
      });

      e.target.reset();
      renderAll();
      showToast("Support Request Posted", created.id + " (" + created.supportType + ") is now visible on the Volunteer Dispatch Board.");
    });

    // Delegated click handler for dynamic cards and cross-module links
    document.addEventListener("click", function (e) {
      const jumpBtn = e.target.closest("[data-jump-tab]");
      if (jumpBtn) {
        setActiveTab(jumpBtn.dataset.jumpTab);
        renderAll();
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      const switchRoleBtn = e.target.closest("[data-switch-role]");
      if (switchRoleBtn) {
        setRole(switchRoleBtn.dataset.switchRole);
        return;
      }

      const bookBtn = e.target.closest("[data-book-service]");
      if (bookBtn) {
        openBookingModal(bookBtn.dataset.bookService, bookBtn.dataset.bookSlot || "");
        return;
      }

      const bookingStatusBtn = e.target.closest("[data-booking-status]");
      if (bookingStatusBtn) {
        const updated = DB.updateBookingStatus(bookingStatusBtn.dataset.bookingId, bookingStatusBtn.dataset.bookingStatus);
        renderAll();
        if (updated) showToast("Booking Updated", updated.id + " is now " + updated.status + ".");
        return;
      }

      const linkMedBtn = e.target.closest("[data-link-medical]");
      if (linkMedBtn) {
        const bId = linkMedBtn.dataset.linkMedical;
        const b = DB.getState().bookings.find(function (item) { return item.id === bId; });
        setActiveTab("medical");
        renderAll();
        if (b) {
          document.getElementById("med-linked-booking").value = b.id;
          document.getElementById("med-patient").value = b.patientName;
          document.getElementById("med-contact").value = b.patientPhone;
          document.getElementById("med-location").value = b.location;
          syncDonorMatchingFromForm();
        }
        return;
      }

      const linkVolBtn = e.target.closest("[data-link-volunteer]");
      if (linkVolBtn) {
        const bId = linkVolBtn.dataset.linkVolunteer;
        const b = DB.getState().bookings.find(function (item) { return item.id === bId; });
        setActiveTab("community");
        renderAll();
        if (b) {
          document.getElementById("vol-linked-booking").value = b.id;
          document.getElementById("vol-requester").value = b.patientName;
          document.getElementById("vol-contact").value = b.patientPhone;
          document.getElementById("vol-location").value = b.location;
          document.getElementById("vol-when").value = b.slot;
          document.getElementById("vol-details").value = "Transport to " + b.serviceName + " (" + b.facility + ") for appointment " + b.id + ".";
        }
        return;
      }

      const matchDonorBtn = e.target.closest("[data-match-donor]");
      if (matchDonorBtn) {
        const updated = DB.matchProviderToRequest(matchDonorBtn.dataset.targetReq, matchDonorBtn.dataset.matchDonor);
        renderAll();
        if (updated) {
          showToast("Donor / Provider Matched", updated.id + " matched with " + updated.matchedProviderName + ".");
        }
        return;
      }

      const filterDonorsBtn = e.target.closest("[data-filter-matching-donors]");
      if (filterDonorsBtn) {
        const bg = filterDonorsBtn.dataset.filterMatchingDonors;
        const loc = filterDonorsBtn.dataset.filterMatchingLoc;
        document.getElementById("donor-type-filter").value = bg === "N/A" ? "all" : "Blood Donor";
        document.getElementById("donor-blood-filter").value = bg === "N/A" ? "all" : bg;
        document.getElementById("donor-loc-filter").value = loc || "all";
        renderDonors(DB.getState());
        showToast("Filtered Matching Providers", "Showing registered matches for " + (bg === "N/A" ? "medical aid" : bg) + " in " + loc + ".");
        return;
      }

      const medActionBtn = e.target.closest("[data-med-action]");
      if (medActionBtn) {
        const action = medActionBtn.dataset.medAction;
        const reqId = medActionBtn.dataset.medId;
        const updated = DB.updateMedicalRequestStatus(
          reqId,
          action,
          action === "Matched with Donor" ? "Provider / Donor Coordination Desk" : ""
        );
        renderAll();
        if (updated) showToast("Request Updated", updated.id + " status changed to " + updated.status + ".");
        return;
      }

      const volAcceptBtn = e.target.closest("[data-vol-accept]");
      if (volAcceptBtn) {
        const volName = document.getElementById("active-volunteer-name")?.value || "Verified Volunteer";
        const updated = DB.acceptVolunteerTask(volAcceptBtn.dataset.volAccept, volName);
        renderAll();
        if (updated) showToast("Task Accepted", updated.id + " assigned to " + updated.volunteerName + ".");
        return;
      }

      const volProgBtn = e.target.closest("[data-vol-progress]");
      if (volProgBtn) {
        const updated = DB.updateVolunteerTaskProgress(volProgBtn.dataset.volId, volProgBtn.dataset.volProgress);
        renderAll();
        if (updated) showToast("Task Progress Updated", updated.id + " is now " + updated.status + ".");
      }
    });
  }

  // Initialize application
  document.addEventListener("DOMContentLoaded", function () {
    bindEvents();
    renderAll();
  });
})(window);

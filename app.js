/**
 * CareBridge Main Application Controller
 * Connects:
 * 1. Healthcare Services & Appointment Booking (plus Doctor Unavailability & Smart Rescheduling)
 * 2. Medical Assistance & Blood Requests
 * 3. Community Support & Volunteer Assistance
 * 4. Wakanda Medical Response System Command Center
 */
(function (global) {
  "use strict";

  const DB = global.CareBridgeDB;

  const uiState = {
    role: "patient", // "patient" | "provider" | "volunteer"
    activeTab: "overview", // "overview" | "services" | "medical" | "community"
    hubFilter: "all",
    volunteerSubtab: "all",
    lastFocusedElement: null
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
      return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", second: "2-digit" });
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
    }, 5500);
  }

  function statusBadgeClass(status) {
    const s = String(status || "").toLowerCase();
    if (s.includes("disrupted") || s.includes("unavailable") || s.includes("critical")) return "badge-crimson";
    if (s.includes("confirm") && !s.includes("pending")) return "badge-mint";
    if (s.includes("completed") || s.includes("fulfilled")) return "badge-mint";
    if (s.includes("matched") || s.includes("accepted") || s.includes("in progress")) return "badge-blue";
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

    if (role === "volunteer" && uiState.activeTab !== "community") {
      setActiveTab("community");
    } else if (role === "provider" && uiState.activeTab !== "services" && uiState.activeTab !== "medical") {
      setActiveTab("services");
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
        text: "Explore doctors and clinics, book or reschedule appointment slots, submit blood/medicine requests, and request volunteer support.",
        ctaLabel: "Switch to Provider & Donor",
        ctaRole: "provider"
      },
      provider: {
        label: "Provider & Donor View",
        text: "Confirm bookings, mark unexpected doctor unavailability (triggers Wakanda response), pledge blood/medicine aid, and fulfill requests.",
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

  // ---------------- Wakanda Medical Response System ----------------

  function renderWakandaCommandCenter(state) {
    const availableServices = state.services.filter(function (s) {
      return !s.unavailable && s.slots.length > 0;
    });
    const disruptedBookings = state.bookings.filter(function (b) {
      return b.status === "Disrupted (Doctor Unavailable)";
    });
    const pendingMed = state.medicalRequests.filter(function (r) {
      return r.status !== "Fulfilled";
    });
    const criticalOrUrgentMed = pendingMed.filter(function (r) {
      return r.urgency === "Critical" || r.urgency === "Urgent";
    });
    const openVolTasks = state.volunteerTasks.filter(function (t) {
      return t.status === "Open";
    });
    const busyVolunteers = new Set(
      state.volunteerTasks
        .filter(function (t) { return (t.status === "Accepted" || t.status === "In Progress") && t.volunteerName; })
        .map(function (t) { return t.volunteerName; })
    );
    const totalRoster = DB.getVolunteerRoster().length;
    const readyVolunteers = Math.max(0, totalRoster - busyVolunteers.size);

    const panel = document.getElementById("wakanda-command-panel");
    const banner = document.getElementById("wakanda-protocol-banner");
    const statusPill = document.getElementById("wakanda-status-pill");
    const notifyBtn = document.getElementById("notify-disrupted-btn");

    if (disruptedBookings.length > 0) {
      if (panel) panel.classList.add("is-critical");
      if (banner) banner.hidden = false;
      if (statusPill) {
        statusPill.className = "status-pill status-critical";
        statusPill.textContent = "STATUS: CRITICAL RESPONSE";
      }
      if (notifyBtn) notifyBtn.hidden = false;
    } else if (criticalOrUrgentMed.length > 0) {
      if (panel) panel.classList.remove("is-critical");
      if (banner) banner.hidden = true;
      if (statusPill) {
        statusPill.className = "status-pill status-elevated";
        statusPill.textContent = "STATUS: ELEVATED";
      }
      if (notifyBtn) notifyBtn.hidden = true;
    } else {
      if (panel) panel.classList.remove("is-critical");
      if (banner) banner.hidden = true;
      if (statusPill) {
        statusPill.className = "status-pill status-stable";
        statusPill.textContent = "STATUS: STABLE";
      }
      if (notifyBtn) notifyBtn.hidden = true;
    }

    const metricsEl = document.getElementById("wakanda-metrics");
    if (metricsEl) {
      const cmdCards = [
        {
          val: availableServices.length,
          label: "Available Healthcare Professionals",
          sub: state.services.filter(function (s) { return s.unavailable; }).length + " marked unavailable",
          isAlert: false
        },
        {
          val: disruptedBookings.length,
          label: "Disrupted Appointments",
          sub: disruptedBookings.length > 0 ? "Requires patient rescheduling" : "Zero active disruptions",
          isAlert: disruptedBookings.length > 0
        },
        {
          val: pendingMed.length,
          label: "Pending Medical Assistance Requests",
          sub: criticalOrUrgentMed.length + " critical / urgent active",
          isAlert: false
        },
        {
          val: readyVolunteers,
          label: "Available Volunteers",
          sub: openVolTasks.length + " open task(s) · " + totalRoster + " total roster",
          isAlert: false
        }
      ];

      metricsEl.innerHTML = cmdCards.map(function (c) {
        return '<div class="cmd-metric' + (c.isAlert ? " is-alert" : "") + '">' +
          '<span class="cmd-metric-value">' + escapeHtml(c.val) + "</span>" +
          '<span class="cmd-metric-label">' + escapeHtml(c.label) + "</span>" +
          '<span class="cmd-metric-sub">' + escapeHtml(c.sub) + "</span>" +
        "</div>";
      }).join("");
    }

    // Situations Requiring Administrative Attention
    const alerts = [];
    disruptedBookings.forEach(function (b) {
      alerts.push({
        critical: true,
        badge: "Disrupted Booking · " + b.id,
        title: b.patientName + " — " + b.serviceName + " (" + b.slot + ")",
        detail: b.notified
          ? "Patient alerted · Ready for smart replacement rescheduling."
          : "Doctor unavailable · Click Reschedule Appointment or Notify Affected Patients.",
        actionsHtml:
          '<button type="button" class="btn btn-crimson btn-sm" data-reschedule-booking="' + escapeHtml(b.id) + '">Reschedule Appointment</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-jump-tab="services">View in Booking</button>'
      });
    });

    criticalOrUrgentMed.forEach(function (r) {
      alerts.push({
        critical: r.urgency === "Critical",
        badge: r.urgency + " " + r.category + " · " + r.id,
        title: r.item + " — " + r.patientName,
        detail: r.location + " · Status: " + r.status + (r.matchedProviderName ? " (" + r.matchedProviderName + ")" : ""),
        actionsHtml: '<button type="button" class="btn btn-outline btn-sm" data-jump-tab="medical">Open Medical Aid</button>'
      });
    });

    openVolTasks.filter(function (t) { return t.urgency === "Urgent"; }).forEach(function (t) {
      alerts.push({
        critical: false,
        badge: "Urgent Volunteer Task · " + t.id,
        title: t.supportType + " — " + t.requesterName,
        detail: t.location + " · " + t.preferredTime + " · Awaiting volunteer acceptance.",
        actionsHtml: '<button type="button" class="btn btn-outline btn-sm" data-jump-tab="community">Open Volunteer Board</button>'
      });
    });

    const alertsCountEl = document.getElementById("wakanda-alerts-count");
    if (alertsCountEl) alertsCountEl.textContent = String(alerts.length);

    const alertsListEl = document.getElementById("wakanda-alerts-list");
    if (alertsListEl) {
      if (!alerts.length) {
        alertsListEl.innerHTML = '<div class="empty-state">All systems nominal — no disrupted appointments or urgent escalations.</div>';
      } else {
        alertsListEl.innerHTML = alerts.map(function (al) {
          return '<article class="alert-card' + (al.critical ? " is-critical" : "") + '">' +
            '<div class="record-top">' +
              '<span class="badge ' + (al.critical ? "badge-crimson" : "badge-amber") + '">' + escapeHtml(al.badge) + "</span>" +
            "</div>" +
            "<strong>" + escapeHtml(al.title) + "</strong>" +
            '<p class="muted small">' + escapeHtml(al.detail) + "</p>" +
            '<div class="record-actions">' + al.actionsHtml + "</div>" +
          "</article>";
        }).join("");
      }
    }

    // Response Log
    const log = state.responseLog || [];
    const logCountEl = document.getElementById("wakanda-log-count");
    if (logCountEl) logCountEl.textContent = String(log.length);

    const logEl = document.getElementById("wakanda-response-log");
    if (logEl) {
      if (!log.length) {
        logEl.innerHTML = '<div class="empty-state">No operational events logged yet. Unavailability alerts, patient notifications, and reschedules appear here.</div>';
      } else {
        logEl.innerHTML = log.map(function (entry) {
          const cls = entry.level === "critical"
            ? "log-critical"
            : (entry.level === "warning" ? "log-warning" : (entry.level === "resolved" ? "log-resolved" : ""));
          return '<div class="log-item ' + cls + '">' +
            '<span class="log-time">' + escapeHtml(formatTime(entry.timestamp)) + "</span>" +
            "<span>" + escapeHtml(entry.message) + "</span>" +
          "</div>";
        }).join("");
      }
    }
  }

  // ---------------- Hub / Overview Rendering ----------------

  function renderHub(state) {
    const navSummary = document.getElementById("nav-summary");
    const openVolCount = state.volunteerTasks.filter(function (t) { return t.status === "Open"; }).length;
    const pendingMedCount = state.medicalRequests.filter(function (r) { return r.status !== "Fulfilled"; }).length;
    const disruptedCount = state.bookings.filter(function (b) { return b.status === "Disrupted (Doctor Unavailable)"; }).length;

    if (navSummary) {
      navSummary.textContent = state.bookings.length + " Bookings" +
        (disruptedCount > 0 ? " (" + disruptedCount + " Disrupted)" : "") +
        " · " + pendingMedCount + " Med Aid · " + openVolCount + " Open Tasks";
    }

    const metricsEl = document.getElementById("hub-metrics");
    if (metricsEl) {
      const activeVol = state.volunteerTasks.filter(function (t) { return t.status === "Accepted" || t.status === "In Progress"; }).length;
      const completedVol = state.volunteerTasks.filter(function (t) { return t.status === "Completed"; }).length;
      const availCount = state.services.filter(function (s) { return !s.unavailable; }).length;
      metricsEl.innerHTML = [
        { val: availCount + "/" + state.services.length, label: "Available Doctors & Clinics" },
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
        const isDisrupted = b.status === "Disrupted (Doctor Unavailable)";
        items.push({
          kind: "Appointment",
          id: b.id,
          title: b.serviceName + " — " + b.patientName,
          meta: b.facility + " · " + b.location + " · " + b.slot,
          status: b.status,
          isDisrupted: isDisrupted,
          next: isDisrupted
            ? "Doctor unavailable — reschedule to an available replacement provider."
            : (b.status === "Completed" ? "Visit completed." : "Arrive 15 mins early or link transport/medical aid."),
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
          isDisrupted: false,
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
          isDisrupted: false,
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
      return '<article class="record-card' + (it.isDisrupted ? " is-disrupted" : "") + '">' +
        '<div class="record-top">' +
          '<span class="record-id">' + escapeHtml(it.kind + " · " + it.id) + "</span>" +
          '<span class="badge ' + statusBadgeClass(it.status) + '">' + escapeHtml(it.status) + "</span>" +
        "</div>" +
        "<h4>" + escapeHtml(it.title) + "</h4>" +
        '<p class="muted small">' + escapeHtml(it.meta) + "</p>" +
        '<p class="small"><strong>Next:</strong> ' + escapeHtml(it.next) + "</p>" +
        (it.isDisrupted
          ? '<div class="record-actions"><button type="button" class="btn btn-crimson btn-sm" data-reschedule-booking="' + escapeHtml(it.id) + '">Reschedule Appointment</button></div>'
          : '<button type="button" class="text-link" data-jump-tab="' + escapeHtml(it.jumpTab) + '">Open in module →</button>') +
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

    const isProvider = uiState.role === "provider";
    const isPatient = uiState.role === "patient";

    listEl.innerHTML = filtered.map(function (s) {
      const isUnavailable = Boolean(s.unavailable);
      const slotsHtml = isUnavailable
        ? '<span class="badge badge-crimson">Bookings paused — Doctor currently unavailable</span>'
        : (s.slots.length
            ? s.slots.map(function (sl) {
                if (!isPatient) {
                  return '<span class="badge badge-neutral">' + escapeHtml(sl) + "</span>";
                }
                return '<button type="button" class="slot-chip" data-book-service="' + escapeHtml(s.id) + '" data-book-slot="' + escapeHtml(sl) + '">' + escapeHtml(sl) + "</button>";
              }).join("")
            : '<span class="muted small">All slots booked today.</span>');

      const statusBadge = isUnavailable
        ? '<span class="badge badge-crimson">Unavailable</span>'
        : (s.verified ? '<span class="badge badge-mint">Available · Verified</span>' : "");

      const providerAvailabilityBtn = isProvider
        ? (isUnavailable
            ? '<button type="button" class="btn btn-secondary btn-sm" data-toggle-unavailable="false" data-service-id="' + escapeHtml(s.id) + '">Restore Availability</button>'
            : '<button type="button" class="btn btn-crimson btn-sm" data-toggle-unavailable="true" data-service-id="' + escapeHtml(s.id) + '">Mark Doctor Unavailable</button>')
        : "";

      const bookActionBtn = (isPatient && !isUnavailable && s.slots.length)
        ? '<button type="button" class="btn btn-primary btn-sm" data-book-service="' + escapeHtml(s.id) + '">Book Appointment</button>'
        : "";

      return '<article class="service-card' + (isUnavailable ? " is-unavailable" : "") + '">' +
        '<div class="service-top">' +
          "<div>" +
            '<span class="badge badge-teal">' + escapeHtml(s.type) + " · " + escapeHtml(s.specialization) + "</span>" +
            '<h3 style="margin-top:8px;">' + escapeHtml(s.name) + "</h3>" +
            '<p class="muted small">' + escapeHtml(s.facility) + "</p>" +
          "</div>" +
          statusBadge +
        "</div>" +
        '<div class="service-meta">' +
          "<span><strong>Location:</strong> " + escapeHtml(s.location) + " (" + escapeHtml(s.address) + ")</span>" +
          "<span><strong>Hours:</strong> " + escapeHtml(s.hours) + "</span>" +
          "<span><strong>Fee / Welfare:</strong> " + escapeHtml(s.fee) + "</span>" +
          "<span><strong>Languages:</strong> " + escapeHtml(s.languages.join(", ")) + "</span>" +
        "</div>" +
        "<div>" +
          '<span class="small" style="font-weight:700;">' + (isUnavailable ? "Availability Notice:" : "Available Slots (click to book):") + "</span>" +
          '<div class="slot-list">' + slotsHtml + "</div>" +
        "</div>" +
        ((bookActionBtn || providerAvailabilityBtn)
          ? '<div class="record-actions">' + bookActionBtn + providerAvailabilityBtn + "</div>"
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
      const isDisrupted = b.status === "Disrupted (Doctor Unavailable)";
      const isConfirmed = b.status === "Confirmed" || isDone;
      const isProvider = uiState.role === "provider";

      const stepsHtml = isDisrupted
        ? '<div class="step-track" aria-label="Booking progress">' +
            '<span class="step-pip is-done">1. Requested</span>' +
            '<span class="step-pip is-disrupted">2. Disrupted</span>' +
            '<span class="step-pip is-current">3. Reschedule</span>' +
          "</div>"
        : '<div class="step-track" aria-label="Booking progress">' +
            '<span class="step-pip is-done">1. Requested</span>' +
            '<span class="step-pip ' + (isConfirmed ? "is-done" : "is-current") + '">2. Confirmed</span>' +
            '<span class="step-pip ' + (isDone ? "is-done" : (isConfirmed ? "is-current" : "")) + '">3. Visit</span>' +
          "</div>";

      let actionsHtml = "";
      if (isDisrupted) {
        actionsHtml = uiState.role === "patient"
          ? '<div class="record-actions">' +
              '<button type="button" class="btn btn-crimson btn-sm" data-reschedule-booking="' + escapeHtml(b.id) + '">Reschedule Appointment</button>' +
            "</div>"
          : '<div class="record-actions"><span class="badge badge-amber">Awaiting Patient Reschedule</span></div>';
      } else if (isProvider) {
        actionsHtml = '<div class="record-actions">' +
          (b.status !== "Confirmed" && b.status !== "Completed"
            ? '<button type="button" class="btn btn-secondary btn-sm" data-booking-status="Confirmed" data-booking-id="' + escapeHtml(b.id) + '">Confirm Slot</button>'
            : "") +
          (b.status !== "Completed"
            ? '<button type="button" class="btn btn-outline btn-sm" data-booking-status="Completed" data-booking-id="' + escapeHtml(b.id) + '">Mark Completed</button>'
            : "") +
        "</div>";
      } else if (uiState.role === "patient") {
        actionsHtml = '<div class="record-actions">' +
          '<button type="button" class="btn btn-outline btn-sm" data-link-medical="' + escapeHtml(b.id) + '">+ Request Blood/Meds</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-link-volunteer="' + escapeHtml(b.id) + '">+ Request Ride</button>' +
        "</div>";
      }

      return '<article class="record-card' + (isDisrupted ? " is-disrupted" : "") + '">' +
        '<div class="record-top">' +
          '<span class="record-id">' + escapeHtml(b.id) + "</span>" +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            (isDisrupted && b.notified ? '<span class="badge badge-amber">Patient Alerted</span>' : "") +
            '<span class="badge ' + statusBadgeClass(b.status) + '">' + escapeHtml(b.status) + "</span>" +
          "</div>" +
        "</div>" +
        "<h4>" + escapeHtml(b.serviceName) + "</h4>" +
        '<p class="small"><strong>Patient:</strong> ' + escapeHtml(b.patientName) + " · <strong>Slot:</strong> " + escapeHtml(b.slot) + "</p>" +
        '<p class="muted small">' + escapeHtml(b.facility + " (" + b.location + ") · " + b.reason) + "</p>" +
        stepsHtml +
        actionsHtml +
      "</article>";
    }).join("");
  }

  function populateSlotsForService(service) {
    const slotSel = document.getElementById("booking-slot");
    if (!slotSel || !service) return;
    slotSel.innerHTML = service.slots.map(function (sl) {
      return '<option value="' + escapeHtml(sl) + '">' + escapeHtml(sl) + "</option>";
    }).join("");
  }

  // Services that can currently take bookings (available with at least one open slot)
  function getBookableServices(state, excludeServiceId) {
    return state.services.filter(function (s) {
      return !s.unavailable && s.slots.length > 0 && s.id !== excludeServiceId;
    });
  }

  // Fills the doctor <select> as: Name — Facility (Location), value = service id
  function populateDoctorSelect(services, selectedId) {
    const sel = document.getElementById("booking-replacement-service");
    if (!sel) return null;
    sel.innerHTML = services.map(function (s) {
      return '<option value="' + escapeHtml(s.id) + '">' +
        escapeHtml(s.name + " — " + s.facility + " (" + s.location + ")") +
        "</option>";
    }).join("");
    if (selectedId && services.some(function (s) { return s.id === selectedId; })) {
      sel.value = selectedId;
    }
    document.getElementById("booking-service-id").value = sel.value;
    return sel;
  }

  // Updates the modal header + summary to reflect the currently selected doctor
  function updateBookingModalSummary(service) {
    if (!service) return;
    const rescheduleId = document.getElementById("booking-reschedule-id").value;
    const summaryEl = document.getElementById("booking-service-summary");
    const details =
      "<strong>" + escapeHtml(service.name) + "</strong> · " + escapeHtml(service.specialization) + "<br>" +
      '<span class="muted small">' + escapeHtml(service.facility + " · " + service.address + " · " + service.fee) + "</span>";

    if (rescheduleId) {
      const booking = DB.getState().bookings.find(function (b) { return b.id === rescheduleId; });
      summaryEl.innerHTML = booking
        ? "<strong>Replacing Disrupted Booking " + escapeHtml(booking.id) + ":</strong> " +
          escapeHtml(booking.serviceName) + " (" + escapeHtml(booking.slot) + ")<br>New provider: " + details
        : details;
    } else {
      document.getElementById("booking-modal-title").textContent = "Book with " + service.name;
      summaryEl.innerHTML = details;
    }
  }

  function openBookingModal(serviceId, preselectedSlot) {
    const state = DB.getState();
    const clicked = state.services.find(function (s) { return s.id === serviceId; });
    if (!clicked || clicked.unavailable || !clicked.slots.length) return;

    const bookable = getBookableServices(state, null);
    const service = clicked;

    uiState.lastFocusedElement = document.activeElement;
    document.getElementById("booking-reschedule-id").value = "";
    document.getElementById("booking-modal-eyebrow").textContent = "Appointment Booking";
    document.getElementById("booking-submit-btn").textContent = "Confirm Appointment";

    document.getElementById("reschedule-recommendation").hidden = true;
    document.getElementById("booking-service-select-wrap").hidden = false;
    document.getElementById("booking-connect-wrap").hidden = false;

    populateDoctorSelect(bookable, service.id);
    updateBookingModalSummary(service);

    populateSlotsForService(service);
    const slotSel = document.getElementById("booking-slot");
    if (preselectedSlot && service.slots.includes(preselectedSlot)) {
      slotSel.value = preselectedSlot;
    }

    document.getElementById("booking-patient-name").value = "";
    document.getElementById("booking-patient-phone").value = "";
    document.getElementById("booking-reason").value = "";
    document.getElementById("booking-need-transport").checked = false;
    document.getElementById("booking-need-meds").checked = false;

    const modal = document.getElementById("booking-modal");
    modal.hidden = false;
    slotSel.focus();
  }

  function openRescheduleModal(bookingId) {
    const state = DB.getState();
    const booking = state.bookings.find(function (b) { return b.id === bookingId; });
    if (!booking) return;

    const availableCandidates = state.services
      .filter(function (s) {
        return !s.unavailable && s.slots.length > 0 && s.id !== booking.serviceId;
      })
      .map(function (s) {
        const sameSpec = s.specialization === booking.specialization;
        const sameLoc = s.location === booking.location;
        const score = (sameSpec ? 10 : 0) + (sameLoc ? 5 : 0) + (s.type === "Doctor" ? 2 : 0);
        return { service: s, score: score, sameSpec: sameSpec, sameLoc: sameLoc };
      })
      .sort(function (a, b) { return b.score - a.score; });

    if (!availableCandidates.length) {
      showToast("No Replacement Slots Available", "All alternative providers are currently unavailable or booked. Restore availability or try emergency care.");
      return;
    }

    const best = availableCandidates[0];
    const emergencyHub = state.services.find(function (s) {
      return !s.unavailable && s.specialization === "Emergency & Trauma";
    });

    uiState.lastFocusedElement = document.activeElement;
    document.getElementById("booking-reschedule-id").value = booking.id;
    document.getElementById("booking-service-id").value = best.service.id;
    document.getElementById("booking-modal-eyebrow").textContent = "Smart Reschedule · Replacement Care";
    document.getElementById("booking-modal-title").textContent = "Reschedule " + booking.id;
    document.getElementById("booking-submit-btn").textContent = "Confirm Rescheduled Slot";

    document.getElementById("booking-service-select-wrap").hidden = false;
    document.getElementById("booking-connect-wrap").hidden = true;

    const matchReasons = [];
    if (best.sameSpec) matchReasons.push("Same specialization (" + best.service.specialization + ")");
    if (best.sameLoc) matchReasons.push("Same location (" + best.service.location + ")");
    if (!matchReasons.length) matchReasons.push("Earliest available verified care (" + best.service.specialization + ")");

    const recBox = document.getElementById("reschedule-recommendation");
    recBox.hidden = false;
    recBox.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:4px;">' +
        '<span class="badge badge-blue">Recommended Match</span>' +
        '<span class="badge badge-mint">' + escapeHtml(best.service.slots[0]) + "</span>" +
      "</div>" +
      "<strong>" + escapeHtml(best.service.name) + "</strong> · " + escapeHtml(best.service.facility) + "<br>" +
      '<span class="muted small">' + escapeHtml(matchReasons.join(" · ")) + " · " + escapeHtml(best.service.address) + "</span>" +
      '<div class="reschedule-safety-note">' +
        "<strong>Non-Diagnostic Safety Guidance:</strong> CareBridge coordinates appointment rescheduling only and does not diagnose conditions or prescribe medicines. " +
        (emergencyHub
          ? "For urgent or worsening symptoms, proceed directly to 24/7 emergency care such as <strong>" + escapeHtml(emergencyHub.name) + "</strong> (" + escapeHtml(emergencyHub.address) + ") or call local emergency services."
          : "For urgent or worsening symptoms, contact a 24/7 emergency facility or local emergency services immediately.") +
      "</div>";

    // Doctor dropdown: all available services except the unavailable one, best match first & pre-selected
    const repSel = populateDoctorSelect(
      availableCandidates.map(function (c) { return c.service; }),
      best.service.id
    );
    updateBookingModalSummary(best.service);

    populateSlotsForService(best.service);

    document.getElementById("booking-patient-name").value = booking.patientName;
    document.getElementById("booking-patient-phone").value = booking.patientPhone;
    document.getElementById("booking-reason").value = booking.reason;

    const modal = document.getElementById("booking-modal");
    modal.hidden = false;
    repSel.focus();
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

    const submittedRequests = state.medicalRequests.filter(function (r) { return r.status === "Submitted"; });
    const categoryMap = {
      "Blood Donor": "Blood",
      "Medicine Provider": "Medicines",
      "Equipment Aid": "Medical Equipment"
    };

    listEl.innerHTML = filtered.map(function (d) {
      const isExact = bloodFilter !== "all" && d.bloodGroup === bloodFilter;
      const isCompat = bloodFilter !== "all" && !isExact && (BLOOD_COMPATIBILITY[d.bloodGroup] || []).includes(bloodFilter);
      const matchBadge = d.bloodGroup !== "N/A"
        ? '<span class="badge ' + (isExact ? "badge-crimson" : "badge-teal") + '">Blood: ' + escapeHtml(d.bloodGroup) + (isCompat ? " (Compatible)" : "") + "</span>"
        : '<span class="badge badge-blue">' + escapeHtml(d.providerType) + "</span>";

      const targetCategory = categoryMap[d.providerType];
      const targetReq = submittedRequests.find(function (r) { return r.category === targetCategory; }) || null;

      const quickMatchBtn = targetReq
        ? '<button type="button" class="btn btn-outline btn-sm" data-match-donor="' + escapeHtml(d.name + (d.bloodGroup !== "N/A" ? " (" + d.bloodGroup + ")" : "")) + '" data-target-req="' + escapeHtml(targetReq.id) + '">Match to ' + escapeHtml(targetReq.id) + "</button>"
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
            '<button type="button" class="btn btn-outline btn-sm" data-filter-matching-donors="' + escapeHtml(r.bloodGroup) + '" data-filter-matching-loc="' + escapeHtml(r.location) + '" data-filter-matching-category="' + escapeHtml(r.category) + '">Show Matching Donors/Providers</button>' +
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
    renderWakandaCommandCenter(state);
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
      showToast("Demo Data Reset", "Restored sample services, bookings, donors, tasks, and cleared the Response Log.");
    });

    // Notify Affected Patients (Wakanda Command Center)
    document.getElementById("notify-disrupted-btn")?.addEventListener("click", function () {
      const notified = DB.notifyDisruptedPatients();
      renderAll();
      if (notified.length) {
        showToast(
          "Affected Patients Notified",
          "Dispatched simulated SMS & in-app reschedule alerts to " + notified.length + " affected patient(s)."
        );
      }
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

    document.getElementById("reset-donor-filters")?.addEventListener("click", function () {
      document.getElementById("donor-type-filter").value = "all";
      document.getElementById("donor-blood-filter").value = "all";
      document.getElementById("donor-loc-filter").value = "all";
      renderDonors(DB.getState());
    });

    // Medical request form category toggle & smart matching
    const medCategory = document.getElementById("med-category");
    const bloodWrap = document.getElementById("med-blood-group-wrap");
    const medBloodSel = document.getElementById("med-blood-group");
    const medLocSel = document.getElementById("med-location");

    function applyDonorFilterForRequest(category, bloodGroup, location) {
      const typeEl = document.getElementById("donor-type-filter");
      const bloodEl = document.getElementById("donor-blood-filter");
      const locEl = document.getElementById("donor-loc-filter");
      if (!typeEl || !bloodEl || !locEl) return false;

      if (category === "Blood") {
        typeEl.value = "Blood Donor";
        bloodEl.value = bloodGroup && bloodGroup !== "N/A" ? bloodGroup : "all";
      } else {
        bloodEl.value = "all";
        typeEl.value = category === "Medicines" ? "Medicine Provider" : "Equipment Aid";
      }

      locEl.value = location || "all";

      // If no exact local match exists, widen location to "all" so compatible matches are still visible
      const state = DB.getState();
      const localMatches = state.donors.filter(function (d) {
        if (typeEl.value !== "all" && d.providerType !== typeEl.value) return false;
        if (locEl.value !== "all" && d.location !== locEl.value) return false;
        if (bloodEl.value !== "all") {
          if (d.providerType !== "Blood Donor") return false;
          const compat = BLOOD_COMPATIBILITY[d.bloodGroup] || [d.bloodGroup];
          if (!compat.includes(bloodEl.value) && d.bloodGroup !== bloodEl.value) return false;
        }
        return true;
      });

      if (!localMatches.length && locEl.value !== "all") {
        locEl.value = "all";
        return true;
      }
      return false;
    }

    function syncDonorMatchingFromForm() {
      if (!medCategory) return;
      const cat = medCategory.value;
      if (bloodWrap) {
        bloodWrap.style.display = cat === "Blood" ? "" : "none";
      }
      applyDonorFilterForRequest(cat, medBloodSel ? medBloodSel.value : "all", medLocSel ? medLocSel.value : "all");
      renderDonors(DB.getState());
    }

    medCategory?.addEventListener("change", syncDonorMatchingFromForm);
    medBloodSel?.addEventListener("change", syncDonorMatchingFromForm);
    medLocSel?.addEventListener("change", syncDonorMatchingFromForm);

    // Replacement service change inside Reschedule modal updates slots
    document.getElementById("booking-replacement-service")?.addEventListener("change", function (e) {
      const selectedId = e.target.value;
      document.getElementById("booking-service-id").value = selectedId;
      const svc = DB.getState().services.find(function (s) { return s.id === selectedId; });
      if (svc) {
        updateBookingModalSummary(svc);
        populateSlotsForService(svc);
      }
    });

    // Booking modal handlers
    document.getElementById("close-booking-modal")?.addEventListener("click", closeBookingModal);
    document.getElementById("cancel-booking-modal")?.addEventListener("click", closeBookingModal);
    document.getElementById("booking-modal")?.addEventListener("click", function (e) {
      if (e.target === e.currentTarget) closeBookingModal();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeBookingModal();
    });

    // Submit Booking OR Reschedule Form
    document.getElementById("booking-form")?.addEventListener("submit", function (e) {
      e.preventDefault();
      const rescheduleId = document.getElementById("booking-reschedule-id").value;
      const slot = document.getElementById("booking-slot").value;
      const patientName = document.getElementById("booking-patient-name").value;
      const patientPhone = document.getElementById("booking-patient-phone").value;
      const reason = document.getElementById("booking-reason").value;

      if (rescheduleId) {
        const replacementId = document.getElementById("booking-replacement-service").value;
        const updated = DB.rescheduleBooking(rescheduleId, {
          serviceId: replacementId,
          slot: slot,
          patientName: patientName,
          patientPhone: patientPhone,
          reason: reason
        });
        e.target.reset();
        document.getElementById("booking-reschedule-id").value = "";
        closeBookingModal();
        renderAll();
        showToast(
          "Appointment Rescheduled",
          updated.id + " updated in place to " + updated.serviceName + " (" + updated.slot + "). Status: Confirmed."
        );
        return;
      }

      const serviceId = document.getElementById("booking-service-id").value;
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
      if (bloodWrap) bloodWrap.style.display = "";
      applyDonorFilterForRequest(created.category, created.bloodGroup, created.location);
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

      const toggleUnavailBtn = e.target.closest("[data-toggle-unavailable]");
      if (toggleUnavailBtn) {
        const makeUnavailable = toggleUnavailBtn.dataset.toggleUnavailable === "true";
        const svcId = toggleUnavailBtn.dataset.serviceId;
        const res = DB.setServiceAvailability(svcId, makeUnavailable);
        renderAll();
        if (res) {
          if (makeUnavailable) {
            showToast(
              "Doctor Marked Unavailable",
              res.service.name + " paused. " + res.affectedBookings.length + " active booking(s) flagged as Disrupted."
            );
          } else {
            showToast("Availability Restored", res.service.name + " is open for appointments again.");
          }
        }
        return;
      }

      const rescheduleBtn = e.target.closest("[data-reschedule-booking]");
      if (rescheduleBtn) {
        openRescheduleModal(rescheduleBtn.dataset.rescheduleBooking);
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
        const cat = filterDonorsBtn.dataset.filterMatchingCategory || (bg === "N/A" ? "Medicines" : "Blood");
        const widened = applyDonorFilterForRequest(cat, bg, loc);
        renderDonors(DB.getState());
        showToast(
          "Filtered Matching Providers",
          "Showing registered matches for " + (cat === "Blood" ? bg : cat) + (widened ? " across all areas" : " in " + loc) + "."
        );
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

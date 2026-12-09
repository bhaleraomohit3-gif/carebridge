/**
 * CareBridge Client-Side Database Layer (localStorage-backed)
 * Provides seed records and CRUD operations for:
 * 1. Healthcare Services & Appointment Bookings
 * 2. Medical Assistance & Blood Requests + Registered Donors/Providers
 * 3. Community Support & Volunteer Assistance Tasks
 */
(function (global) {
  "use strict";

  const STORAGE_KEY = "carebridge_welfare_db_v1";

  const SEED_SERVICES = [
    {
      id: "srv-1",
      type: "Doctor",
      name: "Dr. Ananya Sharma",
      facility: "Metro Heart & General Hospital",
      specialization: "Cardiology",
      location: "Downtown",
      address: "42 Civic Center Ave, Downtown",
      hours: "Mon–Sat · 9:00 AM – 4:00 PM",
      fee: "Subsidized ($15 / Free with Welfare Card)",
      languages: ["English", "Hindi"],
      verified: true,
      slots: ["Today · 2:30 PM", "Today · 4:00 PM", "Tomorrow · 10:00 AM", "Tomorrow · 11:30 AM"]
    },
    {
      id: "srv-2",
      type: "Doctor",
      name: "Dr. Marcus Vance",
      facility: "Northside Community Clinic",
      specialization: "General Medicine",
      location: "Northside",
      address: "118 Oakridge Rd, Northside",
      hours: "Daily · 8:30 AM – 6:00 PM",
      fee: "Free Community Consultation",
      languages: ["English", "Spanish"],
      verified: true,
      slots: ["Today · 1:15 PM", "Today · 3:45 PM", "Tomorrow · 9:30 AM"]
    },
    {
      id: "srv-3",
      type: "Hospital",
      name: "St. Jude Regional Medical Center",
      facility: "24/7 Multi-Specialty & Blood Bank",
      specialization: "Emergency & Trauma",
      location: "Eastview",
      address: "500 Eastview Blvd, Eastview",
      hours: "Open 24 Hours",
      fee: "Public Welfare Supported",
      languages: ["English", "Tamil", "Hindi"],
      verified: true,
      slots: ["Today · 3:00 PM", "Today · 5:30 PM", "Tomorrow · 8:30 AM"]
    },
    {
      id: "srv-4",
      type: "Doctor",
      name: "Dr. Farida Al-Mansoor",
      facility: "Riverdale Women & Child Care",
      specialization: "Pediatrics",
      location: "Riverdale",
      address: "74 Willow St, Riverdale",
      hours: "Mon–Fri · 9:00 AM – 3:30 PM",
      fee: "Standard ($10 Sliding Scale)",
      languages: ["English", "Arabic"],
      verified: true,
      slots: ["Today · 2:00 PM", "Tomorrow · 10:30 AM", "Tomorrow · 1:00 PM"]
    },
    {
      id: "srv-5",
      type: "Clinic",
      name: "Westgate Primary & Elder Care Clinic",
      facility: "Accessible Ground-Floor Clinic",
      specialization: "Geriatrics & Elder Care",
      location: "Westgate",
      address: "29 Market Square, Westgate",
      hours: "Mon–Sat · 8:00 AM – 5:00 PM",
      fee: "Free for Seniors (60+)",
      languages: ["English", "Bengali"],
      verified: true,
      slots: ["Today · 4:15 PM", "Tomorrow · 9:00 AM", "Tomorrow · 11:00 AM"]
    },
    {
      id: "srv-6",
      type: "Doctor",
      name: "Dr. Rohan Deshmukh",
      facility: "St. Jude Regional Medical Center",
      specialization: "Orthopedics",
      location: "Eastview",
      address: "500 Eastview Blvd, Eastview",
      hours: "Tue–Sun · 10:00 AM – 5:00 PM",
      fee: "Subsidized ($12)",
      languages: ["English", "Marathi", "Hindi"],
      verified: true,
      slots: ["Today · 3:30 PM", "Tomorrow · 12:00 PM", "Tomorrow · 3:00 PM"]
    },
    {
      id: "srv-7",
      type: "Clinic",
      name: "HopeWell Respiratory & Maternal Clinic",
      facility: "Neighborhood Health Hub",
      specialization: "Obstetrics & Gynecology",
      location: "Northside",
      address: "204 Pinecrest Ave, Northside",
      hours: "Mon–Sat · 9:00 AM – 4:30 PM",
      fee: "Free Maternal Care",
      languages: ["English", "Hindi"],
      verified: true,
      slots: ["Tomorrow · 9:45 AM", "Tomorrow · 2:15 PM"]
    },
    {
      id: "srv-8",
      type: "Hospital",
      name: "Metro Heart & General Hospital",
      facility: "Outpatient & Diagnostic Wing",
      specialization: "General Medicine",
      location: "Downtown",
      address: "42 Civic Center Ave, Downtown",
      hours: "Open 24 Hours",
      fee: "Standard & Insurance Accepted",
      languages: ["English", "Hindi"],
      verified: true,
      slots: ["Today · 5:00 PM", "Tomorrow · 9:00 AM", "Tomorrow · 4:00 PM"]
    }
  ];

  const SEED_DONORS = [
    {
      id: "don-1",
      providerType: "Blood Donor",
      name: "Kabir Verma",
      bloodGroup: "O-",
      location: "Downtown",
      availability: "Available Today",
      details: "Universal donor · Verified 6 donations · Can reach Downtown/Eastview in 30 mins",
      contactMask: "Verified Donor #CB-D104"
    },
    {
      id: "don-2",
      providerType: "Blood Donor",
      name: "Meera Nair",
      bloodGroup: "B+",
      location: "Eastview",
      availability: "Available Today",
      details: "Eligible since Oct 2026 · Registered with St. Jude Blood Bank",
      contactMask: "Verified Donor #CB-D118"
    },
    {
      id: "don-3",
      providerType: "Blood Donor",
      name: "Daniel Okafor",
      bloodGroup: "A+",
      location: "Northside",
      availability: "Available Within 2 hrs",
      details: "Regular platelet & whole blood donor · Northside & Riverdale",
      contactMask: "Verified Donor #CB-D129"
    },
    {
      id: "don-4",
      providerType: "Blood Donor",
      name: "Lakshmi Iyer",
      bloodGroup: "O+",
      location: "Westgate",
      availability: "Available Tomorrow AM",
      details: "Verified community donor · Eligible for whole blood",
      contactMask: "Verified Donor #CB-D142"
    },
    {
      id: "don-5",
      providerType: "Blood Donor",
      name: "Tariq Hassan",
      bloodGroup: "AB+",
      location: "Riverdale",
      availability: "Available Today",
      details: "Plasma & whole blood eligible · Near Riverdale Care Center",
      contactMask: "Verified Donor #CB-D155"
    },
    {
      id: "don-6",
      providerType: "Medicine Provider",
      name: "JanAushadhi Welfare Pharmacy",
      bloodGroup: "N/A",
      location: "Downtown",
      availability: "Open until 10:00 PM",
      details: "Subsidized insulin, cardiac & antibiotic prescriptions · Free emergency pack",
      contactMask: "Partner Pharmacy #CB-P201"
    },
    {
      id: "don-7",
      providerType: "Medicine Provider",
      name: "Northside Care Aid Dispensary",
      bloodGroup: "N/A",
      location: "Northside",
      availability: "Open Daily 8 AM – 9 PM",
      details: "Essential maternal, pediatric & chronic care medicines at zero/low cost",
      contactMask: "Partner Dispensary #CB-P209"
    },
    {
      id: "don-8",
      providerType: "Equipment Aid",
      name: "RedCross Mobility & Oxygen Bank",
      bloodGroup: "N/A",
      location: "Westgate",
      availability: "Same-day dispatch",
      details: "Loans portable oxygen concentrators, wheelchairs & nebulizers free of charge",
      contactMask: "Aid Provider #CB-E304"
    }
  ];

  const SEED_BOOKINGS = [
    {
      id: "BK-1041",
      serviceId: "srv-1",
      serviceName: "Dr. Ananya Sharma",
      facility: "Metro Heart & General Hospital",
      specialization: "Cardiology",
      location: "Downtown",
      slot: "Tomorrow · 10:00 AM",
      patientName: "Ramesh Kulkarni",
      patientPhone: "+91 98204 11223",
      reason: "Routine blood pressure & ECG review",
      status: "Confirmed",
      createdAt: "2026-12-09T08:15:00"
    },
    {
      id: "BK-1042",
      serviceId: "srv-5",
      serviceName: "Westgate Primary & Elder Care Clinic",
      facility: "Accessible Ground-Floor Clinic",
      specialization: "Geriatrics & Elder Care",
      location: "Westgate",
      slot: "Today · 4:15 PM",
      patientName: "Kamala Devi",
      patientPhone: "+91 98190 77812",
      reason: "Mobility checkup & prescription renewal",
      status: "Pending Confirmation",
      createdAt: "2026-12-09T09:10:00"
    }
  ];

  const SEED_MEDICAL_REQUESTS = [
    {
      id: "MED-201",
      category: "Blood",
      bloodGroup: "O-",
      urgency: "Critical",
      location: "Eastview",
      item: "2 Units Whole Blood (O-)",
      patientName: "Arjun Sen",
      contact: "+91 98301 55410",
      linkedBookingId: "",
      notes: "St. Jude Regional Medical Center, Surgical Ward B",
      status: "Matched with Donor",
      matchedProviderName: "Kabir Verma (O-)",
      createdAt: "2026-12-09T07:50:00"
    },
    {
      id: "MED-202",
      category: "Medicines",
      bloodGroup: "N/A",
      urgency: "Urgent",
      location: "Downtown",
      item: "Insulin Glargine 100IU + Glucometer Strips",
      patientName: "Ramesh Kulkarni",
      contact: "+91 98204 11223",
      linkedBookingId: "BK-1041",
      notes: "Prescription uploaded at clinic desk; subsidized support needed",
      status: "Submitted",
      matchedProviderName: "",
      createdAt: "2026-12-09T09:30:00"
    }
  ];

  const SEED_VOLUNTEER_TASKS = [
    {
      id: "VOL-301",
      supportType: "Hospital Transportation",
      location: "Westgate",
      preferredTime: "Today · 3:30 PM",
      urgency: "Urgent",
      requesterName: "Kamala Devi",
      contact: "+91 98190 77812",
      linkedBookingId: "BK-1042",
      details: "Wheelchair-accessible ride from 14 Elm St, Westgate to Westgate Elder Care Clinic for 4:15 PM visit.",
      status: "Open",
      volunteerName: "",
      progressNote: "Awaiting nearby volunteer acceptance.",
      createdAt: "2026-12-09T09:15:00"
    },
    {
      id: "VOL-302",
      supportType: "Medical Supplies Delivery",
      location: "Downtown",
      preferredTime: "Today · 1:00 PM",
      urgency: "Standard",
      requesterName: "Ramesh Kulkarni",
      contact: "+91 98204 11223",
      linkedBookingId: "BK-1041",
      details: "Pick up subsidized cardiac meds from JanAushadhi Welfare Pharmacy and deliver to Apt 4B, Civic Homes.",
      status: "In Progress",
      volunteerName: "Aarav Mehta (Verified Volunteer)",
      progressNote: "Picked up from pharmacy; 10 mins away from drop-off.",
      createdAt: "2026-12-09T08:40:00"
    },
    {
      id: "VOL-303",
      supportType: "Elderly Care & Companion",
      location: "Northside",
      preferredTime: "Yesterday · 11:00 AM",
      urgency: "Standard",
      requesterName: "Harish Malhotra",
      contact: "+91 98712 33019",
      linkedBookingId: "",
      details: "Accompany senior citizen to Northside Community Clinic and assist with discharge paperwork.",
      status: "Completed",
      volunteerName: "Sana Qureshi (Elder Care Aide)",
      progressNote: "Returned home safely; weekly pill organizer updated.",
      createdAt: "2026-12-08T10:00:00"
    }
  ];

  function createInitialState() {
    return {
      services: JSON.parse(JSON.stringify(SEED_SERVICES)),
      donors: JSON.parse(JSON.stringify(SEED_DONORS)),
      bookings: JSON.parse(JSON.stringify(SEED_BOOKINGS)),
      medicalRequests: JSON.parse(JSON.stringify(SEED_MEDICAL_REQUESTS)),
      volunteerTasks: JSON.parse(JSON.stringify(SEED_VOLUNTEER_TASKS))
    };
  }

  function loadState() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const fresh = createInitialState();
        saveState(fresh);
        return fresh;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.services)) {
        const fresh = createInitialState();
        saveState(fresh);
        return fresh;
      }
      return parsed;
    } catch (err) {
      return createInitialState();
    }
  }

  function saveState(state) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      // Ignore storage quota errors in restricted modes
    }
  }

  function nextId(prefix, list) {
    const nums = list
      .map(function (item) {
        const match = String(item.id || "").match(/(\d+)$/);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter(function (n) { return !isNaN(n); });
    const maxNum = nums.length ? Math.max.apply(null, nums) : 100;
    return prefix + "-" + (maxNum + 1);
  }

  const DB = {
    getState: function () {
      return loadState();
    },

    reset: function () {
      const fresh = createInitialState();
      saveState(fresh);
      return fresh;
    },

    getUniqueLocations: function () {
      const state = loadState();
      const set = new Set();
      state.services.forEach(function (s) { set.add(s.location); });
      state.donors.forEach(function (d) { set.add(d.location); });
      return Array.from(set).sort();
    },

    getUniqueSpecializations: function () {
      const state = loadState();
      const set = new Set();
      state.services.forEach(function (s) { set.add(s.specialization); });
      return Array.from(set).sort();
    },

    createBooking: function (payload) {
      const state = loadState();
      const service = state.services.find(function (s) { return s.id === payload.serviceId; });
      if (!service) {
        throw new Error("Selected healthcare service not found.");
      }

      const booking = {
        id: nextId("BK", state.bookings),
        serviceId: service.id,
        serviceName: service.name,
        facility: service.facility,
        specialization: service.specialization,
        location: service.location,
        slot: payload.slot,
        patientName: payload.patientName.trim(),
        patientPhone: payload.patientPhone.trim(),
        reason: (payload.reason || "General consultation").trim(),
        status: "Confirmed",
        createdAt: new Date().toISOString()
      };

      // Remove booked slot so availability updates live
      service.slots = service.slots.filter(function (sl) { return sl !== payload.slot; });
      state.bookings.unshift(booking);

      // Optional connected volunteer transportation task
      let linkedVolunteerTask = null;
      if (payload.needTransport) {
        linkedVolunteerTask = {
          id: nextId("VOL", state.volunteerTasks),
          supportType: "Hospital Transportation",
          location: service.location,
          preferredTime: payload.slot,
          urgency: "Standard",
          requesterName: booking.patientName,
          contact: booking.patientPhone,
          linkedBookingId: booking.id,
          details: "Transport to " + service.name + " (" + service.address + ") for booked appointment " + booking.id + ".",
          status: "Open",
          volunteerName: "",
          progressNote: "Created automatically with appointment " + booking.id + ".",
          createdAt: new Date().toISOString()
        };
        state.volunteerTasks.unshift(linkedVolunteerTask);
      }

      saveState(state);
      return { booking: booking, linkedVolunteerTask: linkedVolunteerTask };
    },

    updateBookingStatus: function (bookingId, status) {
      const state = loadState();
      const booking = state.bookings.find(function (b) { return b.id === bookingId; });
      if (!booking) return null;
      booking.status = status;
      saveState(state);
      return booking;
    },

    createMedicalRequest: function (payload) {
      const state = loadState();
      const request = {
        id: nextId("MED", state.medicalRequests),
        category: payload.category,
        bloodGroup: payload.category === "Blood" ? payload.bloodGroup : "N/A",
        urgency: payload.urgency,
        location: payload.location,
        item: payload.item.trim(),
        patientName: payload.patientName.trim(),
        contact: payload.contact.trim(),
        linkedBookingId: payload.linkedBookingId || "",
        notes: (payload.notes || "").trim(),
        status: "Submitted",
        matchedProviderName: "",
        createdAt: new Date().toISOString()
      };
      state.medicalRequests.unshift(request);
      saveState(state);
      return request;
    },

    matchProviderToRequest: function (requestId, providerName) {
      const state = loadState();
      const req = state.medicalRequests.find(function (r) { return r.id === requestId; });
      if (!req) return null;
      req.matchedProviderName = providerName;
      if (req.status === "Submitted") {
        req.status = "Matched with Donor";
      }
      saveState(state);
      return req;
    },

    updateMedicalRequestStatus: function (requestId, status, providerName) {
      const state = loadState();
      const req = state.medicalRequests.find(function (r) { return r.id === requestId; });
      if (!req) return null;
      req.status = status;
      if (providerName) {
        req.matchedProviderName = providerName;
      }
      saveState(state);
      return req;
    },

    createVolunteerRequest: function (payload) {
      const state = loadState();
      const task = {
        id: nextId("VOL", state.volunteerTasks),
        supportType: payload.supportType,
        location: payload.location,
        preferredTime: payload.preferredTime.trim(),
        urgency: payload.urgency,
        requesterName: payload.requesterName.trim(),
        contact: payload.contact.trim(),
        linkedBookingId: payload.linkedBookingId || "",
        details: payload.details.trim(),
        status: "Open",
        volunteerName: "",
        progressNote: "Posted and waiting for volunteer acceptance.",
        createdAt: new Date().toISOString()
      };
      state.volunteerTasks.unshift(task);
      saveState(state);
      return task;
    },

    acceptVolunteerTask: function (taskId, volunteerName) {
      const state = loadState();
      const task = state.volunteerTasks.find(function (t) { return t.id === taskId; });
      if (!task) return null;
      task.status = "Accepted";
      task.volunteerName = volunteerName;
      task.progressNote = "Task accepted by " + volunteerName + ". Coordinating schedule.";
      saveState(state);
      return task;
    },

    updateVolunteerTaskProgress: function (taskId, status, progressNote) {
      const state = loadState();
      const task = state.volunteerTasks.find(function (t) { return t.id === taskId; });
      if (!task) return null;
      task.status = status;
      if (progressNote && progressNote.trim()) {
        task.progressNote = progressNote.trim();
      } else if (status === "In Progress") {
        task.progressNote = "Volunteer is currently en route / assisting requester.";
      } else if (status === "Completed") {
        task.progressNote = "Assistance completed and verified.";
      }
      saveState(state);
      return task;
    }
  };

  global.CareBridgeDB = DB;
})(window);

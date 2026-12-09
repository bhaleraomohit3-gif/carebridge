# CareBridge — Healthcare & Human Welfare Coordination Platform

Built for **WebVerse'26 · Track 03: Healthcare & Human Welfare**.

## Features Implemented
1. **Healthcare Services & Appointment Booking**
   - Browse sample hospitals, clinics, and doctors with live search and filters for facility type, specialization, and location.
   - Book open appointment slots with immediate confirmation, booking ID, progress steps, and optional linked volunteer transport or medical aid.
2. **Medical Assistance & Blood Requests**
   - Submit requests for blood, essential medicines, or medical equipment/diagnostic aid.
   - Live matching against registered sample blood donors (including blood-type compatibility), welfare pharmacies, and aid providers filtered by blood group and location.
3. **Community Support & Volunteer Assistance**
   - Submit practical help requests (hospital transportation, medical supplies delivery, elderly care & companion, post-discharge help).
   - Switch to **Volunteer View** to accept open requests, update progress (`Accepted` -> `In Progress` -> `Completed`), and view Open, Active, and Completed assistance boards.
4. **Role-Based Views & Accessibility**
   - Switch cleanly between **Patient View**, **Provider & Donor View**, and **Volunteer View**.
   - Built-in **Large Text (`A+`)** and **High Contrast** toggles, semantic landmarks, keyboard navigation, and screen-reader live announcements.
   - Local `localStorage` persistence (`carebridge_welfare_db_v1`) with one-click **Reset Data**.

## How to Run
- **Direct open**: Open `index.html` in any modern browser (Chrome, Edge, Brave, Firefox).
- **Local HTTP preview**: Run `powershell -ExecutionPolicy Bypass -File .\start-server.ps1` and open `http://localhost:8765`.

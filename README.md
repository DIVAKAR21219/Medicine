# Smart Medicine Reminder — Full-Stack Web Application

A structured, full-stack web application for tracking prescribed medicine schedules and daily dose adherence, built with a **Java 17 REST API backend**, **atomic JSON file persistence**, and a **modular HTML/CSS/ES-Module frontend** served on `http://localhost:8080`.

---

## Key Features

- **Notification Alarm Bell & Alert Checker (`🔔`):** Live alarm counter badge and notification drawer to inspect due, overdue, and upcoming doses with one-click Web Audio alarm chimes and desktop notifications.
- **Alert Calling Option (`📞`):** Incoming voice-alert call screen (ringtone + spoken reminder announcement via Web Speech Synthesis), 5-minute snooze, quick answer-and-log actions, plus configurable caregiver phone number (`tel:` call trigger).
- **Speaking Option for Medicine Entry & Readback (`🎤` / `🔊`):** Speech-to-text voice entry (`Speak Medicine`) that parses spoken medicine name, dosage, category, time, and meal notes directly into the form, plus text-to-speech readback on any reminder.
- **Record Audio Voice Notes (`🎙️`):** Record personal or caregiver voice memos directly from the microphone (`MediaRecorder`), preview inline before saving, and play them back on reminder cards or inside incoming alert calls.
- **Live Camera Face Recognition with Medicine Photo (`📷`):** Browser-native camera capture with Face ID profile enrollment, live facial descriptor matching, medicine hold guide overlay, and persistent photo + confidence verification attached to reminders and daily dose logs.
- **Full CRUD & Adherence Analytics:** Create, edit, search, filter, log daily doses taken/undo, and export backups to JSON.

---

## Architecture Overview

```text
Smart_Medicine_Reminder_WebApp/
├── backend/
│   ├── src/com/smartmed/
│   │   ├── Main.java                       # HTTP server bootstrap & shutdown hook
│   │   ├── config/AppConfig.java           # Environment & path configuration
│   │   ├── model/
│   │   │   ├── Reminder.java               # Reminder + photo & face verification fields
│   │   │   └── DoseLog.java                # Daily adherence log + photo proof fields
│   │   ├── repository/
│   │   │   └── FileStoreRepository.java    # Thread-safe atomic JSON file store
│   │   ├── service/
│   │   │   └── ReminderService.java        # Validation, filtering, stats, face & settings logic
│   │   ├── http/
│   │   │   ├── ApiHandler.java             # RESTful /api/* router
│   │   │   └── StaticFileHandler.java      # Safe static frontend server
│   │   └── util/
│   │       ├── JsonUtil.java               # Zero-dependency JSON parser & serializer
│   │       └── ValidationException.java    # Domain validation error type
│   └── test/com/smartmed/
│       └── ReminderServiceTest.java        # Automated unit & persistence test suite
├── frontend/
│   ├── index.html                          # Accessible dashboard, drawers & modals
│   ├── css/styles.css                      # Responsive stylesheet
│   └── js/
│       ├── api.js                          # Fetch API client
│       ├── utils.js                        # Formatting, escaping & status helpers
│       ├── audioAlerts.js                  # Web Audio chimes/ringtone, STT & TTS
│       ├── faceRecognition.js              # Live camera, face matching & photo capture
│       └── app.js                          # Application state & UI orchestration
├── data/
│   └── database.json                       # Persistent JSON datastore (auto-created)
├── scripts/
│   ├── build.ps1                           # Compiles backend & tests with Java 17
│   ├── test.ps1                            # Runs unit tests + live HTTP E2E test
│   └── start.ps1                           # Builds & starts localhost server
└── start.bat                               # One-click Windows launcher
```

---

## Running on Localhost

Double-click `start.bat` or run:

```powershell
.\scripts\start.ps1
```

Then open **http://localhost:8080** in Google Chrome or Microsoft Edge.

> **Note:** Camera (`getUserMedia`) and microphone (`SpeechRecognition`) permissions work natively on `http://localhost:8080` in Chrome/Edge.

---

## Running Tests

```powershell
.\scripts\test.ps1
```

---

## Android App (Android Studio & APK Build)

All Android source files, icons, splash screen, local notification receivers, Gradle config, and bundled web assets live inside the `android/` directory:

- **`android/app/src/main/java/com/smartmed/app/SplashActivity.java`** — Branded launch splash screen
- **`android/app/src/main/java/com/smartmed/app/MainActivity.java`** — Responsive `WebView` + `WebViewAssetLoader`, camera/mic/notification runtime permissions, `tel:` dialer handling, and Android back-button support
- **`android/app/src/main/java/com/smartmed/app/ReminderScheduler.java`** & **`ReminderAlarmReceiver.java`** & **`BootReceiver.java`** — Persistent `SharedPreferences` + `AlarmManager` local notifications
- **`android/app/src/main/assets/`** — Standalone offline copy of the Smart Medicine Reminder web app synced to native Android storage & alarms

### Open & Generate APK in Android Studio
1. Open **Android Studio** → **Open** → select the `android/` folder (`Smart_Medicine_Reminder_WebApp/android`).
2. Wait for Gradle sync to finish.
3. **Run on Emulator or USB Phone:** Enable **USB Debugging** on your Android device (e.g. Realme: *Settings → About device → Version → tap Build number 7 times → System settings → Developer options → USB debugging*), connect via USB, and click **Run ▶**.
4. **Generate Debug APK:** Go to **Build → Build Bundle(s) / APK(s) → Build APK(s)**. The APK is generated at:
   `android/app/build/outputs/apk/debug/app-debug.apk`
5. **Generate Signed Release APK:** Go to **Build → Generate Signed Bundle / APK… → APK**, choose or create a keystore, select `release`, and click **Create**.

---

## REST API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Server health, uptime, and total reminder count |
| `GET` | `/api/reminders` | List reminders (`?filter=...&q=...`) and stats |
| `POST` | `/api/reminders` | Create a reminder (with optional live photo & face verification) |
| `PUT` | `/api/reminders/{id}` | Update an existing reminder |
| `DELETE` | `/api/reminders/{id}` | Delete a reminder and its associated dose logs |
| `POST` | `/api/reminders/{id}/log` | Log today's dose status (`taken`, `skipped`, or `pending` to undo) with optional photo proof |
| `GET / POST / DELETE` | `/api/face-profile` | Read, enroll/update, or reset enrolled Face ID profile |
| `GET / PUT` | `/api/settings` | Read or update caregiver calling & alert preferences |
| `GET` | `/api/stats` | Summary metrics & today's adherence percentage |
| `GET` | `/api/export` | Download full database backup as JSON |

---

## Safety Disclaimer

This application is a personal schedule and adherence tracker only. It does not recommend medicines, doses, or medical treatment. Always follow instructions confirmed by a qualified healthcare professional or caregiver.

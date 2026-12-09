package com.smartmed;

import com.smartmed.repository.FileStoreRepository;
import com.smartmed.service.ReminderService;
import com.smartmed.util.JsonUtil;
import com.smartmed.util.ValidationException;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Self-contained unit and persistence test suite for Smart Medicine Reminder.
 */
public final class ReminderServiceTest {
    private static int passed = 0;

    public static void main(String[] args) throws Exception {
        testJsonRoundTrip();
        testCrudAndAdherenceWorkflow();
        testFaceProfileAndSettings();
        testValidationRules();

        System.out.println("ALL TESTS PASSED (" + passed + " assertions verified)");
    }

    private static void testJsonRoundTrip() {
        Map<String, Object> sample = new LinkedHashMap<>();
        sample.put("name", "Vitamin \"D3\" \\ 1000IU");
        sample.put("count", 2L);
        sample.put("active", true);
        sample.put("empty", null);
        sample.put("tags", List.of("morning", "with-food"));

        String json = JsonUtil.toJson(sample, true);
        Map<String, Object> parsed = JsonUtil.parseObject(json);

        assertEquals("Vitamin \"D3\" \\ 1000IU", parsed.get("name"), "JSON string escape round-trip");
        assertEquals(2L, parsed.get("count"), "JSON integer round-trip");
        assertEquals(Boolean.TRUE, parsed.get("active"), "JSON boolean round-trip");
        assertTrue(parsed.get("empty") == null, "JSON null round-trip");
        assertTrue(parsed.get("tags") instanceof List<?>, "JSON array round-trip");
    }

    private static void testCrudAndAdherenceWorkflow() throws Exception {
        Path tempDir = Files.createTempDirectory("smartmed-test-");
        Path dbFile = tempDir.resolve("database.json");
        try {
            FileStoreRepository repo = new FileStoreRepository(dbFile);
            ReminderService service = new ReminderService(repo);
            String today = LocalDate.now().toString();

            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("name", "Paracetamol");
            payload.put("dose", "500mg after lunch");
            payload.put("category", "Tablet");
            payload.put("time", "13:00");
            payload.put("startDate", today);
            payload.put("endDate", today);
            payload.put("notes", "Take with water");
            payload.put("photoData", "data:image/jpeg;base64,/9j/4AAQ");
            payload.put("audioData", "data:audio/webm;codecs=opus;base64,GkXfo59ChoEB");
            payload.put("faceVerified", true);
            payload.put("faceConfidence", 91);

            Map<String, Object> created = service.createReminder(payload);
            String id = String.valueOf(created.get("id"));
            assertTrue(!id.isEmpty(), "Created reminder has non-empty ID");
            assertEquals("pending", created.get("todayStatus"), "Initial status for today is pending");
            assertEquals(Boolean.TRUE, created.get("faceVerified"), "Reminder stores faceVerified flag");
            assertEquals("data:audio/webm;codecs=opus;base64,GkXfo59ChoEB", created.get("audioData"), "Reminder stores audioData");

            Map<String, Object> second = new LinkedHashMap<>(payload);
            second.put("name", "  paracetamol ");
            second.put("time", "21:00");
            service.createReminder(second);

            Map<String, Object> statsBefore = service.getStats(today);
            assertEquals(2, statsBefore.get("totalReminders"), "Total reminders count");
            assertEquals(2, statsBefore.get("dueToday"), "Due today count");
            assertEquals(1, statsBefore.get("savedMedicines"), "Unique saved medicines count");
            assertEquals(0, statsBefore.get("takenToday"), "Taken today before logging");

            Map<String, Object> logPayload = new LinkedHashMap<>();
            logPayload.put("status", "taken");
            logPayload.put("photoData", "data:image/jpeg;base64,/9j/4AAQ");
            logPayload.put("faceVerified", true);
            logPayload.put("faceConfidence", 88);
            assertTrue(service.logDose(id, today, logPayload).isPresent(), "Log dose with photo succeeds");

            Map<String, Object> statsAfter = service.getStats(today);
            assertEquals(1, statsAfter.get("takenToday"), "Taken today after logging");
            assertEquals(50, statsAfter.get("adherenceRate"), "Adherence rate 50%");

            Map<String, Object> updatePayload = new LinkedHashMap<>(payload);
            updatePayload.put("dose", "650mg after lunch");
            Map<String, Object> updated = service.updateReminder(id, updatePayload).orElseThrow();
            assertEquals("650mg after lunch", updated.get("dose"), "Updated dose persisted");

            List<Map<String, Object>> takenList = service.listReminders("taken", "650mg", today);
            assertEquals(1, takenList.size(), "Filter taken + search dose matches 1 reminder");

            ReminderService reloadedService = new ReminderService(new FileStoreRepository(dbFile));
            assertEquals(2, reloadedService.listReminders("all", "", today).size(), "Reminders reload from disk");

            assertTrue(reloadedService.deleteReminder(id), "Delete succeeds");
            assertEquals(1, reloadedService.listReminders("all", "", today).size(), "1 reminder remains after delete");
            assertEquals(0, reloadedService.getStats(today).get("takenToday"), "Deleted reminder's log is removed");
        } finally {
            Files.deleteIfExists(dbFile);
            Files.deleteIfExists(dbFile.resolveSibling(dbFile.getFileName() + ".tmp"));
            Files.deleteIfExists(tempDir);
        }
    }

    private static void testFaceProfileAndSettings() throws Exception {
        Path tempDir = Files.createTempDirectory("smartmed-face-");
        Path dbFile = tempDir.resolve("database.json");
        try {
            ReminderService service = new ReminderService(new FileStoreRepository(dbFile));
            assertEquals(Boolean.FALSE, service.getFaceProfile().get("enrolled"), "Initially no face enrolled");

            Map<String, Object> facePayload = new LinkedHashMap<>();
            facePayload.put("label", "Ananya");
            facePayload.put("descriptor", List.of(0.5, 0.5, 0.707));
            facePayload.put("thumbnail", "data:image/jpeg;base64,/9j/4AAQ");

            Map<String, Object> savedProfile = service.saveFaceProfile(facePayload);
            assertEquals(Boolean.TRUE, savedProfile.get("enrolled"), "Face profile enrolled");
            assertEquals("Ananya", savedProfile.get("label"), "Face profile label persisted");

            Map<String, Object> settingsPayload = new LinkedHashMap<>();
            settingsPayload.put("caregiverName", "Dr. Rao");
            settingsPayload.put("caregiverPhone", "+91 98765 43210");
            settingsPayload.put("alarmSound", true);
            settingsPayload.put("voiceCallAlerts", true);
            settingsPayload.put("requireFaceForDose", true);

            Map<String, Object> savedSettings = service.updateSettings(settingsPayload);
            assertEquals("Dr. Rao", savedSettings.get("caregiverName"), "Caregiver name saved");
            assertEquals(Boolean.TRUE, savedSettings.get("requireFaceForDose"), "Face verification setting saved");

            service.deleteFaceProfile();
            assertEquals(Boolean.FALSE, service.getFaceProfile().get("enrolled"), "Face profile reset works");
        } finally {
            Files.deleteIfExists(dbFile);
            Files.deleteIfExists(dbFile.resolveSibling(dbFile.getFileName() + ".tmp"));
            Files.deleteIfExists(tempDir);
        }
    }

    private static void testValidationRules() throws Exception {
        Path tempDir = Files.createTempDirectory("smartmed-val-");
        Path dbFile = tempDir.resolve("database.json");
        try {
            ReminderService service = new ReminderService(new FileStoreRepository(dbFile));
            String today = LocalDate.now().toString();

            assertThrows(ValidationException.class, () -> {
                Map<String, Object> bad = new LinkedHashMap<>();
                bad.put("name", "   ");
                bad.put("time", "08:00");
                bad.put("startDate", today);
                service.createReminder(bad);
            }, "Blank medicine name rejected");

            assertThrows(ValidationException.class, () -> {
                Map<String, Object> bad = new LinkedHashMap<>();
                bad.put("name", "Aspirin");
                bad.put("time", "08:00");
                bad.put("startDate", "2026-12-10");
                bad.put("endDate", "2026-12-09");
                service.createReminder(bad);
            }, "End date before start date rejected");

            assertThrows(ValidationException.class, () -> {
                Map<String, Object> bad = new LinkedHashMap<>();
                bad.put("name", "Aspirin");
                bad.put("time", "25:99");
                bad.put("startDate", today);
                service.createReminder(bad);
            }, "Invalid 24h time rejected");

            assertThrows(ValidationException.class, () -> {
                Map<String, Object> bad = new LinkedHashMap<>();
                bad.put("caregiverPhone", "abc<script>");
                service.updateSettings(bad);
            }, "Invalid phone rejected");

            assertThrows(ValidationException.class, () -> {
                Map<String, Object> bad = new LinkedHashMap<>();
                bad.put("name", "Aspirin");
                bad.put("time", "08:00");
                bad.put("startDate", today);
                bad.put("audioData", "data:text/plain;base64,SGVsbG8=");
                service.createReminder(bad);
            }, "Non-audio data URL rejected");
        } finally {
            Files.deleteIfExists(dbFile);
            Files.deleteIfExists(tempDir);
        }
    }

    private static void assertTrue(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError("Assertion failed: " + message);
        }
        passed++;
    }

    private static void assertEquals(Object expected, Object actual, String message) {
        if (expected == null ? actual != null : !expected.equals(actual)) {
            throw new AssertionError("Assertion failed (" + message + "): expected=" + expected + ", actual=" + actual);
        }
        passed++;
    }

    private static void assertThrows(Class<? extends Throwable> expectedType, Runnable action, String message) {
        try {
            action.run();
        } catch (Throwable ex) {
            if (expectedType.isInstance(ex)) {
                passed++;
                return;
            }
            throw new AssertionError("Wrong exception for " + message + ": " + ex);
        }
        throw new AssertionError("Expected exception not thrown: " + message);
    }
}

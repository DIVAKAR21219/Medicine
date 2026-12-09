package com.smartmed.service;

import com.smartmed.model.DoseLog;
import com.smartmed.model.Reminder;
import com.smartmed.repository.FileStoreRepository;
import com.smartmed.util.ValidationException;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Core business logic for managing medicine schedules, adherence logs, face profile, and alert settings.
 */
public class ReminderService {
    private static final int MAX_PHOTO_CHARS = 1_800_000;
    private static final int MAX_AUDIO_CHARS = 2_400_000;
    private static final Set<String> VALID_CATEGORIES = Set.of(
            "Tablet", "Capsule", "Syrup", "Injection", "Drops", "Inhaler", "Other"
    );
    private static final Set<String> VALID_LOG_STATUSES = Set.of("taken", "skipped", "pending");

    private final FileStoreRepository repository;

    public ReminderService(FileStoreRepository repository) {
        this.repository = repository;
    }

    public List<Map<String, Object>> listReminders(String filter, String query, String dateIso) {
        String targetDate = resolveDate(dateIso);
        String normalizedFilter = filter == null ? "all" : filter.trim().toLowerCase(Locale.ROOT);
        String normalizedQuery = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);

        FileStoreRepository.DataSnapshot snapshot = repository.read();
        Map<String, DoseLog> logsByReminder = mapLogsForDate(snapshot.getLogs(), targetDate);

        List<Reminder> matching = new ArrayList<>();
        for (Reminder reminder : snapshot.getReminders()) {
            boolean dueOnDate = isDueOnDate(reminder, targetDate);
            DoseLog log = logsByReminder.get(reminder.getId());
            String todayStatus = resolveEffectiveStatus(reminder, targetDate, dueOnDate, log != null ? log.getStatus() : null);

            if (!matchesFilter(normalizedFilter, dueOnDate, todayStatus)) {
                continue;
            }
            if (!matchesQuery(reminder, normalizedQuery)) {
                continue;
            }
            matching.add(reminder);
        }

        matching.sort(
                Comparator.comparing(Reminder::getTime)
                        .thenComparing(Reminder::getStartDate)
                        .thenComparing(r -> r.getName().toLowerCase(Locale.ROOT))
        );

        List<Map<String, Object>> result = new ArrayList<>();
        for (Reminder reminder : matching) {
            boolean dueOnDate = isDueOnDate(reminder, targetDate);
            DoseLog log = logsByReminder.get(reminder.getId());
            String todayStatus = resolveEffectiveStatus(reminder, targetDate, dueOnDate, log != null ? log.getStatus() : null);
            Map<String, Object> dto = reminder.toMap();
            dto.put("dueToday", dueOnDate);
            dto.put("todayStatus", todayStatus);
            if (log != null) {
                dto.put("todayLog", log.toMap());
            }
            result.add(dto);
        }
        return result;
    }

    public Map<String, Object> createReminder(Map<String, Object> payload) {
        Reminder validated = validateAndBuildReminder(null, payload, Instant.now().toString());
        repository.update(snapshot -> snapshot.getReminders().add(validated));

        String today = LocalDate.now().toString();
        Map<String, Object> dto = validated.toMap();
        boolean dueToday = isDueOnDate(validated, today);
        dto.put("dueToday", dueToday);
        dto.put("todayStatus", resolveEffectiveStatus(validated, today, dueToday, null));
        return dto;
    }

    public Optional<Map<String, Object>> updateReminder(String id, Map<String, Object> payload) {
        if (id == null || id.isBlank()) {
            throw new ValidationException("Reminder ID is required.");
        }

        final Reminder[] updatedHolder = new Reminder[1];
        FileStoreRepository.DataSnapshot snapshot = repository.update(data -> {
            for (int i = 0; i < data.getReminders().size(); i++) {
                Reminder existing = data.getReminders().get(i);
                if (existing.getId().equals(id)) {
                    Reminder updated = validateAndBuildReminder(existing, payload, Instant.now().toString());
                    data.getReminders().set(i, updated);
                    updatedHolder[0] = updated;
                    return;
                }
            }
        });

        if (updatedHolder[0] == null) {
            return Optional.empty();
        }

        String today = LocalDate.now().toString();
        Map<String, DoseLog> logsByReminder = mapLogsForDate(snapshot.getLogs(), today);
        Reminder updated = updatedHolder[0];
        boolean dueToday = isDueOnDate(updated, today);
        DoseLog log = logsByReminder.get(updated.getId());
        Map<String, Object> dto = updated.toMap();
        dto.put("dueToday", dueToday);
        dto.put("todayStatus", resolveEffectiveStatus(updated, today, dueToday, log != null ? log.getStatus() : null));
        if (log != null) {
            dto.put("todayLog", log.toMap());
        }
        return Optional.of(dto);
    }

    public boolean deleteReminder(String id) {
        if (id == null || id.isBlank()) {
            return false;
        }
        final boolean[] removed = {false};
        repository.update(snapshot -> {
            removed[0] = snapshot.getReminders().removeIf(r -> r.getId().equals(id));
            if (removed[0]) {
                snapshot.getLogs().removeIf(log -> log.getReminderId().equals(id));
            }
        });
        return removed[0];
    }

    public Optional<Map<String, Object>> logDose(String reminderId, String dateIso, Map<String, Object> payload) {
        if (reminderId == null || reminderId.isBlank()) {
            throw new ValidationException("Reminder ID is required.");
        }
        String targetDate = resolveDate(dateIso);
        Object rawStatusObj = payload != null ? payload.get("status") : null;
        String status = rawStatusObj == null ? "taken" : String.valueOf(rawStatusObj).trim().toLowerCase(Locale.ROOT);
        if (!VALID_LOG_STATUSES.contains(status)) {
            throw new ValidationException("Status must be 'taken', 'skipped', or 'pending'.");
        }

        String photoData = validatePhotoData(payload != null ? payload.get("photoData") : null);
        boolean faceVerified = asBoolean(payload != null ? payload.get("faceVerified") : null);
        int faceConfidence = clampConfidence(payload != null ? payload.get("faceConfidence") : null);

        final Reminder[] found = new Reminder[1];
        final DoseLog[] savedLog = new DoseLog[1];

        repository.update(snapshot -> {
            for (Reminder r : snapshot.getReminders()) {
                if (r.getId().equals(reminderId)) {
                    found[0] = r;
                    break;
                }
            }
            if (found[0] == null) {
                return;
            }
            snapshot.getLogs().removeIf(log -> log.getReminderId().equals(reminderId) && log.getDate().equals(targetDate));
            if (!"pending".equals(status)) {
                DoseLog log = new DoseLog(
                        UUID.randomUUID().toString(),
                        reminderId,
                        targetDate,
                        status,
                        photoData,
                        faceVerified,
                        faceConfidence,
                        Instant.now().toString()
                );
                snapshot.getLogs().add(log);
                savedLog[0] = log;
            }
        });

        if (found[0] == null) {
            return Optional.empty();
        }

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("reminderId", reminderId);
        response.put("date", targetDate);
        response.put("status", status);
        response.put("log", savedLog[0] != null ? savedLog[0].toMap() : null);
        return Optional.of(response);
    }

    public Map<String, Object> getFaceProfile() {
        FileStoreRepository.DataSnapshot snapshot = repository.read();
        Map<String, Object> profile = snapshot.getFaceProfile();
        if (profile == null) {
            Map<String, Object> empty = new LinkedHashMap<>();
            empty.put("enrolled", false);
            return empty;
        }
        return profile;
    }

    public Map<String, Object> saveFaceProfile(Map<String, Object> payload) {
        if (payload == null) {
            throw new ValidationException("Face profile payload is required.");
        }
        Object rawDescriptor = payload.get("descriptor");
        if (!(rawDescriptor instanceof List<?> list) || list.isEmpty()) {
            throw new ValidationException("Face descriptor vector is required.");
        }
        List<Double> descriptor = new ArrayList<>();
        for (Object item : list) {
            if (!(item instanceof Number num)) {
                throw new ValidationException("Face descriptor values must be numeric.");
            }
            descriptor.add(num.doubleValue());
        }
        String label = trimText(payload.get("label"));
        if (label.isEmpty()) {
            label = "Primary User";
        }
        if (label.length() > 40) {
            throw new ValidationException("Profile label must be 40 characters or fewer.");
        }
        String thumbnail = validatePhotoData(payload.get("thumbnail"));

        Map<String, Object> profile = new LinkedHashMap<>();
        profile.put("enrolled", true);
        profile.put("label", label);
        profile.put("descriptor", descriptor);
        profile.put("thumbnail", thumbnail);
        profile.put("updatedAt", Instant.now().toString());

        repository.update(snapshot -> snapshot.setFaceProfile(profile));
        return profile;
    }

    public void deleteFaceProfile() {
        repository.update(snapshot -> snapshot.setFaceProfile(null));
    }

    public Map<String, Object> getSettings() {
        return repository.read().getSettings();
    }

    public Map<String, Object> updateSettings(Map<String, Object> payload) {
        if (payload == null) {
            throw new ValidationException("Settings payload is required.");
        }
        String caregiverName = trimText(payload.get("caregiverName"));
        if (caregiverName.length() > 60) {
            throw new ValidationException("Caregiver name must be 60 characters or fewer.");
        }
        String caregiverPhone = trimText(payload.get("caregiverPhone"));
        if (!caregiverPhone.isEmpty() && !caregiverPhone.matches("^[+0-9()\\-\\s]{5,24}$")) {
            throw new ValidationException("Caregiver phone number contains invalid characters.");
        }

        Map<String, Object> updated = FileStoreRepository.defaultSettings();
        updated.put("caregiverName", caregiverName);
        updated.put("caregiverPhone", caregiverPhone);
        updated.put("alarmSound", payload.containsKey("alarmSound") ? asBoolean(payload.get("alarmSound")) : true);
        updated.put("voiceCallAlerts", payload.containsKey("voiceCallAlerts") ? asBoolean(payload.get("voiceCallAlerts")) : true);
        updated.put("requireFaceForDose", asBoolean(payload.get("requireFaceForDose")));

        repository.update(snapshot -> snapshot.setSettings(updated));
        return updated;
    }

    public Map<String, Object> getStats(String dateIso) {
        String targetDate = resolveDate(dateIso);
        FileStoreRepository.DataSnapshot snapshot = repository.read();
        Map<String, DoseLog> logsByReminder = mapLogsForDate(snapshot.getLogs(), targetDate);

        int totalReminders = snapshot.getReminders().size();
        int dueToday = 0;
        int takenToday = 0;
        int skippedToday = 0;
        int photoVerifiedCount = 0;
        java.util.Set<String> uniqueMedicines = new java.util.HashSet<>();

        for (Reminder reminder : snapshot.getReminders()) {
            String normalizedName = reminder.getName().trim().toLowerCase(Locale.ROOT);
            if (!normalizedName.isEmpty()) {
                uniqueMedicines.add(normalizedName);
            }
            if (reminder.getPhotoData() != null && !reminder.getPhotoData().isEmpty()) {
                photoVerifiedCount++;
            }
            if (isDueOnDate(reminder, targetDate)) {
                dueToday++;
                DoseLog log = logsByReminder.get(reminder.getId());
                if (log != null) {
                    if ("taken".equals(log.getStatus())) {
                        takenToday++;
                    } else if ("skipped".equals(log.getStatus())) {
                        skippedToday++;
                    }
                }
            }
        }

        int pendingToday = Math.max(0, dueToday - takenToday - skippedToday);
        int adherenceRate = dueToday == 0 ? 100 : (int) Math.round((takenToday * 100.0) / dueToday);

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("date", targetDate);
        stats.put("totalReminders", totalReminders);
        stats.put("dueToday", dueToday);
        stats.put("takenToday", takenToday);
        stats.put("skippedToday", skippedToday);
        stats.put("pendingToday", pendingToday);
        stats.put("savedMedicines", uniqueMedicines.size());
        stats.put("photoVerifiedCount", photoVerifiedCount);
        stats.put("adherenceRate", adherenceRate);
        return stats;
    }

    public Map<String, Object> exportAll() {
        FileStoreRepository.DataSnapshot snapshot = repository.read();
        Map<String, Object> export = new LinkedHashMap<>();
        export.put("exportedAt", Instant.now().toString());
        export.put("application", "Smart Medicine Reminder");
        export.put("reminders", snapshot.getReminders().stream().map(Reminder::toMap).toList());
        export.put("logs", snapshot.getLogs().stream().map(DoseLog::toMap).toList());
        export.put("settings", snapshot.getSettings());
        return export;
    }

    private Reminder validateAndBuildReminder(Reminder existing, Map<String, Object> payload, String nowIso) {
        if (payload == null) {
            throw new ValidationException("Request body must be a JSON object.");
        }

        String name = trimText(payload.get("name"));
        if (name.isEmpty()) {
            throw new ValidationException("Medicine name is required.");
        }
        if (name.length() > 60) {
            throw new ValidationException("Medicine name must be 60 characters or fewer.");
        }

        String dose = trimText(payload.get("dose"));
        if (dose.length() > 50) {
            throw new ValidationException("Dose instructions must be 50 characters or fewer.");
        }

        String category = trimText(payload.get("category"));
        if (category.isEmpty()) {
            category = "Tablet";
        } else if (!VALID_CATEGORIES.contains(category)) {
            throw new ValidationException("Invalid medicine category.");
        }

        String time = trimText(payload.get("time"));
        parseTimeStrict(time);

        String startDate = trimText(payload.get("startDate"));
        LocalDate start = parseDateStrict(startDate, "Start date");

        String endDate = trimText(payload.get("endDate"));
        if (!endDate.isEmpty()) {
            LocalDate end = parseDateStrict(endDate, "End date");
            if (end.isBefore(start)) {
                throw new ValidationException("End date must be on or after the start date.");
            }
        }

        String notes = trimText(payload.get("notes"));
        if (notes.length() > 180) {
            throw new ValidationException("Notes must be 180 characters or fewer.");
        }

        String photoData = payload.containsKey("photoData")
                ? validatePhotoData(payload.get("photoData"))
                : (existing != null ? existing.getPhotoData() : "");
        String audioData = payload.containsKey("audioData")
                ? validateAudioData(payload.get("audioData"))
                : (existing != null ? existing.getAudioData() : "");
        boolean faceVerified = payload.containsKey("faceVerified")
                ? asBoolean(payload.get("faceVerified"))
                : (existing != null && existing.isFaceVerified());
        int faceConfidence = payload.containsKey("faceConfidence")
                ? clampConfidence(payload.get("faceConfidence"))
                : (existing != null ? existing.getFaceConfidence() : 0);

        String id = existing != null ? existing.getId() : UUID.randomUUID().toString();
        String createdAt = existing != null && !existing.getCreatedAt().isEmpty() ? existing.getCreatedAt() : nowIso;

        return new Reminder(
                id,
                name,
                dose,
                category,
                time,
                startDate,
                endDate,
                notes,
                photoData,
                audioData,
                faceVerified,
                faceConfidence,
                createdAt,
                nowIso
        );
    }

    private static String validateAudioData(Object rawAudio) {
        if (rawAudio == null) {
            return "";
        }
        String audio = String.valueOf(rawAudio).trim();
        if (audio.isEmpty()) {
            return "";
        }
        if (audio.length() > MAX_AUDIO_CHARS) {
            throw new ValidationException("Recorded audio is too large.");
        }
        if (!audio.matches("^data:audio/[a-zA-Z0-9.+-]+(?:;[^;,]+)*;base64,[A-Za-z0-9+/=]+$")) {
            throw new ValidationException("Recorded audio must be a valid base64 audio data URL.");
        }
        return audio;
    }

    private static String validatePhotoData(Object rawPhoto) {
        if (rawPhoto == null) {
            return "";
        }
        String photo = String.valueOf(rawPhoto).trim();
        if (photo.isEmpty()) {
            return "";
        }
        if (photo.length() > MAX_PHOTO_CHARS) {
            throw new ValidationException("Captured photo is too large.");
        }
        if (!photo.startsWith("data:image/jpeg;base64,")
                && !photo.startsWith("data:image/png;base64,")
                && !photo.startsWith("data:image/webp;base64,")) {
            throw new ValidationException("Photo must be a valid JPEG, PNG, or WebP data URL.");
        }
        return photo;
    }

    private static String trimText(Object value) {
        return value == null ? "" : String.valueOf(value).trim();
    }

    private static boolean asBoolean(Object value) {
        if (value instanceof Boolean b) {
            return b;
        }
        return value != null && Boolean.parseBoolean(String.valueOf(value));
    }

    private static int clampConfidence(Object value) {
        int val = 0;
        if (value instanceof Number n) {
            val = n.intValue();
        } else if (value != null) {
            try {
                val = Integer.parseInt(String.valueOf(value));
            } catch (NumberFormatException ignored) {
                val = 0;
            }
        }
        return Math.max(0, Math.min(100, val));
    }

    private static LocalTime parseTimeStrict(String value) {
        if (!value.matches("^\\d{2}:\\d{2}$")) {
            throw new ValidationException("Reminder time must use HH:mm format.");
        }
        try {
            return LocalTime.parse(value);
        } catch (DateTimeParseException ex) {
            throw new ValidationException("Invalid reminder time.");
        }
    }

    private static LocalDate parseDateStrict(String value, String fieldName) {
        if (!value.matches("^\\d{4}-\\d{2}-\\d{2}$")) {
            throw new ValidationException(fieldName + " must use yyyy-MM-dd format.");
        }
        try {
            return LocalDate.parse(value);
        } catch (DateTimeParseException ex) {
            throw new ValidationException(fieldName + " is not a valid calendar date.");
        }
    }

    private static String resolveDate(String dateIso) {
        if (dateIso == null || dateIso.isBlank()) {
            return LocalDate.now().toString();
        }
        return parseDateStrict(dateIso.trim(), "Date").toString();
    }

    private static boolean isDueOnDate(Reminder reminder, String isoDate) {
        return reminder.getStartDate().compareTo(isoDate) <= 0
                && (reminder.getEndDate().isEmpty() || reminder.getEndDate().compareTo(isoDate) >= 0);
    }

    private static Map<String, DoseLog> mapLogsForDate(List<DoseLog> logs, String targetDate) {
        Map<String, DoseLog> map = new HashMap<>();
        for (DoseLog log : logs) {
            if (targetDate.equals(log.getDate())) {
                map.put(log.getReminderId(), log);
            }
        }
        return map;
    }

    private static String resolveEffectiveStatus(Reminder reminder, String targetDate, boolean dueOnDate, String loggedStatus) {
        if (dueOnDate) {
            return loggedStatus != null ? loggedStatus : "pending";
        }
        if (reminder.getStartDate().compareTo(targetDate) > 0) {
            return "upcoming";
        }
        return "ended";
    }

    private static boolean matchesFilter(String filter, boolean dueOnDate, String todayStatus) {
        return switch (filter) {
            case "", "all" -> true;
            case "today" -> dueOnDate;
            case "pending" -> dueOnDate && "pending".equals(todayStatus);
            case "taken" -> dueOnDate && "taken".equals(todayStatus);
            case "upcoming" -> "upcoming".equals(todayStatus);
            case "ended" -> "ended".equals(todayStatus);
            default -> true;
        };
    }

    private static boolean matchesQuery(Reminder reminder, String query) {
        if (query.isEmpty()) {
            return true;
        }
        return reminder.getName().toLowerCase(Locale.ROOT).contains(query)
                || reminder.getDose().toLowerCase(Locale.ROOT).contains(query)
                || reminder.getCategory().toLowerCase(Locale.ROOT).contains(query)
                || reminder.getNotes().toLowerCase(Locale.ROOT).contains(query);
    }
}

package com.smartmed.repository;

import com.smartmed.model.DoseLog;
import com.smartmed.model.Reminder;
import com.smartmed.util.JsonUtil;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.locks.ReentrantReadWriteLock;
import java.util.function.Consumer;

/**
 * Thread-safe, atomic JSON file repository for reminders, adherence logs, face profile, and settings.
 */
public class FileStoreRepository {
    public static final class DataSnapshot {
        private final List<Reminder> reminders;
        private final List<DoseLog> logs;
        private Map<String, Object> faceProfile;
        private Map<String, Object> settings;

        public DataSnapshot(
                List<Reminder> reminders,
                List<DoseLog> logs,
                Map<String, Object> faceProfile,
                Map<String, Object> settings) {
            this.reminders = reminders;
            this.logs = logs;
            this.faceProfile = faceProfile;
            this.settings = settings != null ? settings : defaultSettings();
        }

        public List<Reminder> getReminders() {
            return reminders;
        }

        public List<DoseLog> getLogs() {
            return logs;
        }

        public Map<String, Object> getFaceProfile() {
            return faceProfile;
        }

        public void setFaceProfile(Map<String, Object> faceProfile) {
            this.faceProfile = faceProfile;
        }

        public Map<String, Object> getSettings() {
            return settings;
        }

        public void setSettings(Map<String, Object> settings) {
            this.settings = settings != null ? settings : defaultSettings();
        }
    }

    public static Map<String, Object> defaultSettings() {
        Map<String, Object> defaults = new LinkedHashMap<>();
        defaults.put("caregiverName", "");
        defaults.put("caregiverPhone", "");
        defaults.put("alarmSound", true);
        defaults.put("voiceCallAlerts", true);
        defaults.put("requireFaceForDose", false);
        return defaults;
    }

    private final Path databaseFile;
    private final ReentrantReadWriteLock lock = new ReentrantReadWriteLock();
    private volatile DataSnapshot cachedSnapshot;

    public FileStoreRepository(Path databaseFile) {
        this.databaseFile = databaseFile.toAbsolutePath().normalize();
        ensureInitialized();
    }

    private void ensureInitialized() {
        lock.writeLock().lock();
        try {
            Path parent = databaseFile.getParent();
            if (parent != null) {
                Files.createDirectories(parent);
            }
            if (!Files.exists(databaseFile)) {
                DataSnapshot empty = new DataSnapshot(new ArrayList<>(), new ArrayList<>(), null, defaultSettings());
                writeSnapshotInternal(empty);
                cachedSnapshot = empty;
            } else {
                cachedSnapshot = readSnapshotInternal();
            }
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to initialize database file: " + databaseFile, ex);
        } finally {
            lock.writeLock().unlock();
        }
    }

    public DataSnapshot read() {
        lock.readLock().lock();
        try {
            if (cachedSnapshot == null) {
                cachedSnapshot = readSnapshotInternal();
            }
            return new DataSnapshot(
                    new ArrayList<>(cachedSnapshot.getReminders()),
                    new ArrayList<>(cachedSnapshot.getLogs()),
                    cachedSnapshot.getFaceProfile(),
                    new LinkedHashMap<>(cachedSnapshot.getSettings())
            );
        } finally {
            lock.readLock().unlock();
        }
    }

    public DataSnapshot update(Consumer<DataSnapshot> mutator) {
        lock.writeLock().lock();
        try {
            DataSnapshot snapshot = cachedSnapshot != null
                    ? new DataSnapshot(
                            new ArrayList<>(cachedSnapshot.getReminders()),
                            new ArrayList<>(cachedSnapshot.getLogs()),
                            cachedSnapshot.getFaceProfile(),
                            new LinkedHashMap<>(cachedSnapshot.getSettings())
                    )
                    : readSnapshotInternal();
            mutator.accept(snapshot);
            writeSnapshotInternal(snapshot);
            cachedSnapshot = snapshot;
            return snapshot;
        } finally {
            lock.writeLock().unlock();
        }
    }

    @SuppressWarnings("unchecked")
    private DataSnapshot readSnapshotInternal() {
        try {
            if (!Files.exists(databaseFile)) {
                return new DataSnapshot(new ArrayList<>(), new ArrayList<>(), null, defaultSettings());
            }
            String raw = Files.readString(databaseFile, StandardCharsets.UTF_8).trim();
            if (raw.isEmpty()) {
                return new DataSnapshot(new ArrayList<>(), new ArrayList<>(), null, defaultSettings());
            }
            Map<String, Object> root = JsonUtil.parseObject(raw);
            List<Reminder> reminders = new ArrayList<>();
            Object rawReminders = root.get("reminders");
            if (rawReminders instanceof List<?> list) {
                for (Object item : list) {
                    if (item instanceof Map<?, ?> map) {
                        reminders.add(Reminder.fromMap((Map<String, Object>) map));
                    }
                }
            }

            List<DoseLog> logs = new ArrayList<>();
            Object rawLogs = root.get("logs");
            if (rawLogs instanceof List<?> list) {
                for (Object item : list) {
                    if (item instanceof Map<?, ?> map) {
                        logs.add(DoseLog.fromMap((Map<String, Object>) map));
                    }
                }
            }

            Map<String, Object> faceProfile = null;
            if (root.get("faceProfile") instanceof Map<?, ?> fpMap) {
                faceProfile = new LinkedHashMap<>((Map<String, Object>) fpMap);
            }

            Map<String, Object> settings = defaultSettings();
            if (root.get("settings") instanceof Map<?, ?> sMap) {
                for (Map.Entry<?, ?> entry : sMap.entrySet()) {
                    if (entry.getKey() != null) {
                        settings.put(String.valueOf(entry.getKey()), entry.getValue());
                    }
                }
            }

            return new DataSnapshot(reminders, logs, faceProfile, settings);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to read database file: " + databaseFile, ex);
        }
    }

    private void writeSnapshotInternal(DataSnapshot snapshot) {
        try {
            Map<String, Object> root = new LinkedHashMap<>();
            root.put("schemaVersion", 2);
            root.put("reminders", snapshot.getReminders().stream().map(Reminder::toMap).toList());
            root.put("logs", snapshot.getLogs().stream().map(DoseLog::toMap).toList());
            root.put("faceProfile", snapshot.getFaceProfile());
            root.put("settings", snapshot.getSettings());

            String json = JsonUtil.toJson(root, true) + "\n";
            Path parent = databaseFile.getParent();
            if (parent != null) {
                Files.createDirectories(parent);
            }
            Path tempFile = databaseFile.resolveSibling(databaseFile.getFileName() + ".tmp");
            Files.writeString(tempFile, json, StandardCharsets.UTF_8);
            try {
                Files.move(tempFile, databaseFile, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            } catch (AtomicMoveNotSupportedException ex) {
                Files.move(tempFile, databaseFile, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to write database file: " + databaseFile, ex);
        }
    }
}

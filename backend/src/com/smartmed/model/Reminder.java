package com.smartmed.model;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Domain entity representing a medicine reminder schedule.
 */
public class Reminder {
    private String id;
    private String name;
    private String dose;
    private String category;
    private String time;
    private String startDate;
    private String endDate;
    private String notes;
    private String photoData;
    private String audioData;
    private boolean faceVerified;
    private int faceConfidence;
    private String createdAt;
    private String updatedAt;

    public Reminder() {
    }

    public Reminder(
            String id,
            String name,
            String dose,
            String category,
            String time,
            String startDate,
            String endDate,
            String notes,
            String photoData,
            String audioData,
            boolean faceVerified,
            int faceConfidence,
            String createdAt,
            String updatedAt) {
        this.id = id;
        this.name = name;
        this.dose = dose;
        this.category = category;
        this.time = time;
        this.startDate = startDate;
        this.endDate = endDate;
        this.notes = notes;
        this.photoData = photoData;
        this.audioData = audioData;
        this.faceVerified = faceVerified;
        this.faceConfidence = faceConfidence;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }

    public Map<String, Object> toMap() {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", id);
        map.put("name", name);
        map.put("dose", dose != null ? dose : "");
        map.put("category", category != null && !category.isEmpty() ? category : "Tablet");
        map.put("time", time);
        map.put("startDate", startDate);
        map.put("endDate", endDate != null ? endDate : "");
        map.put("notes", notes != null ? notes : "");
        map.put("photoData", photoData != null ? photoData : "");
        map.put("audioData", audioData != null ? audioData : "");
        map.put("faceVerified", faceVerified);
        map.put("faceConfidence", faceConfidence);
        map.put("createdAt", createdAt != null ? createdAt : "");
        map.put("updatedAt", updatedAt != null ? updatedAt : "");
        return map;
    }

    public static Reminder fromMap(Map<String, Object> map) {
        return new Reminder(
                asString(map.get("id")),
                asString(map.get("name")),
                asString(map.get("dose")),
                asString(map.get("category")),
                asString(map.get("time")),
                asString(map.get("startDate")),
                asString(map.get("endDate")),
                asString(map.get("notes")),
                asString(map.get("photoData")),
                asString(map.get("audioData")),
                asBoolean(map.get("faceVerified")),
                asInt(map.get("faceConfidence")),
                asString(map.get("createdAt")),
                asString(map.get("updatedAt")));
    }

    private static String asString(Object value) {
        return value == null ? "" : String.valueOf(value);
    }

    private static boolean asBoolean(Object value) {
        if (value instanceof Boolean b) {
            return b;
        }
        return value != null && Boolean.parseBoolean(String.valueOf(value));
    }

    private static int asInt(Object value) {
        if (value instanceof Number n) {
            return n.intValue();
        }
        try {
            return value == null ? 0 : Integer.parseInt(String.valueOf(value));
        } catch (NumberFormatException ex) {
            return 0;
        }
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getDose() {
        return dose;
    }

    public void setDose(String dose) {
        this.dose = dose;
    }

    public String getCategory() {
        return category;
    }

    public void setCategory(String category) {
        this.category = category;
    }

    public String getTime() {
        return time;
    }

    public void setTime(String time) {
        this.time = time;
    }

    public String getStartDate() {
        return startDate;
    }

    public void setStartDate(String startDate) {
        this.startDate = startDate;
    }

    public String getEndDate() {
        return endDate;
    }

    public void setEndDate(String endDate) {
        this.endDate = endDate;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public String getPhotoData() {
        return photoData;
    }

    public void setPhotoData(String photoData) {
        this.photoData = photoData;
    }

    public String getAudioData() {
        return audioData;
    }

    public void setAudioData(String audioData) {
        this.audioData = audioData;
    }

    public boolean isFaceVerified() {
        return faceVerified;
    }

    public void setFaceVerified(boolean faceVerified) {
        this.faceVerified = faceVerified;
    }

    public int getFaceConfidence() {
        return faceConfidence;
    }

    public void setFaceConfidence(int faceConfidence) {
        this.faceConfidence = faceConfidence;
    }

    public String getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(String createdAt) {
        this.createdAt = createdAt;
    }

    public String getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(String updatedAt) {
        this.updatedAt = updatedAt;
    }
}

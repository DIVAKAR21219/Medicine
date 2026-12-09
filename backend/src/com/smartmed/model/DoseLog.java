package com.smartmed.model;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Records daily dose adherence status and optional live photo verification for a reminder.
 */
public class DoseLog {
    private String id;
    private String reminderId;
    private String date;
    private String status;
    private String photoData;
    private boolean faceVerified;
    private int faceConfidence;
    private String loggedAt;

    public DoseLog() {
    }

    public DoseLog(
            String id,
            String reminderId,
            String date,
            String status,
            String photoData,
            boolean faceVerified,
            int faceConfidence,
            String loggedAt) {
        this.id = id;
        this.reminderId = reminderId;
        this.date = date;
        this.status = status;
        this.photoData = photoData;
        this.faceVerified = faceVerified;
        this.faceConfidence = faceConfidence;
        this.loggedAt = loggedAt;
    }

    public Map<String, Object> toMap() {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", id);
        map.put("reminderId", reminderId);
        map.put("date", date);
        map.put("status", status);
        map.put("photoData", photoData != null ? photoData : "");
        map.put("faceVerified", faceVerified);
        map.put("faceConfidence", faceConfidence);
        map.put("loggedAt", loggedAt != null ? loggedAt : "");
        return map;
    }

    public static DoseLog fromMap(Map<String, Object> map) {
        return new DoseLog(
                asString(map.get("id")),
                asString(map.get("reminderId")),
                asString(map.get("date")),
                asString(map.get("status")),
                asString(map.get("photoData")),
                asBoolean(map.get("faceVerified")),
                asInt(map.get("faceConfidence")),
                asString(map.get("loggedAt")));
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

    public String getReminderId() {
        return reminderId;
    }

    public void setReminderId(String reminderId) {
        this.reminderId = reminderId;
    }

    public String getDate() {
        return date;
    }

    public void setDate(String date) {
        this.date = date;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getPhotoData() {
        return photoData;
    }

    public void setPhotoData(String photoData) {
        this.photoData = photoData;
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

    public String getLoggedAt() {
        return loggedAt;
    }

    public void setLoggedAt(String loggedAt) {
        this.loggedAt = loggedAt;
    }
}

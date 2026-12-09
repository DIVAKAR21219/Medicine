package com.smartmed.http;

import com.smartmed.service.ReminderService;
import com.smartmed.util.JsonUtil;
import com.smartmed.util.ValidationException;
import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * RESTful API handler mounted at /api/.
 */
public class ApiHandler implements HttpHandler {
    private static final int MAX_BODY_BYTES = 4 * 1024 * 1024;
    private final ReminderService service;
    private final Instant startedAt = Instant.now();

    public ApiHandler(ReminderService service) {
        this.service = service;
    }

    @Override
    public void handle(HttpExchange exchange) throws IOException {
        addCorsHeaders(exchange.getResponseHeaders());
        String method = exchange.getRequestMethod().toUpperCase();

        if ("OPTIONS".equals(method)) {
            exchange.sendResponseHeaders(204, -1);
            exchange.close();
            return;
        }

        String path = exchange.getRequestURI().getPath();
        Map<String, String> query = parseQueryParams(exchange.getRequestURI().getRawQuery());

        try {
            if ("/api/health".equals(path) && "GET".equals(method)) {
                Map<String, Object> stats = service.getStats(null);
                Map<String, Object> health = new LinkedHashMap<>();
                health.put("status", "ok");
                health.put("service", "Smart Medicine Reminder API");
                health.put("startedAt", startedAt.toString());
                health.put("timestamp", Instant.now().toString());
                health.put("totalReminders", stats.get("totalReminders"));
                sendJson(exchange, 200, health);
                return;
            }

            if ("/api/stats".equals(path) && "GET".equals(method)) {
                sendJson(exchange, 200, service.getStats(query.get("date")));
                return;
            }

            if ("/api/export".equals(path) && "GET".equals(method)) {
                Map<String, Object> exported = service.exportAll();
                exchange.getResponseHeaders().set("Content-Disposition", "attachment; filename=\"smart-medicine-backup.json\"");
                sendJson(exchange, 200, exported, true);
                return;
            }

            if ("/api/face-profile".equals(path)) {
                if ("GET".equals(method)) {
                    sendJson(exchange, 200, service.getFaceProfile());
                    return;
                }
                if ("POST".equals(method)) {
                    Map<String, Object> payload = readJsonBody(exchange);
                    sendJson(exchange, 200, service.saveFaceProfile(payload));
                    return;
                }
                if ("DELETE".equals(method)) {
                    service.deleteFaceProfile();
                    Map<String, Object> res = new LinkedHashMap<>();
                    res.put("enrolled", false);
                    sendJson(exchange, 200, res);
                    return;
                }
                sendError(exchange, 405, "Method not allowed.");
                return;
            }

            if ("/api/settings".equals(path)) {
                if ("GET".equals(method)) {
                    sendJson(exchange, 200, service.getSettings());
                    return;
                }
                if ("PUT".equals(method)) {
                    Map<String, Object> payload = readJsonBody(exchange);
                    sendJson(exchange, 200, service.updateSettings(payload));
                    return;
                }
                sendError(exchange, 405, "Method not allowed.");
                return;
            }

            if ("/api/reminders".equals(path)) {
                if ("GET".equals(method)) {
                    Map<String, Object> body = new LinkedHashMap<>();
                    body.put("reminders", service.listReminders(query.get("filter"), query.get("q"), query.get("date")));
                    body.put("stats", service.getStats(query.get("date")));
                    sendJson(exchange, 200, body);
                    return;
                }
                if ("POST".equals(method)) {
                    Map<String, Object> payload = readJsonBody(exchange);
                    Map<String, Object> created = service.createReminder(payload);
                    sendJson(exchange, 201, created);
                    return;
                }
                sendError(exchange, 405, "Method not allowed.");
                return;
            }

            if (path.startsWith("/api/reminders/")) {
                String remainder = path.substring("/api/reminders/".length());
                if (remainder.endsWith("/log")) {
                    String id = decodeSegment(remainder.substring(0, remainder.length() - "/log".length()));
                    if (!"POST".equals(method)) {
                        sendError(exchange, 405, "Method not allowed.");
                        return;
                    }
                    Map<String, Object> payload = readJsonBody(exchange);
                    String date = payload.get("date") == null ? null : String.valueOf(payload.get("date"));
                    Optional<Map<String, Object>> result = service.logDose(id, date, payload);
                    if (result.isEmpty()) {
                        sendError(exchange, 404, "Reminder not found.");
                    } else {
                        sendJson(exchange, 200, result.get());
                    }
                    return;
                }

                if (!remainder.contains("/") && !remainder.isEmpty()) {
                    String id = decodeSegment(remainder);
                    if ("PUT".equals(method)) {
                        Map<String, Object> payload = readJsonBody(exchange);
                        Optional<Map<String, Object>> updated = service.updateReminder(id, payload);
                        if (updated.isEmpty()) {
                            sendError(exchange, 404, "Reminder not found.");
                        } else {
                            sendJson(exchange, 200, updated.get());
                        }
                        return;
                    }
                    if ("DELETE".equals(method)) {
                        boolean deleted = service.deleteReminder(id);
                        if (!deleted) {
                            sendError(exchange, 404, "Reminder not found.");
                        } else {
                            Map<String, Object> res = new LinkedHashMap<>();
                            res.put("deleted", true);
                            res.put("id", id);
                            sendJson(exchange, 200, res);
                        }
                        return;
                    }
                    sendError(exchange, 405, "Method not allowed.");
                    return;
                }
            }

            sendError(exchange, 404, "API endpoint not found.");
        } catch (ValidationException ex) {
            sendError(exchange, 400, ex.getMessage());
        } catch (IllegalArgumentException ex) {
            sendError(exchange, 400, "Invalid request payload: " + ex.getMessage());
        } catch (Exception ex) {
            sendError(exchange, 500, "Internal server error.");
        }
    }

    private static Map<String, Object> readJsonBody(HttpExchange exchange) throws IOException {
        try (InputStream is = exchange.getRequestBody()) {
            byte[] bytes = is.readNBytes(MAX_BODY_BYTES + 1);
            if (bytes.length > MAX_BODY_BYTES) {
                throw new ValidationException("Request body exceeds maximum allowed size.");
            }
            String raw = new String(bytes, StandardCharsets.UTF_8).trim();
            if (raw.isEmpty()) {
                return new LinkedHashMap<>();
            }
            return JsonUtil.parseObject(raw);
        }
    }

    private static void sendJson(HttpExchange exchange, int status, Object payload) throws IOException {
        sendJson(exchange, status, payload, false);
    }

    private static void sendJson(HttpExchange exchange, int status, Object payload, boolean pretty) throws IOException {
        byte[] bytes = JsonUtil.toJson(payload, pretty).getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        exchange.getResponseHeaders().set("Cache-Control", "no-store");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    private static void sendError(HttpExchange exchange, int status, String message) throws IOException {
        Map<String, Object> err = new LinkedHashMap<>();
        err.put("error", message);
        err.put("status", status);
        sendJson(exchange, status, err);
    }

    private static void addCorsHeaders(Headers headers) {
        headers.set("Access-Control-Allow-Origin", "*");
        headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
        headers.set("Access-Control-Allow-Headers", "Content-Type");
    }

    private static Map<String, String> parseQueryParams(String rawQuery) {
        Map<String, String> params = new HashMap<>();
        if (rawQuery == null || rawQuery.isEmpty()) {
            return params;
        }
        for (String pair : rawQuery.split("&")) {
            int idx = pair.indexOf('=');
            if (idx > 0) {
                String key = URLDecoder.decode(pair.substring(0, idx), StandardCharsets.UTF_8);
                String val = URLDecoder.decode(pair.substring(idx + 1), StandardCharsets.UTF_8);
                params.put(key, val);
            }
        }
        return params;
    }

    private static String decodeSegment(String segment) {
        return URLDecoder.decode(segment, StandardCharsets.UTF_8);
    }
}

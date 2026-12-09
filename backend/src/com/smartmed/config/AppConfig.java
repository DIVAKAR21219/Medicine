package com.smartmed.config;

import java.nio.file.Path;
import java.nio.file.Paths;

/**
 * Runtime configuration for the Smart Medicine Reminder server.
 */
public final class AppConfig {
    private final String host;
    private final int port;
    private final Path frontendDir;
    private final Path databaseFile;

    public AppConfig(String host, int port, Path frontendDir, Path databaseFile) {
        this.host = host;
        this.port = port;
        this.frontendDir = frontendDir.toAbsolutePath().normalize();
        this.databaseFile = databaseFile.toAbsolutePath().normalize();
    }

    public static AppConfig fromEnvironment(Path projectRoot) {
        String cloudPort = System.getenv("PORT");
        String defaultHost = (cloudPort != null && !cloudPort.isBlank()) ? "0.0.0.0" : "127.0.0.1";
        String host = System.getenv().getOrDefault("SMARTMED_HOST", defaultHost);
        String rawPort = (cloudPort != null && !cloudPort.isBlank()) ? cloudPort : System.getenv("SMARTMED_PORT");
        int port = parsePort(rawPort, 8080);
        Path frontend = projectRoot.resolve("frontend");
        String customDb = System.getenv("SMARTMED_DATA_FILE");
        Path dbFile = (customDb != null && !customDb.isBlank())
                ? Paths.get(customDb)
                : projectRoot.resolve("data").resolve("database.json");
        return new AppConfig(host, port, frontend, dbFile);
    }

    private static int parsePort(String raw, int fallback) {
        if (raw == null || raw.isBlank()) {
            return fallback;
        }
        try {
            int parsed = Integer.parseInt(raw.trim());
            return (parsed >= 1 && parsed <= 65535) ? parsed : fallback;
        } catch (NumberFormatException ex) {
            return fallback;
        }
    }

    public String getHost() {
        return host;
    }

    public int getPort() {
        return port;
    }

    public Path getFrontendDir() {
        return frontendDir;
    }

    public Path getDatabaseFile() {
        return databaseFile;
    }
}

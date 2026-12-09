package com.smartmed;

import com.smartmed.config.AppConfig;
import com.smartmed.http.ApiHandler;
import com.smartmed.http.StaticFileHandler;
import com.smartmed.repository.FileStoreRepository;
import com.smartmed.service.ReminderService;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.concurrent.Executors;

/**
 * Application entry point for the Smart Medicine Reminder full-stack server.
 */
public final class Main {
    private Main() {
    }

    public static void main(String[] args) throws IOException {
        Path projectRoot = Paths.get("").toAbsolutePath().normalize();
        AppConfig config = AppConfig.fromEnvironment(projectRoot);

        FileStoreRepository repository = new FileStoreRepository(config.getDatabaseFile());
        ReminderService service = new ReminderService(repository);

        HttpServer server = HttpServer.create(new InetSocketAddress(config.getHost(), config.getPort()), 0);
        server.createContext("/api/", new ApiHandler(service));
        server.createContext("/", new StaticFileHandler(config.getFrontendDir()));
        server.setExecutor(Executors.newFixedThreadPool(32));

        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            server.stop(1);
            System.out.println("Smart Medicine Reminder server stopped.");
        }));

        server.start();
        System.out.println("====================================================");
        System.out.println("  Smart Medicine Reminder - Full-Stack Local Server");
        System.out.println("  URL:      http://localhost:" + config.getPort());
        System.out.println("  API:      http://localhost:" + config.getPort() + "/api/health");
        System.out.println("  Frontend: " + config.getFrontendDir());
        System.out.println("  Database: " + config.getDatabaseFile());
        System.out.println("====================================================");
    }
}

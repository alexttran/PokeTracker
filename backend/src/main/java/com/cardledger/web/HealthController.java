package com.cardledger.web;

import java.time.Instant;
import java.util.Map;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Lightweight application health endpoint.
 *
 * <p>Spring Boot Actuator also exposes {@code /actuator/health}; this endpoint is a stable,
 * application-owned entry point that will not change shape as Actuator config evolves.
 */
@RestController
@RequestMapping("/api")
public class HealthController {

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of(
                "status", "UP",
                "service", "cardledger-backend",
                "time", Instant.now().toString());
    }
}

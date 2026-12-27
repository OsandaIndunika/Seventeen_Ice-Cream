package com.seventeen.api_gateway.config;

import org.springframework.beans.factory.annotation.Value;

import org.springframework.cloud.gateway.route.RouteLocator;
import org.springframework.cloud.gateway.route.builder.RouteLocatorBuilder;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class GatewayConfig {

    // =====================================================
    // EXISTING BACKEND ADDRESS
    //
    // Loaded from application.properties.
    //
    // Default:
    //
    // http://localhost:8090
    //
    // Can be overridden using:
    //
    // LEGACY_BACKEND_URL
    // =====================================================

    private final String legacyBackendUrl;

    public GatewayConfig(
            @Value("${app.services.legacy.url}")
            String legacyBackendUrl
    ) {

        this.legacyBackendUrl = legacyBackendUrl;
    }

    // =====================================================
    // APPLICATION API ROUTES
    //
    // During the initial microservices migration,
    // all existing application APIs are forwarded
    // to the original Spring Boot backend.
    //
    // Original request paths are preserved.
    //
    // Existing JWT authentication remains in
    // the original backend.
    //
    // No business logic is implemented here.
    // =====================================================

    @Bean
    public RouteLocator applicationRoutes(
            RouteLocatorBuilder builder
    ) {

        return builder.routes()

                // =========================================
                // LEGACY BACKEND FALLBACK ROUTE
                //
                // Future microservice routes can use
                // a lower order value to take priority
                // over this existing route.
                // =========================================

                .route(

                        "legacy-backend-api",

                        route -> route

                                .order(1000)

                                .path("/api/**")

                                // =========================
                                // CORS RESPONSE HEADERS
                                //
                                // Both the API Gateway and
                                // existing backend may add
                                // CORS response headers.
                                //
                                // Retain the first value
                                // to prevent duplicate
                                // CORS response headers.
                                // =========================

                                .filters(filters -> filters

                                        .dedupeResponseHeader(
                                                "Access-Control-Allow-Origin "
                                                        + "Access-Control-Allow-Credentials",

                                                "RETAIN_FIRST"
                                        )
                                )

                                // =========================
                                // FORWARD ORIGINAL REQUEST
                                //
                                // Preserve request paths,
                                // query parameters,
                                // authorization headers
                                // and request bodies.
                                // =========================

                                .uri(legacyBackendUrl)
                )

                .build();
    }
}
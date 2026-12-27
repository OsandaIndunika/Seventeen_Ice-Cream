package com.seventeen.chatbot_service.config;

import jakarta.servlet.DispatcherType;

import java.util.List;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;

import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;

import org.springframework.security.config.annotation.web.builders.HttpSecurity;

import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;

import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;

import org.springframework.security.config.http.SessionCreationPolicy;

import org.springframework.security.web.SecurityFilterChain;

import org.springframework.security.web.authentication.HttpStatusEntryPoint;

import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

// =====================================================
// CHATBOT SECURITY CONFIGURATION
//
// Seventeen Ice Cream
//
// Provides security for the independent chatbot
// microservice running on port 8091.
//
// PUBLIC FUNCTIONALITY:
//
// - General chatbot conversations.
// - AI-assisted chatbot responses.
// - Deterministic scientific knowledge responses.
// - Ice cream serving calculations.
// - Wholesale catalogue information.
// - Wholesale product selection validation.
// - Actuator health endpoints.
//
// IMPORTANT:
//
// This microservice does not authenticate wholesale
// customers independently.
//
// Actual customer registration, authentication,
// JWT validation, payment processing and order creation
// remain the responsibility of the existing factory
// backend.
//
// Existing public endpoint permissions are preserved.
//
// CORS is enabled for the approved React frontend.
//
// All other endpoints remain denied.
// =====================================================

@Configuration
@EnableWebSecurity
public class ChatbotSecurityConfig {

    // =====================================================
    // FRONTEND CORS CONFIGURATION
    //
    // React + Vite frontend:
    //
    // http://localhost:5173
    //
    // Independent chatbot microservice:
    //
    // http://localhost:8091
    //
    // Only the approved frontend origins are permitted.
    //
    // No wildcard origins.
    // =====================================================

    private static final String FRONTEND_ORIGIN =
            "http://localhost:5173";

    // =====================================================
    // EXISTING EXPLICIT CHATBOT AUTHENTICATION MANAGER
    //
    // Spring Boot may automatically create a default
    // in-memory user account when no AuthenticationManager,
    // AuthenticationProvider or UserDetailsService is
    // explicitly configured.
    //
    // The chatbot microservice does not require its own
    // local username/password authentication system.
    //
    // Therefore, this AuthenticationManager deliberately
    // rejects all local authentication attempts.
    //
    // Benefits:
    //
    // - Prevents automatic default user creation.
    // - Prevents generated development passwords.
    // - Does not introduce hardcoded credentials.
    // - Does not create an additional customer account.
    // - Does not authenticate wholesale customers locally.
    //
    // Public permitAll endpoints remain accessible
    // because they do not require authentication.
    //
    // The main factory backend's AuthenticationManager
    // and JWT authentication remain unaffected because
    // it is a separate application.
    // =====================================================

    @Bean
    public AuthenticationManager chatbotAuthenticationManager() {

        return authentication -> {

            throw new BadCredentialsException(
                    "Local authentication is not supported "
                    + "by the chatbot service."
            );
        };
    }

    // =====================================================
    // NEW: CHATBOT CORS CONFIGURATION SOURCE
    //
    // Resolves browser communication between:
    //
    // Frontend:
    // http://localhost:5173
    //
    // Chatbot backend:
    // http://localhost:8091
    //
    // Chrome sends OPTIONS preflight requests before
    // cross-origin JSON POST requests.
    //
    // Previously, these requests were rejected with:
    //
    // HTTP 401 Unauthorized
    //
    // This configuration allows the browser to complete
    // its CORS preflight before sending the actual
    // chatbot POST request.
    //
    // Existing endpoint authorization remains unchanged.
    // =====================================================

    @Bean
    public CorsConfigurationSource chatbotCorsConfigurationSource() {

        CorsConfiguration configuration =
                new CorsConfiguration();

        // =============================================
        // ALLOWED FRONTEND ORIGINS
        //
        // Allow requests from the existing React
        // application running through Vite.
        //
        // 127.0.0.1 is included for local development
        // when the frontend is opened using that address.
        //
        // No wildcard origin is permitted.
        // =============================================

        configuration.setAllowedOrigins(
                List.of(
                        FRONTEND_ORIGIN,
                        "http://127.0.0.1:5173"
                )
        );

        // =============================================
        // ALLOWED HTTP METHODS
        //
        // POST:
        //
        // - Chatbot messages.
        // - Product selection validation.
        //
        // OPTIONS:
        //
        // - Browser CORS preflight requests.
        //
        // No additional application methods are exposed.
        // =============================================

        configuration.setAllowedMethods(
                List.of(
                        "POST",
                        "OPTIONS"
                )
        );

        // =============================================
        // ALLOWED REQUEST HEADERS
        //
        // Content-Type:
        // JSON request bodies.
        //
        // Accept:
        // JSON response format.
        //
        // Authorization:
        // Allows the existing frontend API wrapper
        // to include this header if necessary.
        //
        // Allowing the Authorization header does not
        // authenticate customers inside this service.
        //
        // Actual customer authentication remains
        // handled by the main factory backend.
        // =============================================

        configuration.setAllowedHeaders(
                List.of(
                        "Content-Type",
                        "Accept",
                        "Authorization"
                )
        );

        // =============================================
        // DISABLE CREDENTIAL-BASED CORS
        //
        // The chatbot microservice does not require:
        //
        // - Browser authentication cookies.
        // - Session-based authentication.
        // - Cross-origin credential sharing.
        //
        // Existing stateless authentication behavior
        // is preserved.
        // =============================================

        configuration.setAllowCredentials(false);

        // =============================================
        // PREFLIGHT CACHE DURATION
        //
        // Allow browsers to cache successful CORS
        // preflight responses for 3600 seconds.
        //
        // This reduces repeated OPTIONS requests.
        // =============================================

        configuration.setMaxAge(3600L);

        // =============================================
        // REGISTER CHATBOT CORS CONFIGURATION
        //
        // CORS applies only to the two existing public
        // chatbot endpoints.
        //
        // Other application paths and actuator endpoints
        // are not given additional CORS permissions.
        // =============================================

        UrlBasedCorsConfigurationSource source =
                new UrlBasedCorsConfigurationSource();

        source.registerCorsConfiguration(
                "/api/public/chatbot/message",
                configuration
        );

        source.registerCorsConfiguration(
                "/api/public/chatbot/validate-selection",
                configuration
        );

        return source;
    }

    // =====================================================
    // CHATBOT SECURITY FILTER CHAIN
    //
    // Existing public method signature preserved.
    //
    // Responsibilities:
    //
    // - Stateless REST API security.
    // - Browser CORS support.
    // - Public endpoint authorization.
    // - Protection against unintended endpoint exposure.
    // - Explicit rejection of local authentication.
    // - Preservation of Spring Security response headers.
    // =====================================================

    @Bean
    public SecurityFilterChain chatbotSecurityFilterChain(
            HttpSecurity http
    ) throws Exception {

        http

                // =========================================
                // EXISTING AUTHENTICATION MANAGER
                //
                // Use the chatbot-specific
                // AuthenticationManager.
                //
                // No generated username or password.
                // No local authentication provider.
                //
                // Real wholesale customer authentication
                // is handled by the main factory backend.
                // =========================================

                .authenticationManager(
                        chatbotAuthenticationManager()
                )

                // =========================================
                // NEW: ENABLE CORS
                //
                // Process browser CORS requests before
                // the existing authorization rules.
                //
                // Uses only the explicitly configured
                // chatbot CORS configuration source.
                //
                // Resolves the previous 401 error caused
                // by browser OPTIONS preflight requests.
                // =========================================

                .cors(cors ->

                        cors.configurationSource(
                                chatbotCorsConfigurationSource()
                        )
                )

                // =========================================
                // STATELESS REST API SECURITY
                //
                // The chatbot service does not use
                // session-based customer authentication.
                //
                // Existing CSRF configuration preserved.
                //
                // This configuration is intended only
                // for the current public informational
                // and product-validation REST endpoints.
                // =========================================

                .csrf(
                        AbstractHttpConfigurer::disable
                )

                // =========================================
                // DISABLE FORM-BASED LOGIN
                //
                // No generated Spring Security login page.
                // =========================================

                .formLogin(
                        AbstractHttpConfigurer::disable
                )

                // =========================================
                // DISABLE HTTP BASIC AUTHENTICATION
                //
                // No local username/password
                // authentication through HTTP headers.
                // =========================================

                .httpBasic(
                        AbstractHttpConfigurer::disable
                )

                // =========================================
                // DISABLE LOCAL LOGOUT
                //
                // No chatbot authentication session
                // needs to be terminated.
                // =========================================

                .logout(
                        AbstractHttpConfigurer::disable
                )

                // =========================================
                // DISABLE REQUEST CACHING
                //
                // Unauthorized requests must not be
                // saved for a subsequent login session.
                // =========================================

                .requestCache(
                        AbstractHttpConfigurer::disable
                )

                // =========================================
                // STATELESS SESSION MANAGEMENT
                //
                // Spring Security must not create or
                // use HTTP sessions for authentication.
                // =========================================

                .sessionManagement(session ->

                        session.sessionCreationPolicy(
                                SessionCreationPolicy.STATELESS
                        )
                )

                // =========================================
                // AUTHORIZATION RULES
                //
                // Only explicitly approved public
                // endpoints are accessible.
                //
                // Authorization rules are evaluated
                // in their declared order.
                // =========================================

                .authorizeHttpRequests(auth -> auth

                        // =================================
                        // ALLOW SPRING ERROR DISPATCHES
                        //
                        // Preserves existing exception
                        // handling and validation responses.
                        //
                        // Examples:
                        //
                        // - HTTP 400 validation errors.
                        // - Invalid request bodies.
                        // - Unsupported language errors.
                        //
                        // This does not make direct client
                        // requests to /error publicly
                        // accessible.
                        // =================================

                        .dispatcherTypeMatchers(
                                DispatcherType.ERROR
                        )
                        .permitAll()

                        // =================================
                        // NEW: ALLOW CHATBOT OPTIONS REQUESTS
                        //
                        // Required for browser preflight
                        // communication with the public
                        // chatbot endpoints.
                        //
                        // OPTIONS permissions are limited
                        // to the two existing endpoints.
                        //
                        // Do not allow all OPTIONS requests
                        // across the entire application.
                        //
                        // CORS validation remains enforced.
                        // =================================

                        .requestMatchers(

                                HttpMethod.OPTIONS,

                                "/api/public/chatbot/message",

                                "/api/public/chatbot/validate-selection"
                        )
                        .permitAll()

                        // =================================
                        // ACTUATOR HEALTH ENDPOINTS
                        //
                        // Required for:
                        //
                        // - Local development testing.
                        // - Docker health checks.
                        // - Kubernetes liveness probes.
                        // - Kubernetes readiness probes.
                        //
                        // Only the explicitly listed
                        // GET health endpoints are public.
                        //
                        // Other actuator endpoints remain
                        // denied by default.
                        // =================================

                        .requestMatchers(

                                HttpMethod.GET,

                                "/actuator/health",

                                "/actuator/health/liveness",

                                "/actuator/health/readiness"
                        )
                        .permitAll()

                        // =================================
                        // PUBLIC CHATBOT MESSAGE ENDPOINT
                        //
                        // POST /api/public/chatbot/message
                        //
                        // Supports:
                        //
                        // - Product enquiries.
                        // - Price enquiries.
                        // - Product selection preparation.
                        // - Scientific explanations.
                        // - Serving calculations.
                        // - Celebration planning.
                        // - English, Sinhala and Tamil.
                        // - Ollama AI assistance.
                        //
                        // No wholesale login is required
                        // for informational assistance.
                        //
                        // Actual authenticated order
                        // submission remains separate.
                        // =================================

                        .requestMatchers(

                                HttpMethod.POST,

                                "/api/public/chatbot/message"
                        )
                        .permitAll()

                        // =================================
                        // PUBLIC PRODUCT SELECTION VALIDATION
                        //
                        // POST
                        // /api/public/chatbot/validate-selection
                        //
                        // Validates:
                        //
                        // - Product identifiers.
                        // - Product flavours.
                        // - Product quantities.
                        // - Current wholesale prices.
                        // - Wholesale minimum quantities.
                        //
                        // This endpoint does not create
                        // an actual wholesale order.
                        //
                        // No payments are processed through
                        // this public validation endpoint.
                        // =================================

                        .requestMatchers(

                                HttpMethod.POST,

                                "/api/public/chatbot/validate-selection"
                        )
                        .permitAll()

                        // =================================
                        // DENY ALL OTHER ENDPOINTS
                        //
                        // Examples:
                        //
                        // /actuator/env
                        // /actuator/beans
                        // /actuator/configprops
                        // /actuator/mappings
                        // /actuator/loggers
                        // /actuator/shutdown
                        // /actuator/heapdump
                        //
                        // Unknown API routes and unsupported
                        // HTTP methods remain denied.
                        //
                        // Do not replace this with:
                        //
                        // .anyRequest().permitAll()
                        //
                        // Future endpoints must be
                        // explicitly reviewed and authorized.
                        // =================================

                        .anyRequest()
                        .denyAll()
                )

                // =========================================
                // AUTHENTICATION EXCEPTION HANDLING
                //
                // Return HTTP 401 for unauthenticated
                // requests to restricted endpoints.
                //
                // Never redirect API clients to an HTML
                // login page.
                //
                // Existing DTO validation errors remain
                // handled by the current controller and
                // exception handling configuration.
                //
                // Existing access-denied behavior for
                // authenticated requests is preserved.
                // =========================================

                .exceptionHandling(exception ->

                        exception.authenticationEntryPoint(

                                new HttpStatusEntryPoint(
                                        HttpStatus.UNAUTHORIZED
                                )
                        )
                );

        // =============================================
        // BUILD SECURITY FILTER CHAIN
        //
        // Default Spring Security headers remain enabled.
        // =============================================

        return http.build();
    }
}
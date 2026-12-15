package com.seventeen.project.config;

import com.seventeen.project.security.JwtAuthenticationFilter;
import com.seventeen.project.security.MandatoryPasswordChangeFilter;

import jakarta.servlet.DispatcherType;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    @Autowired
    private JwtAuthenticationFilter jwtAuthenticationFilter;

    @Autowired
    private MandatoryPasswordChangeFilter
            mandatoryPasswordChangeFilter;

    // ==========================================
    // SECURITY FILTER CHAIN
    //
    // Existing role permissions preserved.
    //
    // UPDATED:
    //
    // Spring Boot Actuator health endpoints
    // support unauthenticated health monitoring.
    //
    // Required for future microservices,
    // API Gateway monitoring and Docker
    // container health checks.
    //
    // Only the three explicitly authorized
    // health endpoints are publicly accessible.
    //
    // All other Actuator endpoints are denied.
    //
    // Shared manual shop locations are available
    // to all authorized DELIVERY_PERSON accounts,
    // regardless of the selected delivery vehicle.
    //
    // Existing shop registration functionality
    // remains unchanged.
    //
    // All unrelated endpoint permissions remain
    // unchanged.
    // ==========================================

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http
    ) throws Exception {

        http

            // ==================================
            // STATELESS JWT AUTHENTICATION
            // ==================================

            .csrf(csrf -> csrf.disable())

            .cors(cors ->
                cors.configurationSource(
                    corsConfigurationSource()
                )
            )

            .sessionManagement(session ->
                session.sessionCreationPolicy(
                    SessionCreationPolicy.STATELESS
                )
            )

            // ==================================
            // EXISTING AUTHENTICATION AND
            // AUTHORIZATION ERRORS
            // ==================================

            .exceptionHandling(exception -> exception

                .authenticationEntryPoint(
                    (request, response, authException) -> {

                        response.setStatus(
                            HttpStatus.UNAUTHORIZED.value()
                        );

                        response.setContentType(
                            "application/json"
                        );

                        response.getWriter().write(
                            "{\"error\":\"Unauthorized\"," +
                            "\"message\":\"Authentication required\"}"
                        );
                    }
                )

                .accessDeniedHandler(
                    (request, response, accessDeniedException) -> {

                        response.setStatus(
                            HttpStatus.FORBIDDEN.value()
                        );

                        response.setContentType(
                            "application/json"
                        );

                        response.getWriter().write(
                            "{\"error\":\"Forbidden\"," +
                            "\"message\":\"You do not have permission to access this resource\"}"
                        );
                    }
                )
            )

            // ==================================
            // ENDPOINT AUTHORIZATION
            // ==================================

            .authorizeHttpRequests(auth -> auth

                // ==============================
                // INTERNAL ERROR DISPATCH
                // ==============================

                .dispatcherTypeMatchers(
                    DispatcherType.ERROR
                )
                .permitAll()

                // ==============================
                // CORS PREFLIGHT REQUESTS
                // ==============================

                .requestMatchers(
                    HttpMethod.OPTIONS,
                    "/**"
                )
                .permitAll()

                // ==========================================
                // NEW: MICROSERVICES HEALTH MONITORING
                //
                // Spring Boot Actuator endpoints.
                //
                // Allow health monitoring without requiring
                // a JWT token or an authenticated user.
                //
                // Supported endpoints:
                //
                // GET /actuator/health
                //
                // Overall application health, including
                // configured database health indicators.
                //
                // GET /actuator/health/liveness
                //
                // Checks whether the application process
                // is alive.
                //
                // GET /actuator/health/readiness
                //
                // Checks whether the application is ready
                // to receive requests, including database
                // connectivity when configured.
                //
                // Supports:
                //
                // - Local PostgreSQL.
                // - Supabase PostgreSQL.
                // - Future API Gateway monitoring.
                // - Docker container health checks.
                // - Future microservices monitoring.
                //
                // No business endpoint permissions
                // are modified.
                //
                // Must remain before the general
                // /actuator/** deny rule.
                // ==========================================

                .requestMatchers(
                    HttpMethod.GET,
                    "/actuator/health",
                    "/actuator/health/liveness",
                    "/actuator/health/readiness"
                )
                .permitAll()

                // ==========================================
                // NEW: PROTECT OTHER ACTUATOR ENDPOINTS
                //
                // Do not expose internal application
                // configuration or sensitive information.
                //
                // Examples:
                //
                // /actuator/env
                // /actuator/beans
                // /actuator/configprops
                // /actuator/metrics
                // /actuator/mappings
                // /actuator/loggers
                // /actuator/heapdump
                // /actuator/threaddump
                // /actuator/shutdown
                //
                // Only the three GET health endpoints
                // authorized above remain accessible.
                //
                // Existing global OPTIONS and ERROR
                // dispatch permissions remain unchanged.
                // ==========================================

                .requestMatchers(
                    "/actuator",
                    "/actuator/**"
                )
                .denyAll()

                // ==============================
                // PUBLIC AUTHENTICATION ENDPOINTS
                // ==============================

                .requestMatchers(
                    HttpMethod.POST,
                    "/api/auth/login",
                    "/api/auth/register",
                    "/api/auth/wholesale/register"
                )
                .permitAll()

                // ==============================
                // EXISTING PUBLIC WHOLESALE
                // FLAVOUR PRICES
                // ==============================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/public/wholesale-prices"
                )
                .permitAll()

                // Prevent public price modifications.

                .requestMatchers(
                    "/api/public/wholesale-prices",
                    "/api/public/wholesale-prices/**"
                )
                .denyAll()

                // ==============================
                // EXISTING PUBLIC HOMEPAGE
                // OFFER BANNERS
                // ==============================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/public/banners",
                    "/api/public/banners/*/image"
                )
                .permitAll()

                // Public banner API remains read-only.

                .requestMatchers(
                    "/api/public/banners",
                    "/api/public/banners/**"
                )
                .denyAll()

                // ==============================
                // EXISTING AUTHENTICATED
                // WHOLESALE PRICE API
                // ==============================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/wholesale/prices"
                )
                .authenticated()

                // ==============================
                // ADMIN-ONLY WHOLESALE
                // PRICE MODIFICATION
                // ==============================

                .requestMatchers(
                    HttpMethod.PUT,
                    "/api/wholesale/prices"
                )
                .hasRole("ADMIN")

                // Block unlisted wholesale price operations.

                .requestMatchers(
                    "/api/wholesale/prices"
                )
                .denyAll()

                // ==============================
                // BLOCK DISCONTINUED
                // IOT SORTING DEVICE
                // ==============================

                .requestMatchers(
                    "/api/sorting/device",
                    "/api/sorting/device/**"
                )
                .denyAll()

                // ==============================
                // EXISTING FINGERPRINT
                // DEVICE ENDPOINTS
                //
                // Device authentication remains
                // inside the controller.
                // ==============================

                .requestMatchers(
                    "/api/fingerprint/device/**"
                )
                .permitAll()

                // ==============================
                // EXISTING EMPLOYEE REMOVAL
                // ENDPOINTS
                // ==============================

                .requestMatchers(
                    HttpMethod.DELETE,
                    "/api/fingerprint/manager/employees/*"
                )
                .hasAnyRole(
                    "ADMIN",
                    "FACTORY_MANAGER"
                )

                .requestMatchers(
                    HttpMethod.POST,
                    "/api/fingerprint/manager/employees/*/remove"
                )
                .hasAnyRole(
                    "ADMIN",
                    "FACTORY_MANAGER"
                )

                // ==============================
                // EMPLOYEE ATTENDANCE REGISTER
                // AND OUTLET MANAGER SHIFT REPORTING
                // ==============================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/fingerprint/manager/attendance",
                    "/api/fingerprint/manager/outlet-shifts"
                )
                .hasAnyRole(
                    "ADMIN",
                    "FACTORY_MANAGER"
                )

                // ==============================
                // EXISTING FINGERPRINT
                // MANAGER ENDPOINTS
                // ==============================

                .requestMatchers(
                    "/api/fingerprint/manager",
                    "/api/fingerprint/manager/**"
                )
                .hasAnyRole(
                    "ADMIN",
                    "FACTORY_MANAGER"
                )

                // Remaining fingerprint management endpoints.

                .requestMatchers(
                    "/api/fingerprint",
                    "/api/fingerprint/**"
                )
                .hasAnyRole(
                    "ADMIN",
                    "FACTORY_MANAGER"
                )

                // ==============================
                // EXISTING EMPLOYEE
                // LUNCH MANAGEMENT
                // ==============================

                .requestMatchers(
                    "/api/employee/lunch/**"
                )
                .hasAnyRole(
                    "EMPLOYEE",
                    "ADMIN",
                    "FACTORY_MANAGER",
                    "SALES_MANAGER",
                    "DELIVERY_PERSON"
                )

                .requestMatchers(
                    "/api/factory-manager/lunch/**"
                )
                .hasAnyRole(
                    "ADMIN",
                    "FACTORY_MANAGER"
                )

                // ==============================
                // EXISTING EMPLOYEE
                // LEAVE MANAGEMENT
                // ==============================

                .requestMatchers(
                    "/api/employee/leaves/**"
                )
                .hasRole("EMPLOYEE")

                .requestMatchers(
                    "/api/factory-manager/leaves/**"
                )
                .hasRole("FACTORY_MANAGER")

                // ==============================
                // EMPLOYEE PASSWORD MANAGEMENT
                // ==============================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/employee/password/status"
                )
                .hasRole("EMPLOYEE")

                // Mandatory and voluntary password changes.

                .requestMatchers(
                    HttpMethod.POST,
                    "/api/employee/password/change"
                )
                .hasRole("EMPLOYEE")

                // Block unlisted password management operations.

                .requestMatchers(
                    "/api/employee/password",
                    "/api/employee/password/**"
                )
                .denyAll()

                // ==============================
                // EXISTING FACTORY MANAGER
                // EMPLOYEE PASSWORD RESET
                // ==============================

                .requestMatchers(
                    HttpMethod.POST,
                    "/api/factory-manager/employee-passwords/*/reset"
                )
                .hasRole("FACTORY_MANAGER")

                .requestMatchers(
                    "/api/factory-manager/employee-passwords",
                    "/api/factory-manager/employee-passwords/**"
                )
                .denyAll()

                // ==============================
                // EXISTING EMPLOYEE PAYROLL
                //
                // Original role permissions preserved.
                // ==============================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/employee/me/payroll"
                )
                .hasAnyRole(
                    "EMPLOYEE",
                    "ADMIN",
                    "FACTORY_MANAGER",
                    "SALES_MANAGER",
                    "DELIVERY_PERSON"
                )

                // ==============================
                // EXISTING FACTORY MANAGER
                // PAYROLL MANAGEMENT
                // ==============================

                // Load active employees for payroll.

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/payroll/employees"
                )
                .hasRole("FACTORY_MANAGER")

                // View monthly payroll records.

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/payroll/factory-manager",
                    "/api/payroll/factory-manager/**",
                    "/api/payroll/manager",
                    "/api/payroll/manager/**"
                )
                .hasRole("FACTORY_MANAGER")

                // Calculate employee salary preview.

                .requestMatchers(
                    HttpMethod.POST,
                    "/api/payroll/preview/**"
                )
                .hasRole("FACTORY_MANAGER")

                // Generate pending payroll draft.

                .requestMatchers(
                    HttpMethod.POST,
                    "/api/payroll/draft/**"
                )
                .hasRole("FACTORY_MANAGER")

                // Verify and approve payroll.

                .requestMatchers(
                    HttpMethod.POST,
                    "/api/payroll/approve/**"
                )
                .hasRole("FACTORY_MANAGER")

                // Admin can only view the payroll summary.

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/payroll/admin/summary"
                )
                .hasRole("ADMIN")

                // Block other Admin payroll operations.

                .requestMatchers(
                    "/api/payroll/admin/**"
                )
                .denyAll()

                // Block unlisted payroll endpoints.

                .requestMatchers(
                    "/api/payroll/**"
                )
                .denyAll()

                // ==========================================
                // EXISTING ADMIN READ-ONLY
                // COOLROOM STOCK OVERVIEW
                // ==========================================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/admin/coolroom-stock",
                    "/api/admin/coolroom-stock/coolrooms"
                )
                .hasRole("ADMIN")

                // Keep Admin Coolroom Stock Overview read-only.

                .requestMatchers(
                    "/api/admin/coolroom-stock",
                    "/api/admin/coolroom-stock/**"
                )
                .denyAll()

                // ==========================================
                // BLOCK PREVIOUS FACTORY MANAGER
                // COOLROOM STOCK OVERVIEW API
                //
                // Independent Factory Manager delivery
                // coolroom stock access remains unchanged.
                // ==========================================

                .requestMatchers(
                    "/api/factory-manager/coolroom-stock",
                    "/api/factory-manager/coolroom-stock/**"
                )
                .denyAll()

                // ==============================
                // EXISTING LEGACY FACTORY
                // MANAGER COOLROOM API
                //
                // Read-only backward compatibility.
                // ==============================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/factory-manager/coolrooms",
                    "/api/factory-manager/coolrooms/*/inventory",
                    "/api/factory-manager/coolrooms/products",
                    "/api/factory-manager/coolrooms/batches",
                    "/api/factory-manager/coolrooms/history"
                )
                .hasRole("FACTORY_MANAGER")

                // Block modifications through the
                // legacy read-only coolroom API.

                .requestMatchers(
                    "/api/factory-manager/coolrooms",
                    "/api/factory-manager/coolrooms/**"
                )
                .denyAll()

                // ==============================
                // EXISTING FACTORY MANAGER
                // DELIVERY STOCK
                // ==============================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/factory-manager/delivery/vehicles"
                )
                .hasRole("FACTORY_MANAGER")

                // Get original vehicle inventory.

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/factory-manager/delivery/inventory"
                )
                .hasRole("FACTORY_MANAGER")

                // Get available factory coolroom stock.

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/factory-manager/delivery/coolroom-stock"
                )
                .hasRole("FACTORY_MANAGER")

                // Get low stock alerts.

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/factory-manager/delivery/low-stock"
                )
                .hasRole("FACTORY_MANAGER")

                // Transfer coolroom stock to delivery vehicles.

                .requestMatchers(
                    HttpMethod.POST,
                    "/api/factory-manager/delivery/transfers"
                )
                .hasRole("FACTORY_MANAGER")

                // Get vehicle stock transfer history.

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/factory-manager/delivery/transfers"
                )
                .hasRole("FACTORY_MANAGER")

                // Protect remaining Factory Manager
                // delivery endpoints.

                .requestMatchers(
                    "/api/factory-manager/delivery",
                    "/api/factory-manager/delivery/**"
                )
                .hasRole("FACTORY_MANAGER")

                // ==============================
                // EXISTING ADMIN PRICE MANAGEMENT
                // ==============================

                .requestMatchers(
                    "/api/admin/prices",
                    "/api/admin/prices/**"
                )
                .hasRole("ADMIN")

                // ==========================================
                // EXISTING FACTORY MANAGER
                // OFFER BANNER MANAGEMENT
                //
                // Must remain before /api/admin/**.
                // ==========================================

                .requestMatchers(
                    "/api/admin/banners",
                    "/api/admin/banners/**"
                )
                .hasRole("FACTORY_MANAGER")

                // ==============================
                // EXISTING ADMIN SALES MONITORING
                //
                // Read-only recorded sales and customer
                // cash collection reports.
                // ==============================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/admin/sales-monitoring",
                    "/api/admin/sales-monitoring/**"
                )
                .hasRole("ADMIN")

                // Block sales monitoring modifications.

                .requestMatchers(
                    "/api/admin/sales-monitoring",
                    "/api/admin/sales-monitoring/**"
                )
                .denyAll()

                // ==========================================
                // EXISTING ADMIN DAILY CASH SETTLEMENT
                // ==========================================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/admin/cash-settlements/dashboard",
                    "/api/admin/cash-settlements/summary",
                    "/api/admin/cash-settlements/sources",
                    "/api/admin/cash-settlements/pending",
                    "/api/admin/cash-settlements/history",
                    "/api/admin/cash-settlements/{settlementId:[0-9]+}"
                )
                .hasRole("ADMIN")

                // ==========================================
                // EXISTING ADMIN PHYSICAL CASH CONFIRMATION
                //
                // Supports full and partial handovers,
                // shortages and excess cash.
                // ==========================================

                .requestMatchers(
                    HttpMethod.POST,
                    "/api/admin/cash-settlements/confirm"
                )
                .hasRole("ADMIN")

                // ==========================================
                // EXISTING ADMIN CASH SETTLEMENT REVERSAL
                //
                // Audited reversal.
                // Original receipts remain in history.
                // ==========================================

                .requestMatchers(
                    HttpMethod.POST,
                    "/api/admin/cash-settlements/{settlementId:[0-9]+}/void"
                )
                .hasRole("ADMIN")

                // Block unlisted cash settlement operations.

                .requestMatchers(
                    "/api/admin/cash-settlements",
                    "/api/admin/cash-settlements/**"
                )
                .denyAll()

                // ==========================================
                // EXISTING ADMIN LIVE VEHICLE TRACKING
                // ==========================================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/admin/vehicle-tracking/locations",
                    "/api/admin/vehicle-tracking/vehicles/*",
                    "/api/admin/vehicle-tracking/summary"
                )
                .hasRole("ADMIN")

                // Keep Admin vehicle tracking read-only.

                .requestMatchers(
                    "/api/admin/vehicle-tracking",
                    "/api/admin/vehicle-tracking/**"
                )
                .denyAll()

                // ==============================
                // EXISTING ADMIN RAW
                // MATERIAL PURCHASE
                // ==============================

                .requestMatchers(
                    "/api/admin/raw-materials",
                    "/api/admin/raw-materials/**"
                )
                .hasRole("ADMIN")

                // ==============================
                // EXISTING ADMIN BATCH
                // NUMBER MANAGEMENT
                // ==============================

                .requestMatchers(
                    "/api/admin/production",
                    "/api/admin/production/**"
                )
                .hasRole("ADMIN")

                // ==========================================
                // EXISTING FACTORY MANAGER
                // COOLROOM MANAGEMENT
                //
                // Must remain before /api/admin/**.
                // ==========================================

                .requestMatchers(
                    "/api/admin/coolrooms",
                    "/api/admin/coolrooms/**"
                )
                .hasRole("FACTORY_MANAGER")

                // ==============================
                // EXISTING ADMIN MANUAL
                // PRODUCT ALLOCATION
                // ==============================

                .requestMatchers(
                    "/api/admin/sorting",
                    "/api/admin/sorting/**"
                )
                .hasRole("ADMIN")

                // ==============================
                // EXISTING WHOLESALE
                // CUSTOMER PROFILE
                // ==============================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/wholesale/profile"
                )
                .hasRole("WHOLESALE")

                // ==============================
                // EXISTING WHOLESALE
                // ORDER CREATION
                // ==============================

                .requestMatchers(
                    HttpMethod.POST,
                    "/api/wholesale/orders"
                )
                .hasRole("WHOLESALE")

                // ==============================
                // EXISTING WHOLESALE
                // CUSTOMER ORDERS
                // ==============================

                .requestMatchers(
                    "/api/wholesale/orders",
                    "/api/wholesale/orders/**"
                )
                .hasRole("WHOLESALE")

                // ==============================
                // EXISTING WHOLESALE
                // CUSTOMER PAYMENTS
                // ==============================

                .requestMatchers(
                    "/api/wholesale/payments/**"
                )
                .hasRole("WHOLESALE")

                // ==============================
                // EXISTING ADMIN
                // WHOLESALE MANAGEMENT
                // ==============================

                .requestMatchers(
                    "/api/admin/wholesale/**"
                )
                .hasRole("ADMIN")

                // ==============================
                // EXISTING SALES MANAGER
                // VEHICLE AUTHORIZATION
                // ==============================

                .requestMatchers(
                    "/api/sales/vehicles",
                    "/api/sales/vehicles/**"
                )
                .hasRole("SALES_MANAGER")

                // ==============================
                // EXISTING AUTOMATIC DIRECT SALES
                // PAYMENT INVOICE LISTING
                // ==============================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/sales/bills/direct-invoices"
                )
                .hasRole("SALES_MANAGER")

                // Keep the direct invoice listing read-only.

                .requestMatchers(
                    "/api/sales/bills/direct-invoices"
                )
                .denyAll()

                // ==========================================
                // EXISTING SALES MANAGER
                // SAVED INVOICE HISTORY
                // ==========================================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/sales/bills/history",
                    "/api/sales/bills/history/**"
                )
                .hasRole("SALES_MANAGER")

                // Keep saved invoice history read-only.

                .requestMatchers(
                    "/api/sales/bills/history",
                    "/api/sales/bills/history/**"
                )
                .denyAll()

                // ==========================================
                // EXISTING SALES MANAGER DAILY REPORTS
                // ==========================================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/sales/reports",
                    "/api/sales/reports/**"
                )
                .hasRole("SALES_MANAGER")

                // Block sales report modifications.

                .requestMatchers(
                    "/api/sales/reports",
                    "/api/sales/reports/**"
                )
                .denyAll()

                // ==========================================
                // EXISTING SALES BILLING AND
                // DIRECT SALES PAYMENT ENDPOINTS
                //
                // Billing, inventory deductions,
                // cash collections, credit collections,
                // bank slips and cheques remain unchanged.
                // ==========================================

                .requestMatchers(
                    "/api/sales/bills",
                    "/api/sales/bills/**"
                )
                .hasRole("SALES_MANAGER")

                // ==============================
                // EXISTING SALES MANAGER ENDPOINTS
                //
                // Wholesale payments, product returns,
                // billing and outlet supply preserved.
                // ==============================

                .requestMatchers(
                    "/api/sales/payments/**",
                    "/api/sales/billing/**",
                    "/api/sales/returns/**",
                    "/api/sales/outlet-supply/**"
                )
                .hasRole("SALES_MANAGER")

                // ==========================================
                // EXISTING OUTLET MANAGER
                // SAVED INVOICE HISTORY
                //
                // GET /api/outlet/pos/invoices
                //
                // GET /api/outlet/pos/invoices/{saleId}
                //
                // Invoice details remain available
                // for viewing and PDF generation.
                //
                // Existing ownership validation remains
                // inside the invoice service.
                //
                // Must remain before /api/outlet/pos/**.
                // ==========================================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/outlet/pos/invoices",
                    "/api/outlet/pos/invoices/{saleId:[0-9]+}"
                )
                .hasRole("OUTLET_MANAGER")

                // ==========================================
                // KEEP OUTLET INVOICE HISTORY READ-ONLY
                //
                // Existing POST /api/outlet/pos/sales
                // remains available independently.
                // ==========================================

                .requestMatchers(
                    "/api/outlet/pos/invoices",
                    "/api/outlet/pos/invoices/**"
                )
                .denyAll()

                // ==========================================
                // EXISTING OUTLET MANAGER DAILY REPORT
                //
                // Cash-only daily retail sales reporting.
                //
                // Business date: Asia/Colombo.
                // ==========================================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/outlet/pos/daily-report"
                )
                .hasRole("OUTLET_MANAGER")

                // Keep the existing daily report read-only.

                .requestMatchers(
                    "/api/outlet/pos/daily-report",
                    "/api/outlet/pos/daily-report/**"
                )
                .denyAll()

                // ==========================================
                // EXISTING OUTLET MANAGER
                // ADVANCED SALES REPORTS
                //
                // Supported reports:
                //
                // - Sales dashboard.
                // - Sales summary.
                // - Daily sales.
                // - Best-selling products.
                // - Authorized outlet information.
                //
                // Product categories:
                //
                // ALL
                // PACKAGED
                // SERVING
                //
                // Ranking methods:
                //
                // QUANTITY
                // REVENUE
                //
                // Existing outlet ownership validation
                // remains inside the reporting service.
                // ==========================================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/outlet/pos/reports/dashboard",
                    "/api/outlet/pos/reports/summary",
                    "/api/outlet/pos/reports/daily-sales",
                    "/api/outlet/pos/reports/best-selling-products",
                    "/api/outlet/pos/reports/outlet"
                )
                .hasRole("OUTLET_MANAGER")

                // ==========================================
                // KEEP ADVANCED OUTLET REPORTS READ-ONLY
                //
                // Must remain before /api/outlet/pos/**.
                // ==========================================

                .requestMatchers(
                    "/api/outlet/pos/reports",
                    "/api/outlet/pos/reports/**"
                )
                .denyAll()

                // ==============================
                // EXISTING OUTLET MANAGER
                // ENDPOINTS
                //
                // Existing operations preserved:
                //
                // - Freezer inventory.
                // - Batch-wise freezer inventory.
                // - Packaged retail products.
                // - Cone and waffle serving options.
                // - Creating retail sales.
                // - CASH-only retail payments.
                // - Existing receipt-key validation.
                // - Stock transfers.
                // - Outlet stock supply.
                // - Outlet Manager work shifts.
                // ==============================

                .requestMatchers(
                    "/api/outlet/pos/**",
                    "/api/outlet/shifts/**",
                    "/api/outlet/supply/**"
                )
                .hasRole("OUTLET_MANAGER")

                // ==========================================
                // NEW: SHARED DELIVERY PERSON SHOP LOCATIONS
                //
                // Controller:
                //
                // DeliveryShopVisitController.java
                //
                // Database:
                //
                // public.delivery_person_shop_visits
                //
                // Frontend:
                //
                // DeliveryShopVisits.jsx
                //
                // Supported endpoint:
                //
                // GET /api/delivery/shop-visits
                //
                // All authorized delivery persons
                // can retrieve previously registered
                // manual shop locations.
                //
                // Shop visibility is independent of:
                //
                // 1. Current delivery person user ID.
                //
                // 2. Original delivery person user ID.
                //
                // 3. Current selected delivery vehicle.
                //
                // 4. Original registration vehicle.
                //
                // Both delivery vehicles:
                //
                // LA-2398
                // LA-2099
                //
                // can access the shared shop locations.
                //
                // IMPORTANT:
                //
                // The controller still verifies:
                //
                // - Authenticated JWT principal.
                // - DELIVERY_PERSON role.
                // - Enabled delivery person account.
                //
                // Shared retrieval does not grant access
                // to unauthenticated users or other roles.
                //
                // Original registration information
                // remains unchanged in PostgreSQL.
                //
                // Must remain before the general
                // /api/delivery/** authorization rule.
                // ==========================================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/delivery/shop-visits"
                )
                .hasRole("DELIVERY_PERSON")

                // ==========================================
                // NEW: MANUAL SHOP VISIT REGISTRATION
                //
                // POST /api/delivery/shop-visits
                //
                // Authorized role:
                //
                // DELIVERY_PERSON
                //
                // Existing registration fields:
                //
                // - Shop name.
                // - Shop address.
                // - Contact person.
                // - Phone number.
                // - Latitude.
                // - Longitude.
                // - Vehicle number.
                // - Visit notes.
                //
                // The original delivery person user ID
                // is obtained from the authenticated
                // principal by the controller.
                //
                // Newly registered shop locations
                // become available to other authorized
                // delivery persons after refreshing.
                //
                // No wholesale order is created.
                //
                // No vehicle stock is modified.
                //
                // Existing vehicle-specific wholesale
                // order assignment remains unchanged.
                // ==========================================

                .requestMatchers(
                    HttpMethod.POST,
                    "/api/delivery/shop-visits"
                )
                .hasRole("DELIVERY_PERSON")

                // ==========================================
                // NEW: BLOCK UNSUPPORTED SHOP VISIT OPERATIONS
                //
                // Currently supported:
                //
                // GET  /api/delivery/shop-visits
                // POST /api/delivery/shop-visits
                //
                // Prevent unlisted operations:
                //
                // - PUT
                // - PATCH
                // - DELETE
                // - Unlisted nested shop visit endpoints.
                //
                // Existing saved shop records cannot
                // be edited or deleted through this API.
                //
                // CORS OPTIONS requests remain permitted
                // by the earlier preflight rule.
                //
                // Must remain before /api/delivery/**.
                // ==========================================

                .requestMatchers(
                    "/api/delivery/shop-visits",
                    "/api/delivery/shop-visits/**"
                )
                .denyAll()

                // ==========================================
                // EXISTING DELIVERY PERSON ENDPOINTS
                //
                // Existing functionality preserved:
                //
                // - Delivery vehicle selection.
                // - Selected vehicle retrieval.
                // - Changing delivery vehicle.
                // - GPS location transmission.
                // - Wholesale order claiming.
                // - Delivery status updates.
                // - Ordered product sizes.
                // - Wholesale shop location retrieval.
                //
                // Shared manual shop visits are
                // authorized explicitly above.
                //
                // Wholesale orders remain associated
                // with their existing assigned vehicles.
                //
                // No ADMIN or SALES_MANAGER permission
                // is added to Delivery Person endpoints.
                // ==========================================

                .requestMatchers(
                    "/api/delivery/**"
                )
                .hasRole("DELIVERY_PERSON")

                // ==========================================
                // EXISTING GENERAL ADMIN ENDPOINTS
                //
                // All remaining administrative
                // endpoints remain ADMIN-only.
                //
                // Factory Manager exceptions:
                //
                // /api/admin/banners/**
                // /api/admin/coolrooms/**
                //
                // Specific restrictions remain above
                // this general matcher.
                // ==========================================

                .requestMatchers(
                    "/api/admin/**"
                )
                .hasRole("ADMIN")

                // ==============================
                // ALL REMAINING ENDPOINTS
                // ==============================

                .anyRequest().authenticated()
            )

            // ==================================
            // JWT AUTHENTICATION FILTER
            //
            // Existing filter order preserved.
            // ==================================

            .addFilterBefore(
                jwtAuthenticationFilter,
                UsernamePasswordAuthenticationFilter.class
            )

            // ==================================
            // MANDATORY PASSWORD CHANGE FILTER
            //
            // Existing employee password
            // enforcement remains unchanged.
            // ==================================

            .addFilterAfter(
                mandatoryPasswordChangeFilter,
                JwtAuthenticationFilter.class
            )

            // ==================================
            // DISABLE DEFAULT LOGIN METHODS
            // ==================================

            .formLogin(form -> form.disable())

            .httpBasic(basic -> basic.disable());

        return http.build();
    }

    // ==========================================
    // EXISTING CORS CONFIGURATION
    //
    // React frontend:
    //
    // http://localhost:5173
    //
    // Existing allowed methods already support
    // shared manual shop retrieval and registration.
    //
    // No additional CORS configuration required.
    // ==========================================

    @Bean
    public CorsConfigurationSource
        corsConfigurationSource() {

        CorsConfiguration configuration =
            new CorsConfiguration();

        configuration.setAllowedOrigins(
            List.of(
                "http://localhost:5173"
            )
        );

        configuration.setAllowedMethods(
            List.of(
                "GET",
                "POST",
                "PUT",
                "PATCH",
                "DELETE",
                "OPTIONS"
            )
        );

        configuration.setAllowedHeaders(
            List.of(
                "Authorization",
                "Content-Type",
                "Accept",
                "X-Delivery-Shift",
                "X-Device-Id",
                "X-Device-Key"
            )
        );

        configuration.setAllowCredentials(true);

        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source =
            new UrlBasedCorsConfigurationSource();

        source.registerCorsConfiguration(
            "/**",
            configuration
        );

        return source;
    }

    // ==========================================
    // EXISTING PASSWORD ENCODER
    // ==========================================

    @Bean
    public PasswordEncoder passwordEncoder() {

        return new BCryptPasswordEncoder();
    }

    // ==========================================
    // EXISTING AUTHENTICATION MANAGER
    // ==========================================

    @Bean
    public AuthenticationManager authenticationManager(
            AuthenticationConfiguration configuration
    ) throws Exception {

        return configuration.getAuthenticationManager();
    }

    // ==========================================
    // DISABLE AUTOMATIC JWT FILTER REGISTRATION
    //
    // Prevent duplicate execution outside
    // the Spring Security filter chain.
    // ==========================================

    @Bean
    public FilterRegistrationBean<JwtAuthenticationFilter>
            jwtAuthenticationFilterRegistration(
                JwtAuthenticationFilter filter
    ) {

        FilterRegistrationBean<JwtAuthenticationFilter>
            registration =
                new FilterRegistrationBean<>(filter);

        registration.setEnabled(false);

        return registration;
    }

    // ==========================================
    // DISABLE AUTOMATIC MANDATORY PASSWORD
    // CHANGE FILTER REGISTRATION
    //
    // Preserve existing password change
    // behavior and filter ordering.
    // ==========================================

    @Bean
    public FilterRegistrationBean<MandatoryPasswordChangeFilter>
            mandatoryPasswordChangeFilterRegistration(
                MandatoryPasswordChangeFilter filter
    ) {

        FilterRegistrationBean<MandatoryPasswordChangeFilter>
            registration =
                new FilterRegistrationBean<>(filter);

        registration.setEnabled(false);

        return registration;
    }
}
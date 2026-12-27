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

    // ==========================================
    // EXISTING SECURITY FILTERS
    // ==========================================

    @Autowired
    private JwtAuthenticationFilter jwtAuthenticationFilter;

    @Autowired
    private MandatoryPasswordChangeFilter
            mandatoryPasswordChangeFilter;

    // ==========================================
    // SECURITY FILTER CHAIN
    //
    // All existing role permissions preserved.
    //
    // UPDATED:
    //
    // Admin-only combined cheque payment history:
    //
    // GET /api/admin/payment-proofs/all-cheques
    //
    // Includes:
    //
    // - Wholesale cheque payments.
    // - Direct sales cheque payments.
    // - Confirmed cheque payment history.
    // - Pending and approved cheques.
    // - Cheque clearance reminders.
    // - Confirmation review alerts.
    //
    // Existing direct sales reminder endpoint:
    //
    // GET /api/admin/payment-proofs/cheque-reminders
    //
    // Both endpoints remain read-only.
    //
    // Existing payment proof, approval, rejection
    // and clearance operations remain unchanged.
    //
    // No automatic cheque clearance.
    // No automatic payment confirmation.
    // No automatic invoice balance changes.
    //
    // All existing chatbot checkout, attendance,
    // payroll, lunch, leave, outlet POS, stock
    // and delivery permissions preserved.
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
                // EXISTING MICROSERVICES HEALTH MONITORING
                //
                // PostgreSQL, Supabase, API Gateway
                // and Docker health checks.
                // ==========================================

                .requestMatchers(
                    HttpMethod.GET,
                    "/actuator/health",
                    "/actuator/health/liveness",
                    "/actuator/health/readiness"
                )
                .permitAll()

                // ==========================================
                // PROTECT OTHER ACTUATOR ENDPOINTS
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
                //
                // Outlet Manager is not added here.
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

                // ==========================================
                // EXISTING EMPLOYEE PERSONAL PAYROLL
                //
                // Employee ownership validation remains
                // inside the existing payroll service.
                // ==========================================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/employee/me/payroll"
                )
                .hasAnyRole(
                    "EMPLOYEE",
                    "ADMIN",
                    "FACTORY_MANAGER",
                    "SALES_MANAGER",
                    "DELIVERY_PERSON",
                    "OUTLET_MANAGER"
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
                // NEW: ADMIN COMBINED CHEQUE PAYMENT HISTORY
                //
                // GET /api/admin/payment-proofs/all-cheques
                //
                // Controller:
                //
                // AdminChequeController.java
                //
                // Existing payment sources:
                //
                // WHOLESALE:
                // public.wholesale_payment_records
                //
                // DIRECT_SALES:
                // public.sales_bill_payment_proofs
                //
                // The endpoint retrieves complete cheque
                // payment history from both sources.
                //
                // Includes:
                //
                // - Pending Admin approval.
                // - Approved awaiting clearance.
                // - Confirmed payments.
                // - Rejected payments.
                // - Other existing payment statuses.
                // - Actual vehicle registration numbers.
                // - Actual recorded cheque dates.
                // - Upcoming clearance reminders.
                // - Due today and overdue reminders.
                // - Confirmation review alerts.
                //
                // Only authenticated ADMIN users have
                // permission to retrieve this information.
                //
                // No cheque records are created or modified.
                //
                // Must remain before /api/admin/**.
                // ==========================================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/admin/payment-proofs/all-cheques"
                )
                .hasRole("ADMIN")

                // ==========================================
                // NEW: KEEP COMBINED CHEQUE HISTORY READ-ONLY
                //
                // Block unsupported HTTP operations on
                // the exact combined cheque endpoint
                // and its descendants.
                //
                // POST
                // PUT
                // PATCH
                // DELETE
                //
                // Existing global OPTIONS permission
                // remains available for CORS preflight.
                //
                // Do not deny the complete
                // /api/admin/payment-proofs/** namespace.
                //
                // Existing payment operations must
                // remain available.
                // ==========================================

                .requestMatchers(
                    "/api/admin/payment-proofs/all-cheques",
                    "/api/admin/payment-proofs/all-cheques/**"
                )
                .denyAll()

                // ==========================================
                // EXISTING ADMIN CHEQUE CLEARANCE REMINDERS
                //
                // GET /api/admin/payment-proofs/cheque-reminders
                //
                // This existing endpoint remains available
                // for backward compatibility.
                //
                // Existing direct sales cheque records are
                // retrieved from:
                //
                // public.sales_bill_payment_proofs
                //
                // Reminder categories:
                //
                // - DUE_TODAY
                // - OVERDUE
                // - UPCOMING
                // - UNKNOWN
                //
                // Existing payment statuses remain unchanged.
                //
                // SALES_MANAGER, FACTORY_MANAGER,
                // OUTLET_MANAGER, DELIVERY_PERSON,
                // EMPLOYEE and WHOLESALE users cannot
                // access this Admin endpoint.
                //
                // Must remain before /api/admin/**.
                // ==========================================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/admin/payment-proofs/cheque-reminders"
                )
                .hasRole("ADMIN")

                // ==========================================
                // KEEP ADMIN CHEQUE REMINDERS READ-ONLY
                //
                // Existing proof retrieval, approval,
                // rejection and actual bank clearance
                // operations are not affected.
                // ==========================================

                .requestMatchers(
                    "/api/admin/payment-proofs/cheque-reminders",
                    "/api/admin/payment-proofs/cheque-reminders/**"
                )
                .denyAll()

                // ==========================================
                // EXISTING ADMIN CUSTOMER PURCHASE MANAGEMENT
                //
                // Wholesale and Sales Manager customer
                // purchases, shop histories, original
                // prices and batch traceability.
                // ==========================================

                .requestMatchers(
                    HttpMethod.GET,

                    "/api/admin/customer-purchases",

                    "/api/admin/customer-purchases/dashboard",

                    "/api/admin/customer-purchases/shops",

                    "/api/admin/customer-purchases/shops/{source}/{shopKey}",

                    "/api/admin/customer-purchases/shops/{source}/{shopKey}/purchases",

                    "/api/admin/customer-purchases/{source}/{purchaseId:[0-9]+}",

                    "/api/admin/customer-purchases/purchases/{source}/{purchaseId:[0-9]+}"
                )
                .hasRole("ADMIN")

                // ==========================================
                // KEEP ADMIN CUSTOMER PURCHASE MANAGEMENT
                // READ-ONLY
                // ==========================================

                .requestMatchers(
                    "/api/admin/customer-purchases",
                    "/api/admin/customer-purchases/**"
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
                // ==========================================

                .requestMatchers(
                    HttpMethod.POST,
                    "/api/admin/cash-settlements/confirm"
                )
                .hasRole("ADMIN")

                // ==========================================
                // EXISTING ADMIN CASH SETTLEMENT REVERSAL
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

                // ==========================================
                // EXISTING WHOLESALE CHATBOT CHECKOUT CONTEXT
                //
                // Only authenticated WHOLESALE customers
                // may retrieve their own checkout context.
                // ==========================================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/wholesale/checkout/context"
                )
                .hasRole("WHOLESALE")

                // ==========================================
                // EXISTING WHOLESALE CHATBOT ORDER QUOTATION
                //
                // Backend remains responsible for:
                //
                // - Customer eligibility.
                // - Product/flavour validation.
                // - Minimum quantities.
                // - Current catalogue prices.
                // - Delivery information.
                // - Payment method eligibility.
                // - Planned credit cash amount.
                //
                // Quotation generation does not create
                // or confirm an order.
                // ==========================================

                .requestMatchers(
                    HttpMethod.POST,
                    "/api/wholesale/checkout/quote"
                )
                .hasRole("WHOLESALE")

                // ==========================================
                // EXISTING WHOLESALE CHATBOT ORDER CONFIRMATION
                //
                // Existing quotation ownership, expiry,
                // pricing and duplicate order validation
                // remain inside backend services.
                //
                // Order status: PLACED
                // Payment status: PENDING
                //
                // No automatic payment confirmation.
                // No automatic cheque clearance.
                // ==========================================

                .requestMatchers(
                    HttpMethod.POST,
                    "/api/wholesale/checkout/confirm"
                )
                .hasRole("WHOLESALE")

                // ==========================================
                // PROTECT UNLISTED WHOLESALE
                // CHECKOUT OPERATIONS
                // ==========================================

                .requestMatchers(
                    "/api/wholesale/checkout",
                    "/api/wholesale/checkout/**"
                )
                .denyAll()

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
                //
                // Payment validation remains inside
                // WholesalePaymentService.
                // ==============================

                .requestMatchers(
                    "/api/wholesale/payments/**"
                )
                .hasRole("WHOLESALE")

                // ==========================================
                // EXISTING WHOLESALE CUSTOMER
                // INVOICE MANAGEMENT
                //
                // Customer ownership validation remains
                // inside the existing invoice service.
                // ==========================================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/wholesale/invoices",
                    "/api/wholesale/invoices/summary",
                    "/api/wholesale/invoices/{orderId:[0-9]+}"
                )
                .hasRole("WHOLESALE")

                // ==========================================
                // KEEP WHOLESALE INVOICES READ-ONLY
                // ==========================================

                .requestMatchers(
                    "/api/wholesale/invoices",
                    "/api/wholesale/invoices/**"
                )
                .denyAll()

                // ==============================
                // EXISTING ADMIN
                // WHOLESALE MANAGEMENT
                //
                // Cheque and bank transfer
                // management permissions preserved.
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
                // Existing Sales Manager cheque submission
                // remains available.
                //
                // Cheque amount, cheque number, issuing bank,
                // cheque date and proof submission continue
                // through existing endpoints.
                //
                // Sales Managers cannot access either
                // Admin-only cheque history endpoint.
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
                // sales billing and outlet supply.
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
                // ==========================================

                .requestMatchers(
                    "/api/outlet/pos/invoices",
                    "/api/outlet/pos/invoices/**"
                )
                .denyAll()

                // ==========================================
                // EXISTING OUTLET MANAGER DAILY REPORT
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
                // Freezer inventory.
                // Batch-wise freezer inventory.
                // Packaged retail products.
                // Cone and waffle serving options.
                // Retail sales.
                // Cash payments.
                // Stock transfers.
                // Outlet stock supply.
                // Outlet Manager shifts.
                // ==============================

                .requestMatchers(
                    "/api/outlet/pos/**",
                    "/api/outlet/shifts/**",
                    "/api/outlet/supply/**"
                )
                .hasRole("OUTLET_MANAGER")

                // ==========================================
                // EXISTING DELIVERY PERSON
                // SELECTED VEHICLE RETRIEVAL
                // ==========================================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/delivery/vehicles/selected"
                )
                .hasRole("DELIVERY_PERSON")

                // ==========================================
                // EXISTING DELIVERY PERSON
                // LIVE VEHICLE GPS LOCATION UPDATES
                // ==========================================

                .requestMatchers(
                    HttpMethod.POST,
                    "/api/delivery/vehicles/location"
                )
                .hasRole("DELIVERY_PERSON")

                // ==========================================
                // EXISTING SHARED DELIVERY PERSON
                // SHOP LOCATIONS
                // ==========================================

                .requestMatchers(
                    HttpMethod.GET,
                    "/api/delivery/shop-visits"
                )
                .hasRole("DELIVERY_PERSON")

                // ==========================================
                // EXISTING MANUAL SHOP VISIT REGISTRATION
                // ==========================================

                .requestMatchers(
                    HttpMethod.POST,
                    "/api/delivery/shop-visits"
                )
                .hasRole("DELIVERY_PERSON")

                // ==========================================
                // BLOCK UNSUPPORTED SHOP VISIT OPERATIONS
                // ==========================================

                .requestMatchers(
                    "/api/delivery/shop-visits",
                    "/api/delivery/shop-visits/**"
                )
                .denyAll()

                // ==========================================
                // EXISTING DELIVERY PERSON ENDPOINTS
                //
                // Vehicle selection.
                // Selected vehicle retrieval.
                // Clearing vehicle selection.
                // GPS transmission.
                // Wholesale order claiming.
                // Delivery status updates.
                // Ordered product sizes.
                // Wholesale shop locations.
                // ==========================================

                .requestMatchers(
                    "/api/delivery/**"
                )
                .hasRole("DELIVERY_PERSON")

                // ==========================================
                // EXISTING GENERAL ADMIN ENDPOINTS
                //
                // All existing Admin-specific restrictions
                // remain in their original order.
                //
                // Existing Admin operations preserved:
                //
                // - Wholesale cheque payments.
                // - Direct sales payments.
                // - Bank transfer verification.
                // - Payment proof retrieval.
                // - Cheque approval.
                // - Cheque rejection.
                // - Manual bank clearance confirmation.
                //
                // Combined cheque history and reminder
                // permissions appear above this matcher.
                //
                // IMPORTANT:
                //
                // Do not move this matcher above the
                // specific read-only endpoint rules.
                // ==========================================

                .requestMatchers(
                    "/api/admin/**"
                )
                .hasRole("ADMIN")

                // ==============================
                // ALL REMAINING ENDPOINTS
                //
                // Existing authenticated fallback.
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
            // Existing employee password enforcement
            // remains unchanged.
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
    // Combined Admin cheque payments and
    // reminder endpoints use the existing:
    //
    // GET
    // OPTIONS
    // Authorization
    // Accept
    //
    // No additional CORS origins or headers
    // are required for the existing frontend.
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
package com.seventeen.project.service;

import com.seventeen.project.dto.SalesReportDto.*;
import com.seventeen.project.repository.SalesReportRepository;

import java.math.BigDecimal;
import java.math.RoundingMode;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SalesReportService {

    // ==========================================
    // REPORT CONFIGURATION
    // ==========================================

    private static final ZoneId BUSINESS_ZONE =
        ZoneId.of("Asia/Colombo");

    private static final String CURRENCY =
        "LKR";

    private static final int MAX_REPORT_DAYS =
        366;

    private static final int DEFAULT_RECENT_LIMIT =
        20;

    private static final int MAX_RECENT_LIMIT =
        100;

    private static final int BEST_SELLING_LIMIT =
        10;

    // ==========================================
    // REPOSITORY
    // ==========================================

    private final SalesReportRepository repository;

    public SalesReportService(
        SalesReportRepository repository
    ) {

        this.repository = repository;
    }

    // ==========================================
    // ERROR HELPERS
    // ==========================================

    private ResponseStatusException bad(
        String message
    ) {

        return new ResponseStatusException(

            HttpStatus.BAD_REQUEST,

            message
        );
    }

    private ResponseStatusException forbidden(
        String message
    ) {

        return new ResponseStatusException(

            HttpStatus.FORBIDDEN,

            message
        );
    }

    // ==========================================
    // AUTHENTICATED SALES MANAGER
    //
    // The manager's account ID is resolved
    // from the authenticated email.
    //
    // Never accept manager ID from the
    // frontend request.
    // ==========================================

    private long authenticatedSalesManagerId(
        String email
    ) {

        if (

            email == null ||

            email.isBlank()

        ) {

            throw new ResponseStatusException(

                HttpStatus.UNAUTHORIZED,

                "Please sign in again"
            );
        }

        List<Long> ids =

            repository.findSalesManagerIds(

                email.trim()
            );

        if (ids.size() != 1) {

            throw forbidden(

                "An enabled Sales Manager " +

                "account is required"
            );
        }

        return ids.get(0);
    }

    // ==========================================
    // INTERNAL VALIDATED DATE RANGE
    // ==========================================

    private record ReportDateRange(

        LocalDate fromDate,

        LocalDate toDate

    ) {}

    // ==========================================
    // VALIDATE REPORT DATE RANGE
    //
    // No date supplied:
    // Today's Sri Lanka business date.
    //
    // Only fromDate supplied:
    // Report for that single day.
    //
    // Only toDate supplied:
    // Report for that single day.
    //
    // Both supplied:
    // Inclusive date range.
    //
    // Maximum 366 days.
    // ==========================================

    private ReportDateRange validateDateRange(

        LocalDate fromDate,

        LocalDate toDate

    ) {

        LocalDate today =

            LocalDate.now(
                BUSINESS_ZONE
            );

        LocalDate start;

        LocalDate end;

        if (

            fromDate == null &&

            toDate == null

        ) {

            start = today;

            end = today;

        } else if (fromDate == null) {

            start = toDate;

            end = toDate;

        } else if (toDate == null) {

            start = fromDate;

            end = fromDate;

        } else {

            start = fromDate;

            end = toDate;
        }

        if (start.isAfter(end)) {

            throw bad(

                "Report start date cannot " +

                "be after the end date"
            );
        }

        if (

            start.isAfter(today) ||

            end.isAfter(today)

        ) {

            throw bad(

                "Report dates cannot be " +

                "in the future"
            );
        }

        long numberOfDays =

            ChronoUnit.DAYS.between(

                start,

                end

            ) + 1;

        if (numberOfDays > MAX_REPORT_DAYS) {

            throw bad(

                "Select a report period of " +

                MAX_REPORT_DAYS +

                " days or fewer"
            );
        }

        return new ReportDateRange(

            start,

            end
        );
    }

    // ==========================================
    // VALIDATE RECENT INVOICE LIMIT
    // ==========================================

    private int validateRecentLimit(

        Integer recentLimit

    ) {

        int limit =

            recentLimit == null

                ? DEFAULT_RECENT_LIMIT

                : recentLimit;

        if (

            limit < 1 ||

            limit > MAX_RECENT_LIMIT

        ) {

            throw bad(

                "Recent invoice limit must be " +

                "between 1 and " +

                MAX_RECENT_LIMIT
            );
        }

        return limit;
    }

    // ==========================================
    // VALIDATE HISTORICAL VEHICLE ACCESS
    //
    // null vehicleId:
    //
    // Include all authorized historical
    // vehicle records.
    //
    // Specific vehicleId:
    //
    // Must belong to an authorized historical
    // sales session, owned invoice or confirmed
    // cash collection.
    //
    // Individual SQL queries continue enforcing
    // manager-level ownership restrictions.
    // ==========================================

    private String validateVehicleAccess(

        Long vehicleId,

        List<VehicleOption> vehicles

    ) {

        if (vehicleId == null) {

            return "All Authorized Vehicles";
        }

        if (vehicleId <= 0) {

            throw bad(

                "Invalid vehicle ID"
            );
        }

        return vehicles.stream()

            .filter(

                vehicle ->

                    vehicle.vehicleId() ==

                    vehicleId.longValue()
            )

            .findFirst()

            .map(

                vehicle ->

                    vehicle.vehicleNumber() == null

                        ? "Vehicle " + vehicleId

                        : vehicle.vehicleNumber()
            )

            .orElseThrow(

                () -> forbidden(

                    "You are not authorized " +

                    "to view reports for this vehicle"
                )
            );
    }

    // ==========================================
    // MONEY HELPERS
    //
    // BigDecimal is used for all financial
    // calculations.
    //
    // Avoid floating-point rounding errors.
    // ==========================================

    private BigDecimal money(

        BigDecimal value

    ) {

        return value == null

            ? BigDecimal.ZERO

            : value;
    }

    private BigDecimal average(

        BigDecimal total,

        long count

    ) {

        if (count <= 0) {

            return BigDecimal.ZERO.setScale(2);
        }

        return money(total).divide(

            BigDecimal.valueOf(count),

            2,

            RoundingMode.HALF_UP
        );
    }

    // ==========================================
    // INTERNAL FINANCIAL EVENT ACCUMULATOR
    //
    // Separate sales and collections.
    //
    // Used for:
    //
    // Daily reports
    // Hourly reports
    // Vehicle-wise reports
    //
    // Never add a cash collection to
    // sales revenue.
    // ==========================================

    private static final class ReportTotals {

        private long invoiceCount = 0;

        private long deliveredOrders = 0;

        private BigDecimal directSales =
            BigDecimal.ZERO;

        private BigDecimal wholesaleSales =
            BigDecimal.ZERO;

        private BigDecimal directCash =
            BigDecimal.ZERO;

        private BigDecimal wholesaleCash =
            BigDecimal.ZERO;

        private BigDecimal bankTransfers =
            BigDecimal.ZERO;

        private BigDecimal cheques =
            BigDecimal.ZERO;

        private void add(

            ReportEvent event

        ) {

            BigDecimal amount =

                event.amount() == null

                    ? BigDecimal.ZERO

                    : event.amount();

            switch (event.eventType()) {

                case "DIRECT_SALE" -> {

                    directSales =

                        directSales.add(amount);

                    invoiceCount +=

                        event.eventCount();
                }

                case "WHOLESALE_SALE" -> {

                    wholesaleSales =

                        wholesaleSales.add(amount);

                    deliveredOrders +=

                        event.eventCount();
                }

                case "DIRECT_CASH" -> {

                    directCash =

                        directCash.add(amount);
                }

                case "WHOLESALE_CASH" -> {

                    wholesaleCash =

                        wholesaleCash.add(amount);
                }

                case "BANK_TRANSFER" -> {

                    bankTransfers =

                        bankTransfers.add(amount);
                }

                case "CHEQUE" -> {

                    cheques =

                        cheques.add(amount);
                }

                default -> throw new IllegalStateException(

                    "Unsupported sales report event: " +

                    event.eventType()
                );
            }
        }

        private BigDecimal totalSales() {

            return directSales.add(

                wholesaleSales
            );
        }

        private BigDecimal totalCash() {

            return directCash.add(

                wholesaleCash
            );
        }
    }

    // ==========================================
    // 1. BUILD DAILY SALES PERFORMANCE
    //
    // Include every date in the selected
    // date range, including zero-sales days.
    //
    // Useful for continuous chart rendering.
    // ==========================================

    private List<DailySalesRow> buildDailySales(

        LocalDate fromDate,

        LocalDate toDate,

        List<ReportEvent> events

    ) {

        Map<LocalDate, ReportTotals> totals =

            new LinkedHashMap<>();

        // Prepare every business date.

        for (

            LocalDate date = fromDate;

            !date.isAfter(toDate);

            date = date.plusDays(1)

        ) {

            totals.put(

                date,

                new ReportTotals()
            );
        }

        // Apply actual recorded events.

        for (ReportEvent event : events) {

            ReportTotals daily =

                totals.get(
                    event.date()
                );

            if (daily != null) {

                daily.add(event);
            }
        }

        List<DailySalesRow> result =

            new ArrayList<>();

        for (

            Map.Entry<LocalDate, ReportTotals>
                entry : totals.entrySet()

        ) {

            ReportTotals value =

                entry.getValue();

            result.add(

                new DailySalesRow(

                    entry.getKey(),

                    value.invoiceCount,

                    value.deliveredOrders,

                    value.directSales,

                    value.wholesaleSales,

                    value.totalSales(),

                    value.totalCash(),

                    value.bankTransfers,

                    value.cheques
                )
            );
        }

        return result;
    }

    // ==========================================
    // 2. BUILD HOURLY SALES PERFORMANCE
    //
    // Includes all 24 hours:
    //
    // 00:00 - 23:00
    //
    // For a selected multi-day range,
    // equivalent hours are combined.
    // ==========================================

    private List<HourlySalesRow> buildHourlySales(

        List<ReportEvent> events

    ) {

        ReportTotals[] totals =

            new ReportTotals[24];

        for (

            int hour = 0;

            hour < 24;

            hour++

        ) {

            totals[hour] =

                new ReportTotals();
        }

        for (ReportEvent event : events) {

            int hour = event.hour();

            if (

                hour >= 0 &&

                hour < 24

            ) {

                totals[hour].add(event);
            }
        }

        List<HourlySalesRow> result =

            new ArrayList<>();

        for (

            int hour = 0;

            hour < 24;

            hour++

        ) {

            ReportTotals value =

                totals[hour];

            String hourLabel =

                String.format(

                    Locale.ROOT,

                    "%02d:00",

                    hour
                );

            result.add(

                new HourlySalesRow(

                    hour,

                    hourLabel,

                    value.invoiceCount,

                    value.directSales,

                    value.wholesaleSales,

                    value.totalSales(),

                    value.totalCash()
                )
            );
        }

        return result;
    }

    // ==========================================
    // 3. BUILD VEHICLE-WISE SALES REPORT
    //
    // Include authorized vehicles even if
    // no sales occurred in selected dates.
    //
    // Vehicle records are never attributed
    // to a manager solely from current
    // vehicle selection.
    // ==========================================

    private List<VehicleSalesRow> buildVehicleSales(

        Long selectedVehicleId,

        List<VehicleOption> authorizedVehicles,

        List<ReportEvent> events

    ) {

        Map<Long, ReportTotals> totals =

            new LinkedHashMap<>();

        Map<Long, String> vehicleNames =

            new LinkedHashMap<>();

        for (

            VehicleOption vehicle :

            authorizedVehicles

        ) {

            if (

                selectedVehicleId != null &&

                !Objects.equals(

                    selectedVehicleId,

                    vehicle.vehicleId()

                )

            ) {

                continue;
            }

            totals.put(

                vehicle.vehicleId(),

                new ReportTotals()
            );

            vehicleNames.put(

                vehicle.vehicleId(),

                vehicle.vehicleNumber()
            );
        }

        // Include events associated with
        // historical or missing vehicle details.

        for (ReportEvent event : events) {

            Long id =

                event.vehicleId();

            ReportTotals vehicleTotals =

                totals.computeIfAbsent(

                    id,

                    ignored -> new ReportTotals()
                );

            vehicleTotals.add(event);

            if (

                !vehicleNames.containsKey(id) ||

                vehicleNames.get(id) == null

            ) {

                vehicleNames.put(

                    id,

                    event.vehicleNumber()
                );
            }
        }

        List<VehicleSalesRow> result =

            new ArrayList<>();

        for (

            Map.Entry<Long, ReportTotals>
                entry : totals.entrySet()

        ) {

            Long id =

                entry.getKey();

            ReportTotals value =

                entry.getValue();

            String vehicleNumber =

                vehicleNames.get(id);

            if (

                vehicleNumber == null ||

                vehicleNumber.isBlank()

            ) {

                vehicleNumber =

                    id == null

                        ? "Unspecified Vehicle"

                        : "Vehicle " + id;
            }

            result.add(

                new VehicleSalesRow(

                    id,

                    vehicleNumber,

                    value.invoiceCount,

                    value.deliveredOrders,

                    value.directSales,

                    value.wholesaleSales,

                    value.totalSales(),

                    value.totalCash(),

                    value.bankTransfers,

                    value.cheques
                )
            );
        }

        result.sort(

            Comparator

                .comparing(

                    VehicleSalesRow::totalSales,

                    Comparator.reverseOrder()
                )

                .thenComparing(

                    VehicleSalesRow::vehicleNumber
                )
        );

        return result;
    }

    // ==========================================
    // 4. BEST-SELLING DIRECT SALES PRODUCTS
    //
    // Ranked by quantity sold.
    //
    // Revenue is used as a tie-breaker.
    //
    // Returns the top 10 product variants.
    // ==========================================

    private List<ProductSalesRow>
        buildBestSellingProducts(

            List<ProductSalesRow> products

        ) {

        return products.stream()

            .sorted(

                Comparator

                    .comparingLong(

                        ProductSalesRow::quantitySold
                    )

                    .reversed()

                    .thenComparing(

                        ProductSalesRow::totalSales,

                        Comparator.reverseOrder()
                    )

                    .thenComparing(

                        ProductSalesRow::productId,

                        Comparator.nullsLast(

                            Comparator.naturalOrder()
                        )
                    )

                    .thenComparing(

                        ProductSalesRow::flavour,

                        Comparator.nullsLast(

                            Comparator.naturalOrder()
                        )
                    )
            )

            .limit(BEST_SELLING_LIMIT)

            .toList();
    }

    // ==========================================
    // 5. BUILD FINANCIAL SUMMARY
    //
    // Direct invoice revenue:
    // Original invoice amounts.
    //
    // Wholesale revenue:
    // Completed attributed wholesale deliveries.
    //
    // Cash:
    // Actual confirmed physical cash events.
    //
    // Non-cash:
    // Confirmed direct bank/cheque events.
    //
    // Outstanding invoice balance:
    // Current balance of invoices created
    // in selected report period.
    //
    // Sales revenue does not include payment
    // collections a second time.
    // ==========================================

    private SalesSummary buildSummary(

        DirectInvoiceSummary direct,

        PaymentSummary payments,

        WholesaleSummary wholesale

    ) {

        BigDecimal directSales =

            money(
                direct.totalSalesAmount()
            );

        BigDecimal wholesaleSales =

            money(
                wholesale.deliveredSalesAmount()
            );

        BigDecimal totalSales =

            directSales.add(
                wholesaleSales
            );

        return new SalesSummary(

            direct.totalInvoices(),

            direct.paidInvoices(),

            direct.partialInvoices(),

            direct.pendingInvoices(),

            direct.unitsSold(),

            directSales,

            wholesaleSales,

            totalSales,

            average(

                directSales,

                direct.totalInvoices()
            ),

            money(
                payments.totalCash()
            ),

            money(
                payments.confirmedBankTransfers()
            ),

            money(
                payments.confirmedCheques()
            ),

            money(
                direct.outstandingBalance()
            ),

            wholesale.deliveredOrders()
        );
    }

    // ==========================================
    // 6. GET COMPLETE SALES REPORT DASHBOARD
    //
    // GET /api/sales/reports/dashboard
    //
    // All report data is obtained using
    // one consistent database snapshot.
    //
    // READ ONLY:
    //
    // No sales bills created.
    // No payment records inserted.
    // No inventory deductions.
    // No Admin approvals.
    // No existing balances updated.
    // ==========================================

    @Transactional(

        readOnly = true,

        isolation = Isolation.REPEATABLE_READ

    )
    public SalesReportResponse getDashboard(

        String email,

        LocalDate fromDate,

        LocalDate toDate,

        Long vehicleId,

        Integer recentLimit

    ) {

        // ======================================
        // VALIDATE AUTHENTICATED MANAGER
        // ======================================

        long userId =

            authenticatedSalesManagerId(
                email
            );

        // ======================================
        // VALIDATE DATE RANGE
        // ======================================

        ReportDateRange range =

            validateDateRange(

                fromDate,

                toDate
            );

        LocalDate start =

            range.fromDate();

        LocalDate end =

            range.toDate();

        // ======================================
        // VALIDATE RECENT INVOICE LIMIT
        // ======================================

        int limit =

            validateRecentLimit(
                recentLimit
            );

        // ======================================
        // REPORT TRANSACTION TIME ZONE
        // ======================================

        repository.configureReportTimeZone();

        // ======================================
        // HISTORICAL VEHICLE ACCESS
        // ======================================

        List<VehicleOption> vehicles =

            repository.getAuthorizedVehicles(

                userId
            );

        String vehicleNumber =

            validateVehicleAccess(

                vehicleId,

                vehicles
            );

        // ======================================
        // DIRECT SALES INVOICE SUMMARY
        // ======================================

        DirectInvoiceSummary direct =

            repository.getDirectInvoiceSummary(

                userId,

                start,

                end,

                vehicleId
            );

        // ======================================
        // PAYMENT COLLECTION SUMMARY
        // ======================================

        PaymentSummary payments =

            repository.getPaymentSummary(

                userId,

                start,

                end,

                vehicleId
            );

        // ======================================
        // CREDIT BALANCE SUMMARY
        // ======================================

        CreditSummary credit =

            repository.getCreditSummary(

                userId,

                start,

                end,

                vehicleId
            );

        // ======================================
        // WHOLESALE DELIVERY SUMMARY
        // ======================================

        WholesaleSummary wholesale =

            repository.getWholesaleSummary(

                userId,

                start,

                end,

                vehicleId
            );

        // ======================================
        // PRODUCT SALES REPORT
        // ======================================

        List<ProductSalesRow> productSales =

            repository.getProductSales(

                userId,

                start,

                end,

                vehicleId
            );

        // ======================================
        // PAYMENT METHOD BREAKDOWN
        // ======================================

        List<PaymentMethodRow> paymentBreakdown =

            repository.getPaymentBreakdown(

                userId,

                start,

                end,

                vehicleId
            );

        // ======================================
        // GROUPED SALES AND PAYMENT EVENTS
        // ======================================

        List<ReportEvent> events =

            repository.getReportEvents(

                userId,

                start,

                end,

                vehicleId
            );

        // ======================================
        // RECENT INVOICES
        // ======================================

        List<RecentInvoiceRow> recentInvoices =

            repository.getRecentInvoices(

                userId,

                start,

                end,

                vehicleId,

                limit
            );

        // ======================================
        // BUILD MAIN SUMMARY
        // ======================================

        SalesSummary summary =

            buildSummary(

                direct,

                payments,

                wholesale
            );

        // ======================================
        // BUILD DAILY REPORT CHART DATA
        // ======================================

        List<DailySalesRow> dailySales =

            buildDailySales(

                start,

                end,

                events
            );

        // ======================================
        // BUILD HOURLY REPORT CHART DATA
        // ======================================

        List<HourlySalesRow> hourlySales =

            buildHourlySales(

                events
            );

        // ======================================
        // BUILD VEHICLE REPORT
        // ======================================

        List<VehicleSalesRow> vehicleSales =

            buildVehicleSales(

                vehicleId,

                vehicles,

                events
            );

        // ======================================
        // BEST-SELLING PRODUCTS
        // ======================================

        List<ProductSalesRow> bestSelling =

            buildBestSellingProducts(

                productSales
            );

        // ======================================
        // RETURN COMPLETE REPORT
        // ======================================

        return new SalesReportResponse(

            start,

            end,

            BUSINESS_ZONE.getId(),

            CURRENCY,

            vehicleId,

            vehicleNumber,

            OffsetDateTime.now(

                BUSINESS_ZONE

            ).toString(),

            summary,

            payments,

            credit,

            wholesale,

            dailySales,

            hourlySales,

            productSales,

            bestSelling,

            paymentBreakdown,

            vehicleSales,

            recentInvoices,

            vehicles
        );
    }

    // ==========================================
    // 7. GET AUTHORIZED VEHICLE OPTIONS
    //
    // Lightweight endpoint for report
    // vehicle filter dropdowns.
    // ==========================================

    @Transactional(readOnly = true)
    public List<VehicleOption> getVehicleOptions(

        String email

    ) {

        long userId =

            authenticatedSalesManagerId(

                email
            );

        return repository.getAuthorizedVehicles(

            userId
        );
    }
}
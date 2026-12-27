package com.seventeen.project.service;

import com.seventeen.project.dto.WholesaleInvoiceDto;
import com.seventeen.project.dto.WholesaleInvoiceItemDto;
import com.seventeen.project.dto.WholesaleOrderResponse;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;

import java.time.OffsetDateTime;
import java.time.ZoneId;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
public class WholesaleInvoiceService {

    // ==========================================
    // EXISTING SERVICE AND DATABASE ACCESS
    // ==========================================

    private final JdbcTemplate jdbc;

    private final WholesaleOrderService orderService;

    private final ObjectProvider<VerifiedPaymentProvider>
            paymentProvider;

    // ==========================================
    // CONSTANTS
    // ==========================================

    private static final ZoneId COLOMBO =
            ZoneId.of("Asia/Colombo");

    private static final BigDecimal ZERO =
            new BigDecimal("0.00");

    private static final String CURRENCY =
            "LKR";

    // Order-based invoice view.
    //
    // This is not an independently issued
    // immutable accounting invoice.

    private static final String INVOICE_TYPE =
            "ORDER_BASED";

    // ==========================================
    // CONSTRUCTOR
    // ==========================================

    public WholesaleInvoiceService(
            JdbcTemplate jdbc,
            WholesaleOrderService orderService,
            ObjectProvider<VerifiedPaymentProvider>
                    paymentProvider
    ) {

        this.jdbc = jdbc;

        this.orderService = orderService;

        this.paymentProvider = paymentProvider;
    }

    // ==========================================
    // VERIFIED PAYMENT PROVIDER
    //
    // Optional integration with the existing
    // WholesalePaymentService.
    //
    // The implementation must return the actual
    // net verified payment amount after applying:
    //
    // - Payment confirmation.
    // - Bank transfer approval.
    // - Cheque clearance.
    // - Payment reversals.
    // - Refunds, where applicable.
    //
    // A confirmed payment record must not be
    // counted twice.
    //
    // Until the existing payment schema and
    // business rules are verified, no provider
    // implementation is required.
    //
    // Invoices remain available, but payment
    // totals are reported as unverified.
    // ==========================================

    public interface VerifiedPaymentProvider {

        BigDecimal getVerifiedPaidAmount(
                Long orderId,
                Long customerId
        );
    }

    // ==========================================
    // INTERNAL ORDER HEADER RECORD
    //
    // Information is retrieved from the original
    // saved wholesale order rather than the
    // customer's current shop profile.
    //
    // Changing a shop profile must not change
    // historical billing information.
    // ==========================================

    private record InvoiceHeader(

            Long customerId,

            String firstName,

            String lastName,

            String shopName,

            String email,

            String phone,

            String billingAddress,

            Boolean sameBillingAddress,

            String deliveryStreetAddress,

            String deliveryCity,

            String deliveryProvince,

            String deliveryPostalCode,

            String legacyAddress,

            String purchaseOrderNumber,

            String originalOrderStatus,

            String recordedPaymentStatus

    ) {
    }

    // ==========================================
    // INTERNAL PAYMENT SUMMARY
    // ==========================================

    private record PaymentSummary(

            String paymentStatus,

            boolean reconciled,

            BigDecimal paidAmount,

            BigDecimal outstandingBalance,

            BigDecimal overpaidAmount,

            String note

    ) {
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

    private ResponseStatusException notFound(
            String message
    ) {

        return new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                message
        );
    }

    private ResponseStatusException conflict(
            String message
    ) {

        return new ResponseStatusException(
                HttpStatus.CONFLICT,
                message
        );
    }

    // ==========================================
    // VERIFY AUTHENTICATED CUSTOMER EMAIL
    // ==========================================

    private String requireCustomerEmail(
            String customerEmail
    ) {

        if (isBlank(customerEmail)) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Authentication is required."
            );
        }

        return customerEmail.trim();
    }

    // ==========================================
    // VALIDATE ORDER ID
    // ==========================================

    private void validateOrderId(
            Long orderId
    ) {

        if (
                orderId == null ||
                orderId <= 0
        ) {

            throw bad(
                    "Valid invoice order ID is required."
            );
        }
    }

    // ==========================================
    // GET ALL INVOICES FOR CURRENT CUSTOMER
    //
    // Existing orders are retrieved through
    // WholesaleOrderService.
    //
    // Includes previously placed orders.
    //
    // Orders belonging to other customers are
    // never returned.
    //
    // No payment or delivery modification.
    // ==========================================

    @Transactional(readOnly = true)
    public List<WholesaleInvoiceDto>
            getInvoicesForCustomer(
                    String customerEmail
            ) {

        String email =
                requireCustomerEmail(
                        customerEmail
                );

        List<WholesaleOrderResponse> orders =
                orderService.getOrdersForInvoices(
                        email
                );

        List<WholesaleInvoiceDto> invoices =
                new ArrayList<>();

        for (
                WholesaleOrderResponse order
                : orders
        ) {

            WholesaleInvoiceDto invoice =
                    buildInvoice(
                            order,
                            email
                    );

            invoices.add(invoice);
        }

        return invoices;
    }

    // ==========================================
    // GET ONE WHOLESALE INVOICE
    //
    // Used by:
    //
    // - Invoice details.
    // - Invoice preview.
    // - PDF downloading.
    // - Printing invoices.
    //
    // Customer ownership is verified by the
    // existing WholesaleOrderService and
    // the additional invoice header query.
    // ==========================================

    @Transactional(readOnly = true)
    public WholesaleInvoiceDto getInvoice(
            Long orderId,
            String customerEmail
    ) {

        validateOrderId(orderId);

        String email =
                requireCustomerEmail(
                        customerEmail
                );

        WholesaleOrderResponse order =
                orderService.getOrderForInvoice(
                        orderId,
                        email
                );

        return buildInvoice(
                order,
                email
        );
    }

    // ==========================================
    // LOAD ORIGINAL INVOICE HEADER
    //
    // IMPORTANT:
    //
    // The logged-in customer identity comes
    // from the authenticated JWT principal.
    //
    // No frontend-provided customer ID
    // is trusted.
    //
    // Original customer and billing values
    // come from wholesale_orders.
    // ==========================================

    private InvoiceHeader loadInvoiceHeader(
            Long orderId,
            String customerEmail
    ) {

        List<InvoiceHeader> headers =
                jdbc.query(
                        """
                        SELECT
                            wo.customer_id,

                            wo.first_name,
                            wo.last_name,

                            wo.shop_name,
                            wo.email,
                            wo.phone,

                            wo.billing_address,
                            wo.same_billing_address,

                            wo.delivery_street_address,
                            wo.delivery_city,
                            wo.delivery_province,
                            wo.delivery_postal_code,

                            wo.address,

                            wo.purchase_order_number,

                            wo.status
                                AS original_order_status,

                            wo.payment_status
                                AS recorded_payment_status

                        FROM public.wholesale_orders wo

                        JOIN public.app_users u
                            ON u.id = wo.customer_id

                        WHERE wo.id = ?

                          AND LOWER(u.email) = LOWER(?)

                          AND u.role = 'WHOLESALE'

                          AND u.enabled = TRUE
                        """,

                        (rs, rowNum) ->
                                new InvoiceHeader(

                                        rs.getLong(
                                                "customer_id"
                                        ),

                                        rs.getString(
                                                "first_name"
                                        ),

                                        rs.getString(
                                                "last_name"
                                        ),

                                        rs.getString(
                                                "shop_name"
                                        ),

                                        rs.getString(
                                                "email"
                                        ),

                                        rs.getString(
                                                "phone"
                                        ),

                                        rs.getString(
                                                "billing_address"
                                        ),

                                        rs.getObject(
                                                "same_billing_address",
                                                Boolean.class
                                        ),

                                        rs.getString(
                                                "delivery_street_address"
                                        ),

                                        rs.getString(
                                                "delivery_city"
                                        ),

                                        rs.getString(
                                                "delivery_province"
                                        ),

                                        rs.getString(
                                                "delivery_postal_code"
                                        ),

                                        rs.getString(
                                                "address"
                                        ),

                                        rs.getString(
                                                "purchase_order_number"
                                        ),

                                        rs.getString(
                                                "original_order_status"
                                        ),

                                        rs.getString(
                                                "recorded_payment_status"
                                        )
                                ),

                        orderId,
                        customerEmail
                );

        if (headers.isEmpty()) {

            throw notFound(
                    "Invoice not found or access denied."
            );
        }

        if (headers.size() != 1) {

            throw conflict(
                    "Multiple invoice header records were found."
            );
        }

        InvoiceHeader header =
                headers.get(0);

        // ======================================
        // VERIFY ORIGINAL ORDER STATUS
        //
        // Delivery assignment status must
        // not override a cancelled order.
        // ======================================

        String originalStatus =
                normalizeStatus(
                        header.originalOrderStatus()
                );

        if (
                "CANCELLED".equals(originalStatus) ||
                "CANCELED".equals(originalStatus) ||
                "REJECTED".equals(originalStatus) ||
                "FAILED".equals(originalStatus)
        ) {

            throw notFound(
                    "An active invoice is not available for this order."
            );
        }

        return header;
    }

    // ==========================================
    // LOAD ORIGINAL INVOICE ITEMS
    //
    // IMPORTANT:
    //
    // Use:
    //
    // wholesale_order_items.unit_price
    // wholesale_order_items.subtotal
    //
    // Do not use current prices from:
    //
    // wholesale_price_catalog
    //
    // Product name and size are retrieved
    // from the existing product catalogue.
    //
    // Historical financial amounts remain
    // unchanged when catalogue prices change.
    // ==========================================

    private List<WholesaleInvoiceItemDto>
            loadInvoiceItems(
                    Long orderId,
                    Long customerId
            ) {

        List<WholesaleInvoiceItemDto> items =
                jdbc.query(
                        """
                        SELECT

                            oi.product_id,

                            COALESCE(
                                p.name,
                                oi.product_id
                            ) AS product_name,

                            p.size AS product_size,

                            oi.flavour,

                            oi.quantity,

                            oi.unit_price,

                            oi.subtotal AS line_total

                        FROM public.wholesale_order_items oi

                        JOIN public.wholesale_orders wo
                            ON wo.id = oi.order_id

                        LEFT JOIN public.wholesale_products p
                            ON p.id = oi.product_id

                        WHERE oi.order_id = ?

                          AND wo.customer_id = ?

                        ORDER BY oi.id
                        """,

                        (rs, rowNum) ->
                                new WholesaleInvoiceItemDto(

                                        rs.getString(
                                                "product_id"
                                        ),

                                        rs.getString(
                                                "product_name"
                                        ),

                                        rs.getString(
                                                "product_size"
                                        ),

                                        rs.getString(
                                                "flavour"
                                        ),

                                        rs.getObject(
                                                "quantity",
                                                Integer.class
                                        ),

                                        rs.getBigDecimal(
                                                "unit_price"
                                        ),

                                        rs.getBigDecimal(
                                                "line_total"
                                        )
                                ),

                        orderId,
                        customerId
                );

        if (items.isEmpty()) {

            throw conflict(
                    "Original invoice items are not available."
            );
        }

        // ======================================
        // VALIDATE HISTORICAL ITEM VALUES
        //
        // Do not silently replace missing
        // amounts or quantities with zero.
        // ======================================

        for (
                WholesaleInvoiceItemDto item
                : items
        ) {

            if (
                    item.quantity() == null ||
                    item.quantity() <= 0
            ) {

                throw conflict(
                        "An invoice contains an invalid saved quantity."
                );
            }

            requireMoney(
                    item.unitPrice(),
                    "Original unit price"
            );

            requireMoney(
                    item.lineTotal(),
                    "Original line total"
            );
        }

        return items;
    }

    // ==========================================
    // BUILD CUSTOMER INVOICE
    //
    // Uses existing saved order information
    // and the original monetary values.
    //
    // No financial records are created.
    // ==========================================

    private WholesaleInvoiceDto buildInvoice(
            WholesaleOrderResponse order,
            String customerEmail
    ) {

        if (order == null) {

            throw notFound(
                    "Invoice not found."
            );
        }

        Long orderId =
                order.orderId();

        validateOrderId(orderId);

        // --------------------------------------
        // ORIGINAL CUSTOMER INFORMATION
        // --------------------------------------

        InvoiceHeader header =
                loadInvoiceHeader(
                        orderId,
                        customerEmail
                );

        // --------------------------------------
        // ORIGINAL ORDER ITEMS
        // --------------------------------------

        List<WholesaleInvoiceItemDto> items =
                loadInvoiceItems(
                        orderId,
                        header.customerId()
                );

        // --------------------------------------
        // STABLE INVOICE REFERENCE
        // --------------------------------------

        String invoiceNumber =
                orderService.generateInvoiceNumber(
                        orderId
                );

        // --------------------------------------
        // ORIGINAL INVOICE DATE
        //
        // Use the original order creation date.
        //
        // Never substitute the current date.
        //
        // Convert to Sri Lanka local time.
        // --------------------------------------

        OffsetDateTime invoiceDate =
                order.createdAt() == null

                        ? null

                        : order.createdAt()
                                .atZoneSameInstant(
                                        COLOMBO
                                )
                                .toOffsetDateTime();

        // --------------------------------------
        // CUSTOMER NAME
        // --------------------------------------

        String customerName =
                buildCustomerName(
                        header.firstName(),
                        header.lastName()
                );

        // --------------------------------------
        // ORIGINAL DELIVERY ADDRESS
        // --------------------------------------

        String deliveryAddress =
                buildDeliveryAddress(
                        header
                );

        // --------------------------------------
        // ORIGINAL BILLING ADDRESS
        // --------------------------------------

        String billingAddress =
                resolveBillingAddress(
                        header,
                        deliveryAddress
                );

        // --------------------------------------
        // ORIGINAL FINANCIAL VALUES
        //
        // Never recalculate using current
        // wholesale product prices.
        // --------------------------------------

        BigDecimal productSubtotal =
                requireMoney(
                        order.productSubtotal(),
                        "Original product subtotal"
                );

        BigDecimal deliveryCharge =
                requireMoney(
                        order.deliveryCharge(),
                        "Original delivery charge"
                );

        BigDecimal taxAmount =
                requireMoney(
                        order.taxAmount(),
                        "Original tax amount"
                );

        BigDecimal totalAmount =
                requireMoney(
                        order.finalTotal(),
                        "Original invoice total"
                );

        if (
                totalAmount.compareTo(ZERO) <= 0
        ) {

            throw conflict(
                    "The original invoice total is invalid."
            );
        }

        // --------------------------------------
        // VERIFIED PAYMENT INFORMATION
        //
        // Do not rely solely on the recorded
        // wholesale_orders.payment_status.
        // --------------------------------------

        PaymentSummary payment =
                calculatePaymentSummary(
                        orderId,
                        header.customerId(),
                        totalAmount
                );

        // --------------------------------------
        // FINAL INVOICE RESPONSE
        // --------------------------------------

        return new WholesaleInvoiceDto(

                orderId,

                invoiceNumber,

                invoiceDate,

                customerName,

                header.shopName(),

                header.email(),

                header.phone(),

                billingAddress,

                deliveryAddress,

                header.purchaseOrderNumber(),

                header.originalOrderStatus(),

                order.orderStatus(),

                order.vehicleNumber(),

                normalizePaymentMethod(
                        order.paymentMethod()
                ),

                normalizeStatus(
                        header.recordedPaymentStatus()
                ),

                payment.paymentStatus(),

                payment.reconciled(),

                items,

                productSubtotal,

                deliveryCharge,

                taxAmount,

                totalAmount,

                payment.paidAmount(),

                payment.outstandingBalance(),

                payment.overpaidAmount(),

                CURRENCY,

                INVOICE_TYPE,

                payment.note()
        );
    }

    // ==========================================
    // CALCULATE VERIFIED PAYMENT SUMMARY
    //
    // Original order amount never changes.
    //
    // Payment amount must come from the
    // verified payment source.
    //
    // No guessed SQL payment columns.
    //
    // No automatic payment confirmation.
    //
    // No payment database updates.
    // ==========================================

    private PaymentSummary calculatePaymentSummary(
            Long orderId,
            Long customerId,
            BigDecimal totalAmount
    ) {

        VerifiedPaymentProvider provider =
                paymentProvider.getIfAvailable();

        // ======================================
        // PAYMENT RECONCILIATION NOT CONFIGURED
        //
        // Existing order payment_status may
        // be PENDING even when confirmed
        // payment records exist.
        //
        // Do not incorrectly show paidAmount
        // as zero.
        //
        // Do not incorrectly mark the entire
        // invoice total as outstanding.
        // ======================================

        if (provider == null) {

            return unverifiedPayment(
                    "Payment balances have not yet been reconciled " +
                    "with the existing payment records."
            );
        }

        // ======================================
        // LOAD ACTUAL VERIFIED PAYMENT TOTAL
        //
        // The provider must validate ownership
        // and follow existing payment business
        // rules.
        // ======================================

        BigDecimal verifiedPaidAmount =
                provider.getVerifiedPaidAmount(
                        orderId,
                        customerId
                );

        if (verifiedPaidAmount == null) {

            return unverifiedPayment(
                    "A verified payment balance is not available."
            );
        }

        BigDecimal paidAmount =
                requireMoney(
                        verifiedPaidAmount,
                        "Verified payment amount"
                );

        // ======================================
        // CALCULATE OUTSTANDING BALANCE
        // ======================================

        BigDecimal outstandingBalance =
                totalAmount
                        .subtract(paidAmount)
                        .max(ZERO);

        outstandingBalance =
                outstandingBalance.setScale(
                        2,
                        RoundingMode.UNNECESSARY
                );

        // ======================================
        // IDENTIFY OVERPAYMENT
        //
        // Do not silently discard any amount
        // paid above the original invoice total.
        // ======================================

        BigDecimal overpaidAmount =
                paidAmount
                        .subtract(totalAmount)
                        .max(ZERO);

        overpaidAmount =
                overpaidAmount.setScale(
                        2,
                        RoundingMode.UNNECESSARY
                );

        // ======================================
        // DETERMINE PAYMENT STATUS
        // ======================================

        String paymentStatus;

        if (
                overpaidAmount.compareTo(ZERO) > 0
        ) {

            paymentStatus =
                    "OVERPAID";

        } else if (
                paidAmount.compareTo(totalAmount) == 0
        ) {

            paymentStatus =
                    "PAID";

        } else if (
                paidAmount.compareTo(ZERO) > 0
        ) {

            paymentStatus =
                    "PARTIALLY_PAID";

        } else {

            paymentStatus =
                    "PENDING";
        }

        return new PaymentSummary(

                paymentStatus,

                true,

                paidAmount,

                outstandingBalance,

                overpaidAmount,

                "Payment balance calculated using verified payments."
        );
    }

    // ==========================================
    // UNVERIFIED PAYMENT RESPONSE
    //
    // Missing financial information remains
    // unknown instead of becoming zero.
    // ==========================================

    private PaymentSummary unverifiedPayment(
            String note
    ) {

        return new PaymentSummary(

                "UNVERIFIED",

                false,

                null,

                null,

                null,

                note
        );
    }

    // ==========================================
    // GET CUSTOMER INVOICE SUMMARY
    //
    // Supports frontend invoice summary cards:
    //
    // - Total invoices.
    // - Total invoiced amount.
    // - Total verified paid amount.
    // - Total outstanding balance.
    // - Total overpaid amount.
    // - Paid invoice count.
    // - Pending invoice count.
    // - Partially paid invoice count.
    // - Unverified invoice count.
    //
    // Only invoices belonging to the logged-in
    // wholesale customer are included.
    // ==========================================

    @Transactional(readOnly = true)
    public Map<String, Object> getInvoiceSummary(
            String customerEmail
    ) {

        List<WholesaleInvoiceDto> invoices =
                getInvoicesForCustomer(
                        customerEmail
                );

        BigDecimal totalInvoicedAmount = ZERO;

        BigDecimal totalPaidAmount = ZERO;

        BigDecimal totalOutstandingBalance = ZERO;

        BigDecimal totalOverpaidAmount = ZERO;

        int paidInvoices = 0;

        int pendingInvoices = 0;

        int partiallyPaidInvoices = 0;

        int overpaidInvoices = 0;

        int unverifiedInvoices = 0;

        int reconciledInvoices = 0;

        for (
                WholesaleInvoiceDto invoice
                : invoices
        ) {

            totalInvoicedAmount =
                    totalInvoicedAmount.add(
                            invoice.totalAmount()
                    );

            // ==================================
            // EXCLUDE UNVERIFIED AMOUNTS
            //
            // Do not turn null balances
            // into zero values.
            // ==================================

            if (
                    !invoice.paymentReconciled()
            ) {

                unverifiedInvoices++;

                continue;
            }

            reconciledInvoices++;

            totalPaidAmount =
                    totalPaidAmount.add(
                            invoice.paidAmount()
                    );

            totalOutstandingBalance =
                    totalOutstandingBalance.add(
                            invoice.outstandingBalance()
                    );

            totalOverpaidAmount =
                    totalOverpaidAmount.add(
                            invoice.overpaidAmount()
                    );

            switch (invoice.paymentStatus()) {

                case "PAID" ->
                        paidInvoices++;

                case "PENDING" ->
                        pendingInvoices++;

                case "PARTIALLY_PAID" ->
                        partiallyPaidInvoices++;

                case "OVERPAID" ->
                        overpaidInvoices++;

                default -> {
                    // No additional status count.
                }
            }
        }

        // ======================================
        // DETERMINE SUMMARY COMPLETENESS
        //
        // Only return complete financial totals
        // when every included invoice has been
        // reconciled.
        // ======================================

        boolean paymentReconciliationComplete =
                unverifiedInvoices == 0;

        // ======================================
        // FINAL SUMMARY RESPONSE
        //
        // LinkedHashMap supports null values
        // and maintains predictable field order.
        // ======================================

        Map<String, Object> summary =
                new LinkedHashMap<>();

        summary.put(
                "totalInvoices",
                invoices.size()
        );

        summary.put(
                "totalInvoicedAmount",
                totalInvoicedAmount
        );

        summary.put(
                "totalPaidAmount",

                paymentReconciliationComplete
                        ? totalPaidAmount
                        : null
        );

        summary.put(
                "totalOutstandingBalance",

                paymentReconciliationComplete
                        ? totalOutstandingBalance
                        : null
        );

        summary.put(
                "totalOverpaidAmount",

                paymentReconciliationComplete
                        ? totalOverpaidAmount
                        : null
        );

        summary.put(
                "paidInvoices",
                paidInvoices
        );

        summary.put(
                "pendingInvoices",
                pendingInvoices
        );

        summary.put(
                "partiallyPaidInvoices",
                partiallyPaidInvoices
        );

        summary.put(
                "overpaidInvoices",
                overpaidInvoices
        );

        summary.put(
                "unverifiedInvoices",
                unverifiedInvoices
        );

        summary.put(
                "reconciledInvoices",
                reconciledInvoices
        );

        summary.put(
                "paymentReconciliationComplete",
                paymentReconciliationComplete
        );

        summary.put(
                "currency",
                CURRENCY
        );

        return summary;
    }

    // ==========================================
    // BUILD ORIGINAL CUSTOMER NAME
    // ==========================================

    private String buildCustomerName(
            String firstName,
            String lastName
    ) {

        String first =
                isBlank(firstName)

                        ? ""

                        : firstName.trim();

        String last =
                isBlank(lastName)

                        ? ""

                        : lastName.trim();

        String name =
                (first + " " + last).trim();

        return name.isBlank()
                ? null
                : name;
    }

    // ==========================================
    // BUILD ORIGINAL DELIVERY ADDRESS
    //
    // Use the saved delivery information.
    //
    // Legacy address is used only if the
    // delivery street address is unavailable.
    // ==========================================

    private String buildDeliveryAddress(
            InvoiceHeader header
    ) {

        List<String> parts =
                new ArrayList<>();

        String street =
                isBlank(
                        header.deliveryStreetAddress()
                )

                        ? header.legacyAddress()

                        : header.deliveryStreetAddress();

        addAddressPart(
                parts,
                street
        );

        addAddressPart(
                parts,
                header.deliveryCity()
        );

        addAddressPart(
                parts,
                header.deliveryProvince()
        );

        addAddressPart(
                parts,
                header.deliveryPostalCode()
        );

        return parts.isEmpty()

                ? null

                : String.join(
                        ", ",
                        parts
                );
    }

    // ==========================================
    // RESOLVE ORIGINAL BILLING ADDRESS
    //
    // If the customer selected the same
    // billing address during checkout,
    // use the original delivery address.
    //
    // Otherwise use the saved separate
    // billing address.
    //
    // Missing separate billing information
    // must not be replaced with invented data.
    // ==========================================

    private String resolveBillingAddress(
            InvoiceHeader header,
            String deliveryAddress
    ) {

        if (
                Boolean.TRUE.equals(
                        header.sameBillingAddress()
                )
        ) {

            return deliveryAddress;
        }

        if (
                !isBlank(
                        header.billingAddress()
                )
        ) {

            return header.billingAddress()
                    .trim();
        }

        return null;
    }

    // ==========================================
    // ADDRESS HELPER
    // ==========================================

    private void addAddressPart(
            List<String> parts,
            String value
    ) {

        if (!isBlank(value)) {

            parts.add(
                    value.trim()
            );
        }
    }

    // ==========================================
    // NORMALIZE PAYMENT METHOD
    //
    // Supports existing checkout values:
    //
    // cash
    // bank
    // cheque
    // credit
    //
    // Also supports existing descriptive
    // payment method values.
    //
    // Database values remain unchanged.
    // ==========================================

    private String normalizePaymentMethod(
            String method
    ) {

        if (isBlank(method)) {

            return "UNKNOWN";
        }

        String normalized =
                method.trim()
                        .toUpperCase(Locale.ROOT)
                        .replace('-', '_')
                        .replace(' ', '_');

        return switch (normalized) {

            case "BANK",
                 "BANK_TRANSFER" ->
                    "BANK_TRANSFER";

            case "CASH",
                 "CASH_ON_DELIVERY",
                 "COD" ->
                    "CASH";

            case "CHEQUE",
                 "CHECK" ->
                    "CHEQUE";

            case "CREDIT" ->
                    "CREDIT";

            default ->
                    normalized;
        };
    }

    // ==========================================
    // NORMALIZE STATUS
    // ==========================================

    private String normalizeStatus(
            String status
    ) {

        if (isBlank(status)) {

            return "UNKNOWN";
        }

        return status.trim()
                .toUpperCase(Locale.ROOT)
                .replace('-', '_')
                .replace(' ', '_');
    }

    // ==========================================
    // VALIDATE SAVED MONETARY VALUES
    //
    // Reject missing or invalid amounts.
    //
    // No silent rounding.
    //
    // Original saved amounts are preserved.
    // ==========================================

    private BigDecimal requireMoney(
            BigDecimal amount,
            String field
    ) {

        if (amount == null) {

            throw conflict(
                    field + " is not available."
            );
        }

        if (
                amount.compareTo(ZERO) < 0
        ) {

            throw conflict(
                    field + " cannot be negative."
            );
        }

        try {

            return amount.setScale(
                    2,
                    RoundingMode.UNNECESSARY
            );

        } catch (ArithmeticException ex) {

            throw conflict(
                    field +
                    " contains unsupported decimal precision."
            );
        }
    }

    // ==========================================
    // STRING HELPER
    // ==========================================

    private boolean isBlank(
            String value
    ) {

        return value == null ||
                value.isBlank();
    }
}
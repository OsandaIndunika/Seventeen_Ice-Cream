package com.seventeen.project.service;

import com.seventeen.project.dto.WholesaleOrderRequest;
import com.seventeen.project.dto.WholesaleOrderResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class WholesaleCheckoutService {

    private static final Logger logger =
            LoggerFactory.getLogger(
                    WholesaleCheckoutService.class
            );

    private final WholesaleOrderService orderService;

    // =====================================================
    // CONSTRUCTOR
    //
    // WholesaleOrderService handles:
    //
    // - Customer authentication.
    // - Current wholesale price validation.
    // - Order creation.
    // - Order item creation.
    // - Duplicate request protection.
    // - Original order timestamps.
    // - Original order totals.
    //
    // DeliveryOrderService is no longer required
    // because delivery claiming is handled manually.
    // =====================================================

    public WholesaleCheckoutService(
            WholesaleOrderService orderService
    ) {

        this.orderService = orderService;
    }

    // =====================================================
    // PLACE WHOLESALE ORDER
    //
    // Existing checkout method signature preserved.
    //
    // New wholesale orders are created with:
    //
    // Order status   : PLACED
    // Payment status : PENDING
    //
    // MANUAL DELIVERY WORKFLOW:
    //
    // Delivery persons claim available wholesale
    // orders using their selected delivery vehicles.
    //
    // No automatic nearest-driver assignment.
    //
    // ADMIN SALES MONITORING:
    //
    // Order placement is not a completed sale.
    // Order placement is not a cash collection.
    //
    // No records are inserted into:
    //
    // public.sales_cash_collections
    // public.wholesale_payment_records
    // public.sales_bills
    //
    // Payment confirmation is handled separately
    // after actual delivery and payment receipt.
    // =====================================================

    public WholesaleOrderResponse checkout(
            String email,
            WholesaleOrderRequest request
    ) {

        // =================================================
        // STEP 1: VALIDATE AUTHENTICATED CUSTOMER
        // =================================================

        if (
                email == null ||
                email.isBlank()
        ) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Authentication is required."
            );
        }

        // =================================================
        // STEP 2: VALIDATE CHECKOUT REQUEST
        // =================================================

        if (request == null) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Order details are required."
            );
        }

        // =================================================
        // STEP 3: VALIDATE REQUEST KEY
        //
        // The same request key is reused when
        // retrying an existing checkout request.
        //
        // WholesaleOrderService prevents the
        // creation of another order for the
        // same customer and request key.
        // =================================================

        if (request.requestKey() == null) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Order request key is required."
            );
        }

        // =================================================
        // STEP 4: SAVE WHOLESALE ORDER
        //
        // WholesaleOrderService.placeOrder()
        // accepts:
        //
        // (WholesaleOrderRequest request, String email)
        //
        // It handles:
        //
        // - Active wholesale customer validation.
        // - Product and flavour validation.
        // - Minimum wholesale quantity.
        // - Current wholesale catalogue prices.
        // - Original order item prices.
        // - Order total calculation.
        // - Selected payment method.
        // - Initial order and payment statuses.
        // - Original database creation timestamp.
        // - Duplicate checkout request prevention.
        //
        // Order header and order items are saved
        // within one database transaction.
        //
        // If this request is a valid retry, the
        // previously saved order is returned.
        // =================================================

        WholesaleOrderResponse result =
                orderService.placeOrder(
                        request,
                        email.trim()
                );

        // =================================================
        // STEP 5: VERIFY SAVED ORDER RESPONSE
        // =================================================

        if (
                result == null ||
                result.orderId() == null ||
                result.orderId() <= 0
        ) {

            throw new IllegalStateException(
                    "Order service did not return " +
                    "a valid wholesale order ID."
            );
        }

        Long orderId = result.orderId();

        // =================================================
        // STEP 6: LOG SUCCESSFUL CHECKOUT
        //
        // This message is suitable for both
        // newly created orders and existing
        // orders returned during request retries.
        // =================================================

        logger.info(
                "Wholesale checkout completed successfully " +
                "for order {}.",
                orderId
        );

        // =================================================
        // STEP 7: MANUAL DELIVERY CLAIMING
        //
        // AUTOMATIC ASSIGNMENT REMOVED.
        //
        // Previous operation:
        //
        // deliveryService.assignNearestDriver(orderId);
        //
        // This operation must not be called because
        // the system now uses manual order claiming.
        //
        // Newly placed orders become available
        // through the existing delivery claim API:
        //
        // GET /api/delivery/claims/orders
        //
        // Delivery persons can claim an order
        // using their currently selected vehicle.
        //
        // DeliveryClaimService is responsible for:
        //
        // - Validating the delivery person.
        // - Validating the selected vehicle.
        // - Claiming available orders.
        // - Preventing duplicate assignments.
        // - Managing delivery progress.
        // - Recording actual delivery completion.
        //
        // Checkout does not modify existing
        // vehicle delivery assignments.
        //
        // Retrying checkout therefore cannot
        // trigger another delivery assignment.
        // =================================================

        // =================================================
        // STEP 8: ADMIN SALES MONITORING
        //
        // Do NOT record a completed sale here.
        //
        // Do NOT record physical cash here.
        //
        // Do NOT confirm bank transfers here.
        //
        // Do NOT approve or clear cheques here.
        //
        // Do NOT deduct outstanding credit here.
        //
        // Wholesale order placement and payment
        // collection are separate operations.
        //
        // Completed wholesale sales should be
        // recognized from delivered orders.
        //
        // Physical cash is recorded through:
        //
        // WholesalePaymentService
        // SalesCashService
        //
        // Confirmed non-cash payments are recorded
        // through the existing Admin verification
        // and cheque clearance functionality.
        //
        // Admin reporting must retrieve committed
        // records from the appropriate database
        // tables and reporting views.
        //
        // No additional financial records or
        // monitoring events are created here.
        // =================================================

        // =================================================
        // STEP 9: RETURN EXISTING ORDER RESPONSE
        //
        // Existing frontend response preserved.
        //
        // Includes:
        //
        // - Order ID.
        // - Shop name.
        // - Current delivery status.
        // - Current payment status.
        // - Selected payment method.
        // - Original product subtotal.
        // - Original final total.
        // - Delivery location.
        // - Saved order items.
        // - Original creation timestamp.
        // - Assigned vehicle number, if available.
        // =================================================

        return result;
    }
}
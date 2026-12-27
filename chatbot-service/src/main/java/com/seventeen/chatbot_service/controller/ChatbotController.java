package com.seventeen.chatbot_service.controller;

import com.seventeen.chatbot_service.dto.ChatbotRequest;
import com.seventeen.chatbot_service.dto.ChatbotResponse;
import com.seventeen.chatbot_service.dto.OrderSelectionRequest;
import com.seventeen.chatbot_service.dto.OrderSelectionResponse;

import com.seventeen.chatbot_service.service.ChatbotService;

import jakarta.validation.Valid;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

// =====================================================
// CHATBOT REST CONTROLLER
//
// Seventeen Ice Cream - Sathutu Sina Dairies
//
// Public chatbot endpoints:
//
// POST /api/public/chatbot/message
//
// POST /api/public/chatbot/validate-selection
//
// Responsibilities:
//
// - Receive customer messages.
// - Validate request DTOs.
// - Delegate hybrid chatbot processing.
// - Process general customer assistance requests.
// - Process rule-based business enquiries.
// - Support newly requested wholesale product selections.
// - Support read-only product price calculations.
// - Support current cart total calculations.
// - Validate complete conversational cart selections.
// - Return structured chatbot responses.
//
// IMPORTANT:
//
// This controller does not combine previous cart items
// with newly requested product quantities.
//
// Newly requested product quantities are processed by
// the existing chatbot services.
//
// The frontend conversational cart combines previous
// and newly requested product selections.
//
// The complete combined selection can then be submitted
// to the existing validate-selection endpoint.
//
// Read-only calculations and general assistance must
// not automatically modify the conversational cart.
//
// No direct database access.
// No direct AI request processing.
// No direct catalogue matching.
// No actual wholesale order creation.
// No payment processing.
// =====================================================

@RestController
@RequestMapping(
        value = "/api/public/chatbot",

        produces = MediaType.APPLICATION_JSON_VALUE
)
public class ChatbotController {

    // =====================================================
    // LOGGER
    //
    // Only non-sensitive request and response metadata
    // should be recorded.
    // =====================================================

    private static final Logger log =
            LoggerFactory.getLogger(
                    ChatbotController.class
            );

    // =====================================================
    // CHATBOT SERVICE
    //
    // Existing hybrid chatbot service remains
    // responsible for:
    //
    // - Intent detection.
    // - Rule-based customer assistance.
    // - Knowledge-based responses.
    // - Serving recommendations.
    // - Ollama integration.
    // - Product selection preparation.
    // - Wholesale price calculations.
    // - Order selection validation.
    // =====================================================

    private final ChatbotService chatbotService;

    // =====================================================
    // CONSTRUCTOR INJECTION
    //
    // Existing dependency injection preserved.
    //
    // No new services or configuration properties
    // are required.
    // =====================================================

    public ChatbotController(
            ChatbotService chatbotService
    ) {

        this.chatbotService =
                chatbotService;
    }

    // =====================================================
    // PROCESS CUSTOMER CHATBOT MESSAGE
    //
    // POST /api/public/chatbot/message
    //
    // Example initial product selection:
    //
    // {
    //     "message": "I want 5 Vanilla 2L ice cream tubs.",
    //     "history": [],
    //     "cartItems": [],
    //     "language": "en"
    // }
    //
    // Example additional product selection:
    //
    // {
    //     "message": "Add 3 Chocolate 2L ice cream tubs.",
    //     "history": [],
    //     "cartItems": [
    //         {
    //             "productId": "2l-tub",
    //             "flavour": "Vanilla",
    //             "quantity": 5
    //         }
    //     ],
    //     "language": "en"
    // }
    //
    // Example additional quantity:
    //
    // {
    //     "message": "Add another 2 Chocolate 2L ice cream tubs.",
    //     "history": [],
    //     "cartItems": [
    //         {
    //             "productId": "2l-tub",
    //             "flavour": "Vanilla",
    //             "quantity": 5
    //         },
    //         {
    //             "productId": "2l-tub",
    //             "flavour": "Chocolate",
    //             "quantity": 3
    //         }
    //     ],
    //     "language": "en"
    // }
    //
    // Supports:
    //
    // - Rule-based customer assistance.
    // - Ollama-powered responses.
    // - Product and flavour enquiries.
    // - Current wholesale pricing.
    // - Initial product selection preparation.
    // - Additional product selection preparation.
    // - Current cart information.
    // - Read-only product price calculations.
    // - Read-only current cart total calculations.
    // - Shopping cart guidance.
    // - Checkout assistance.
    // - General educational questions.
    // - Creative writing requests.
    // - Celebration and serving assistance.
    //
    // No customer authentication is required
    // for public chatbot conversation.
    //
    // Authentication remains required for protected
    // wholesale order creation and payment operations.
    // =====================================================

    @PostMapping(
            value = "/message",

            consumes = MediaType.APPLICATION_JSON_VALUE
    )
    public ResponseEntity<ChatbotResponse> processMessage(

            @Valid
            @RequestBody
            ChatbotRequest request

    ) {

        // =============================================
        // LOG REQUEST METADATA
        //
        // Do not log:
        //
        // - Customer message content.
        // - Conversation history.
        // - Selected products.
        // - Selected quantities.
        // - Customer personal information.
        // - Authentication credentials.
        // =============================================

        log.debug(
                "Received public chatbot message request."
        );

        // =============================================
        // DELEGATE TO HYBRID CHATBOT SERVICE
        //
        // The complete request is passed unchanged.
        //
        // ChatbotService remains responsible for
        // interpreting:
        //
        // - Latest customer message.
        // - Conversation history.
        // - Existing cart context.
        // - Preferred response language.
        //
        // The controller does not call Ollama directly.
        //
        // The controller does not modify cart quantities.
        // =============================================

        ChatbotResponse response =
                chatbotService.processMessage(
                        request
                );

        // =============================================
        // LOG RESPONSE METADATA
        //
        // Only the intent, response source and
        // success flag are logged.
        //
        // Response content and product selections
        // are not logged.
        // =============================================

        log.debug(
                "Chatbot response generated. Intent: {}, Source: {}, Success: {}",

                response.intent(),

                response.source(),

                response.success()
        );

        // =============================================
        // RETURN STRUCTURED CHATBOT RESPONSE
        //
        // Existing HTTP behavior preserved:
        //
        // A processed conversation returns HTTP 200,
        // including:
        //
        // - Successful rule-based responses.
        // - Successful Ollama responses.
        // - Product clarification requests.
        // - Below-minimum product selections.
        // - Read-only price calculations.
        // - General assistance.
        // - Existing fallback responses.
        //
        // IMPORTANT:
        //
        // response.success() indicates whether a
        // chatbot response was successfully generated.
        //
        // It does not indicate that a wholesale order
        // has been successfully created.
        //
        // A valid newly requested product selection
        // may be returned even when minimumsMet
        // is false.
        //
        // A read-only price calculation or general
        // assistance response must preserve the
        // service-generated orderSelection value.
        //
        // The controller must not create, replace or
        // merge orderSelection values.
        //
        // Invalid HTTP requests are handled separately
        // by GlobalExceptionHandler.
        //
        // Responses must not be cached.
        // =============================================

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(response);
    }

    // =====================================================
    // VALIDATE WHOLESALE ORDER SELECTION
    //
    // POST /api/public/chatbot/validate-selection
    //
    // Example initial product selection:
    //
    // {
    //     "items": [
    //         {
    //             "productId": "ice-cream-cup",
    //             "flavour": "Vanilla",
    //             "quantity": 20
    //         }
    //     ]
    // }
    //
    // Example complete conversational cart:
    //
    // {
    //     "items": [
    //         {
    //             "productId": "2l-tub",
    //             "flavour": "Vanilla",
    //             "quantity": 5
    //         },
    //         {
    //             "productId": "2l-tub",
    //             "flavour": "Chocolate",
    //             "quantity": 5
    //         }
    //     ]
    // }
    //
    // Example duplicate product quantities:
    //
    // {
    //     "items": [
    //         {
    //             "productId": "2l-tub",
    //             "flavour": "Chocolate",
    //             "quantity": 3
    //         },
    //         {
    //             "productId": "2l-tub",
    //             "flavour": "Chocolate",
    //             "quantity": 2
    //         }
    //     ]
    // }
    //
    // Duplicate quantities within the supplied request
    // are merged by ChatbotOrderService.
    //
    // The resulting Chocolate quantity becomes 5.
    //
    // Responsibilities:
    //
    // - Retrieve current wholesale prices.
    // - Validate product IDs and flavours.
    // - Validate quantities.
    // - Merge repeated product/flavour selections.
    // - Calculate verified line subtotals.
    // - Calculate verified monetary totals.
    // - Calculate total product quantity.
    // - Check minimum wholesale quantities.
    // - Return validation errors and quantity warnings.
    //
    // IMPORTANT:
    //
    // A valid selection below the wholesale minimum
    // remains valid for conversational cart preparation.
    //
    // The frontend must block checkout until:
    //
    // valid == true
    //
    // AND
    //
    // minimumsMet == true
    //
    // This endpoint does not modify CartContext.
    // This endpoint does not create an order.
    // This endpoint does not process payment.
    // =====================================================

    @PostMapping(
            value = "/validate-selection",

            consumes = MediaType.APPLICATION_JSON_VALUE
    )
    public ResponseEntity<OrderSelectionResponse> validateSelection(

            @Valid
            @RequestBody
            OrderSelectionRequest request

    ) {

        // =============================================
        // UPDATED: LOG REQUEST METADATA SAFELY
        //
        // Prevent a NullPointerException if the items
        // collection is absent.
        //
        // Actual request and product validation remain
        // controlled by the DTO validation rules and
        // existing service methods.
        //
        // No product IDs, flavours or individual
        // product quantities are logged.
        // =============================================

        int entryCount =
                request == null

                        || request.items() == null

                        ? 0

                        : request.items().size();

        log.debug(
                "Received wholesale selection validation request. Entries: {}",

                entryCount
        );

        // =============================================
        // VALIDATE CURRENT WHOLESALE SELECTION
        //
        // Latest backend catalogue prices are used.
        //
        // The request may contain:
        //
        // - An initial product selection.
        // - Newly requested products.
        // - The full conversational shopping cart.
        // - The existing website shopping cart.
        // - Repeated product/flavour entries.
        //
        // Duplicate product/flavour quantities are
        // merged within the supplied selection by
        // the existing order service.
        //
        // No AI-generated or customer-supplied
        // selling prices are accepted.
        //
        // No previously selected products are
        // automatically appended by this controller.
        // =============================================

        OrderSelectionResponse response =
                chatbotService.validateSelection(
                        request
                );

        // =============================================
        // LOG VALIDATION RESULT
        //
        // Retain existing validation metadata logging.
        //
        // A selection can be valid while its
        // wholesale minimum quantities are not met.
        // =============================================

        log.debug(
                "Selection validation completed. Valid: {}, Minimums met: {}",

                response.valid(),

                response.minimumsMet()
        );

        // =============================================
        // RETURN VALIDATION RESULT
        //
        // HTTP 200 means selection validation was
        // processed successfully at the HTTP level.
        //
        // response.valid indicates whether the
        // supplied products were successfully verified.
        //
        // response.minimumsMet indicates whether
        // wholesale quantity requirements were met.
        //
        // Possible business validation results:
        //
        // 1. valid=true, minimumsMet=true
        //
        //    All products and quantities are verified.
        //    The frontend may enable continued checkout.
        //
        // 2. valid=true, minimumsMet=false
        //
        //    Products and prices are verified.
        //    The customer may continue adding products.
        //    Wholesale checkout remains blocked.
        //
        // 3. valid=false, minimumsMet=false
        //
        //    One or more selection requirements
        //    could not be validated.
        //
        //    The frontend must not replace the existing
        //    verified cart with this invalid selection.
        //
        // Response DTOs are returned unchanged.
        //
        // No additional response wrapping is performed.
        //
        // Responses must not be cached because wholesale
        // catalogue prices and quantities may change.
        // =============================================

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(response);
    }
}
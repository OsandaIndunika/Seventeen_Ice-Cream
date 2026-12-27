package com.seventeen.chatbot_service.exception;

import com.seventeen.chatbot_service.client.FactoryBackendClient.FactoryBackendException;

import com.seventeen.chatbot_service.client.OllamaApiClient.OllamaApiException;

import jakarta.validation.ConstraintViolationException;

import java.time.Instant;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import org.springframework.http.converter.HttpMessageNotReadableException;

import org.springframework.validation.FieldError;

import org.springframework.web.ErrorResponse;

import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;

import org.springframework.web.bind.MethodArgumentNotValidException;

import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

// =====================================================
// GLOBAL EXCEPTION HANDLER
//
// Seventeen Ice Cream - Sathutu Sina Dairies
//
// Centralized error handling for the independent
// chatbot microservice.
//
// Prevents internal application errors from being
// directly exposed to public chatbot customers.
// =====================================================

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log =
            LoggerFactory.getLogger(
                    GlobalExceptionHandler.class
            );

    // =====================================================
    // STANDARD API FIELD ERROR
    //
    // Contains only field name and a safe message.
    //
    // Rejected customer input is not returned.
    // =====================================================

    public record ApiFieldError(

            String field,

            String message

    ) {
    }

    // =====================================================
    // STANDARD API ERROR RESPONSE
    //
    // reply and message contain a customer-friendly
    // explanation.
    //
    // Both fields are provided to simplify future
    // integration with the React chatbot interface.
    // =====================================================

    public record ApiErrorResponse(

            boolean success,

            int status,

            String code,

            String reply,

            String message,

            List<ApiFieldError> errors,

            Instant timestamp

    ) {

        public ApiErrorResponse {

            errors = errors == null

                    ? List.of()

                    : List.copyOf(errors);

            timestamp = timestamp == null

                    ? Instant.now()

                    : timestamp;
        }
    }

    // =====================================================
    // HANDLE REQUEST BODY VALIDATION ERRORS
    //
    // Triggered by @Valid @RequestBody.
    //
    // Examples:
    //
    // - Empty customer message.
    // - Message longer than 500 characters.
    // - More than two previous messages.
    // - Invalid message role.
    // - Missing product ID.
    // - Missing product flavour.
    // - Invalid quantity.
    // =====================================================

    @ExceptionHandler(
            MethodArgumentNotValidException.class
    )
    public ResponseEntity<ApiErrorResponse> handleValidationException(

            MethodArgumentNotValidException exception

    ) {

        // =============================================
        // EXTRACT SAFE VALIDATION ERRORS
        //
        // Do not expose rejected values or technical
        // object-conversion details.
        // =============================================

        List<ApiFieldError> errors =
                exception

                        .getBindingResult()

                        .getAllErrors()

                        .stream()

                        .map(error -> {

                            if (

                                    error instanceof FieldError fieldError

                            ) {

                                String message =
                                        fieldError.isBindingFailure()

                                                ? "Invalid field value."

                                                : safeValidationMessage(

                                                        fieldError.getDefaultMessage()
                                                );

                                return new ApiFieldError(

                                        fieldError.getField(),

                                        message
                                );
                            }

                            return new ApiFieldError(

                                    "request",

                                    safeValidationMessage(

                                            error.getDefaultMessage()
                                    )
                            );
                        })

                        .distinct()

                        .toList();

        // =============================================
        // CUSTOMER-FRIENDLY RESPONSE MESSAGE
        // =============================================

        String message =
                errors.isEmpty()

                        ? "Please check the information you provided."

                        : errors.get(0).message();

        log.debug(

                "Chatbot request validation failed. Error count: {}",

                errors.size()
        );

        return buildErrorResponse(

                HttpStatus.BAD_REQUEST,

                "VALIDATION_ERROR",

                message,

                errors
        );
    }

    // =====================================================
    // HANDLE CONSTRAINT VIOLATION ERRORS
    //
    // Supports Bean Validation errors triggered
    // outside standard request-body validation.
    // =====================================================

    @ExceptionHandler(
            ConstraintViolationException.class
    )
    public ResponseEntity<ApiErrorResponse> handleConstraintViolation(

            ConstraintViolationException exception

    ) {

        List<ApiFieldError> errors =
                exception

                        .getConstraintViolations()

                        .stream()

                        .map(violation ->

                                new ApiFieldError(

                                        violation

                                                .getPropertyPath()

                                                .toString(),

                                        safeValidationMessage(

                                                violation.getMessage()
                                        )
                                )
                        )

                        .distinct()

                        .toList();

        log.debug(

                "Chatbot constraint violation. Error count: {}",

                errors.size()
        );

        return buildErrorResponse(

                HttpStatus.BAD_REQUEST,

                "CONSTRAINT_VIOLATION",

                "Please correct the information you provided.",

                errors
        );
    }

    // =====================================================
    // HANDLE MALFORMED JSON
    //
    // Examples:
    //
    // - Missing JSON request body.
    // - Incorrect JSON syntax.
    // - Invalid field data type.
    // - Unreadable request body.
    //
    // Jackson exception details are not exposed.
    // =====================================================

    @ExceptionHandler(
            HttpMessageNotReadableException.class
    )
    public ResponseEntity<ApiErrorResponse> handleInvalidJson(

            HttpMessageNotReadableException exception

    ) {

        log.debug(

                "Invalid or unreadable chatbot request body."
        );

        return buildErrorResponse(

                HttpStatus.BAD_REQUEST,

                "INVALID_JSON",

                "The request contains missing or invalid data. Please check your request and try again.",

                List.of(

                        new ApiFieldError(

                                "request",

                                "A valid JSON request body is required."
                        )
                )
        );
    }

    // =====================================================
    // HANDLE UNSUPPORTED HTTP REQUEST METHOD
    //
    // Chatbot operations require POST requests.
    //
    // Preserve Spring's Allow response header.
    // =====================================================

    @ExceptionHandler(
            HttpRequestMethodNotSupportedException.class
    )
    public ResponseEntity<ApiErrorResponse> handleUnsupportedMethod(

            HttpRequestMethodNotSupportedException exception

    ) {

        log.debug(
                "Unsupported chatbot HTTP request method."
        );

        return buildErrorResponse(

                HttpStatus.METHOD_NOT_ALLOWED,

                "METHOD_NOT_ALLOWED",

                "The requested HTTP method is not supported for this endpoint.",

                List.of(),

                exception.getHeaders()
        );
    }

    // =====================================================
    // HANDLE UNSUPPORTED REQUEST CONTENT TYPE
    //
    // Chatbot POST requests require:
    //
    // Content-Type: application/json
    // =====================================================

    @ExceptionHandler(
            HttpMediaTypeNotSupportedException.class
    )
    public ResponseEntity<ApiErrorResponse> handleUnsupportedMediaType(

            HttpMediaTypeNotSupportedException exception

    ) {

        log.debug(
                "Unsupported chatbot request content type."
        );

        return buildErrorResponse(

                HttpStatus.UNSUPPORTED_MEDIA_TYPE,

                "UNSUPPORTED_MEDIA_TYPE",

                "Please send the chatbot request using application/json.",

                List.of(),

                exception.getHeaders()
        );
    }

    // =====================================================
    // HANDLE FACTORY BACKEND CONNECTION FAILURE
    //
    // Triggered if an unexpected FactoryBackendException
    // reaches the controller layer.
    //
    // Never allow AI-generated or outdated prices
    // to replace unavailable verified prices.
    // =====================================================

    @ExceptionHandler(
            FactoryBackendException.class
    )
    public ResponseEntity<ApiErrorResponse> handleFactoryBackendException(

            FactoryBackendException exception

    ) {

        log.warn(

                "Factory backend service unavailable during chatbot processing."
        );

        return buildErrorResponse(

                HttpStatus.SERVICE_UNAVAILABLE,

                "FACTORY_BACKEND_UNAVAILABLE",

                "Current wholesale product information is temporarily unavailable. Please try again shortly.",

                List.of()
        );
    }

    // =====================================================
    // HANDLE OLLAMA SERVICE FAILURE
    //
    // Normal Ollama failures are handled by the
    // hybrid chatbot fallback mechanism.
    //
    // This handler provides a final safety layer
    // if an AI exception reaches the controller.
    // =====================================================

    @ExceptionHandler(
            OllamaApiException.class
    )
    public ResponseEntity<ApiErrorResponse> handleOllamaException(

            OllamaApiException exception

    ) {

        log.warn(

                "Ollama API exception reached the chatbot controller."
        );

        return buildErrorResponse(

                HttpStatus.SERVICE_UNAVAILABLE,

                "AI_SERVICE_UNAVAILABLE",

                "Our AI assistant is temporarily unavailable. Please try again shortly or browse our ice cream products directly.",

                List.of()
        );
    }

    // =====================================================
    // HANDLE UNEXPECTED APPLICATION EXCEPTIONS
    //
    // Preserves recognized Spring HTTP error statuses.
    //
    // Unexpected programming or service errors
    // return HTTP 500.
    //
    // Stack traces and raw exception messages are
    // never included in the public API response.
    // =====================================================

    @ExceptionHandler(
            Exception.class
    )
    public ResponseEntity<ApiErrorResponse> handleUnexpectedException(

            Exception exception

    ) {

        // =============================================
        // PRESERVE SPRING HTTP ERROR STATUS
        //
        // Avoid incorrectly turning known HTTP
        // exceptions into Internal Server Errors.
        // =============================================

        if (

                exception instanceof ErrorResponse errorResponse

        ) {

            HttpStatusCode status =
                    errorResponse.getStatusCode();

            String message =
                    switch (status.value()) {

                        case 400 ->

                                "The request contains invalid information.";

                        case 401 ->

                                "Please sign in to continue.";

                        case 403 ->

                                "You do not have permission to access this resource.";

                        case 404 ->

                                "The requested resource could not be found.";

                        case 405 ->

                                "The requested HTTP method is not supported.";

                        case 406 ->

                                "The requested response format is not supported.";

                        case 415 ->

                                "The request content type is not supported.";

                        case 429 ->

                                "Too many requests. Please try again shortly.";

                        case 503 ->

                                "The requested service is temporarily unavailable.";

                        default ->

                                "Unable to process the request.";
                    };

            log.warn(

                    "Framework HTTP error during chatbot processing. Status: {}, Type: {}",

                    status.value(),

                    exception.getClass().getSimpleName()
            );

            return buildErrorResponse(

                    status,

                    "HTTP_" + status.value(),

                    message,

                    List.of(),

                    errorResponse.getHeaders()
            );
        }

        // =============================================
        // UNEXPECTED INTERNAL APPLICATION FAILURE
        //
        // Log the exception type without exposing
        // customer messages or request contents.
        // =============================================

        log.error(

                "Unexpected chatbot microservice error. Type: {}",

                exception.getClass().getName()
        );

        return buildErrorResponse(

                HttpStatus.INTERNAL_SERVER_ERROR,

                "INTERNAL_SERVER_ERROR",

                "Sorry, something went wrong while processing your request. Please try again.",

                List.of()
        );
    }

    // =====================================================
    // SAFE VALIDATION MESSAGE
    // =====================================================

    private String safeValidationMessage(

            String message

    ) {

        if (

                message == null ||

                message.isBlank()

        ) {

            return "Invalid field value.";
        }

        String normalized =
                message.trim();

        // Prevent unnecessarily long error messages.

        if (normalized.length() > 250) {

            return "Invalid field value.";
        }

        return normalized;
    }

    // =====================================================
    // BUILD STANDARD API ERROR RESPONSE
    // =====================================================

    private ResponseEntity<ApiErrorResponse> buildErrorResponse(

            HttpStatusCode status,

            String code,

            String message,

            List<ApiFieldError> errors

    ) {

        return buildErrorResponse(

                status,

                code,

                message,

                errors,

                new HttpHeaders()
        );
    }

    // =====================================================
    // BUILD STANDARD API ERROR RESPONSE WITH HEADERS
    //
    // Preserves important framework HTTP headers.
    //
    // Error responses must not be cached.
    // =====================================================

    private ResponseEntity<ApiErrorResponse> buildErrorResponse(

            HttpStatusCode status,

            String code,

            String message,

            List<ApiFieldError> errors,

            HttpHeaders headers

    ) {

        ApiErrorResponse response =
                new ApiErrorResponse(

                        false,

                        status.value(),

                        code,

                        message,

                        message,

                        errors,

                        Instant.now()
                );

        return ResponseEntity

                .status(status)

                .headers(headers)

                .cacheControl(
                        CacheControl.noStore()
                )

                .contentType(
                        MediaType.APPLICATION_JSON
                )

                .body(response);
    }
}
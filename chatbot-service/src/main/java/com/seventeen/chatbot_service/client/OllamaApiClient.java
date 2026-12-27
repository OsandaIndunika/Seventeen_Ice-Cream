package com.seventeen.chatbot_service.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.Semaphore;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;

import org.springframework.http.MediaType;

import org.springframework.stereotype.Component;

import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

// =====================================================
// OLLAMA API CLIENT
//
// Provides local AI assistance for the Seventeen
// Ice Cream wholesale customer chatbot.
//
// Rule-based services remain responsible for:
//
// - Verified wholesale prices.
// - Product availability information.
// - Wholesale minimum quantities.
// - Customer account requirements.
// - Payment information.
// - Order selection validation.
//
// Ollama provides general conversational assistance.
//
// Ollama must never directly authenticate customers,
// process payments or create wholesale orders.
// =====================================================

@Component
public class OllamaApiClient {

    private static final Logger log =
            LoggerFactory.getLogger(
                    OllamaApiClient.class
            );

    // =====================================================
    // AI RESPONSE INSTRUCTIONS
    //
    // Additional trusted instructions for general
    // conversational responses.
    //
    // These instructions are not added to structured
    // JSON extraction requests.
    // =====================================================

    private static final String RESPONSE_INSTRUCTIONS = """

            Additional response requirements:

            Answer in the preferred response language
            specified in the system instructions.

            Keep the answer short, clear and complete.

            Prefer two or three short sentences or
            no more than three concise suggestions.

            Complete the final sentence before ending.

            Do not introduce invented company products,
            flavour combinations, prices or discounts.

            If verified catalogue information is not
            provided, offer general ideas without
            claiming that they are available products.

            You may provide general ice cream serving,
            birthday, celebration and party ideas.

            Do not invent payment methods.

            The supported wholesale payment methods are:

            - Cash
            - Bank Transfer
            - Cheque
            - Credit

            Final payment eligibility must be verified
            by the authenticated checkout service.

            Never request passwords, authentication
            tokens, banking passwords, PINs or OTPs.

            Never claim that registration, authentication,
            payment or order placement has succeeded.

            Customers must explicitly confirm their
            final verified order through the checkout
            controls.

            Return only the customer-facing answer.
            Do not include internal reasoning.

            """;

    // =====================================================
    // OLLAMA API CONFIGURATION
    // =====================================================

    private final RestClient restClient;

    private final boolean enabled;

    private final String model;

    private final String chatPath;

    private final int contextLength;

    private final int maxOutputTokens;

    private final double temperature;

    private final boolean thinkingEnabled;

    private final int keepAlive;

    // =====================================================
    // AI CONCURRENCY CONTROL
    //
    // Protects the local development machine from
    // excessive simultaneous AI requests.
    //
    // Default:
    //
    // One AI request at a time.
    //
    // Rule-based requests are unaffected.
    // =====================================================

    private final Semaphore aiRequestPermit;

    // =====================================================
    // CONSTRUCTOR
    // =====================================================

    public OllamaApiClient(

            @Qualifier("ollamaRestClient")
            RestClient restClient,

            @Value("${ollama.api.enabled:true}")
            boolean enabled,

            @Value("${ollama.api.model:qwen3:0.6b}")
            String model,

            @Value("${ollama.api.chat-path:/api/chat}")
            String chatPath,

            @Value("${ollama.api.context-length:2048}")
            int contextLength,

            @Value("${ollama.api.max-output-tokens:256}")
            int maxOutputTokens,

            @Value("${ollama.api.temperature:0.1}")
            double temperature,

            @Value("${ollama.api.thinking-enabled:false}")
            boolean thinkingEnabled,

            @Value("${ollama.api.keep-alive:0}")
            int keepAlive,

            @Value("${chatbot.max-concurrent-ai-requests:1}")
            int maxConcurrentAiRequests

    ) {

        this.restClient =
                Objects.requireNonNull(

                        restClient,

                        "The Ollama RestClient is required."
                );

        // =============================================
        // VALIDATE MODEL CONFIGURATION
        // =============================================

        if (model == null || model.isBlank()) {

            throw new IllegalArgumentException(
                    "An Ollama model must be configured."
            );
        }

        String configuredModel =
                model.trim();

        String normalizedModel =
                configuredModel.toLowerCase(
                        Locale.ROOT
                );

        // Prevent accidental configuration of
        // an explicitly named cloud model.

        if (

                normalizedModel.endsWith(":cloud") ||

                normalizedModel.endsWith("-cloud")

        ) {

            throw new IllegalArgumentException(
                    "A local Ollama model must be configured."
            );
        }

        // =============================================
        // VALIDATE API PATH
        // =============================================

        if (chatPath == null || chatPath.isBlank()) {

            throw new IllegalArgumentException(
                    "Ollama chat API path must not be empty."
            );
        }

        // =============================================
        // VALIDATE CONTEXT AND OUTPUT TOKEN LIMITS
        // =============================================

        if (

                contextLength <= 0 ||

                maxOutputTokens <= 0 ||

                maxOutputTokens >= contextLength

        ) {

            throw new IllegalArgumentException(

                    "Invalid Ollama token configuration. " +

                    "The output token limit must be smaller " +

                    "than the context length."
            );
        }

        // =============================================
        // VALIDATE TEMPERATURE
        // =============================================

        if (

                !Double.isFinite(temperature) ||

                temperature < 0 ||

                temperature > 2

        ) {

            throw new IllegalArgumentException(
                    "Invalid Ollama temperature configuration."
            );
        }

        // =============================================
        // VALIDATE CONCURRENT REQUEST LIMIT
        // =============================================

        if (maxConcurrentAiRequests < 1) {

            throw new IllegalArgumentException(
                    "At least one concurrent AI request must be permitted."
            );
        }

        // =============================================
        // STORE CONFIGURATION
        // =============================================

        this.enabled = enabled;

        this.model = configuredModel;

        this.chatPath = chatPath.trim();

        this.contextLength = contextLength;

        this.maxOutputTokens = maxOutputTokens;

        this.temperature = temperature;

        this.thinkingEnabled = thinkingEnabled;

        this.keepAlive = keepAlive;

        this.aiRequestPermit =
                new Semaphore(
                        maxConcurrentAiRequests
                );

        // =============================================
        // SAFE STARTUP LOGGING
        //
        // Never log customer messages, passwords,
        // authentication tokens or payment information.
        // =============================================

        log.info(

                "Ollama client configured. " +

                "Enabled: {}, Model: {}, " +

                "Context length: {}, Maximum output tokens: {}, " +

                "Temperature: {}, Thinking enabled: {}, " +

                "Keep alive: {}, Concurrent requests: {}",

                this.enabled,

                this.model,

                this.contextLength,

                this.maxOutputTokens,

                this.temperature,

                this.thinkingEnabled,

                this.keepAlive,

                maxConcurrentAiRequests
        );
    }

    // =====================================================
    // CHECK WHETHER LOCAL AI IS ENABLED
    // =====================================================

    public boolean isEnabled() {

        return enabled;
    }

    // =====================================================
    // GET CONFIGURED AI MODEL
    // =====================================================

    public String getModel() {

        return model;
    }

    // =====================================================
    // STANDARD CONVERSATIONAL AI RESPONSE
    //
    // Used for:
    //
    // - General customer questions.
    // - Natural language assistance.
    // - Birthday celebration ideas.
    // - Ice cream serving suggestions.
    // - General party recommendations.
    //
    // Verified company information must come from
    // trusted business services.
    // =====================================================

    public String chat(

            String systemPrompt,

            String userMessage

    ) {

        return executeChat(

                systemPrompt,

                userMessage,

                null
        );
    }

    // =====================================================
    // STRUCTURED AI RESPONSE
    //
    // Used for extracting structured information:
    //
    // - Product names.
    // - Requested flavours.
    // - Requested quantities.
    // - Customer intentions.
    //
    // The schema must originate from trusted backend code.
    //
    // Extracted information must still be validated
    // independently by the relevant business service.
    // =====================================================

    public String chatStructured(

            String systemPrompt,

            String userMessage,

            Map<String, Object> jsonSchema

    ) {

        if (

                jsonSchema == null ||

                jsonSchema.isEmpty()

        ) {

            throw new IllegalArgumentException(
                    "A JSON schema is required for structured AI responses."
            );
        }

        return executeChat(

                systemPrompt,

                userMessage,

                jsonSchema
        );
    }

    // =====================================================
    // EXECUTE OLLAMA CHAT REQUEST
    // =====================================================

    private String executeChat(

            String systemPrompt,

            String userMessage,

            Map<String, Object> jsonSchema

    ) {

        // =============================================
        // CHECK WHETHER AI ASSISTANCE IS ENABLED
        // =============================================

        if (!enabled) {

            throw new OllamaApiException(
                    "AI assistance is currently disabled."
            );
        }

        // =============================================
        // VALIDATE TRUSTED SYSTEM PROMPT
        // =============================================

        if (

                systemPrompt == null ||

                systemPrompt.isBlank()

        ) {

            throw new IllegalArgumentException(
                    "System prompt must not be empty."
            );
        }

        // =============================================
        // VALIDATE CUSTOMER MESSAGE
        // =============================================

        if (

                userMessage == null ||

                userMessage.isBlank()

        ) {

            throw new IllegalArgumentException(
                    "Customer message must not be empty."
            );
        }

        // =============================================
        // PREVENT EXCESSIVE SIMULTANEOUS AI REQUESTS
        //
        // No unlimited waiting queue is created.
        //
        // The existing hybrid chatbot service can
        // provide a fallback if Ollama is busy.
        // =============================================

        if (!aiRequestPermit.tryAcquire()) {

            log.debug(

                    "Ollama concurrency limit reached. Model: {}",

                    model
            );

            throw new OllamaApiException(
                    "AI assistance is busy. Please try again shortly."
            );
        }

        long startedAt =
                System.nanoTime();

        boolean structuredResponse =
                jsonSchema != null;

        try {

            // =========================================
            // BUILD OLLAMA REQUEST BODY
            // =========================================

            Map<String, Object> requestBody =
                    buildRequestBody(

                            systemPrompt,

                            userMessage,

                            jsonSchema
                    );

            log.debug(

                    "Starting Ollama request. " +

                    "Model: {}, Structured response: {}",

                    model,

                    structuredResponse
            );

            // =========================================
            // CALL CONFIGURED OLLAMA API
            //
            // Default endpoint:
            //
            // POST http://localhost:11434/api/chat
            //
            // The base URL and connection/read
            // timeouts are controlled by the existing
            // ollamaRestClient configuration.
            // =========================================

            OllamaChatResponse response =
                    restClient

                            .post()

                            .uri(chatPath)

                            .contentType(
                                    MediaType.APPLICATION_JSON
                            )

                            .accept(
                                    MediaType.APPLICATION_JSON
                            )

                            .body(requestBody)

                            .retrieve()

                            .body(
                                    OllamaChatResponse.class
                            );

            // =========================================
            // VALIDATE RESPONSE BEFORE RETURNING
            // =========================================

            String content =
                    validateResponse(

                            response,

                            structuredResponse
                    );

            long elapsedMilliseconds =
                    (
                            System.nanoTime() -
                            startedAt
                    ) / 1_000_000L;

            // Do not log the generated customer answer.

            log.debug(

                    "Ollama request completed. " +

                    "Model: {}, Duration: {} ms, " +

                    "Response characters: {}, Structured: {}",

                    model,

                    elapsedMilliseconds,

                    content.length(),

                    structuredResponse
            );

            return content;

        } catch (RestClientException exception) {

            long elapsedMilliseconds =
                    (
                            System.nanoTime() -
                            startedAt
                    ) / 1_000_000L;

            // =========================================
            // HTTP OR CONNECTION FAILURE
            //
            // Do not expose raw HTTP error bodies
            // or internal server information.
            // =========================================

            log.warn(

                    "Ollama request failed. " +

                    "Model: {}, Duration: {} ms, Error type: {}",

                    model,

                    elapsedMilliseconds,

                    exception.getClass().getSimpleName()
            );

            throw new OllamaApiException(

                    "AI assistance is temporarily unavailable.",

                    exception
            );

        } catch (OllamaApiException exception) {

            // =========================================
            // INVALID OR INCOMPLETE AI RESPONSE
            // =========================================

            log.warn(

                    "Ollama response was rejected. " +

                    "Model: {}, Reason: {}",

                    model,

                    exception.getMessage()
            );

            throw exception;

        } finally {

            // =========================================
            // ALWAYS RELEASE THE AI REQUEST PERMIT
            //
            // Includes:
            //
            // - Successful requests.
            // - HTTP errors.
            // - Invalid model responses.
            // - Empty responses.
            // - Output limit failures.
            // =========================================

            aiRequestPermit.release();
        }
    }

    // =====================================================
    // BUILD OLLAMA REQUEST BODY
    //
    // Uses the existing Ollama /api/chat endpoint.
    // =====================================================

    private Map<String, Object> buildRequestBody(

            String systemPrompt,

            String userMessage,

            Map<String, Object> jsonSchema

    ) {

        boolean structuredResponse =
                jsonSchema != null;

        Map<String, Object> request =
                new LinkedHashMap<>();

        // =============================================
        // CONFIGURED LOCAL AI MODEL
        // =============================================

        request.put(

                "model",

                model
        );

        // =============================================
        // BUILD TRUSTED SYSTEM INSTRUCTIONS
        // =============================================

        String effectiveSystemPrompt =
                buildEffectiveSystemPrompt(

                        systemPrompt,

                        structuredResponse
                );

        // =============================================
        // SEPARATE SYSTEM AND CUSTOMER MESSAGES
        //
        // Customer-provided content must never be
        // assigned the system role.
        // =============================================

        List<Map<String, String>> messages =
                List.of(

                        Map.of(

                                "role",
                                "system",

                                "content",
                                effectiveSystemPrompt
                        ),

                        Map.of(

                                "role",
                                "user",

                                "content",
                                userMessage
                        )
                );

        request.put(

                "messages",

                messages
        );

        // =============================================
        // DISABLE STREAMING
        //
        // Return a complete response so that it can
        // be validated before sending it to the UI.
        // =============================================

        request.put(

                "stream",

                false
        );

        // =============================================
        // QWEN3 THINKING MODE
        //
        // Disabled by default to reduce unnecessary
        // reasoning tokens and response latency.
        // =============================================

        request.put(

                "think",

                thinkingEnabled
        );

        // =============================================
        // MODEL MEMORY MANAGEMENT
        //
        // keep_alive = 0
        //
        // Requests that Ollama unload the model after
        // the request finishes.
        //
        // Useful for a development machine with
        // limited available memory.
        // =============================================

        request.put(

                "keep_alive",

                keepAlive
        );

        // =============================================
        // GENERATION OPTIONS
        // =============================================

        Map<String, Object> options =
                new LinkedHashMap<>();

        // Default: 2048 context tokens.

        options.put(

                "num_ctx",

                contextLength
        );

        // Default: 256 generated tokens.

        options.put(

                "num_predict",

                maxOutputTokens
        );

        // Low temperature for more controlled answers.

        options.put(

                "temperature",

                temperature
        );

        request.put(

                "options",

                options
        );

        // =============================================
        // OPTIONAL STRUCTURED JSON RESPONSE
        //
        // Do not add general conversation instructions
        // to structured extraction requests.
        // =============================================

        if (structuredResponse) {

            request.put(

                    "format",

                    jsonSchema
            );
        }

        return request;
    }

    // =====================================================
    // BUILD EFFECTIVE SYSTEM PROMPT
    //
    // Preserves the trusted instructions generated by
    // ChatbotPromptService.
    //
    // Adds additional instructions only for ordinary
    // customer-facing conversational responses.
    // =====================================================

    private String buildEffectiveSystemPrompt(

            String systemPrompt,

            boolean structuredResponse

    ) {

        String trustedPrompt =
                systemPrompt.strip();

        // Structured JSON extraction must not
        // receive conversational formatting rules.

        if (structuredResponse) {

            return trustedPrompt;
        }

        return trustedPrompt +

                "\n\n" +

                RESPONSE_INSTRUCTIONS.strip();
    }

    // =====================================================
    // VALIDATE OLLAMA RESPONSE
    //
    // Reject incomplete responses instead of displaying
    // partially generated sentences to the customer.
    // =====================================================

    private String validateResponse(

            OllamaChatResponse response,

            boolean structuredResponse

    ) {

        // =============================================
        // CHECK RESPONSE BODY
        // =============================================

        if (response == null) {

            throw new OllamaApiException(
                    "Ollama returned an empty response."
            );
        }

        // =============================================
        // CHECK RESPONSE COMPLETION
        // =============================================

        if (!Boolean.TRUE.equals(response.done())) {

            throw new OllamaApiException(
                    "Ollama returned an incomplete response."
            );
        }

        // =============================================
        // NORMALIZE COMPLETION REASON
        // =============================================

        String doneReason =
                response.doneReason() == null

                        ? ""

                        : response.doneReason()

                                .trim()

                                .toLowerCase(
                                        Locale.ROOT
                                );

        // =============================================
        // CHECK WHETHER OUTPUT LIMIT WAS REACHED
        //
        // Previous implementation rejected truncated
        // structured responses only.
        //
        // Now both ordinary text and structured JSON
        // responses are rejected when generation ends
        // because of the output length limit.
        // =============================================

        if ("length".equals(doneReason)) {

            if (structuredResponse) {

                throw new OllamaApiException(
                        "The structured AI response exceeded the output limit."
                );
            }

            throw new OllamaApiException(
                    "The AI response exceeded the output limit."
            );
        }

        // =============================================
        // CHECK ASSISTANT MESSAGE
        // =============================================

        if (response.message() == null) {

            throw new OllamaApiException(
                    "Ollama returned no assistant message."
            );
        }

        OllamaMessage assistantMessage =
                response.message();

        // =============================================
        // VALIDATE MESSAGE ROLE
        // =============================================

        if (

                assistantMessage.role() == null ||

                !"assistant".equalsIgnoreCase(

                        assistantMessage.role().trim()

                )

        ) {

            throw new OllamaApiException(
                    "Ollama returned an invalid assistant message."
            );
        }

        // =============================================
        // EXTRACT CUSTOMER-FACING CONTENT
        //
        // Thinking metadata and other internal model
        // information are not returned to the frontend.
        // =============================================

        String content =
                assistantMessage.content();

        if (content == null || content.isBlank()) {

            throw new OllamaApiException(
                    "Ollama returned an empty assistant message."
            );
        }

        String cleanedContent =
                content.strip();

        // =============================================
        // FINAL CONTENT VALIDATION
        // =============================================

        if (cleanedContent.isBlank()) {

            throw new OllamaApiException(
                    "Ollama returned no usable assistant content."
            );
        }

        // Structured content must still be parsed
        // and validated against its expected schema
        // by the calling business service.

        return cleanedContent;
    }

    // =====================================================
    // OLLAMA API RESPONSE STRUCTURE
    //
    // Existing public record signature is preserved.
    //
    // Additional Ollama metadata is ignored.
    // =====================================================

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record OllamaChatResponse(

            String model,

            OllamaMessage message,

            Boolean done,

            @JsonProperty("done_reason")
            String doneReason

    ) {
    }

    // =====================================================
    // OLLAMA ASSISTANT MESSAGE
    //
    // Only the assistant role and final answer
    // are extracted.
    //
    // Separate thinking metadata is ignored.
    // =====================================================

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record OllamaMessage(

            String role,

            String content

    ) {
    }

    // =====================================================
    // CUSTOM OLLAMA API EXCEPTION
    //
    // Preserves compatibility with the existing
    // hybrid chatbot service and fallback handling.
    // =====================================================

    public static class OllamaApiException

            extends RuntimeException {

        public OllamaApiException(

                String message

        ) {

            super(message);
        }

        public OllamaApiException(

                String message,

                Throwable cause

        ) {

            super(message, cause);
        }
    }
}
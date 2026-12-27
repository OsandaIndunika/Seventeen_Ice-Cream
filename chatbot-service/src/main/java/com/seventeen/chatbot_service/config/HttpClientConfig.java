package com.seventeen.chatbot_service.config;

import java.time.Duration;

import org.springframework.beans.factory.annotation.Value;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;

import org.springframework.http.client.SimpleClientHttpRequestFactory;

import org.springframework.web.client.RestClient;

@Configuration
public class HttpClientConfig {

    // =====================================================
    // OLLAMA REST CLIENT
    //
    // Default URL:
    // http://localhost:11434
    //
    // No external AI API key is required.
    // =====================================================

    @Bean("ollamaRestClient")
    public RestClient ollamaRestClient(

            RestClient.Builder builder,

            @Value(
                    "${ollama.api.base-url:http://localhost:11434}"
            )
            String baseUrl,

            @Value(
                    "${ollama.api.connect-timeout-seconds:5}"
            )
            int connectTimeoutSeconds,

            @Value(
                    "${ollama.api.read-timeout-seconds:45}"
            )
            int readTimeoutSeconds

    ) {

        SimpleClientHttpRequestFactory requestFactory =
                createRequestFactory(
                        connectTimeoutSeconds,
                        readTimeoutSeconds
                );

        return builder.clone()

                .baseUrl(normalizeBaseUrl(baseUrl))

                .requestFactory(requestFactory)

                .defaultHeader(
                        HttpHeaders.ACCEPT,

                        MediaType.APPLICATION_JSON_VALUE
                )

                .build();
    }

    // =====================================================
    // FACTORY BACKEND REST CLIENT
    //
    // Default URL:
    // http://localhost:8090
    //
    // Used to retrieve authoritative wholesale
    // product and flavour prices.
    // =====================================================

    @Bean("factoryBackendRestClient")
    public RestClient factoryBackendRestClient(

            RestClient.Builder builder,

            @Value(
                    "${factory.backend.base-url:http://localhost:8090}"
            )
            String baseUrl,

            @Value(
                    "${factory.backend.timeout-seconds:10}"
            )
            int timeoutSeconds

    ) {

        SimpleClientHttpRequestFactory requestFactory =
                createRequestFactory(
                        timeoutSeconds,
                        timeoutSeconds
                );

        return builder.clone()

                .baseUrl(normalizeBaseUrl(baseUrl))

                .requestFactory(requestFactory)

                .defaultHeader(
                        HttpHeaders.ACCEPT,

                        MediaType.APPLICATION_JSON_VALUE
                )

                .build();
    }

    // =====================================================
    // CREATE HTTP REQUEST FACTORY
    //
    // Separate timeouts prevent an unavailable service
    // from keeping chatbot requests waiting indefinitely.
    // =====================================================

    private SimpleClientHttpRequestFactory createRequestFactory(

            int connectTimeoutSeconds,

            int readTimeoutSeconds

    ) {

        if (connectTimeoutSeconds <= 0) {

            throw new IllegalArgumentException(
                    "Connection timeout must be greater than zero."
            );
        }

        if (readTimeoutSeconds <= 0) {

            throw new IllegalArgumentException(
                    "Read timeout must be greater than zero."
            );
        }

        SimpleClientHttpRequestFactory factory =
                new SimpleClientHttpRequestFactory();

        factory.setConnectTimeout(
                Duration.ofSeconds(
                        connectTimeoutSeconds
                )
        );

        factory.setReadTimeout(
                Duration.ofSeconds(
                        readTimeoutSeconds
                )
        );

        return factory;
    }

    // =====================================================
    // NORMALIZE BASE URL
    //
    // Removes unnecessary trailing slashes.
    //
    // URLs come from application.properties or
    // deployment environment variables.
    // =====================================================

    private String normalizeBaseUrl(String baseUrl) {

        if (baseUrl == null || baseUrl.isBlank()) {

            throw new IllegalArgumentException(
                    "Service base URL must not be empty."
            );
        }

        String normalized =
                baseUrl.trim().replaceAll("/+$", "");

        if (
                !normalized.startsWith("http://") &&
                !normalized.startsWith("https://")
        ) {

            throw new IllegalArgumentException(
                    "Service base URL must use HTTP or HTTPS."
            );
        }

        return normalized;
    }
}
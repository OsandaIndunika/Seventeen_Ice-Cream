package com.seventeen.chatbot_service.service;

import java.time.Duration;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.beans.factory.annotation.Value;

import org.springframework.stereotype.Service;

// =====================================================
// AI AVAILABILITY SERVICE
//
// Lightweight circuit breaker for local Ollama.
//
// Circuit states:
//
// CLOSED    - Normal operation.
// OPEN      - Temporarily block AI requests.
// HALF_OPEN - Allow a single recovery request.
//
// Designed for limited-memory environments.
// =====================================================

@Service
public class AiAvailabilityService {

    private static final Logger log =
            LoggerFactory.getLogger(
                    AiAvailabilityService.class
            );

    private final int failureThreshold;

    private final long cooldownNanos;

    // =====================================================
    // CIRCUIT BREAKER STATE
    // =====================================================

    private int consecutiveFailures = 0;

    private boolean circuitOpen = false;

    private long openedAtNanos = 0L;

    // Only one AI request may be active at this layer.

    private boolean requestInProgress = false;

    // =====================================================
    // CONSTRUCTOR
    // =====================================================

    public AiAvailabilityService(

            @Value("${chatbot.ai.failure-threshold:3}")
            int failureThreshold,

            @Value("${chatbot.ai.cooldown-seconds:60}")
            int cooldownSeconds

    ) {

        if (failureThreshold < 1) {

            throw new IllegalArgumentException(
                    "AI failure threshold must be greater than zero."
            );
        }

        if (cooldownSeconds < 1) {

            throw new IllegalArgumentException(
                    "AI cooldown must be greater than zero."
            );
        }

        this.failureThreshold =
                failureThreshold;

        this.cooldownNanos =
                Duration

                        .ofSeconds(cooldownSeconds)

                        .toNanos();
    }

    // =====================================================
    // REQUEST PERMISSION TO USE OLLAMA
    //
    // Synchronized state prevents simultaneous
    // recovery attempts and overlapping AI requests.
    //
    // The synchronized lock is released before
    // the actual HTTP request occurs.
    // =====================================================

    public synchronized boolean tryAcquire() {

        // =============================================
        // ANOTHER AI REQUEST IS ALREADY RUNNING
        // =============================================

        if (requestInProgress) {

            return false;
        }

        // =============================================
        // CIRCUIT IS OPEN
        // =============================================

        if (circuitOpen) {

            if (!cooldownExpired()) {

                return false;
            }

            // Cooldown expired.
            //
            // Allow exactly one recovery attempt.

            log.info(

                    "Ollama circuit entering HALF_OPEN recovery state."
            );
        }

        requestInProgress = true;

        return true;
    }

    // =====================================================
    // COMPLETE AI REQUEST
    //
    // Must be called after every successful
    // tryAcquire() operation.
    // =====================================================

    public synchronized void completeRequest(

            boolean success

    ) {

        if (!requestInProgress) {

            return;
        }

        try {

            if (success) {

                recordSuccess();

            } else {

                recordFailure();
            }

        } finally {

            requestInProgress = false;
        }
    }

    // =====================================================
    // RECORD SUCCESSFUL OLLAMA REQUEST
    // =====================================================

    private void recordSuccess() {

        boolean wasOpen =
                circuitOpen;

        consecutiveFailures = 0;

        circuitOpen = false;

        openedAtNanos = 0L;

        if (wasOpen) {

            log.info(
                    "Ollama recovered. Circuit is CLOSED."
            );
        }
    }

    // =====================================================
    // RECORD FAILED OLLAMA REQUEST
    // =====================================================

    private void recordFailure() {

        // =============================================
        // FAILED HALF-OPEN RECOVERY ATTEMPT
        // =============================================

        if (circuitOpen) {

            consecutiveFailures =
                    failureThreshold;

            openCircuit();

            return;
        }

        // =============================================
        // NORMAL FAILURE COUNTING
        // =============================================

        if (
                consecutiveFailures <
                failureThreshold
        ) {

            consecutiveFailures++;
        }

        log.warn(

                "Ollama request failed. Consecutive failures: {}/{}",

                consecutiveFailures,

                failureThreshold
        );

        // =============================================
        // FAILURE THRESHOLD REACHED
        // =============================================

        if (

                consecutiveFailures >=

                failureThreshold

        ) {

            openCircuit();
        }
    }

    // =====================================================
    // OPEN CIRCUIT
    //
    // System.nanoTime is used for elapsed time
    // measurement rather than wall-clock timestamps.
    // =====================================================

    private void openCircuit() {

        circuitOpen = true;

        openedAtNanos =
                System.nanoTime();

        log.warn(

                "Ollama circuit is OPEN. AI requests are temporarily disabled."
        );
    }

    // =====================================================
    // CHECK WHETHER COOLDOWN HAS EXPIRED
    // =====================================================

    private boolean cooldownExpired() {

        return

                System.nanoTime() -

                openedAtNanos

                >= cooldownNanos;
    }

    // =====================================================
    // CHECK WHETHER AI REQUEST CAN CURRENTLY START
    //
    // This method is informational only.
    //
    // tryAcquire() must still be called before
    // performing an actual AI request.
    // =====================================================

    public synchronized boolean isAvailable() {

        if (requestInProgress) {

            return false;
        }

        return

                !circuitOpen ||

                cooldownExpired();
    }

    // =====================================================
    // GET CURRENT CIRCUIT STATE
    // =====================================================

    public synchronized String getState() {

        if (!circuitOpen) {

            return "CLOSED";
        }

        return cooldownExpired()

                ? "HALF_OPEN"

                : "OPEN";
    }

    // =====================================================
    // GET CONSECUTIVE FAILURE COUNT
    // =====================================================

    public synchronized int getConsecutiveFailures() {

        return consecutiveFailures;
    }

    // =====================================================
    // CHECK ACTIVE AI REQUEST
    // =====================================================

    public synchronized boolean isRequestInProgress() {

        return requestInProgress;
    }

    // =====================================================
    // GET REMAINING COOLDOWN
    // =====================================================

    public synchronized long getRemainingCooldownSeconds() {

        if (!circuitOpen) {

            return 0;
        }

        long elapsed =
                System.nanoTime() -
                openedAtNanos;

        long remaining =
                Math.max(

                        0L,

                        cooldownNanos - elapsed
                );

        // Round up so that a positive remaining
        // cooldown is not displayed as zero.

        return

                (remaining + 999_999_999L) /

                1_000_000_000L;
    }
}
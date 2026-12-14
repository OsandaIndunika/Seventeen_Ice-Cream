package com.seventeen.project.dto;

import java.time.Instant;

public record AdminVehicleTrackingDto(

        Long vehicleId,

        String vehicleNumber,

        String deliveryPersonName,

        Double latitude,

        Double longitude,

        Double accuracy,

        Instant lastUpdated,

        Long secondsSinceUpdate,

        String trackingStatus

) {}
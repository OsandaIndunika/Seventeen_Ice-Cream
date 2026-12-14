
package com.seventeen.project.controller;

import com.seventeen.project.service.AdminPriceManagementService;
import com.seventeen.project.service.AdminPriceManagementService.UpdatePriceRequest;

import java.security.Principal;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin/prices")
@PreAuthorize("hasRole('ADMIN')")
public class AdminPriceManagementController {

    private final AdminPriceManagementService service;

    public AdminPriceManagementController(
            AdminPriceManagementService service
    ) {
        this.service = service;
    }

    // Validate authenticated administrator.

    private String emailOf(Principal principal) {
        if (principal == null ||
                principal.getName() == null ||
                principal.getName().isBlank()) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Please log in again"
            );
        }

        return principal.getName();
    }

    // Retrieve wholesale and retail prices.

    @GetMapping
    public Map<String, Object> prices(
            Principal principal
    ) {
        return service.getPrices(
                emailOf(principal)
        );
    }

    // Update an existing wholesale product price.

    @PutMapping("/{productId}")
    public Map<String, Object> updateWholesalePrice(
            @PathVariable("productId") String productId,
            @RequestBody UpdatePriceRequest request,
            Principal principal
    ) {
        return service.updateWholesalePrice(
                emailOf(principal),
                productId,
                request
        );
    }

    // Retrieve the existing outlet retail price list.

    @GetMapping("/retail")
    public List<Map<String, Object>> retailPrices(
            Principal principal
    ) {
        return service.getRetailPrices(
                emailOf(principal)
        );
    }

    // Update a specific existing outlet retail price.

    @PutMapping("/retail/{priceId}")
    public Map<String, Object> updateRetailPrice(
            @PathVariable("priceId") String priceId,
            @RequestBody UpdatePriceRequest request,
            Principal principal
    ) {
        return service.updateRetailPrice(
                emailOf(principal),
                priceId,
                request
        );
    }

    // Retrieve existing outlet serving options.

    @GetMapping("/serving-options")
    public List<Map<String, Object>> servingOptions(
            Principal principal
    ) {
        return service.getServingOptions(
                emailOf(principal)
        );
    }

    // Update an existing outlet serving option price.

    @PutMapping("/serving-options/{priceId}")
    public Map<String, Object> updateServingOptionPrice(
            @PathVariable("priceId") String priceId,
            @RequestBody UpdatePriceRequest request,
            Principal principal
    ) {
        return service.updateServingOptionPrice(
                emailOf(principal),
                priceId,
                request
        );
    }

    // Retrieve latest price change history.

    @GetMapping("/history")
    public List<Map<String, Object>> history(
            Principal principal
    ) {
        return service.getPriceHistory(
                emailOf(principal)
        );
    }

    // Retrieve price change history for one product.

    @GetMapping("/{productId}/history")
    public List<Map<String, Object>> productHistory(
            @PathVariable("productId") String productId,
            Principal principal
    ) {
        return service.getProductPriceHistory(
                emailOf(principal),
                productId
        );
    }
}

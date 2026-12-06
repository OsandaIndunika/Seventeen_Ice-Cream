package com.seventeen.project.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "outlet_performance")
public class OutletPerformance {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "outlet_id")
    private Long outletId;

    @Column(name = "record_date", nullable = false)
    private LocalDate recordDate;

    @Column(name = "month_name", length = 20)
    private String monthName;

    @Column(name = "manager_name", nullable = false, length = 120)
    private String managerName;

    @Column(name = "sales_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal salesAmount;

    @Column(name = "top_product", nullable = false, length = 120)
    private String topProduct;

    @Column(name = "top_product_volume_liters")
    private Integer topProductVolumeLiters;

    @Column(name = "stock_status", nullable = false, length = 80)
    private String stockStatus;

    public void OutletPerformance() {
    }

    public void OutletPerformance(Long outletId, LocalDate recordDate, String monthName,
                                  String managerName, BigDecimal salesAmount, String topProduct,
                                  Integer topProductVolumeLiters, String stockStatus) {
        this.outletId = outletId;
        this.recordDate = recordDate;
        this.monthName = monthName;
        this.managerName = managerName;
        this.salesAmount = salesAmount;
        this.topProduct = topProduct;
        this.topProductVolumeLiters = topProductVolumeLiters;
        this.stockStatus = stockStatus;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getOutletId() {
        return outletId;
    }

    public void setOutletId(Long outletId) {
        this.outletId = outletId;
    }

    public LocalDate getRecordDate() {
        return recordDate;
    }

    public void setRecordDate(LocalDate recordDate) {
        this.recordDate = recordDate;
    }

    public String getMonthName() {
        return monthName;
    }

    public void setMonthName(String monthName) {
        this.monthName = monthName;
    }

    public String getManagerName() {
        return managerName;
    }

    public void setManagerName(String managerName) {
        this.managerName = managerName;
    }

    public BigDecimal getSalesAmount() {
        return salesAmount;
    }

    public void setSalesAmount(BigDecimal salesAmount) {
        this.salesAmount = salesAmount;
    }

    public String getTopProduct() {
        return topProduct;
    }

    public void setTopProduct(String topProduct) {
        this.topProduct = topProduct;
    }

    public Integer getTopProductVolumeLiters() {
        return topProductVolumeLiters;
    }

    public void setTopProductVolumeLiters(Integer topProductVolumeLiters) {
        this.topProductVolumeLiters = topProductVolumeLiters;
    }

    public String getStockStatus() {
        return stockStatus;
    }

    public void setStockStatus(String stockStatus) {
        this.stockStatus = stockStatus;
    }
}
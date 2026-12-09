import React, { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import "./Billing.css";
import Sidebar from "../Components/Sidebar/Sidebar";
import Header from "../Components/Header/Header";
import {
    FaMoneyBillWave,
    FaCreditCard,
    FaMoneyCheck,
    FaTimes,
    FaFileInvoice,
    FaPrint,
    FaCalendarAlt,
    FaUser,
    FaPlus,
    FaArrowLeft,
    FaTruck
} from "react-icons/fa";

// temporary data
const INITIAL_CATALOG = {
    "Strawberry Tub (1L)": { price: "1200.00", inventoryKey: "STRAWBERRY" },
    "Vanilla Tub (1L)": { price: "1200.00", inventoryKey: "VANILLA" },
    "Mint Chip Tub (1L)": { price: "1350.00", inventoryKey: "MINT CHIP" },
    "Chocolate Tub (1L)": { price: "1250.00", inventoryKey: "CHOCOLATE" }
};

const SALES_VEHICLES = [
    {
        id: "LC-0710",
        label: "LC-0710",
        route: "Battaramulla Route"
    },
    {
        id: "WP-4829",
        label: "WP-4829",
        route: "Nugegoda Route"
    }
];

const INITIAL_INVENTORY_BY_VEHICLE = {
    "LC-0710": [
        { name: "STRAWBERRY", count: 14, max: 24, color: "#ff7b9c" },
        { name: "MINT CHIP", count: 8, max: 20, color: "#38d9a9" },
        { name: "VANILLA", count: 22, max: 26, color: "#ffe066" },
        { name: "CHOCOLATE", count: 5, max: 20, color: "#ff6b6b" }
    ],
    "WP-4829": [
        { name: "STRAWBERRY", count: 18, max: 24, color: "#ff7b9c" },
        { name: "MINT CHIP", count: 15, max: 20, color: "#38d9a9" },
        { name: "VANILLA", count: 12, max: 26, color: "#ffe066" },
        { name: "CHOCOLATE", count: 16, max: 20, color: "#ff6b6b" }
    ]
};

const COLOR_OPTIONS = ["#ff7b9c", "#38d9a9", "#ffe066", "#ff6b6b", "#748ffc", "#ffa94d"];

const getLocalDateKey = (date = new Date()) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
};

function Billing() {
    const [activeTab, setActiveTab] = useState("Billing");
    const processedBillIdsRef = useRef(new Set());
    const navigate = useNavigate();
    const location = useLocation();

    // Selected sales vehicle
    const [selectedVehicleId, setSelectedVehicleId] = useState(() => {
        try {
            const saved = localStorage.getItem("lorrySelectedVehicle");
            const validIds = SALES_VEHICLES.map((v) => v.id);
            return saved && validIds.includes(saved) ? saved : SALES_VEHICLES[0].id;
        } catch (e) {
            console.error(e);
            return SALES_VEHICLES[0].id;
        }
    });

    //gets the full objects ofnthe selected vehicle
    const activeVehicle =
        SALES_VEHICLES.find((v) => v.id === selectedVehicleId) || SALES_VEHICLES[0];

    // Load saved catalog once on mount.
    const [itemCatalog, setItemCatalog] = useState(() => {
        try {
            const saved = localStorage.getItem("lorryItemCatalog");
            return saved ? JSON.parse(saved) : INITIAL_CATALOG;
        } catch (e) {
            console.error(e);
            return INITIAL_CATALOG;
        }
    });

    // Load saved lorry inventory per vehicle once on first render.
    const [inventoryByVehicle, setInventoryByVehicle] = useState(() => {
        try {
            const savedByVehicle = localStorage.getItem("lorryInventoryByVehicle");
            if (savedByVehicle) {
                return JSON.parse(savedByVehicle);
            }

            const legacySaved = localStorage.getItem("lorryInventoryItems");
            if (legacySaved) {
                return {
                    ...INITIAL_INVENTORY_BY_VEHICLE,
                    "LC-0710": JSON.parse(legacySaved)
                };
            }

            return INITIAL_INVENTORY_BY_VEHICLE;
        } catch (e) {
            console.error(e);
            return INITIAL_INVENTORY_BY_VEHICLE;
        }
    });

    const inventoryItems = inventoryByVehicle[selectedVehicleId] || [];

    const updateActiveVehicleInventory = (updaterFn) => {
        setInventoryByVehicle((prev) => {
            const currentList = prev[selectedVehicleId] || [];
            const nextList = updaterFn(currentList);
            return {
                ...prev,
                [selectedVehicleId]: nextList
            };
        });
    };

    // Load saved invoice number once on first render; start at 28412 if missing or invalid.
    const [invoiceNumber, setInvoiceNumber] = useState(() => {
        try {
            const saved = localStorage.getItem("lorryInvoiceNumber");
            return saved ? parseInt(saved, 10) : 28412;
        } catch (e) {
            console.error(e);
            return 28412;
        }
    });

    const firstItemName = Object.keys(itemCatalog)[0] || "Strawberry Tub (1L)";
    const [selectedItem, setSelectedItem] = useState(firstItemName);
    const [quantity, setQuantity] = useState(1);
    const [unitPrice, setUnitPrice] = useState(itemCatalog[firstItemName]?.price || "12.00");
    const [currentOrder, setCurrentOrder] = useState([]);
    const [paymentMethod, setPaymentMethod] = useState("Cash");
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [userName] = useState("Sarah Jenkis");
    const [isReceiptOpen, setIsReceiptOpen] = useState(false);
    const [completedBillData, setCompletedBillData] = useState(null);

    // Quick Add modal & mode ('stock' | 'newItem')
    const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
    const [quickAddMode, setQuickAddMode] = useState("stock");
    const [quickAddFlavor, setQuickAddFlavor] = useState(
        inventoryItems[0]?.name || "STRAWBERRY"
    );
    const [quickAddQty, setQuickAddQty] = useState(5);

    // Add New Item form state (inside Quick Add modal)
    const [newItemName, setNewItemName] = useState("");
    const [newItemKey, setNewItemKey] = useState("");
    const [newItemPrice, setNewItemPrice] = useState("12.00");
    const [newItemInitialQty, setNewItemInitialQty] = useState(10);
    const [newItemColor, setNewItemColor] = useState("#748ffc");

    useEffect(() => {
        try {
            localStorage.setItem("lorrySelectedVehicle", selectedVehicleId);
        } catch (e) {
            console.error(e);
        }
    }, [selectedVehicleId]);

    useEffect(() => {
        try {
            localStorage.setItem("lorryInventoryByVehicle", JSON.stringify(inventoryByVehicle));
        } catch (e) {
            console.error(e);
        }
    }, [inventoryByVehicle]);

    useEffect(() => {
        try {
            localStorage.setItem("lorryItemCatalog", JSON.stringify(itemCatalog));
        } catch (e) {
            console.error(e);
        }
    }, [itemCatalog]);

    useEffect(() => {
        try {
            localStorage.setItem("lorryInvoiceNumber", String(invoiceNumber));
        } catch (e) {
            console.error(e);
        }
    }, [invoiceNumber]);

    const handleSelectVehicle = (vehicleId) => {
        if (vehicleId === selectedVehicleId) return;
        setSelectedVehicleId(vehicleId);
        setCurrentOrder([]);

        const nextVehicleInv = inventoryByVehicle[vehicleId] || [];
        if (nextVehicleInv.length > 0 && !nextVehicleInv.some((i) => i.name === quickAddFlavor)) {
            setQuickAddFlavor(nextVehicleInv[0].name);
        }
    };

    const handleCreateBill = (newBillData) => {
        const nowTime = new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit"
        });
        const todayKey = getLocalDateKey();

        const billEntry = {
            id: newBillData.id || `Bill #${Math.floor(4021 + Math.random() * 500)}`,
            time: newBillData.time || nowTime,
            items: newBillData.items,
            payment: newBillData.payment || "Cash",
            amount:
                typeof newBillData.amount === "number"
                    ? `$${newBillData.amount.toFixed(2)}`
                    : newBillData.amount
        };

        try {
            const savedDate = localStorage.getItem("fd_bills_date");
            let existingToday = JSON.parse(localStorage.getItem("fd_today_bills") || "[]");
            let existingPrev = JSON.parse(localStorage.getItem("fd_previous_bills") || "[]");

            if (!Array.isArray(existingToday)) existingToday = [];
            if (!Array.isArray(existingPrev)) existingPrev = [];

            if (savedDate && savedDate !== todayKey) {
                existingPrev = [...existingToday, ...existingPrev];
                existingToday = [];
                localStorage.setItem("fd_previous_bills", JSON.stringify(existingPrev));
            }

            const updatedToday = [billEntry, ...existingToday];
            localStorage.setItem("fd_bills_date", todayKey);
            localStorage.setItem("fd_today_bills", JSON.stringify(updatedToday));
            window.dispatchEvent(new Event("fd_bills_updated"));
        } catch (err) {
            console.error("Failed to save bill to localStorage:", err);
        }

        return billEntry;
    };

    const deductInventory = (items, targetVehicleId = selectedVehicleId) => {
        if (!Array.isArray(items) || items.length === 0) return;

        const soldByKey = {};
        items.forEach((item) => {
            if (!item.inventoryKey) return;
            const qtyToDeduct = Number(item.qty) || 0;
            soldByKey[item.inventoryKey] = (soldByKey[item.inventoryKey] || 0) + qtyToDeduct;
        });

        setInventoryByVehicle((prev) => {
            const targetList = prev[targetVehicleId] || [];
            const nextList = targetList.map((inv) => {
                const soldQty = soldByKey[inv.name] || 0;
                if (soldQty === 0) return inv;
                return {
                    ...inv,
                    count: Math.max(0, inv.count - soldQty)
                };
            });

            return {
                ...prev,
                [targetVehicleId]: nextList
            };
        });
    };

    const openQuickAddModal = () => {
        if (inventoryItems.length > 0 && !inventoryItems.some((i) => i.name === quickAddFlavor)) {
            setQuickAddFlavor(inventoryItems[0].name);
        }
        setQuickAddMode("stock");
        setIsQuickAddOpen(true);
    };

    const closeQuickAddModal = () => {
        setIsQuickAddOpen(false);
        setQuickAddMode("stock");
    };

    const handleQuickAddSubmit = (e) => {
        e.preventDefault();
        const addedQty = parseInt(quickAddQty, 10);
        if (!quickAddFlavor || isNaN(addedQty) || addedQty <= 0) {
            alert("Please enter a valid number of tubs to add.");
            return;
        }

        updateActiveVehicleInventory((prev) =>
            prev.map((inv) => {
                if (inv.name !== quickAddFlavor) return inv;
                const nextCount = inv.count + addedQty;
                return {
                    ...inv,
                    count: nextCount,
                    max: Math.max(inv.max, nextCount)
                };
            })
        );

        setQuickAddQty(5);
        closeQuickAddModal();
    };

    const handleAddNewItemSubmit = (e) => {
        e.preventDefault();
        const trimmedName = newItemName.trim();
        const cleanKey = (newItemKey.trim() || trimmedName.replace(/\s*\(.*?\)\s*/g, "")).toUpperCase();
        const parsedPrice = parseFloat(newItemPrice);
        const parsedQty = parseInt(newItemInitialQty, 10);

        if (!trimmedName || !cleanKey) {
            alert("Please enter an item name.");
            return;
        }
        if (itemCatalog[trimmedName]) {
            alert("This item already exists in the list.");
            return;
        }
        if (isNaN(parsedPrice) || parsedPrice < 0) {
            alert("Please enter a valid unit price.");
            return;
        }
        if (isNaN(parsedQty) || parsedQty < 0) {
            alert("Please enter a valid initial tub count (0 or more).");
            return;
        }

        const formattedPrice = parsedPrice.toFixed(2);

        setItemCatalog((prev) => ({
            ...prev,
            [trimmedName]: {
                price: formattedPrice,
                inventoryKey: cleanKey
            }
        }));

        updateActiveVehicleInventory((prev) => {
            const exists = prev.some((inv) => inv.name === cleanKey);
            if (exists) {
                return prev.map((inv) => {
                    if (inv.name !== cleanKey) return inv;
                    const nextCount = inv.count + parsedQty;
                    return { ...inv, count: nextCount, max: Math.max(inv.max, nextCount) };
                });
            }
            return [
                ...prev,
                {
                    name: cleanKey,
                    count: parsedQty,
                    max: Math.max(20, parsedQty),
                    color: newItemColor
                }
            ];
        });

        setSelectedItem(trimmedName);
        setUnitPrice(formattedPrice);
        setQuickAddFlavor(cleanKey);
        setQuantity(1);
        setNewItemName("");
        setNewItemKey("");
        setNewItemPrice("12.00");
        setNewItemInitialQty(10);
        closeQuickAddModal();
    };

    useEffect(() => {
        const bill = location.state?.completedBill;
        if (!bill || !bill.id) return;

        if (processedBillIdsRef.current.has(bill.id)) return;
        processedBillIdsRef.current.add(bill.id);

        const targetVehicle = bill.vehicleId || selectedVehicleId;
        if (bill.vehicleId && bill.vehicleId !== selectedVehicleId) {
            setSelectedVehicleId(bill.vehicleId);
        }

        setCompletedBillData(bill);
        if (bill.paymentMethod) {
            setPaymentMethod(bill.paymentMethod);
        }
        if (bill.items?.length) {
            deductInventory(bill.items, targetVehicle);
        }

        const formattedItems = Array.isArray(bill.items)
            ? bill.items.map((item) => item.name || `${item.qty}x ${item.itemName}`).join(", ")
            : String(bill.items || "");

        handleCreateBill({
            id: bill.id,
            time: bill.time,
            items: formattedItems,
            payment: bill.paymentMethod || "Cash",
            amount: Number(bill.total || 0)
        });

        setIsReceiptOpen(true);
        setCurrentOrder([]);
        setInvoiceNumber((prev) => prev + 1);

        navigate("/billing", { replace: true, state: {} });
    }, [location.state, navigate, selectedVehicleId]);

    const handleItemChange = (e) => {
        const nextItem = e.target.value;
        setSelectedItem(nextItem);
        if (itemCatalog[nextItem]) {
            setUnitPrice(itemCatalog[nextItem].price);
        }
    };

    const calculateTotalDue = () => {
        const total = currentOrder.reduce((sum, item) => sum + item.lineTotal, 0);
        return total.toFixed(2);
    };

    const calculateTotalTubs = () => {
        return currentOrder.reduce((sum, item) => sum + item.qty, 0);
    };

    const handleAddToBill = () => {
        const parsedQty = parseInt(quantity, 10);
        const parsedPrice = parseFloat(unitPrice);

        if (!selectedItem || isNaN(parsedQty) || parsedQty <= 0 || isNaN(parsedPrice) || parsedPrice < 0) {
            alert("Please enter a valid quantity and unit price.");
            return;
        }

        const inventoryKey = itemCatalog[selectedItem]?.inventoryKey || "";
        const invRecord = inventoryItems.find((inv) => inv.name === inventoryKey);
        const alreadyInOrderQty = currentOrder
            .filter((item) => item.inventoryKey === inventoryKey)
            .reduce((sum, item) => sum + item.qty, 0);

        if (invRecord && alreadyInOrderQty + parsedQty > invRecord.count) {
            alert(
                `Only ${invRecord.count} ${inventoryKey} tubs available in ${activeVehicle.label} inventory (${alreadyInOrderQty} already in current bill).`
            );
            return;
        }

        setCurrentOrder((prevOrder) => {
            const existingIndex = prevOrder.findIndex(
                (item) => item.itemName === selectedItem && item.unitPrice === parsedPrice
            );

            if (existingIndex > -1) {
                const updated = [...prevOrder];
                const newQty = updated[existingIndex].qty + parsedQty;
                const newLineTotal = newQty * parsedPrice;
                updated[existingIndex] = {
                    ...updated[existingIndex],
                    qty: newQty,
                    lineTotal: newLineTotal,
                    name: `${newQty}x ${selectedItem}`,
                    price: `$${newLineTotal.toFixed(2)}`
                };
                return updated;
            }

            const lineTotal = parsedQty * parsedPrice;
            return [
                ...prevOrder,
                {
                    id: Date.now(),
                    itemName: selectedItem,
                    inventoryKey,
                    qty: parsedQty,
                    unitPrice: parsedPrice,
                    lineTotal,
                    name: `${parsedQty}x ${selectedItem}`,
                    price: `$${lineTotal.toFixed(2)}`
                }
            ];
        });

        setQuantity(1);
    };

    const handleRemoveFromOrder = (id) => {
        setCurrentOrder(currentOrder.filter((item) => item.id !== id));
    };

    const handleGoToPayment = (route, method) => {
        if (currentOrder.length === 0) {
            alert("Please click 'Add to Bill' and add at least one item first.");
            return;
        }
        setPaymentMethod(method);
        navigate(route, {
            state: {
                invoiceNumber: `INV-${invoiceNumber}`,
                billTotal: calculateTotalDue(),
                items: currentOrder,
                paymentMethod: method,
                vehicleId: activeVehicle.id
            }
        });
    };

    return (
        <div className="app-container">
            <Sidebar
                activeTab={activeTab}
                onSelectTab={setActiveTab}
                isMobileMenuOpen={isMobileMenuOpen}
                onCloseMobileMenu={() => setIsMobileMenuOpen(false)}
            />

            <div className="main-wrapper">
                <Header
                    title={activeVehicle.label}
                    subtitle={activeVehicle.route}
                    userName={userName}
                    userRole="SALES MANAGER"
                    isMobileMenuOpen={isMobileMenuOpen}
                    onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
                />

                <main className="dashboard-content">
                    {/* Sales Vehicles Bar Above Lorry Inventory */}
                    <section className="vehicles-section" aria-label="Sales Vehicles">
                        <div className="vehicles-header">
                            <span className="vehicles-title">SALES VEHICLES</span>
                            <span className="vehicles-hint">Select vehicle to view and manage its lorry inventory</span>
                        </div>

                        <div className="vehicles-grid">
                            {SALES_VEHICLES.map((vehicle) => {
                                const isSelected = vehicle.id === selectedVehicleId;
                                const vehicleStock = inventoryByVehicle[vehicle.id] || [];
                                const totalTubs = vehicleStock.reduce((sum, inv) => sum + inv.count, 0);

                                return (
                                    <button
                                        key={vehicle.id}
                                        type="button"
                                        className={`vehicle-card ${isSelected ? "selected" : ""}`}
                                        onClick={() => handleSelectVehicle(vehicle.id)}
                                        aria-pressed={isSelected}
                                    >
                                        <div className="vehicle-card-top">
                                            <span className="vehicle-badge">
                                                <FaTruck /> {vehicle.label}
                                            </span>
                                            <span className="vehicle-tubs-pill">{totalTubs} Tubs</span>
                                        </div>
                                        <div className="vehicle-route">{vehicle.route}</div>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <section className="inventory-section">
                        <div className="section-header">
                            <h2>Lorry Inventory ({activeVehicle.label})</h2>
                            <button
                                type="button"
                                className="quick-add-btn"
                                onClick={openQuickAddModal}
                            >
                                <FaPlus style={{ marginRight: "4px", fontSize: "0.68rem" }} />
                                Quick Add
                            </button>
                        </div>

                        <div className="inventory-grid">
                            {inventoryItems.map((item, idx) => {
                                const progressPercent = Math.min(100, Math.round((item.count / item.max) * 100));
                                return (
                                    <div key={idx} className="inventory-card">
                                        <div className="inventory-card-label">{item.name}</div>
                                        <div className="inventory-card-count">
                                            {String(item.count).padStart(2, "0")} Tubs
                                        </div>
                                        <div className="progress-bar-bg">
                                            <div
                                                className="progress-bar-fill"
                                                style={{ width: `${progressPercent}%`, backgroundColor: item.color }}
                                            ></div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </section>

                    <section className="bill-section">
                        <h2 className="bill-title">Create New Bill</h2>

                        <div className="form-group">
                            <label>SELECT ITEM</label>
                            <select
                                className="select-input"
                                value={selectedItem}
                                onChange={handleItemChange}
                            >
                                {Object.keys(itemCatalog).map((itemName) => (
                                    <option key={itemName} value={itemName}>
                                        {itemName}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="form-row">
                            <div className="form-group half-width">
                                <label>QUANTITY</label>
                                <input
                                    type="number"
                                    value={quantity}
                                    onChange={(e) => setQuantity(e.target.value)}
                                    min="1"
                                />
                            </div>

                            <div className="form-group half-width">
                                <label>UNIT PRICE</label>
                                <input
                                    type="text"
                                    value={`$ ${unitPrice}`}
                                    readOnly
                                    className="readonly-price-input"
                                />
                            </div>
                        </div>

                        <button type="button" className="add-to-bill-btn" onClick={handleAddToBill}>
                            Add to Bill
                        </button>

                        <div className="order-summary">
                            <div className="order-header">
                                <span className="order-title">
                                    Current Order ({calculateTotalTubs()} Tubs)
                                </span>
                                <span className="inv-code">Inv: #{invoiceNumber}</span>
                            </div>

                            {currentOrder.length === 0 ? (
                                <div className="empty-order-text">No items added yet. Click "Add to Bill".</div>
                            ) : (
                                currentOrder.map((orderItem) => (
                                    <div key={orderItem.id} className="order-item-row">
                                        <span>
                                            {orderItem.name}{" "}
                                            <small className="unit-rate-hint">
                                                (@ ${orderItem.unitPrice.toFixed(2)})
                                            </small>
                                        </span>
                                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                                            <span className="order-item-price">{orderItem.price}</span>
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveFromOrder(orderItem.id)}
                                                className="icon-btn action-delete"
                                                title="Remove item"
                                            >
                                                <FaTimes />
                                            </button>
                                        </div>
                                    </div>
                                ))
                            )}

                            <div className="order-total-row">
                                <span>Total Due</span>
                                <span className="total-amount">${calculateTotalDue()}</span>
                            </div>
                        </div>

                        <div className="payment-label">SELECT PAYMENT OPTION</div>
                        <div className="payment-options">
                            <button
                                type="button"
                                className={`payment-btn cash ${paymentMethod === "Cash" ? "active" : ""}`}
                                onClick={() => handleGoToPayment("/cash", "Cash")}
                            >
                                <span className="icon"><FaMoneyBillWave /></span> Cash
                            </button>

                            <button
                                type="button"
                                className={`payment-btn credit ${paymentMethod === "Credit" ? "active" : ""}`}
                                onClick={() => handleGoToPayment("/credit", "Credit")}
                            >
                                <span className="icon"><FaCreditCard /></span> Credit
                            </button>

                            <button
                                type="button"
                                className={`payment-btn cheque ${paymentMethod === "Cheque" ? "active" : ""}`}
                                onClick={() => handleGoToPayment("/cheque", "Cheque")}
                            >
                                <span className="icon"><FaMoneyCheck /></span> Cheque
                            </button>
                        </div>

                        <div className="shop-owner-footer">
                            . Share with Shop Owner
                        </div>
                    </section>

                    {/* Quick Add Modal (includes "Add New Item" inside) */}
                    {isQuickAddOpen && (
                        <div
                            className="receipt-modal-overlay"
                            onClick={closeQuickAddModal}
                        >
                            <div
                                className="quick-add-modal"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <div className="quick-add-header">
                                    <h3>
                                        {quickAddMode === "stock"
                                            ? `Quick Add Stock (${activeVehicle.label})`
                                            : `Add New Item (${activeVehicle.label})`}
                                    </h3>
                                    <button
                                        type="button"
                                        className="icon-btn"
                                        onClick={closeQuickAddModal}
                                        aria-label="Close modal"
                                    >
                                        <FaTimes />
                                    </button>
                                </div>

                                {quickAddMode === "stock" ? (
                                    <form onSubmit={handleQuickAddSubmit}>
                                        <div className="form-group">
                                            <label>FLAVOR / ITEM</label>
                                            <select
                                                className="select-input"
                                                value={quickAddFlavor}
                                                onChange={(e) => setQuickAddFlavor(e.target.value)}
                                            >
                                                {inventoryItems.map((inv) => (
                                                    <option key={inv.name} value={inv.name}>
                                                        {inv.name} (Current: {inv.count} Tubs)
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div className="form-group">
                                            <label>TUBS TO ADD</label>
                                            <input
                                                type="number"
                                                min="1"
                                                value={quickAddQty}
                                                onChange={(e) => setQuickAddQty(e.target.value)}
                                                required
                                            />
                                        </div>

                                        <button
                                            type="button"
                                            className="add-new-item-inside-btn"
                                            onClick={() => setQuickAddMode("newItem")}
                                        >
                                            <FaPlus style={{ marginRight: "6px" }} />
                                            Add New Item
                                        </button>

                                        <div className="quick-add-actions">
                                            <button
                                                type="button"
                                                className="quick-cancel-btn"
                                                onClick={closeQuickAddModal}
                                            >
                                                Cancel
                                            </button>
                                            <button type="submit" className="quick-submit-btn">
                                                Update Inventory
                                            </button>
                                        </div>
                                    </form>
                                ) : (
                                    <form onSubmit={handleAddNewItemSubmit}>
                                        <div className="form-group">
                                            <label>ITEM NAME</label>
                                            <input
                                                type="text"
                                                placeholder="e.g., Mango Tub (1L)"
                                                value={newItemName}
                                                onChange={(e) => setNewItemName(e.target.value)}
                                                required
                                            />
                                        </div>

                                        <div className="form-group">
                                            <label>INVENTORY CODE (OPTIONAL)</label>
                                            <input
                                                type="text"
                                                placeholder="e.g., MANGO (auto-generated if blank)"
                                                value={newItemKey}
                                                onChange={(e) => setNewItemKey(e.target.value)}
                                            />
                                        </div>

                                        <div className="form-row">
                                            <div className="form-group half-width">
                                                <label>UNIT PRICE ($)</label>
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    value={newItemPrice}
                                                    onChange={(e) => setNewItemPrice(e.target.value)}
                                                    required
                                                />
                                            </div>

                                            <div className="form-group half-width">
                                                <label>INITIAL TUBS</label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    value={newItemInitialQty}
                                                    onChange={(e) => setNewItemInitialQty(e.target.value)}
                                                    required
                                                />
                                            </div>
                                        </div>

                                        <div className="form-group">
                                            <label>BAR COLOR</label>
                                            <div className="color-picker-row">
                                                {COLOR_OPTIONS.map((hex) => (
                                                    <button
                                                        key={hex}
                                                        type="button"
                                                        className={`color-swatch ${newItemColor === hex ? "selected" : ""}`}
                                                        style={{ backgroundColor: hex }}
                                                        onClick={() => setNewItemColor(hex)}
                                                        aria-label={`Select color ${hex}`}
                                                    />
                                                ))}
                                            </div>
                                        </div>

                                        <div className="quick-add-actions">
                                            <button
                                                type="button"
                                                className="quick-cancel-btn"
                                                onClick={() => setQuickAddMode("stock")}
                                            >
                                                <FaArrowLeft style={{ marginRight: "6px" }} />
                                                Back
                                            </button>
                                            <button type="submit" className="quick-submit-btn">
                                                Save Item
                                            </button>
                                        </div>
                                    </form>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Receipt */}
                    {isReceiptOpen && completedBillData && (
                        <div className="receipt-modal-overlay">
                            <div className="receipt-modal">
                                <div className="receipt-heading">
                                    <span>Invoice</span>
                                </div>

                                <div className="receipt-details">
                                    <p>
                                        <span className="receipt-icon"><FaFileInvoice /></span>
                                        <strong>Invoice: </strong>
                                        <span>{completedBillData.id}</span>
                                    </p>

                                    <p>
                                        <span className="receipt-icon"><FaCalendarAlt /></span>
                                        <strong>Date: </strong>
                                        <span>{completedBillData.date} {completedBillData.time}</span>
                                    </p>

                                    <p>
                                        <span className="receipt-icon"><FaMoneyBillWave /></span>
                                        <strong>Method: </strong>
                                        <span>{completedBillData.paymentMethod}</span>
                                    </p>
                                </div>

                                <div className="receipt-divider"></div>
                                <div className="receipt-items-header">
                                    <span>Item</span>
                                    <span>Amount</span>
                                </div>

                                <div className="receipt-items">
                                    {completedBillData.items.map((item, idx) => (
                                        <div className="receipt-item" key={idx}>
                                            <span>{item.name}</span>
                                            <span>{item.price}</span>
                                        </div>
                                    ))}
                                </div>

                                <div className="receipt-summary-box">
                                    <div className="receipt-summary-row">
                                        <span>Total Bill Amount:</span>
                                        <strong>${Number(completedBillData.total).toFixed(2)}</strong>
                                    </div>

                                    {completedBillData.paymentMethod === "Cash" && (
                                        <>
                                            <div className="receipt-summary-row">
                                                <span>Received from Customer:</span>
                                                <strong>${Number(completedBillData.receivedAmount || 0).toFixed(2)}</strong>
                                            </div>
                                            <div className="receipt-summary-row">
                                                <span>Remaining Cash to Settle:</span>
                                                <strong>${Number(completedBillData.remainingCash || 0).toFixed(2)}</strong>
                                            </div>
                                        </>
                                    )}

                                    {completedBillData.paymentMethod === "Credit" && (
                                        <>
                                            <div className="receipt-summary-row">
                                                <span>Received from Customer:</span>
                                                <strong>${Number(completedBillData.receivedAmount || 0).toFixed(2)}</strong>
                                            </div>
                                            <div className="receipt-summary-row">
                                                <span>Credit Balance:</span>
                                                <strong>${Number(completedBillData.creditBalance || 0).toFixed(2)}</strong>
                                            </div>
                                            <div className="receipt-summary-row">
                                                <span>Settle Date:</span>
                                                <strong>{completedBillData.settleDate || "-"}</strong>
                                            </div>
                                        </>
                                    )}

                                    {completedBillData.paymentMethod === "Cheque" && (
                                        <>
                                            <div className="receipt-summary-row">
                                                <span>Cheque Date:</span>
                                                <strong>{completedBillData.chequeDate || "-"}</strong>
                                            </div>
                                            {completedBillData.chequeImage && (
                                                <div className="receipt-cheque-preview">
                                                    <span>Cheque Copy:</span>
                                                    <img
                                                        src={completedBillData.chequeImage}
                                                        alt="Uploaded Cheque"
                                                    />
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>

                                <div className="receipt-buttons">
                                    <button type="button" className="receipt-print-btn" onClick={() => window.print()}>
                                        <span><FaPrint /></span> Print Invoice
                                    </button>
                                    <button type="button" className="receipt-close-btn" onClick={() => setIsReceiptOpen(false)}>
                                        <span><FaUser /></span> Close / Next Invoice
                                    </button>
                                </div>

                                <div className="receipt-footer">
                                    <span></span>
                                    <em>Thank you for visiting!</em>
                                    <span></span>
                                </div>
                            </div>
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
}

export default Billing;
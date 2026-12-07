import React, { useState, useEffect } from "react";
import "./DailyReports.css";
import Sidebar from "../components/Sidebar/Sidebar";
import Header from "../components/Header/Header";

const getLocalDateKey = (date = new Date()) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
};

const DEFAULT_TODAY_BILLS = [
    { id: "Bill #4020", time: "10:30 AM", items: "Double Scoop (Strawberry), Cone", payment: "Cash", amount: "$24.50" },
    { id: "Bill #4019", time: "10:12 AM", items: "Mint Chocolate Tub (L)", payment: "Card", amount: "$10.00" },
    { id: "Bill #4018", time: "09:50 AM", items: "Single Scoop x3", payment: "Cash", amount: "$13.50" },
    { id: "Bill #4017", time: "09:45 AM", items: "Classic Vanilla Tub (L)", payment: "Cash", amount: "$9.00" },
    { id: "Bill #4016", time: "09:20 AM", items: "Strawberry Tub (1L), Cone", payment: "Card", amount: "$11.50" }
];

const DEFAULT_PREVIOUS_BILLS = [
    { id: "Bill #4011", time: "10:30 AM", items: "Double Scoop (Strawberry), Cone", payment: "Cash", amount: "$24.50" },
    { id: "Bill #4012", time: "10:12 AM", items: "Mint Chocolate Tub (L)", payment: "Card", amount: "$10.00" },
    { id: "Bill #4013", time: "09:50 AM", items: "Single Scoop x3", payment: "Cash", amount: "$13.50" },
    { id: "Bill #4014", time: "09:45 AM", items: "Classic Vanilla Tub (L)", payment: "Cash", amount: "$9.00" },
    { id: "Bill #4015", time: "09:20 AM", items: "Strawberry Tub (1L), Cone", payment: "Card", amount: "$11.50" }
];

const syncBillsForCurrentDay = () => {
    const todayKey = getLocalDateKey();

    let savedDate = null;
    let todayBills = DEFAULT_TODAY_BILLS;
    let previousBills = DEFAULT_PREVIOUS_BILLS;

    try {
        savedDate = localStorage.getItem("fd_bills_date");

        const rawToday = localStorage.getItem("fd_today_bills");
        if (rawToday !== null) {
            const parsedToday = JSON.parse(rawToday);
            if (Array.isArray(parsedToday)) {
                todayBills = parsedToday;
            }
        }

        const rawPrev = localStorage.getItem("fd_previous_bills");
        if (rawPrev !== null) {
            const parsedPrev = JSON.parse(rawPrev);
            if (Array.isArray(parsedPrev)) {
                previousBills = parsedPrev;
            }
        }

        if (!savedDate) {
            localStorage.setItem("fd_bills_date", todayKey);
            if (rawToday === null) {
                localStorage.setItem("fd_today_bills", JSON.stringify(todayBills));
            }
            if (rawPrev === null) {
                localStorage.setItem("fd_previous_bills", JSON.stringify(previousBills));
            }
        } else if (savedDate !== todayKey) {
            previousBills = [...todayBills, ...previousBills];
            todayBills = [];

            localStorage.setItem("fd_bills_date", todayKey);
            localStorage.setItem("fd_previous_bills", JSON.stringify(previousBills));
            localStorage.setItem("fd_today_bills", JSON.stringify(todayBills));
        }
    } catch (err) {
        console.error("Failed to sync daily bills:", err);
    }

    return { todayBills, previousBills };
};

function DailyReports() {
    const [activeTab, setActiveTab] = useState("Daily Reports");
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [userName] = useState("Sarah Jenkis");
    const [showPrevious, setShowPrevious] = useState(false);
    const [selectedDateIndex, setSelectedDateIndex] = useState(2);
    const [selectedBill, setSelectedBill] = useState(null);

    const initialSynced = syncBillsForCurrentDay();
    const [todayBills, setTodayBills] = useState(initialSynced.todayBills);
    const [previousBills, setPreviousBills] = useState(initialSynced.previousBills);

    useEffect(() => {
        const refreshBills = () => {
            const synced = syncBillsForCurrentDay();
            setTodayBills(synced.todayBills);
            setPreviousBills(synced.previousBills);
        };

        refreshBills();

        window.addEventListener("fd_bills_updated", refreshBills);
        window.addEventListener("storage", refreshBills);
        window.addEventListener("focus", refreshBills);

        const intervalId = window.setInterval(refreshBills, 60000);

        return () => {
            window.removeEventListener("fd_bills_updated", refreshBills);
            window.removeEventListener("storage", refreshBills);
            window.removeEventListener("focus", refreshBills);
            window.clearInterval(intervalId);
        };
    }, []);

    const salesByDate = [
        { date: "2026-08-12", amount: 482, width: "85%", orders: 41, topSeller: "Classic Vanilla Tub (L)", cash: 308 },
        { date: "2026-08-13", amount: 412, width: "70%", orders: 36, topSeller: "Single Scoop", cash: 264 },
        { date: "2026-08-14", amount: 535, width: "95%", orders: 48, topSeller: "Double Scoop (Strawberry)", cash: 342 },
        { date: "2026-08-15", amount: 395, width: "65%", orders: 34, topSeller: "Mint Chocolate Tub (L)", cash: 253 },
        { date: "2026-08-16", amount: 283, width: "45%", orders: 25, topSeller: "Strawberry Tub (1L)", cash: 181 },
        { date: "2026-08-17", amount: 412, width: "70%", orders: 37, topSeller: "Double Scoop (Strawberry)", cash: 264 },
        { date: "2026-08-18", amount: 351, width: "55%", orders: 31, topSeller: "Classic Vanilla Tub (L)", cash: 225 }
    ];

    const handleToggleBillsView = () => {
        setShowPrevious((prev) => !prev);
        setSelectedBill(null);
    };

    const handleSelectDateBar = (index) => {
        setSelectedDateIndex((prev) => (prev === index ? null : index));
    };

    const handleSelectBillRow = (bill) => {
        setSelectedBill((prev) => (prev?.id === bill.id ? null : bill));
    };

    const activeSourceList = showPrevious ? previousBills : todayBills;

    const parsedSalesTotal = activeSourceList.reduce((sum, bill) => {
        const numeric = parseFloat(String(bill.amount || "0").replace(/[^0-9.-]+/g, ""));
        return sum + (Number.isNaN(numeric) ? 0 : numeric);
    }, 0);

    const parsedCashTotal = activeSourceList
        .filter((bill) => String(bill.payment).toLowerCase() === "cash")
        .reduce((sum, bill) => {
            const numeric = parseFloat(String(bill.amount || "0").replace(/[^0-9.-]+/g, ""));
            return sum + (Number.isNaN(numeric) ? 0 : numeric);
        }, 0);

    const activeDateRecord = selectedDateIndex !== null ? salesByDate[selectedDateIndex] : null;
    const displayedSales = activeDateRecord
        ? `$${activeDateRecord.amount.toFixed(2)}`
        : `$${parsedSalesTotal.toFixed(2)}`;
    const displayedOrders = activeDateRecord ? activeDateRecord.orders : activeSourceList.length;
    const displayedTopSeller = activeDateRecord ? activeDateRecord.topSeller : "Strawberry Swirl";
    const displayedCashAmount = activeDateRecord
        ? `$${activeDateRecord.cash.toFixed(2)}`
        : `$${parsedCashTotal.toFixed(2)}`;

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
                    title="Downtown Outlet"
                    subtitle="OPEN . SHIFT MORNING"
                    userName={userName}
                    userRole="OUTLET MANAGER"
                    isMobileMenuOpen={isMobileMenuOpen}
                    onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
                />

                <main className="content-body">
                    <section className="data-grid">
                        <div className="data-card">
                            <span className="data-label">
                                {activeDateRecord
                                    ? `SALES (${activeDateRecord.date})`
                                    : showPrevious
                                    ? "PREVIOUS BILLS SALES"
                                    : "TODAY'S SALES"}
                            </span>
                            <h3 className="data-value">{displayedSales}</h3>
                            <span className="data-sub highlight">12% vs yesterday</span>
                        </div>
                        <div className="data-card">
                            <span className="data-label">ORDERS</span>
                            <h3 className="data-value">{displayedOrders}</h3>
                            <span className="data-sub">Since 8:00 AM</span>
                        </div>
                        <div className="data-card">
                            <span className="data-label">TOTAL SALES</span>
                            <h3 className="data-value">$1,112.49</h3>
                            <span className="data-sub"></span>
                        </div>
                        <div className="data-card">
                            <span className="data-label">TOP SELLER</span>
                            <h3 className="data-value">{displayedTopSeller}</h3>
                            <span className="data-sub">18 Sold today</span>
                        </div>
                    </section>

                    <div className="analytics-section">
                        <div className="card sales-by-date-card">
                            <h4>Sales by Date</h4>
                            <div className="bar-chart">
                                {salesByDate.map((item, index) => (
                                    <div
                                        className="bar-row"
                                        key={item.date}
                                        style={{ cursor: "pointer" }}
                                        onClick={() => handleSelectDateBar(index)}
                                    >
                                        <span className="bar-date">{item.date}</span>
                                        <div className="bar-track">
                                            <div
                                                className={`bar-fill ${selectedDateIndex === index ? "heighlight-bar" : ""}`}
                                                style={{ width: item.width }}
                                            ></div>
                                        </div>
                                        <span className="bar-amount">${item.amount}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="card payment-methods-card">
                            <h4>Payment Methods</h4>
                            <div className="payment-breakdown">
                                <div className="payment-item">
                                    <div className="payment-info">
                                        <span className="dot cash"></span>
                                        <div className="cash">
                                            <span>Cash</span>
                                            <p>64% of sales</p>
                                        </div>
                                    </div>
                                    <span className="payment-val">{displayedCashAmount}</span>
                                </div>
                                <p className="payment-subtext">Cash to hand over: {displayedCashAmount}</p>
                            </div>
                        </div>
                    </div>

                    <section className="card todays-bill-card">
                        <div className="card-header-flex">
                            <h4>{showPrevious ? "Previous Bills" : "Today's Bills"}</h4>
                            <button
                                type="button"
                                className="text-btn"
                                onClick={handleToggleBillsView}
                            >
                                {showPrevious ? "View Today's Bills" : "Previous Bills"}
                            </button>
                        </div>

                        {selectedBill && (
                            <div className="selected-bill-banner">
                                <strong>{selectedBill.id}</strong> ({selectedBill.time}) — {selectedBill.items} · {selectedBill.payment} · <strong>{selectedBill.amount}</strong>
                            </div>
                        )}

                        <div className="table-responsive">
                            <table className="bills-table">
                                <thead>
                                    <tr>
                                        <th>BILL</th>
                                        <th>TIME</th>
                                        <th>ITEMS</th>
                                        <th>PAYMENT</th>
                                        <th>AMOUNT</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {activeSourceList.length === 0 ? (
                                        <tr>
                                            <td colSpan="5" style={{ textAlign: "center", color: "#64748b" }}>
                                                {showPrevious
                                                    ? "No previous bills recorded yet."
                                                    : "No bills recorded yet for today."}
                                            </td>
                                        </tr>
                                    ) : (
                                        activeSourceList.map((bill, index) => (
                                            <tr
                                                key={`${bill.id}-${index}`}
                                                style={{ cursor: "pointer" }}
                                                onClick={() => handleSelectBillRow(bill)}
                                            >
                                                <td className="bill-id"><div className="pointer"></div>{bill.id}</td>
                                                <td>{bill.time}</td>
                                                <td>{bill.items}</td>
                                                <td>
                                                    <span className="badge">{bill.payment}</span>
                                                </td>
                                                <td className="amount-cell">{bill.amount}</td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </main>
            </div>
        </div>
    );
}

export default DailyReports;
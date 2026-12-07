import React, { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import "./PaymentPages.css";

function CreditArrangement() {
    const location = useLocation();
    const navigate = useNavigate();

    const state = location.state || {};
    const totalBillAmount = Number(state.billTotal || 0);
    const invoiceNumber = state.invoiceNumber || "INV-28412";
    const items = state.items || [];

    const defaultSettleDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
        .toISOString()
        .split("T")[0];

    const [receivedAmount, setReceivedAmount] = useState("0.00");
    const [settleDate, setSettleDate] = useState(defaultSettleDate);

    const parsedReceived = parseFloat(receivedAmount);
    const safeReceived = isNaN(parsedReceived) || parsedReceived < 0 ? 0 : parsedReceived;
    const creditBalance = Math.max(0, totalBillAmount - safeReceived).toFixed(2);

    const handleFinalizeCredit = (e) => {
        e.preventDefault();
        if (totalBillAmount <= 0 || items.length === 0) {
            alert("No bill items found. Returning to Billing.");
            navigate("/billing");
            return;
        }
        if (safeReceived > totalBillAmount) {
            alert("Received amount cannot exceed total bill amount for a credit bill.");
            return;
        }
        if (!settleDate) {
            alert("Please select a settle date.");
            return;
        }

        const completedBill = {
            id: invoiceNumber,
            date: new Date().toLocaleDateString(),
            time: new Date().toLocaleTimeString(),
            items,
            total: totalBillAmount.toFixed(2),
            paymentMethod: "Credit",
            receivedAmount: safeReceived.toFixed(2),
            creditBalance,
            settleDate
        };

        navigate("/billing", { state: { completedBill } });
    };

    return (
        <div className="payment-page-wrapper">
            <div className="payment-card">
                <div className="payment-header">
                    <h2>Credit Payment</h2>
                    <span className="payment-inv-badge">{invoiceNumber}</span>
                </div>

                <form onSubmit={handleFinalizeCredit}>
                    <div className="payment-summary-box">
                        <div className="summary-row">
                            <span>Total Bill Amount</span>
                            <strong>${totalBillAmount.toFixed(2)}</strong>
                        </div>
                    </div>

                    <div className="payment-field">
                        <label htmlFor="creditReceived">RECEIVED AMOUNT FROM CUSTOMER ($)</label>
                        <input
                            id="creditReceived"
                            type="number"
                            step="0.01"
                            min="0"
                            max={totalBillAmount}
                            value={receivedAmount}
                            onChange={(e) => setReceivedAmount(e.target.value)}
                            placeholder="0.00"
                        />
                    </div>

                    <div className="payment-field">
                        <label htmlFor="settleDate">SETTLE DATE</label>
                        <input
                            id="settleDate"
                            type="date"
                            value={settleDate}
                            onChange={(e) => setSettleDate(e.target.value)}
                            required
                        />
                    </div>

                    <div className="payment-summary-box highlight-box">
                        <div className="summary-row">
                            <span>Credit Balance</span>
                            <strong className="highlight-value">${creditBalance}</strong>
                        </div>
                        <div className="summary-row">
                            <span>Settle Date</span>
                            <strong>{settleDate || "-"}</strong>
                        </div>
                    </div>

                    <div className="payment-actions">
                        <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => navigate("/billing")}
                        >
                            Back to Bill
                        </button>
                        <button type="submit" className="btn-primary">
                            Finalize &amp; Show Bill
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default CreditArrangement;
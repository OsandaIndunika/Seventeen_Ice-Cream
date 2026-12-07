import React, { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import "./PaymentPages.css";

function CashPayment() {
    const location = useLocation();
    const navigate = useNavigate();

    const state = location.state || {};
    const totalBillAmount = Number(state.billTotal || 0);
    const invoiceNumber = state.invoiceNumber || "INV-28412";
    const items = state.items || [];

    const [receivedAmount, setReceivedAmount] = useState(
        totalBillAmount > 0 ? totalBillAmount.toFixed(2) : ""
    );

    const parsedReceived = parseFloat(receivedAmount);
    const isValidReceived = !isNaN(parsedReceived) && parsedReceived >= totalBillAmount;
    const remainingCashToSettle = isValidReceived
        ? (parsedReceived - totalBillAmount).toFixed(2)
        : "0.00";

    const handleFinalizeCash = (e) => {
        e.preventDefault();
        if (totalBillAmount <= 0 || items.length === 0) {
            alert("No bill items found. Returning to Billing.");
            navigate("/billing");
            return;
        }
        if (isNaN(parsedReceived) || parsedReceived < totalBillAmount) {
            alert("Received amount must be at least equal to the total bill amount.");
            return;
        }

        const completedBill = {
            id: invoiceNumber,
            date: new Date().toLocaleDateString(),
            time: new Date().toLocaleTimeString(),
            items,
            total: totalBillAmount.toFixed(2),
            paymentMethod: "Cash",
            receivedAmount: parsedReceived.toFixed(2),
            remainingCash: remainingCashToSettle
        };

        navigate("/billing", { state: { completedBill } });
    };

    return (
        <div className="payment-page-wrapper">
            <div className="payment-card">
                <div className="payment-header">
                    <h2>Cash Payment</h2>
                    <span className="payment-inv-badge">{invoiceNumber}</span>
                </div>

                <form onSubmit={handleFinalizeCash}>
                    <div className="payment-summary-box">
                        <div className="summary-row">
                            <span>Total Bill Amount</span>
                            <strong>${totalBillAmount.toFixed(2)}</strong>
                        </div>
                    </div>

                    <div className="payment-field">
                        <label htmlFor="receivedCash">RECEIVED AMOUNT FROM CUSTOMER ($)</label>
                        <input
                            id="receivedCash"
                            type="number"
                            step="0.01"
                            min="0"
                            value={receivedAmount}
                            onChange={(e) => setReceivedAmount(e.target.value)}
                            placeholder="0.00"
                            required
                        />
                    </div>

                    <div className="payment-summary-box highlight-box">
                        <div className="summary-row">
                            <span>Remaining Cash to Settle to Customer</span>
                            <strong className="highlight-value">${remainingCashToSettle}</strong>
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

export default CashPayment;
import React, { useState, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { FaCloudUploadAlt, FaTrash } from "react-icons/fa";
import "./PaymentPages.css";

function ChequeVerification() {
    const location = useLocation();
    const navigate = useNavigate();
    const fileInputRef = useRef(null);

    const state = location.state || {};
    const totalBillAmount = Number(state.billTotal || 0);
    const invoiceNumber = state.invoiceNumber || "INV-28412";
    const items = state.items || [];

    const todayDate = new Date().toISOString().split("T")[0];
    const [chequeDate, setChequeDate] = useState(todayDate);
    const [chequeImage, setChequeImage] = useState(null);
    const [chequeFileName, setChequeFileName] = useState("");
    const [isDragging, setIsDragging] = useState(false);

    const processImageFile = (file) => {
        if (!file) return;
        if (!file.type.startsWith("image/")) {
            alert("Please upload a valid image file (JPG, PNG, WEBP).");
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            alert("Image size must be less than 5MB.");
            return;
        }

        const reader = new FileReader();
        reader.onload = () => {
            setChequeImage(reader.result);
            setChequeFileName(file.name);
        };
        reader.readAsDataURL(file);
    };

    const handleFileChange = (e) => {
        const file = e.target.files?.[0];
        processImageFile(file);
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = (e) => {
        e.preventDefault();
        setIsDragging(false);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        processImageFile(file);
    };

    const handleRemoveImage = () => {
        setChequeImage(null);
        setChequeFileName("");
        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    const handleFinalizeCheque = (e) => {
        e.preventDefault();
        if (totalBillAmount <= 0 || items.length === 0) {
            alert("No bill items found. Returning to Billing.");
            navigate("/billing");
            return;
        }
        if (!chequeDate) {
            alert("Please enter the cheque date.");
            return;
        }
        if (!chequeImage) {
            alert("Please drag and drop or select an image of the cheque.");
            return;
        }

        const completedBill = {
            id: invoiceNumber,
            date: new Date().toLocaleDateString(),
            time: new Date().toLocaleTimeString(),
            items,
            total: totalBillAmount.toFixed(2),
            paymentMethod: "Cheque",
            chequeDate,
            chequeImage,
            chequeFileName
        };

        navigate("/billing", { state: { completedBill } });
    };

    return (
        <div className="payment-page-wrapper">
            <div className="payment-card">
                <div className="payment-header">
                    <h2>Cheque Payment</h2>
                    <span className="payment-inv-badge">{invoiceNumber}</span>
                </div>

                <form onSubmit={handleFinalizeCheque}>
                    <div className="payment-summary-box">
                        <div className="summary-row">
                            <span>Total Bill Amount</span>
                            <strong>${totalBillAmount.toFixed(2)}</strong>
                        </div>
                    </div>

                    <div className="payment-field">
                        <label htmlFor="chequeDate">CHEQUE DATE</label>
                        <input
                            id="chequeDate"
                            type="date"
                            value={chequeDate}
                            onChange={(e) => setChequeDate(e.target.value)}
                            required
                        />
                    </div>

                    <div className="payment-field">
                        <label>CHEQUE IMAGE</label>
                        {!chequeImage ? (
                            <div
                                className={`cheque-dropzone ${isDragging ? "dragging" : ""}`}
                                onDragOver={handleDragOver}
                                onDragLeave={handleDragLeave}
                                onDrop={handleDrop}
                                onClick={() => fileInputRef.current?.click()}
                            >
                                <FaCloudUploadAlt className="dropzone-icon" />
                                <p className="dropzone-title">
                                    Drag &amp; drop cheque image here
                                </p>
                                <span className="dropzone-subtext">
                                    or click to browse (JPG, PNG — max 5MB)
                                </span>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*"
                                    onChange={handleFileChange}
                                    hidden
                                />
                            </div>
                        ) : (
                            <div className="cheque-preview-card">
                                <img src={chequeImage} alt="Cheque Preview" />
                                <div className="cheque-preview-footer">
                                    <span className="cheque-file-name">{chequeFileName}</span>
                                    <button
                                        type="button"
                                        className="btn-remove-image"
                                        onClick={handleRemoveImage}
                                    >
                                        <FaTrash /> Remove
                                    </button>
                                </div>
                            </div>
                        )}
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
                            Finalize &amp; Show Invoice
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default ChequeVerification;
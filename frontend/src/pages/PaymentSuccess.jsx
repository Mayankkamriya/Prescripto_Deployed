import React from "react";
import { FaCheckCircle, FaTimesCircle, FaClock } from "react-icons/fa";
import { useNavigate, useLocation } from "react-router-dom";
import "./PaymentSuccess.css";

// the backend redirects here after the payment gateway: /PaymentSuccess?status=success|failed|pending
const content = {
  success: { Icon: FaCheckCircle, color: "#4caf50", title: "Payment Successful!" },
  pending: { Icon: FaClock, color: "#f59e0b", title: "Payment Pending" },
  failed: { Icon: FaTimesCircle, color: "#ef4444", title: "Payment Failed" },
};

const PaymentStatus = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const status = new URLSearchParams(location.search).get("status");
  const { Icon, color, title } = content[status] || content.failed;

  return (
    <div className="payment-status-container">
      <div className="order-success">
        <Icon className="success-icon" style={{ color }} />
        <h1 className="order-success-text">{title}</h1>
        {status === "pending" && <p>We have not received the final status yet. Check My Appointments in a few minutes.</p>}
        {status !== "success" && status !== "pending" && <p>No money was deducted from a failed payment. You can try again from My Appointments.</p>}
      </div>
      <div className="button-group">
        <button className="view-order-button" onClick={() => navigate("/my-appointment")}>
          View Appointments
        </button>
        <button className="continue-shopping-button" onClick={() => navigate("/")}>
          Go to Home Page
        </button>
      </div>
    </div>
  );
};

export default PaymentStatus;

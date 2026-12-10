import { useContext, useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import { AppContext } from "../context/AppContext";
import { optimizeImage } from "../utils/image";
import { InlineAlert } from "../components/ui";
import "./PaymentSuccess.css";

// The backend redirects here after the gateway: /PaymentSuccess?status=success|pending|failed&appointmentId=...
const months = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const formatSlotDate = (slotDate = "") => {
  const [d, m, y] = slotDate.split("_");
  return d && m && y ? `${d} ${months[Number(m)]} ${y}` : slotDate;
};

const Icon = ({ kind }) => {
  const paths = {
    success: <path className="pay-check" d="M14 27l8 8 16-17" />,
    pending: <path d="M26 14v13l8 5" />,
    failed: <path className="pay-check" d="M17 17l18 18M35 17L17 35" />,
  };
  return (
    <svg viewBox="0 0 52 52" className="w-12 h-12 fill-none stroke-white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[kind]}
    </svg>
  );
};

const theme = {
  success: { ring: "bg-green-500", glow: "shadow-green-200", chip: "bg-green-100 text-green-700", chipText: "Paid" },
  pending: { ring: "bg-amber-500", glow: "shadow-amber-200", chip: "bg-amber-100 text-amber-700", chipText: "Pending" },
  failed: { ring: "bg-red-500", glow: "shadow-red-200", chip: "bg-red-100 text-red-700", chipText: "Not paid" },
};

const Row = ({ label, children }) => (
  <div className="flex items-start justify-between gap-4 py-3 border-b last:border-b-0 text-sm">
    <span className="text-gray-500 shrink-0">{label}</span>
    <span className="text-gray-800 font-medium text-right break-all">{children}</span>
  </div>
);

const PaymentStatus = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { backendUrl, token, currencySymbol } = useContext(AppContext);

  const params = new URLSearchParams(location.search);
  const urlStatus = params.get("status");
  const appointmentId = params.get("appointmentId");

  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(!!(appointmentId && token));
  const [retrying, setRetrying] = useState(false);
  const [checks, setChecks] = useState(0);
  const [retryError, setRetryError] = useState("");

  // the server's answer wins over the url, because the url can be edited by anyone
  const status = summary
    ? summary.paid ? "success" : summary.paymentState === "PENDING" || urlStatus === "pending" ? "pending" : "failed"
    : ["success", "pending"].includes(urlStatus) ? urlStatus : "failed";
  const t = theme[status];

  useEffect(() => {
    if (!appointmentId || !token) return;
    let cancelled = false;
    axios
      .get(`${backendUrl}/api/user/payment-summary`, { params: { appointmentId }, headers: { token } })
      .then(({ data }) => {
        if (!cancelled && data.success) setSummary(data.appointment);
      })
      .catch(() => {})
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [appointmentId, token, backendUrl, checks]);

  // a pending payment is re-checked every 5 seconds for about a minute
  useEffect(() => {
    if (status !== "pending" || checks >= 12) return;
    const timer = setTimeout(() => setChecks((c) => c + 1), 5000);
    return () => clearTimeout(timer);
  }, [status, checks]);

  const retryPayment = async () => {
    setRetrying(true);
    setRetryError("");
    try {
      const { data } = await axios.post(`${backendUrl}/api/user/create-order`, { appointmentId }, { headers: { token } });
      if (data.success && data.url) {
        window.location.href = data.url;
        return;
      }
      setRetryError(data.message || "Could not start the payment. Please try again.");
    } catch (error) {
      setRetryError(error.response?.data?.message || "We could not reach the payment service. Check your connection and try again.");
    }
    setRetrying(false);
  };

  const copyId = () => {
    navigator.clipboard?.writeText(summary.transactionId).then(() => toast.success("Payment ID copied"), () => {});
  };

  const copy = {
    success: { title: "Payment successful", text: "Your appointment is confirmed. We have saved your booking and receipt below." },
    pending: { title: "Payment is being confirmed", text: "This can take a minute. This page updates by itself, you do not need to pay again." },
    failed: { title: "Payment was not completed", text: "No money was taken. Your slot is held for a short time, so you can try again now." },
  }[status];

  return (
    <div className="relative flex justify-center px-4 py-10 sm:py-16 overflow-hidden">
      {status === "success" && (
        <div className="pay-confetti" aria-hidden="true">
          {Array.from({ length: 14 }, (_, i) => <span key={i} style={{ "--i": i }} />)}
        </div>
      )}

      <div role="status" aria-live="polite" className="relative w-full max-w-md bg-white border border-gray-200 rounded-2xl shadow-lg p-6 sm:p-8 text-center">
        <div className={`pay-pop mx-auto w-24 h-24 rounded-full flex items-center justify-center shadow-xl ${t.ring} ${t.glow}`}>
          <Icon kind={status} />
        </div>

        <h1 className="mt-6 text-2xl font-semibold text-gray-900">{copy.title}</h1>
        <p className="mt-2 text-sm text-gray-500">{copy.text}</p>

        {loading && (
          <div className="mt-6 space-y-3 animate-pulse" aria-hidden="true">
            <div className="h-14 bg-gray-100 rounded-lg" />
            <div className="h-24 bg-gray-100 rounded-lg" />
          </div>
        )}

        {summary && (
          <div className="mt-6 text-left">
            <h2 className='sr-only'>Appointment details</h2>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-indigo-50">
              {summary.doctorImage && (
                <img src={optimizeImage(summary.doctorImage, 120)} width="48" height="48" alt={summary.doctorName ? `Photo of ${summary.doctorName}` : "Doctor photo"} className="w-12 h-12 rounded-full bg-white object-cover" />
              )}
              <div className="min-w-0">
                <h3 className="font-medium text-gray-900 truncate">{summary.doctorName}</h3>
                <p className="text-xs text-gray-500">{summary.speciality}</p>
              </div>
              <span className={`ml-auto text-xs font-medium px-2.5 py-1 rounded-full ${t.chip}`}>{t.chipText}</span>
            </div>

            <div className="mt-2">
              <Row label="Date & time">{formatSlotDate(summary.slotDate)} | {summary.slotTime}</Row>
              <Row label={status === "success" ? "Amount paid" : "Amount"}>{currencySymbol}{summary.amount}</Row>
              {status === "success" && summary.transactionId && (
                <Row label="Payment ID">
                  <button onClick={copyId} title="Copy payment ID" className="text-left hover:text-primary underline decoration-dotted underline-offset-4">
                    {summary.transactionId}
                  </button>
                </Row>
              )}
              {status === "success" && summary.paidAt && <Row label="Paid on">{new Date(summary.paidAt).toLocaleString()}</Row>}
            </div>
          </div>
        )}

        <InlineAlert className="mt-6">{retryError}</InlineAlert>

        <div className="mt-8 flex flex-col sm:flex-row gap-3">
          {status === "success" && summary?.id && (
            <button onClick={() => navigate(`/invoice/${summary.id}`)} className="flex-1 bg-primary text-white text-sm px-6 py-3 rounded-full hover:opacity-90 transition">
              View invoice
            </button>
          )}
          {status === "failed" && appointmentId && token && !summary?.cancelled && (
            <button onClick={retryPayment} disabled={retrying} className="flex-1 bg-primary text-white text-sm px-6 py-3 rounded-full hover:opacity-90 disabled:opacity-60 transition">
              {retrying ? "Please wait..." : "Try payment again"}
            </button>
          )}
          <button onClick={() => navigate("/my-appointment")} className={`flex-1 text-sm px-6 py-3 rounded-full transition ${status === "failed" || status === "success" ? "border border-primary text-primary hover:bg-indigo-50" : "bg-primary text-white hover:opacity-90"}`}>
            View my appointments
          </button>
          <button onClick={() => navigate("/")} className="flex-1 border border-gray-300 text-gray-600 text-sm px-6 py-3 rounded-full hover:bg-gray-50 transition">
            Back to home
          </button>
        </div>
      </div>
    </div>
  );
};

export default PaymentStatus;

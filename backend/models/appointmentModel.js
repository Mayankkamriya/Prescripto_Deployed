import mongoose from 'mongoose';

const appointmentSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  docId: { type: String, required: true },
  hospitalId: { type: String }, // copied from the doctor when the appointment is booked
  slotDate: { type: String, required: true },
  slotTime: { type: String, required: true },
  userData: { type: Object, required: true },
  docData: { type: Object, required: true },
  amount: { type: Number, required: true },
  date: { type: Number, required: true },
  cancelled: { type: Boolean, default: false },
  cancelReason: { type: String },
  payment: { type: Boolean, default: false },
  isCompleted: { type: Boolean, default: false },

  // the slot is held until this time (ms). If it is still unpaid then, it is cancelled automatically.
  // appointments created before this feature have no expiresAt and never expire.
  expiresAt: { type: Number },
  reminderSent: { type: Boolean, default: false },

  // rescheduling: how many times the patient moved this appointment, and where it was before
  rescheduleCount: { type: Number, default: 0 },
  rescheduleHistory: [{ slotDate: String, slotTime: String, at: Number, _id: false }],

  // payment details, filled in by the payment gateway flow
  paymentDetails: {
    orderId: { type: String },
    transactionId: { type: String },
    amount: { type: Number },
    state: { type: String }, // INITIATING | PENDING | COMPLETED | FAILED
    redirectUrl: { type: String },
    mockState: { type: String }, // only used by the built-in test gateway
    date: { type: Number },
  },

  // refund of a paid appointment that was cancelled
  refund: {
    id: { type: String },
    state: { type: String }, // PENDING | COMPLETED | FAILED
    amount: { type: Number },
    date: { type: Number },
    error: { type: String },
  },
});

// The database itself guarantees that one doctor/date/time can only have ONE active appointment.
// Cancelled appointments are ignored, and so are old records that have no slot at all (they would all look
// identical to the index and make it impossible to build). The name has a version so it never clashes with
// an index created earlier with different options.
appointmentSchema.index(
  { docId: 1, slotDate: 1, slotTime: 1 },
  {
    unique: true,
    name: 'unique_active_slot_v2',
    partialFilterExpression: { cancelled: false, docId: { $type: 'string' }, slotDate: { $type: 'string' }, slotTime: { $type: 'string' } },
  }
);
appointmentSchema.index({ userId: 1, date: -1 });
appointmentSchema.index({ docId: 1, date: -1 });
appointmentSchema.index({ date: -1 });
appointmentSchema.index({ hospitalId: 1, date: -1 });
appointmentSchema.index({ slotDate: 1 });
appointmentSchema.index({ 'paymentDetails.orderId': 1 });

const appointmentModel =
  mongoose.models.appointment || mongoose.model('appointment', appointmentSchema);

export default appointmentModel;

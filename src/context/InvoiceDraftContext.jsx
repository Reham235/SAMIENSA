import React, { createContext, useContext, useState } from 'react';

const INITIAL_DRAFT = {
  selectedCustomer: null,
  customerSearchText: '',
  customerPreviousBalance: 0,
  selectedInvoiceEmployee: null,
  invoiceItems: [],
  discountType: null,
  discountValue: 0,
  discountAmount: 0,
  subtotal: 0,
  total: 0,
  paymentMethod: 'cash',
  paymentMethod2: null,
  paidAmount: 0,
  paidAmount1: 0,
  paidAmount2: 0,
  balance: 0,
  notes: '',
};

const InvoiceDraftContext = createContext(null);

export function InvoiceDraftProvider({ children }) {
  const [draft, setDraftState] = useState(INITIAL_DRAFT);

  const setDraft = (updates) =>
    setDraftState((prev) => ({ ...prev, ...updates }));

  const resetDraft = () => setDraftState(INITIAL_DRAFT);

  return (
    <InvoiceDraftContext.Provider value={{ draft, setDraft, resetDraft }}>
      {children}
    </InvoiceDraftContext.Provider>
  );
}

export function useInvoiceDraft() {
  return useContext(InvoiceDraftContext);
}

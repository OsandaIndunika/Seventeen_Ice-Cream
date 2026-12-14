import {
    useMemo,
    useRef,
    useState,
  } from "react";
  
  import {
    Plus,
    Trash2,
    UploadCloud,
    FileText,
    Save,
    AlertCircle,
    CheckCircle2,
    Loader2,
    Package,
  } from "lucide-react";
  
  import rawMaterialApi, {
    MAX_BILL_SIZE,
    formatMoney,
    todayInSriLanka,
  } from "../services/rawMaterialApi";
  
  const inputClass =
    "w-full rounded-xl border border-[#E5EAF5] " +
    "bg-white px-4 py-3 text-sm text-[#17265B] " +
    "outline-none focus:border-[#3654FF] " +
    "disabled:bg-slate-50 disabled:opacity-70";
  
  const MAX_PRICE = 9999999999.99;
  
  const MAX_QUANTITY = 999999999.999;
  
  function newItem() {
    return {
      key: crypto.randomUUID(),
  
      rawMaterialName: "",
  
      quantity: "",
  
      measurementUnit: "",
  
      totalPrice: "",
    };
  }
  
  function positiveDecimal(value, scale, maximum) {
    const raw = String(value ?? "").trim();
  
    const pattern = new RegExp(
      `^\\d+(\\.\\d{1,${scale}})?$`
    );
  
    if (!pattern.test(raw)) {
      return false;
    }
  
    const amount = Number(raw);
  
    return (
      Number.isFinite(amount) &&
      amount > 0 &&
      amount <= maximum
    );
  }
  
  export default function RawMaterialPurchaseForm({
    onSaved,
  }) {
    const [purchaseDate, setPurchaseDate] =
      useState(todayInSriLanka);
  
    const [supplierName, setSupplierName] =
      useState("");
  
    const [items, setItems] =
      useState(() => [newItem()]);
  
    const [notes, setNotes] = useState("");
  
    const [bill, setBill] = useState(null);
  
    const [saving, setSaving] = useState(false);
  
    const [pending, setPending] = useState(false);
  
    const [error, setError] = useState("");
  
    const [message, setMessage] = useState("");
  
    const fileInputRef = useRef(null);
  
    const savingRef = useRef(false);
  
    const requestKeyRef =
      useRef(crypto.randomUUID());
  
    const submittedRequestRef = useRef(null);
  
    const locked = saving || pending;
  
    // ===================================================
    // TOTAL PURCHASE EXPENDITURE
    //
    // Integer cents prevent floating-point rounding errors.
    // ===================================================
  
    const totalSpent = useMemo(() => {
      const cents = items.reduce(
        (sum, item) => {
          if (
            !positiveDecimal(
              item.totalPrice,
              2,
              MAX_PRICE
            )
          ) {
            return sum;
          }
  
          return (
            sum +
            Math.round(Number(item.totalPrice) * 100)
          );
        },
        0
      );
  
      return cents / 100;
  
    }, [items]);
  
    // ===================================================
    // EDIT RAW MATERIAL ITEM
    // ===================================================
  
    function changeItem(key, field, value) {
      if (locked || savingRef.current) return;
  
      setItems((previous) =>
        previous.map((item) =>
          item.key === key
            ? {
                ...item,
                [field]: value,
              }
            : item
        )
      );
  
      setError("");
      setMessage("");
    }
  
    // ===================================================
    // ADD RAW MATERIAL
    // ===================================================
  
    function addItem() {
      if (locked || savingRef.current) return;
  
      if (items.length >= 100) {
        setError(
          "A purchase can contain up to 100 raw materials."
        );
        return;
      }
  
      setItems((previous) => [
        ...previous,
        newItem(),
      ]);
    }
  
    // ===================================================
    // REMOVE RAW MATERIAL
    // ===================================================
  
    function removeItem(key) {
      if (locked || savingRef.current) return;
  
      if (items.length <= 1) {
        setError(
          "At least one raw material is required."
        );
        return;
      }
  
      setItems((previous) =>
        previous.filter(
          (item) => item.key !== key
        )
      );
    }
  
    // ===================================================
    // SUPPLIER BILL SELECTION
    // ===================================================
  
    function selectBill(event) {
      if (locked || savingRef.current) return;
  
      const file =
        event.target.files?.[0];
  
      if (!file) {
        setBill(null);
        return;
      }
  
      const allowedTypes = [
        "application/pdf",
        "image/jpeg",
        "image/png",
      ];
  
      if (
        !allowedTypes.includes(file.type)
      ) {
        setError(
          "Supplier bill must be a PDF, JPG or PNG file."
        );
  
        event.target.value = "";
        setBill(null);
  
        return;
      }
  
      if (
        file.size <= 0 ||
        file.size > MAX_BILL_SIZE
      ) {
        setError(
          "Supplier bill must be between 1 byte and 10 MB."
        );
  
        event.target.value = "";
        setBill(null);
  
        return;
      }
  
      setBill(file);
  
      setError("");
      setMessage("");
    }
  
    function removeBill() {
      if (locked || savingRef.current) return;
  
      setBill(null);
  
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  
    // ===================================================
    // FORM VALIDATION
    // ===================================================
  
    function validateForm() {
      if (
        !purchaseDate ||
        purchaseDate > todayInSriLanka()
      ) {
        throw new Error(
          "Select a valid purchase date."
        );
      }
  
      if (
        !supplierName.trim() ||
        supplierName.trim().length > 200
      ) {
        throw new Error(
          "Enter a valid supplier name."
        );
      }
  
      if (
        !items.length ||
        items.length > 100
      ) {
        throw new Error(
          "Add between 1 and 100 raw material items."
        );
      }
  
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
  
        const label = `Raw material ${i + 1}`;
  
        if (
          !item.rawMaterialName.trim() ||
          item.rawMaterialName.trim().length > 200
        ) {
          throw new Error(
            `${label}: Enter a valid material name.`
          );
        }
  
        if (
          !positiveDecimal(
            item.quantity,
            3,
            MAX_QUANTITY
          )
        ) {
          throw new Error(
            `${label}: Enter a positive quantity ` +
            "with up to three decimal places."
          );
        }
  
        if (
          !item.measurementUnit.trim() ||
          item.measurementUnit.trim().length > 50
        ) {
          throw new Error(
            `${label}: Enter the measurement unit.`
          );
        }
  
        if (
          !positiveDecimal(
            item.totalPrice,
            2,
            MAX_PRICE
          )
        ) {
          throw new Error(
            `${label}: Enter a positive total price ` +
            "with up to two decimal places."
          );
        }
      }
  
      if (notes.trim().length > 2000) {
        throw new Error(
          "Additional notes cannot exceed 2000 characters."
        );
      }
    }
  
    // ===================================================
    // RESET FORM AFTER SUCCESS
    // ===================================================
  
    function resetForm() {
      setPurchaseDate(todayInSriLanka());
  
      setSupplierName("");
  
      setItems([newItem()]);
  
      setNotes("");
  
      setBill(null);
  
      setPending(false);
  
      requestKeyRef.current =
        crypto.randomUUID();
  
      submittedRequestRef.current = null;
  
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  
    // ===================================================
    // SAVE PURCHASE
    //
    // Retains the exact request and receipt key if
    // a server response is uncertain.
    // ===================================================
  
    async function savePurchase(event) {
      event.preventDefault();
  
      if (savingRef.current) return;
  
      setError("");
      setMessage("");
  
      const retrying =
        Boolean(submittedRequestRef.current);
  
      let submission =
        submittedRequestRef.current;
  
      if (!submission) {
        try {
          validateForm();
  
        } catch (err) {
          setError(err.message);
          return;
        }
  
        submission = {
          payload: {
            requestKey:
              requestKeyRef.current,
  
            purchaseDate,
  
            supplierName:
              supplierName.trim(),
  
            notes: notes.trim(),
  
            items: items.map((item) => ({
              rawMaterialName:
                item.rawMaterialName.trim(),
  
              quantity:
                item.quantity,
  
              measurementUnit:
                item.measurementUnit.trim(),
  
              totalPrice:
                item.totalPrice,
            })),
          },
  
          bill,
        };
      }
  
      const confirmation = retrying
        ? (
            "Retry the previous purchase record " +
            "using the identical purchase details?"
          )
        : (
            `Record raw material purchase?\n\n` +
            `Supplier: ${supplierName.trim()}\n` +
            `Purchase date: ${purchaseDate}\n` +
            `Total spent: ${formatMoney(totalSpent)}`
          );
  
      if (!window.confirm(confirmation)) {
        return;
      }
  
      savingRef.current = true;
  
      setSaving(true);
  
      submittedRequestRef.current =
        submission;
  
      try {
        const result =
          await rawMaterialApi.createPurchase(
            submission.payload,
            submission.bill
          );
  
        resetForm();
  
        setMessage(
          `Purchase #${result.id} recorded successfully. ` +
          `Total expenditure: ${formatMoney(result.totalSpent)}.`
        );
  
        try {
          await onSaved?.(result);
  
        } catch (refreshError) {
          console.warn(
            "Purchase saved, but summary refresh failed:",
            refreshError
          );
        }
  
      } catch (err) {
        const rejected =
          [400, 413, 415, 422].includes(err.status);
  
        if (rejected && !retrying) {
          submittedRequestRef.current = null;
  
          setPending(false);
  
          setError(
            err.message ||
            "Purchase details were rejected."
          );
  
        } else {
          setPending(true);
  
          setError(
            (err.message ||
              "Unable to confirm the purchase.") +
            " Check Purchase History before retrying. " +
            "The original request has been retained."
          );
        }
  
      } finally {
        savingRef.current = false;
  
        setSaving(false);
      }
    }
  
    // ===================================================
    // PURCHASE FORM UI
    // ===================================================
  
    return (
      <form
        onSubmit={savePurchase}
        className="space-y-6 text-[#17265B]"
      >
        <div className="rounded-2xl border border-[#E5EAF5] bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-xl font-bold">
            <Package size={22} />
  
            Record Raw Material Purchase
          </h2>
  
          <p className="mt-2 text-sm text-[#71809C]">
            Record materials purchased for ice cream production.
          </p>
  
          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              <AlertCircle
                size={18}
                className="shrink-0"
              />
  
              {error}
            </div>
          )}
  
          {message && (
            <div
              role="status"
              className="mt-4 flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700"
            >
              <CheckCircle2
                size={18}
                className="shrink-0"
              />
  
              {message}
            </div>
          )}
  
          {/* PURCHASE INFORMATION */}
  
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <label className="space-y-2 text-sm font-semibold">
              <span>Purchase Date *</span>
  
              <input
                type="date"
                required
                value={purchaseDate}
                max={todayInSriLanka()}
                disabled={locked}
                onChange={(event) =>
                  setPurchaseDate(
                    event.target.value
                  )
                }
                className={inputClass}
              />
            </label>
  
            <label className="space-y-2 text-sm font-semibold">
              <span>Supplier Name *</span>
  
              <input
                type="text"
                required
                maxLength={200}
                value={supplierName}
                disabled={locked}
                onChange={(event) =>
                  setSupplierName(
                    event.target.value
                  )
                }
                placeholder="Enter supplier name"
                className={inputClass}
              />
            </label>
          </div>
        </div>
  
        {/* RAW MATERIAL ITEMS */}
  
        <div className="space-y-4 rounded-2xl border border-[#E5EAF5] bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold">
                Purchased Raw Materials
              </h3>
  
              <p className="mt-1 text-sm text-[#71809C]">
                Enter the quantity and actual total amount paid.
              </p>
            </div>
  
            <span className="rounded-lg bg-[#EDF1FF] px-3 py-2 text-sm font-bold text-[#3654FF]">
              {items.length} item(s)
            </span>
          </div>
  
          {items.map((item, index) => (
            <div
              key={item.key}
              className="space-y-4 rounded-xl border border-[#E5EAF5] bg-[#FAFBFF] p-4"
            >
              <div className="flex items-center justify-between">
                <h4 className="font-bold">
                  Raw Material {index + 1}
                </h4>
  
                <button
                  type="button"
                  disabled={
                    locked ||
                    items.length === 1
                  }
                  onClick={() =>
                    removeItem(item.key)
                  }
                  className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-30"
                  aria-label={
                    `Remove raw material ${index + 1}`
                  }
                >
                  <Trash2 size={18} />
                </button>
              </div>
  
              <div className="grid gap-4 lg:grid-cols-4">
                <label className="space-y-2 text-sm font-semibold">
                  <span>Raw Material Name *</span>
  
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={item.rawMaterialName}
                    disabled={locked}
                    onChange={(event) =>
                      changeItem(
                        item.key,
                        "rawMaterialName",
                        event.target.value
                      )
                    }
                    placeholder="e.g. Milk Powder"
                    className={inputClass}
                  />
                </label>
  
                <label className="space-y-2 text-sm font-semibold">
                  <span>Quantity *</span>
  
                  <input
                    type="number"
                    required
                    min="0.001"
                    max={MAX_QUANTITY}
                    step="0.001"
                    value={item.quantity}
                    disabled={locked}
                    onChange={(event) =>
                      changeItem(
                        item.key,
                        "quantity",
                        event.target.value
                      )
                    }
                    placeholder="e.g. 25"
                    className={inputClass}
                  />
                </label>
  
                <label className="space-y-2 text-sm font-semibold">
                  <span>Measurement Unit *</span>
  
                  <input
                    type="text"
                    required
                    maxLength={50}
                    value={item.measurementUnit}
                    disabled={locked}
                    onChange={(event) =>
                      changeItem(
                        item.key,
                        "measurementUnit",
                        event.target.value
                      )
                    }
                    placeholder="e.g. kg, litres, bags"
                    className={inputClass}
                  />
                </label>
  
                <label className="space-y-2 text-sm font-semibold">
                  <span>Total Price Spent (Rs.) *</span>
  
                  <input
                    type="number"
                    required
                    min="0.01"
                    max={MAX_PRICE}
                    step="0.01"
                    value={item.totalPrice}
                    disabled={locked}
                    onChange={(event) =>
                      changeItem(
                        item.key,
                        "totalPrice",
                        event.target.value
                      )
                    }
                    placeholder="0.00"
                    className={inputClass}
                  />
                </label>
              </div>
            </div>
          ))}
  
          <button
            type="button"
            disabled={
              locked ||
              items.length >= 100
            }
            onClick={addItem}
            className="flex items-center gap-2 rounded-xl border border-[#3654FF] px-4 py-3 text-sm font-bold text-[#3654FF] hover:bg-[#EDF1FF] disabled:opacity-50"
          >
            <Plus size={18} />
  
            Add Another Raw Material
          </button>
        </div>
  
        {/* SUPPLIER BILL */}
  
        <div className="rounded-2xl border border-[#E5EAF5] bg-white p-6 shadow-sm">
          <h3 className="text-lg font-bold">
            Copy of Supplier Bill
          </h3>
  
          <p className="mt-1 text-sm text-[#71809C]">
            Optional — PDF, JPG or PNG, maximum 10 MB.
          </p>
  
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            onChange={selectBill}
            disabled={locked}
            className="hidden"
          />
  
          {!bill ? (
            <button
              type="button"
              disabled={locked}
              onClick={() =>
                fileInputRef.current?.click()
              }
              className="mt-4 flex w-full flex-col items-center gap-3 rounded-xl border-2 border-dashed border-[#DCE3FF] bg-[#FAFBFF] p-8 text-sm hover:bg-[#EDF1FF] disabled:opacity-50"
            >
              <UploadCloud
                size={35}
                className="text-[#3654FF]"
              />
  
              <span className="font-bold">
                Upload Supplier Bill
              </span>
  
              <span className="text-[#71809C]">
                Click to select a document or image
              </span>
            </button>
          ) : (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[#E5EAF5] p-4">
              <div className="flex min-w-0 items-center gap-3">
                <FileText
                  size={24}
                  className="shrink-0 text-[#3654FF]"
                />
  
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">
                    {bill.name}
                  </p>
  
                  <p className="text-xs text-[#71809C]">
                    {(bill.size / 1024 / 1024).toFixed(2)}
                    {" MB"}
                  </p>
                </div>
              </div>
  
              <button
                type="button"
                onClick={removeBill}
                disabled={locked}
                className="text-red-600 disabled:opacity-50"
                aria-label="Remove supplier bill"
              >
                <Trash2 size={18} />
              </button>
            </div>
          )}
        </div>
  
        {/* ADDITIONAL NOTES */}
  
        <div className="rounded-2xl border border-[#E5EAF5] bg-white p-6 shadow-sm">
          <label className="block space-y-3">
            <span className="text-lg font-bold">
              Additional Notes
            </span>
  
            <textarea
              rows={4}
              maxLength={2000}
              value={notes}
              disabled={locked}
              onChange={(event) =>
                setNotes(event.target.value)
              }
              placeholder="Enter any additional purchase information..."
              className={inputClass}
            />
          </label>
  
          <p className="mt-2 text-right text-xs text-[#71809C]">
            {notes.length}/2000 characters
          </p>
        </div>
  
        {/* TOTAL AND SAVE */}
  
        <div className="rounded-2xl border border-[#E5EAF5] bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-[#EDF1FF] p-5">
            <div>
              <p className="text-sm font-semibold">
                Total Purchase Expenditure
              </p>
  
              <p className="mt-1 text-xs text-[#71809C]">
                Calculated from all raw material prices
              </p>
            </div>
  
            <strong className="text-2xl font-bold text-[#3654FF]">
              {formatMoney(totalSpent)}
            </strong>
          </div>
  
          <p className="mt-4 text-xs text-[#71809C]">
            Recorded date and time are automatically saved
            by the backend.
          </p>
  
          {pending && (
            <div className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
              The previous purchase response is uncertain.
              Check Purchase History before retrying.
              The same request will be submitted to prevent
              duplicate purchases.
            </div>
          )}
  
          <button
            type="submit"
            disabled={saving}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#3654FF] px-5 py-4 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? (
              <Loader2
                size={18}
                className="animate-spin"
              />
            ) : (
              <Save size={18} />
            )}
  
            {saving
              ? "Saving Purchase..."
              : pending
                ? "Retry Previous Purchase"
                : "Save Purchase Record"}
          </button>
        </div>
      </form>
    );
  }
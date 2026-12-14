
import {
    useRef,
    useState,
  } from "react";
  
  import {
    Warehouse,
    X,
    Plus,
    Loader2,
    AlertCircle,
    Info,
    Snowflake,
  } from "lucide-react";
  
  // =====================================================
  // CONFIGURATION
  // =====================================================
  
  const MAX_NAME_LENGTH = 100;
  
  const MAX_DESCRIPTION_LENGTH = 255;
  
  const INPUT_CLASS =
    "w-full rounded-lg border border-gray-300 " +
    "bg-white px-3 py-3 text-sm text-gray-800 " +
    "outline-none transition focus:border-blue-500 " +
    "focus:ring-2 focus:ring-blue-100 " +
    "disabled:cursor-not-allowed disabled:bg-gray-100";
  
  // =====================================================
  // HELPERS
  // =====================================================
  
  function normalizeName(value) {
    return String(value ?? "")
      .trim()
      .toLowerCase();
  }
  
  // =====================================================
  // CREATE COOLROOM MODAL
  //
  // Props supplied by AdminCoolroomManagement.jsx:
  //
  // open
  // coolrooms
  // submitting
  // error
  // onClose
  // onSubmit
  //
  // Actual database operations are handled by:
  //
  // AdminCoolroomManagement.jsx
  // adminCoolroomApi.js
  // AdminCoolroomManagementController.java
  // AdminCoolroomManagementService.java
  //
  // This modal does not independently modify stock.
  // =====================================================
  
  export default function CreateCoolroomModal({
    open = false,
    coolrooms = [],
    submitting = false,
    error = "",
    onClose,
    onSubmit,
  }) {
    const [coolroomName, setCoolroomName] =
      useState("");
  
    const [description, setDescription] =
      useState("");
  
    const [validationError, setValidationError] =
      useState("");
  
    const [localSubmitting, setLocalSubmitting] =
      useState(false);
  
    const submitLockRef = useRef(false);
  
    const busy =
      submitting || localSubmitting;
  
    // ===================================================
    // VALIDATE COOLROOM DETAILS
    // ===================================================
  
    function validateForm() {
      const name = coolroomName.trim();
  
      const cleanedDescription =
        description.trim();
  
      if (!name) {
        return "Please enter a coolroom name.";
      }
  
      if (name.length > MAX_NAME_LENGTH) {
        return (
          `Coolroom name cannot exceed ` +
          `${MAX_NAME_LENGTH} characters.`
        );
      }
  
      if (
        cleanedDescription.length >
        MAX_DESCRIPTION_LENGTH
      ) {
        return (
          `Description cannot exceed ` +
          `${MAX_DESCRIPTION_LENGTH} characters.`
        );
      }
  
      // Existing coolroom names are checked
      // before submitting to the backend.
      //
      // Include inactive coolrooms because their
      // original database records remain preserved.
  
      const duplicate = coolrooms.some(
        (room) =>
          normalizeName(room.coolroomName) ===
          normalizeName(name)
      );
  
      if (duplicate) {
        return (
          "A coolroom with this name already exists. " +
          "Please enter a different name."
        );
      }
  
      if (typeof onSubmit !== "function") {
        return "Coolroom registration is unavailable.";
      }
  
      return "";
    }
  
    // ===================================================
    // SUBMIT NEW COOLROOM
    // ===================================================
  
    async function handleSubmit(event) {
      event.preventDefault();
  
      if (busy || submitLockRef.current) {
        return;
      }
  
      setValidationError("");
  
      const message = validateForm();
  
      if (message) {
        setValidationError(message);
        return;
      }
  
      submitLockRef.current = true;
  
      setLocalSubmitting(true);
  
      try {
        const completed = await onSubmit({
          coolroomName: coolroomName.trim(),
  
          description: description.trim(),
        });
  
        if (completed === true) {
          setCoolroomName("");
  
          setDescription("");
  
          setValidationError("");
        }
      } catch (err) {
        setValidationError(
          err?.message ||
            "Unable to register the new coolroom."
        );
      } finally {
        submitLockRef.current = false;
  
        setLocalSubmitting(false);
      }
    }
  
    // ===================================================
    // CLOSE MODAL
    //
    // Prevent closing while submitting.
    // ===================================================
  
    function handleClose() {
      if (busy || submitLockRef.current) {
        return;
      }
  
      if (typeof onClose === "function") {
        onClose();
      }
    }
  
    // ===================================================
    // FORM VALIDITY
    // ===================================================
  
    const canSubmit =
      !busy &&
      validateForm() === "";
  
    if (!open) {
      return null;
    }
  
    // ===================================================
    // RENDER
    // ===================================================
  
    return (
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#17265B]/60 p-4 backdrop-blur-sm"
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-coolroom-title"
          className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        >
          {/* ===========================================
              MODAL HEADER
              =========================================== */}
  
          <div className="flex items-start justify-between gap-4 border-b border-gray-200 p-5 sm:p-6">
            <div className="flex items-start gap-3">
  
              <div className="rounded-xl bg-blue-100 p-3 text-blue-700">
                <Warehouse size={25} />
              </div>
  
              <div>
                <h2
                  id="create-coolroom-title"
                  className="text-xl font-bold text-gray-900"
                >
                  Create New Coolroom
                </h2>
  
                <p className="mt-1 text-sm text-gray-500">
                  Register an additional factory
                  storage coolroom.
                </p>
              </div>
  
            </div>
  
            <button
              type="button"
              onClick={handleClose}
              disabled={busy}
              aria-label="Close create coolroom modal"
              className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 disabled:opacity-50"
            >
              <X size={21} />
            </button>
          </div>
  
          {/* ===========================================
              CREATE COOLROOM FORM
              =========================================== */}
  
          <form
            onSubmit={handleSubmit}
            className="overflow-y-auto"
          >
            <div className="space-y-5 p-5 sm:p-6">
  
              {/* INFORMATION */}
  
              <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-blue-800">
  
                <Info
                  size={20}
                  className="mt-0.5 shrink-0"
                />
  
                <p className="text-sm leading-relaxed">
                  The new coolroom will initially
                  contain zero products. Manufactured
                  products can later be transferred
                  into it through Product Allocation.
                </p>
  
              </div>
  
              {/* VALIDATION AND BACKEND ERRORS */}
  
              {(validationError || error) && (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700"
                >
                  <AlertCircle
                    size={20}
                    className="mt-0.5 shrink-0"
                  />
  
                  <p className="text-sm">
                    {validationError || error}
                  </p>
                </div>
              )}
  
              {/* COOLROOM NAME */}
  
              <div>
  
                <label
                  htmlFor="new-coolroom-name"
                  className="mb-2 block text-sm font-semibold text-gray-700"
                >
                  Coolroom Name *
                </label>
  
                <input
                  id="new-coolroom-name"
                  type="text"
                  autoFocus
                  required
                  maxLength={MAX_NAME_LENGTH}
                  placeholder="e.g. Coolroom 4"
                  value={coolroomName}
                  disabled={busy}
                  onChange={(event) => {
                    setCoolroomName(
                      event.target.value
                    );
  
                    setValidationError("");
                  }}
                  className={INPUT_CLASS}
                />
  
                <p className="mt-2 text-xs text-gray-500">
                  Enter a unique name for the
                  new coolroom.
                </p>
  
              </div>
  
              {/* OPTIONAL DESCRIPTION */}
  
              <div>
  
                <label
                  htmlFor="new-coolroom-description"
                  className="mb-2 block text-sm font-semibold text-gray-700"
                >
                  Description (Optional)
                </label>
  
                <textarea
                  id="new-coolroom-description"
                  rows={3}
                  maxLength={MAX_DESCRIPTION_LENGTH}
                  placeholder="e.g. Additional finished product storage"
                  value={description}
                  disabled={busy}
                  onChange={(event) => {
                    setDescription(
                      event.target.value
                    );
  
                    setValidationError("");
                  }}
                  className={`${INPUT_CLASS} resize-y`}
                />
  
                <p className="mt-1 text-right text-xs text-gray-400">
                  {description.length}/
                  {MAX_DESCRIPTION_LENGTH}
                </p>
  
              </div>
  
              {/* INITIAL STOCK SUMMARY */}
  
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
  
                <div className="flex items-center gap-3">
  
                  <div className="rounded-lg bg-blue-100 p-3 text-blue-700">
                    <Snowflake size={24} />
                  </div>
  
                  <div className="min-w-0 flex-1">
  
                    <p className="break-words font-semibold text-gray-900">
                      {coolroomName.trim() ||
                        "New Coolroom"}
                    </p>
  
                    <p className="mt-1 text-xs text-gray-500">
                      Initial inventory
                    </p>
  
                  </div>
  
                  <div className="text-right">
  
                    <p className="text-2xl font-bold text-blue-700">
                      0
                    </p>
  
                    <p className="text-xs text-gray-500">
                      units
                    </p>
  
                  </div>
  
                </div>
  
              </div>
  
              <p className="text-xs leading-relaxed text-gray-500">
                Creating a coolroom does not change
                existing production batches, product
                prices, delivery vehicle inventory
                or other coolroom quantities.
              </p>
  
            </div>
  
            {/* =========================================
                FORM ACTIONS
                ========================================= */}
  
            <div className="flex flex-col-reverse gap-3 border-t border-gray-200 bg-gray-50 p-5 sm:flex-row sm:justify-end">
  
              <button
                type="button"
                onClick={handleClose}
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-5 py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
  
              <button
                type="submit"
                disabled={!canSubmit}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
  
                {busy ? (
                  <>
                    <Loader2
                      size={18}
                      className="animate-spin"
                    />
  
                    Creating Coolroom...
                  </>
                ) : (
                  <>
                    <Plus size={18} />
  
                    Create Coolroom
                  </>
                )}
  
              </button>
  
            </div>
  
          </form>
  
        </section>
      </div>
    );
  }
  
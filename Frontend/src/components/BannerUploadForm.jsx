import {
    useEffect,
    useRef,
    useState,
  } from "react";
  
  import {
    UploadCloud,
    ImagePlus,
    Image as ImageIcon,
    CalendarDays,
    Link2,
    Save,
    X,
    Loader2,
    AlertCircle,
    CheckCircle2,
    Info,
    Pencil,
    RotateCcw,
    Eye,
  } from "lucide-react";
  
  import BannerPreview from "./BannerPreview";
  
  import {
    normalizeBannerData,
    validateBannerImage,
    validateBannerImageDimensions,
    MAX_BANNER_IMAGE_SIZE,
  } from "../services/adminBannerApi";
  
  // =========================================================
  // EXISTING SEVENTEEN ICE CREAM THEME
  // =========================================================
  
  const cardClass =
    "rounded-[22px] border border-[#E5EAF5] " +
    "bg-white shadow-[0_8px_30px_rgba(23,38,91,0.035)]";
  
  const inputClass =
    "w-full rounded-xl border border-[#E5EAF5] " +
    "bg-white px-4 py-3 text-sm text-[#17265B] " +
    "outline-none transition placeholder:text-[#A0ABC0] " +
    "focus:border-[#3654FF] focus:ring-2 focus:ring-[#3654FF]/10 " +
    "disabled:cursor-not-allowed disabled:bg-slate-50 " +
    "disabled:opacity-60";
  
  const labelClass =
    "mb-2 block text-xs font-bold text-[#17265B]";
  
  const primaryButton =
    "inline-flex items-center justify-center gap-2 " +
    "rounded-xl bg-[#3654FF] px-5 py-3 text-xs " +
    "font-bold text-white transition hover:bg-[#2845E5] " +
    "disabled:cursor-not-allowed disabled:opacity-50";
  
  const secondaryButton =
    "inline-flex items-center justify-center gap-2 " +
    "rounded-xl border border-[#E5EAF5] bg-white " +
    "px-5 py-3 text-xs font-bold text-[#17265B] " +
    "transition hover:bg-[#EDF1FF] " +
    "disabled:cursor-not-allowed disabled:opacity-50";
  
  // =========================================================
  // INITIAL BANNER FORM
  //
  // New banners are inactive by default.
  //
  // Administrator must explicitly enable
  // the banner before it can become public.
  // =========================================================
  
  function createInitialForm(
    banner,
    nextDisplayOrder
  ) {
  
    return {
  
      title:
        banner?.title ?? "",
  
      description:
        banner?.description ?? "",
  
      altText:
        banner?.altText ?? "",
  
      buttonText:
        banner?.buttonText ?? "",
  
      buttonLink:
        banner?.buttonLink ?? "",
  
      startDate:
        banner?.startDate ?? "",
  
      endDate:
        banner?.endDate ?? "",
  
      displayOrder:
        String(
          banner?.displayOrder ??
          nextDisplayOrder ??
          0
        ),
  
      active:
        banner?.active === true,
    };
  }
  
  // =========================================================
  // FORMAT UPLOADED IMAGE SIZE
  // =========================================================
  
  function formatFileSize(bytes) {
  
    if (!Number.isFinite(bytes) || bytes < 0) {
      return "—";
    }
  
    if (bytes < 1024) {
      return `${bytes} B`;
    }
  
    if (bytes < 1024 * 1024) {
  
      return (
        `${(bytes / 1024).toFixed(1)} KB`
      );
    }
  
    return (
      `${(bytes / (1024 * 1024)).toFixed(2)} MB`
    );
  }
  
  // =========================================================
  // MAIN BANNER UPLOAD FORM
  //
  // Props:
  //
  // initialBanner:
  //   Existing banner when editing.
  //   Null when creating.
  //
  // nextDisplayOrder:
  //   Suggested order for a new banner.
  //
  // submitting:
  //   Parent component mutation state.
  //
  // disabled:
  //   Disable the form when Admin data is unavailable.
  //
  // error:
  //   Optional parent API error.
  //
  // onSubmit:
  //   async function (bannerData, imageFile)
  //
  //   Must return true after a confirmed successful save.
  //
  // onCancel:
  //   Cancel editing and return to Manage Banners.
  //
  // The parent should use a React key when switching
  // between different existing banners.
  // =========================================================
  
  export default function BannerUploadForm({
  
    initialBanner = null,
  
    nextDisplayOrder = 0,
  
    submitting = false,
  
    disabled = false,
  
    error = "",
  
    onSubmit,
  
    onCancel,
  
  }) {
  
    const isEditing =
      initialBanner?.id != null;
  
    // =======================================================
    // FORM STATE
    // =======================================================
  
    const [form, setForm] =
      useState(() =>
        createInitialForm(
          initialBanner,
          nextDisplayOrder
        )
      );
  
    const [imageFile, setImageFile] =
      useState(null);
  
    const [imageDimensions, setImageDimensions] =
      useState(null);
  
    const [validatingImage, setValidatingImage] =
      useState(false);
  
    const [localSubmitting, setLocalSubmitting] =
      useState(false);
  
    const [localError, setLocalError] =
      useState("");
  
    const [imageError, setImageError] =
      useState("");
  
    const [dragging, setDragging] =
      useState(false);
  
    const fileInputRef =
      useRef(null);
  
    const imageValidationRef =
      useRef(0);
  
    const submitLockRef =
      useRef(false);
  
    const mountedRef =
      useRef(true);
  
    const orderTouchedRef =
      useRef(false);
  
    const formLocked =
      disabled ||
      submitting ||
      localSubmitting;
  
    const visibleError =
      localError || error;
  
    // =======================================================
    // COMPONENT CLEANUP
    //
    // Invalidates an unfinished image validation.
    // =======================================================
  
    useEffect(() => {
  
      mountedRef.current = true;
  
      return () => {
  
        mountedRef.current = false;
  
        imageValidationRef.current += 1;
      };
  
    }, []);
  
    // =======================================================
    // UPDATE SUGGESTED DISPLAY ORDER
    //
    // Do not overwrite a manually entered order.
    // =======================================================
  
    useEffect(() => {
  
      if (
        !isEditing &&
        !orderTouchedRef.current &&
        !formLocked
      ) {
  
        setForm((previous) => ({
  
          ...previous,
  
          displayOrder:
            String(nextDisplayOrder ?? 0),
        }));
      }
  
    }, [
  
      nextDisplayOrder,
  
      isEditing,
  
      formLocked,
    ]);
  
    // =======================================================
    // UPDATE FORM FIELD
    // =======================================================
  
    function updateField(name, value) {
  
      if (formLocked) {
        return;
      }
  
      if (name === "displayOrder") {
  
        orderTouchedRef.current = true;
      }
  
      setForm((previous) => ({
  
        ...previous,
  
        [name]: value,
      }));
  
      setLocalError("");
    }
  
    // =======================================================
    // VALIDATE SELECTED IMAGE
    //
    // Race protection prevents an older image validation
    // from overwriting a more recently selected image.
    // =======================================================
  
    async function selectImage(file) {
  
      if (formLocked || !file) {
        return;
      }
  
      const validationId =
        ++imageValidationRef.current;
  
      setLocalError("");
      setImageError("");
      setImageFile(null);
      setImageDimensions(null);
      setValidatingImage(true);
  
      try {
  
        validateBannerImage(
          file,
          {
            required: true,
          }
        );
  
        const dimensions =
          await validateBannerImageDimensions(
            file
          );
  
        if (
          !mountedRef.current ||
          validationId !== imageValidationRef.current
        ) {
  
          return;
        }
  
        setImageFile(file);
  
        setImageDimensions(dimensions);
  
      } catch (err) {
  
        if (
          mountedRef.current &&
          validationId === imageValidationRef.current
        ) {
  
          setImageError(
            err?.message ||
            "The selected image is invalid."
          );
        }
  
      } finally {
  
        if (
          mountedRef.current &&
          validationId === imageValidationRef.current
        ) {
  
          setValidatingImage(false);
        }
      }
    }
  
    // =======================================================
    // HANDLE FILE INPUT
    // =======================================================
  
    function handleFileChange(event) {
  
      const file =
        event.target.files?.[0];
  
      // Allow the same file to be selected again.
  
      event.target.value = "";
  
      if (file) {
  
        selectImage(file);
      }
    }
  
    // =======================================================
    // HANDLE DRAG AND DROP
    // =======================================================
  
    function handleDragOver(event) {
  
      event.preventDefault();
  
      if (!formLocked) {
  
        setDragging(true);
      }
    }
  
    function handleDragLeave(event) {
  
      event.preventDefault();
  
      setDragging(false);
    }
  
    function handleDrop(event) {
  
      event.preventDefault();
  
      setDragging(false);
  
      if (formLocked) {
        return;
      }
  
      const files =
        event.dataTransfer.files;
  
      if (files.length !== 1) {
  
        imageValidationRef.current += 1;
  
        setValidatingImage(false);
        setImageFile(null);
        setImageDimensions(null);
  
        setImageError(
          "Please select only one banner image."
        );
  
        return;
      }
  
      selectImage(files[0]);
    }
  
    // =======================================================
    // REMOVE NEWLY SELECTED IMAGE
    //
    // When editing, this restores the existing saved
    // image preview. It does not delete the saved image.
    // =======================================================
  
    function clearSelectedImage() {
  
      if (formLocked) {
        return;
      }
  
      imageValidationRef.current += 1;
  
      setImageFile(null);
      setImageDimensions(null);
      setImageError("");
      setValidatingImage(false);
  
      if (fileInputRef.current) {
  
        fileInputRef.current.value = "";
      }
    }
  
    // =======================================================
    // RESET FORM
    // =======================================================
  
    function resetForm() {
  
      if (formLocked) {
        return;
      }
  
      clearSelectedImage();
  
      orderTouchedRef.current = false;
  
      setForm(
        createInitialForm(
          initialBanner,
          nextDisplayOrder
        )
      );
  
      setLocalError("");
    }
  
    // =======================================================
    // SAVE BANNER
    //
    // New banner:
    //   Image is mandatory.
    //
    // Existing banner:
    //   Image is optional.
    //   Null image preserves the saved database image.
    //
    // Duplicate clicks are prevented using a synchronous
    // ref lock and disabled submission controls.
    // =======================================================
  
    async function handleSubmit(event) {
  
      event.preventDefault();
  
      if (
        formLocked ||
        validatingImage ||
        submitLockRef.current
      ) {
  
        return;
      }
  
      setLocalError("");
  
      try {
  
        if (imageError) {
  
          throw new Error(
            "Correct or clear the selected image before saving."
          );
        }
  
        if (
          typeof onSubmit !== "function"
        ) {
  
          throw new Error(
            "Banner submission handler is not configured."
          );
        }
  
        const payload =
          normalizeBannerData(
            form,
            {
              creating: !isEditing,
            }
          );
  
        validateBannerImage(
          imageFile,
          {
            required: !isEditing,
          }
        );
  
        if (imageFile && !imageDimensions) {
  
          throw new Error(
            "Wait until the selected image has been validated."
          );
        }
  
        submitLockRef.current = true;
  
        setLocalSubmitting(true);
  
        const success =
          await onSubmit(
            payload,
            imageFile
          );
  
        // Reset only after confirmed success.
        // Preserve the entered values on failure.
  
        if (
          success === true &&
          mountedRef.current
        ) {
  
          imageValidationRef.current += 1;
  
          setImageFile(null);
          setImageDimensions(null);
          setImageError("");
  
          orderTouchedRef.current = false;
  
          if (!isEditing) {
  
            setForm(
              createInitialForm(
                null,
                nextDisplayOrder
              )
            );
          }
        }
  
      } catch (err) {
  
        if (mountedRef.current) {
  
          setLocalError(
            err?.message ||
            "Unable to save offer banner."
          );
        }
  
      } finally {
  
        submitLockRef.current = false;
  
        if (mountedRef.current) {
  
          setLocalSubmitting(false);
        }
      }
    }
  
    // =======================================================
    // LIVE PREVIEW METADATA
    //
    // Preserve the saved banner ID and updatedAt so
    // the existing image can be loaded while editing.
    //
    // Unsaved form values override saved metadata.
    // =======================================================
  
    const previewBanner = {
  
      ...(initialBanner || {}),
  
      ...form,
  
      startDate:
        form.startDate || null,
  
      endDate:
        form.endDate || null,
    };
  
    const invalidDateRange =
      Boolean(form.startDate) &&
      Boolean(form.endDate) &&
      form.endDate < form.startDate;
  
    // =======================================================
    // MAIN RENDER
    // =======================================================
  
    return (
  
      <form
        onSubmit={handleSubmit}
        className="space-y-5"
      >
  
        {/* FORM AND LIVE PREVIEW */}
  
        <div className="grid items-start gap-5 xl:grid-cols-[1.15fr_0.85fr]">
  
          {/* ===============================================
              BANNER INFORMATION FORM
              =============================================== */}
  
          <section className={`${cardClass} p-5 sm:p-6`}>
  
            <div className="mb-6 flex items-start gap-3">
  
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDF1FF] text-[#3654FF]">
  
                {isEditing ? (
  
                  <Pencil size={21} />
  
                ) : (
  
                  <ImagePlus size={21} />
  
                )}
  
              </div>
  
              <div>
  
                <h3 className="text-lg font-extrabold text-[#17265B]">
  
                  {isEditing
                    ? "Edit Offer Banner"
                    : "Register New Offer Banner"}
  
                </h3>
  
                <p className="mt-1 text-xs leading-5 text-[#71809C]">
  
                  {isEditing
  
                    ? "Update the selected promotional banner."
  
                    : "Upload and configure a seasonal homepage promotion."}
  
                </p>
  
              </div>
  
            </div>
  
            {/* ===============================================
                ERROR MESSAGE
                =============================================== */}
  
            {visibleError && (
  
              <div
                role="alert"
                className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              >
  
                <AlertCircle
                  size={18}
                  className="mt-0.5 shrink-0"
                />
  
                <p>{visibleError}</p>
  
              </div>
  
            )}
  
            <fieldset
              disabled={formLocked}
              className="min-w-0 space-y-5"
            >
  
              {/* BANNER TITLE */}
  
              <div>
  
                <label
                  htmlFor="offer-banner-title"
                  className={labelClass}
                >
  
                  Banner Title *
  
                </label>
  
                <input
  
                  id="offer-banner-title"
  
                  type="text"
  
                  value={form.title}
  
                  onChange={(event) =>
                    updateField(
                      "title",
                      event.target.value
                    )
                  }
  
                  maxLength={150}
  
                  required
  
                  placeholder="e.g. Christmas Special Offer"
  
                  className={inputClass}
  
                />
  
                <p className="mt-1 text-right text-[10px] text-[#71809C]">
  
                  {form.title.length}/150
  
                </p>
  
              </div>
  
              {/* BANNER DESCRIPTION */}
  
              <div>
  
                <label
                  htmlFor="offer-banner-description"
                  className={labelClass}
                >
  
                  Promotional Description
  
                </label>
  
                <textarea
  
                  id="offer-banner-description"
  
                  value={form.description}
  
                  onChange={(event) =>
                    updateField(
                      "description",
                      event.target.value
                    )
                  }
  
                  maxLength={1000}
  
                  rows={4}
  
                  placeholder="Enter additional information about this seasonal offer..."
  
                  className={`${inputClass} resize-y`}
  
                />
  
                <p className="mt-1 text-right text-[10px] text-[#71809C]">
  
                  {form.description.length}/1000
  
                </p>
  
              </div>
  
              {/* IMAGE UPLOAD */}
  
              <div>
  
                <label className={labelClass}>
  
                  Banner Image {isEditing ? "(Optional replacement)" : "*"}
  
                </label>
  
                <input
  
                  ref={fileInputRef}
  
                  type="file"
  
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
  
                  onChange={handleFileChange}
  
                  aria-label="Choose banner image"
  
                  className="hidden"
  
                />
  
                <div
  
                  onDragOver={handleDragOver}
  
                  onDragLeave={handleDragLeave}
  
                  onDrop={handleDrop}
  
                  className={`rounded-2xl border-2 border-dashed p-5 text-center transition ${
                    dragging
                      ? "border-[#3654FF] bg-[#EDF1FF]"
                      : "border-[#D7DEEF] bg-[#F8FAFF]"
                  }`}
  
                >
  
                  {validatingImage ? (
  
                    <div className="flex flex-col items-center gap-3 py-4">
  
                      <Loader2
                        size={30}
                        className="animate-spin text-[#3654FF]"
                      />
  
                      <p className="text-sm font-semibold text-[#17265B]">
  
                        Validating selected image...
  
                      </p>
  
                    </div>
  
                  ) : imageFile ? (
  
                    <div className="space-y-3">
  
                      <CheckCircle2
                        size={32}
                        className="mx-auto text-emerald-600"
                      />
  
                      <p className="break-all text-sm font-bold text-[#17265B]">
  
                        {imageFile.name || "Selected banner image"}
  
                      </p>
  
                      <p className="text-xs text-[#71809C]">
  
                        {formatFileSize(imageFile.size)}
  
                        {imageDimensions && (
  
                          <>
  
                            {" · "}
  
                            {imageDimensions.width}
  
                            {" × "}
  
                            {imageDimensions.height}
  
                            {" px"}
  
                          </>
  
                        )}
  
                      </p>
  
                      <div className="flex flex-wrap justify-center gap-2">
  
                        <button
  
                          type="button"
  
                          onClick={() =>
                            fileInputRef.current?.click()
                          }
  
                          className={secondaryButton}
  
                        >
  
                          <ImagePlus size={15} />
  
                          Change Image
  
                        </button>
  
                        <button
  
                          type="button"
  
                          onClick={clearSelectedImage}
  
                          className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-3 text-xs font-bold text-red-600 transition hover:bg-red-50"
  
                        >
  
                          <X size={15} />
  
                          Clear
  
                        </button>
  
                      </div>
  
                    </div>
  
                  ) : (
  
                    <>
  
                      <UploadCloud
  
                        size={34}
  
                        className="mx-auto text-[#3654FF]"
  
                      />
  
                      <p className="mt-3 text-sm font-bold text-[#17265B]">
  
                        {isEditing
  
                          ? "Choose a replacement image"
  
                          : "Upload promotional banner"}
  
                      </p>
  
                      <p className="mt-2 text-xs leading-5 text-[#71809C]">
  
                        Drag and drop an image here or browse your computer.
  
                      </p>
  
                      <button
  
                        type="button"
  
                        onClick={() =>
                          fileInputRef.current?.click()
                        }
  
                        className={`${primaryButton} mt-4`}
  
                      >
  
                        <ImageIcon size={16} />
  
                        Choose Image
  
                      </button>
  
                    </>
  
                  )}
  
                  <p className="mt-4 text-[11px] leading-5 text-[#71809C]">
  
                    JPEG, PNG or WebP.
  
                    {" Maximum "}
  
                    {formatFileSize(MAX_BANNER_IMAGE_SIZE)}.
  
                    <br />
  
                    Recommended size: 1600 × 600 pixels.
  
                  </p>
  
                </div>
  
                {imageError && (
  
                  <div
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700"
                  >
  
                    <AlertCircle
                      size={16}
                      className="shrink-0"
                    />
  
                    <div className="flex-1">
  
                      {imageError}
  
                      <button
                        type="button"
                        onClick={clearSelectedImage}
                        className="mt-2 block font-bold underline"
                      >
  
                        Clear image error
  
                      </button>
  
                    </div>
  
                  </div>
  
                )}
  
                {isEditing && !imageFile && (
  
                  <p className="mt-3 text-xs leading-5 text-[#71809C]">
  
                    The existing saved image will be preserved unless you select a valid replacement image.
  
                  </p>
  
                )}
  
              </div>
  
              {/* IMAGE ALTERNATIVE TEXT */}
  
              <div>
  
                <label
                  htmlFor="offer-banner-alt-text"
                  className={labelClass}
                >
  
                  Image Alternative Text *
  
                </label>
  
                <input
  
                  id="offer-banner-alt-text"
  
                  type="text"
  
                  value={form.altText}
  
                  onChange={(event) =>
                    updateField(
                      "altText",
                      event.target.value
                    )
                  }
  
                  required
  
                  maxLength={200}
  
                  placeholder="Describe the promotional image"
  
                  className={inputClass}
  
                />
  
                <p className="mt-2 text-[11px] leading-5 text-[#71809C]">
  
                  Helps customers using screen readers understand the banner.
  
                </p>
  
              </div>
  
              {/* PROMOTIONAL DATES */}
  
              <div className="rounded-2xl border border-[#E5EAF5] p-4">
  
                <div className="mb-4 flex items-center gap-2">
  
                  <CalendarDays
                    size={18}
                    className="text-[#3654FF]"
                  />
  
                  <h4 className="text-sm font-bold text-[#17265B]">
  
                    Promotional Period
  
                  </h4>
  
                </div>
  
                <div className="grid gap-4 sm:grid-cols-2">
  
                  <div>
  
                    <label
                      htmlFor="offer-banner-start-date"
                      className={labelClass}
                    >
  
                      Start Date
  
                    </label>
  
                    <input
  
                      id="offer-banner-start-date"
  
                      type="date"
  
                      value={form.startDate}
  
                      onChange={(event) =>
                        updateField(
                          "startDate",
                          event.target.value
                        )
                      }
  
                      min="0001-01-01"
  
                      max="9999-12-31"
  
                      className={inputClass}
  
                    />
  
                  </div>
  
                  <div>
  
                    <label
                      htmlFor="offer-banner-end-date"
                      className={labelClass}
                    >
  
                      End Date
  
                    </label>
  
                    <input
  
                      id="offer-banner-end-date"
  
                      type="date"
  
                      value={form.endDate}
  
                      onChange={(event) =>
                        updateField(
                          "endDate",
                          event.target.value
                        )
                      }
  
                      min={
                        form.startDate ||
                        "0001-01-01"
                      }
  
                      max="9999-12-31"
  
                      className={inputClass}
  
                    />
  
                  </div>
  
                </div>
  
                {invalidDateRange && (
  
                  <p className="mt-3 text-xs font-semibold text-red-600">
  
                    End date cannot be before the start date.
  
                  </p>
  
                )}
  
                <p className="mt-3 text-[11px] leading-5 text-[#71809C]">
  
                  Both dates are optional. An enabled banner with no dates has no promotional date restrictions. The end date is inclusive, using Sri Lanka time.
  
                </p>
  
              </div>
  
              {/* OPTIONAL PROMOTIONAL BUTTON */}
  
              <div className="rounded-2xl border border-[#E5EAF5] p-4">
  
                <div className="mb-4 flex items-center gap-2">
  
                  <Link2
                    size={18}
                    className="text-[#3654FF]"
                  />
  
                  <h4 className="text-sm font-bold text-[#17265B]">
  
                    Promotional Button (Optional)
  
                  </h4>
  
                </div>
  
                <div className="grid gap-4 sm:grid-cols-2">
  
                  <div>
  
                    <label
                      htmlFor="offer-banner-button-text"
                      className={labelClass}
                    >
  
                      Button Text
  
                    </label>
  
                    <input
  
                      id="offer-banner-button-text"
  
                      type="text"
  
                      value={form.buttonText}
  
                      onChange={(event) =>
                        updateField(
                          "buttonText",
                          event.target.value
                        )
                      }
  
                      maxLength={50}
  
                      placeholder="Shop Now"
  
                      className={inputClass}
  
                    />
  
                  </div>
  
                  <div>
  
                    <label
                      htmlFor="offer-banner-button-link"
                      className={labelClass}
                    >
  
                      Button Destination
  
                    </label>
  
                    <input
  
                      id="offer-banner-button-link"
  
                      type="text"
  
                      value={form.buttonLink}
  
                      onChange={(event) =>
                        updateField(
                          "buttonLink",
                          event.target.value
                        )
                      }
  
                      maxLength={500}
  
                      placeholder="/shop"
  
                      className={inputClass}
  
                    />
  
                  </div>
  
                </div>
  
                <div className="mt-3 flex flex-wrap gap-2">
  
                  {[
  
                    ["Home", "/"],
  
                    ["Shop", "/shop"],
  
                    ["Flavours", "/flavours"],
  
                  ].map(([label, path]) => (
  
                    <button
  
                      key={path}
  
                      type="button"
  
                      onClick={() =>
                        updateField(
                          "buttonLink",
                          path
                        )
                      }
  
                      className={`rounded-lg border px-3 py-2 text-[11px] font-semibold transition ${
                        form.buttonLink === path
  
                          ? "border-[#3654FF] bg-[#EDF1FF] text-[#3654FF]"
  
                          : "border-[#E5EAF5] bg-white text-[#71809C] hover:bg-[#EDF1FF]"
                      }`}
  
                    >
  
                      {label}
  
                    </button>
  
                  ))}
  
                </div>
  
                <button
  
                  type="button"
  
                  onClick={() => {
  
                    setForm((previous) => ({
  
                      ...previous,
  
                      buttonText: "",
  
                      buttonLink: "",
                    }));
  
                    setLocalError("");
                  }}
  
                  className="mt-3 text-xs font-semibold text-[#71809C] underline"
  
                >
  
                  Remove promotional button
  
                </button>
  
                <p className="mt-3 text-[11px] leading-5 text-[#71809C]">
  
                  Both button fields must be provided or both left empty. Only safe internal website paths are permitted.
  
                </p>
  
              </div>
  
              {/* DISPLAY ORDER */}
  
              <div>
  
                <label
                  htmlFor="offer-banner-display-order"
                  className={labelClass}
                >
  
                  Display Order *
  
                </label>
  
                <input
  
                  id="offer-banner-display-order"
  
                  type="number"
  
                  min="0"
  
                  max="2147483647"
  
                  step="1"
  
                  required
  
                  value={form.displayOrder}
  
                  onChange={(event) =>
                    updateField(
                      "displayOrder",
                      event.target.value
                    )
                  }
  
                  className={inputClass}
  
                />
  
                <p className="mt-2 text-[11px] leading-5 text-[#71809C]">
  
                  Lower numbers appear first in the homepage carousel.
  
                </p>
  
              </div>
  
              {/* ACTIVATION SETTING */}
  
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#E5EAF5] bg-[#F8FAFF] p-4">
  
                <input
  
                  type="checkbox"
  
                  checked={form.active}
  
                  onChange={(event) =>
                    updateField(
                      "active",
                      event.target.checked
                    )
                  }
  
                  className="mt-1 h-4 w-4 shrink-0 accent-[#3654FF]"
  
                />
  
                <div>
  
                  <p className="text-sm font-bold text-[#17265B]">
  
                    Enable Promotional Banner
  
                  </p>
  
                  <p className="mt-1 text-xs leading-5 text-[#71809C]">
  
                    When enabled, the banner becomes publicly available during its configured promotional period.
  
                  </p>
  
                </div>
  
              </label>
  
            </fieldset>
  
          </section>
  
          {/* ===============================================
              LIVE BANNER PREVIEW
              =============================================== */}
  
          <div className="space-y-5">
  
            <section className={`${cardClass} p-5 sm:p-6`}>
  
              <div className="mb-4 flex items-center gap-2">
  
                <Eye
                  size={20}
                  className="text-[#3654FF]"
                />
  
                <h3 className="text-base font-extrabold text-[#17265B]">
  
                  Live Banner Preview
  
                </h3>
  
              </div>
  
              <BannerPreview
  
                banner={previewBanner}
  
                imageFile={imageFile}
  
                showDetails
  
              />
  
              <p className="mt-4 text-[11px] leading-5 text-[#71809C]">
  
                This preview uses your current unsaved form values. Changes are not published until the banner is successfully saved.
  
              </p>
  
            </section>
  
            <section className={`${cardClass} p-5 sm:p-6`}>
  
              <div className="flex items-center gap-2">
  
                <Info
                  size={20}
                  className="text-[#3654FF]"
                />
  
                <h3 className="text-sm font-extrabold text-[#17265B]">
  
                  Banner Requirements
  
                </h3>
  
              </div>
  
              <div className="mt-4 space-y-3 text-xs text-[#71809C]">
  
                {[
  
                  "Recommended image: 1600 × 600 pixels.",
  
                  "Maximum upload size: 5 MB.",
  
                  "Supported formats: JPEG, PNG and WebP.",
  
                  "Maximum image dimensions: 4096 × 4096 pixels.",
  
                  "Maximum decoded size: 12 million pixels.",
  
                  "Use a static promotional image.",
  
                  "Keep important promotional text readable on mobile screens.",
  
                ].map((item) => (
  
                  <div
                    key={item}
                    className="flex items-start gap-2"
                  >
  
                    <CheckCircle2
  
                      size={15}
  
                      className="mt-0.5 shrink-0 text-[#17A778]"
  
                    />
  
                    <span className="leading-5">
  
                      {item}
  
                    </span>
  
                  </div>
  
                ))}
  
              </div>
  
              <div className="mt-5 rounded-xl bg-amber-50 p-3 text-[11px] leading-5 text-amber-800">
  
                Publishing a promotional banner does not automatically change product prices or apply discounts to customer orders.
  
              </div>
  
            </section>
  
          </div>
  
        </div>
  
        {/* ===============================================
            FORM ACTIONS
            =============================================== */}
  
        <div className={`${cardClass} flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5`}>
  
          <div className="text-xs leading-5 text-[#71809C]">
  
            {isEditing
  
              ? `Editing banner #${initialBanner.id}`
  
              : "Create a new seasonal homepage promotion."}
  
          </div>
  
          <div className="flex flex-wrap gap-2">
  
            {isEditing && onCancel && (
  
              <button
  
                type="button"
  
                onClick={onCancel}
  
                disabled={formLocked}
  
                className={secondaryButton}
  
              >
  
                <X size={15} />
  
                Cancel Editing
  
              </button>
  
            )}
  
            <button
  
              type="button"
  
              onClick={resetForm}
  
              disabled={formLocked}
  
              className={secondaryButton}
  
            >
  
              <RotateCcw size={15} />
  
              Reset
  
            </button>
  
            <button
  
              type="submit"
  
              disabled={
  
                formLocked ||
  
                validatingImage ||
  
                Boolean(imageError) ||
  
                invalidDateRange ||
  
                (!isEditing && !imageFile)
  
              }
  
              className={primaryButton}
  
            >
  
              {submitting || localSubmitting ? (
  
                <Loader2
                  size={16}
                  className="animate-spin"
                />
  
              ) : (
  
                <Save size={16} />
  
              )}
  
              {submitting || localSubmitting
  
                ? "Saving Banner..."
  
                : isEditing
  
                  ? "Save Changes"
  
                  : "Save Offer Banner"}
  
            </button>
  
          </div>
  
        </div>
  
      </form>
    );
  }
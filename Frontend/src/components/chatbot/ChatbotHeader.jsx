import {
    Bot,
    X,
    RotateCcw,
    Minus,
    ShieldCheck,
  } from "lucide-react";
  
  // =====================================================
  // CHATBOT HEADER
  // =====================================================
  
  export default function ChatbotHeader({
    onClose,
    onMinimize,
    onReset,
  
    checkoutActive = false,
    sensitiveInput = false,
    busy = false,
    resetDisabled = false,
  }) {
    return (
      <header className="relative shrink-0 overflow-hidden bg-gradient-to-r from-[#17265B] via-[#233BC8] to-[#3654FF] px-4 py-4 text-white sm:px-5">
  
        {/* DECORATIVE BACKGROUND */}
  
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-16 h-44 w-44 rounded-full bg-white/10"
        />
  
        <div className="relative flex items-center justify-between gap-3">
  
          {/* CHATBOT BRAND */}
  
          <div className="flex min-w-0 items-center gap-3">
  
            <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/30 bg-white/15">
  
              <Bot size={27} strokeWidth={1.8} />
  
              <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#3654FF] bg-emerald-400" />
  
            </div>
  
            <div className="min-w-0">
  
              <h2 className="truncate text-base font-bold sm:text-lg">
                Seventeen Assistant
              </h2>
  
              <p className="mt-0.5 truncate text-[11px] text-white/80">
  
                {checkoutActive
                  ? "Wholesale Order Assistant"
                  : "Sathutu Sina Dairies"}
  
              </p>
  
            </div>
  
          </div>
  
          {/* HEADER ACTIONS */}
  
          <div className="flex shrink-0 items-center gap-1">
  
            <button
              type="button"
              onClick={onReset}
              disabled={busy || resetDisabled}
              title="Start a new conversation"
              aria-label="Start a new conversation"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white/90 transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw size={17} />
            </button>
  
            <button
              type="button"
              onClick={onMinimize || onClose}
              title="Minimize chatbot"
              aria-label="Minimize chatbot"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white/90 transition hover:bg-white/15"
            >
              <Minus size={19} />
            </button>
  
            <button
              type="button"
              onClick={onClose}
              title="Close chatbot"
              aria-label="Close chatbot"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white/90 transition hover:bg-white/15"
            >
              <X size={21} />
            </button>
  
          </div>
  
        </div>
  
        {/* PRIVATE CHECKOUT MODE */}
  
        {checkoutActive && (
          <div className="relative mt-3 flex items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-3 py-2">
  
            <ShieldCheck
              size={15}
              className="shrink-0 text-emerald-300"
            />
  
            <p className="text-[11px] leading-5 text-white/90">
  
              {sensitiveInput
                ? "Private input — not shared with the AI model"
                : "Guided wholesale checkout"}
  
            </p>
  
          </div>
        )}
  
      </header>
    );
  }
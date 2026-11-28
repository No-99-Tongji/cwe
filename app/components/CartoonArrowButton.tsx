"use client";

type CartoonArrowButtonProps = {
  direction: "back" | "next";
  label: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
};

// Keep every internal return/next control on the same approved artwork.
export function CartoonArrowButton({
  direction,
  label,
  onClick,
  disabled = false,
  className = "",
}: CartoonArrowButtonProps) {
  return (
    <button
      type="button"
      className={`cartoon-arrow-button cartoon-arrow-${direction} ${className}`.trim()}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
    >
      <span className="cartoon-arrow-icon" aria-hidden="true">
        <img src={direction === "back" ? "/icons/arrow-back.png" : "/icons/arrow-next.png"} alt="" />
      </span>
    </button>
  );
}

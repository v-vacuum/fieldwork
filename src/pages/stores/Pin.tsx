/** Filled means an event is coming up, hollow means none, a dashed edge means the spot is approximate. */
export function PinShape({ filled, approximate }: { filled: boolean; approximate: boolean }) {
  return (
    <svg className="pin-shape" viewBox="0 0 24 30" data-filled={filled} data-approximate={approximate} aria-hidden="true">
      <path className="pin-body" d="M12 28.5c6-7.2 9.5-11.7 9.5-16.5a9.5 9.5 0 0 0-19 0c0 4.8 3.5 9.3 9.5 16.5Z" />
      <circle className="pin-dot" cx="12" cy="12" r="3.5" />
    </svg>
  );
}

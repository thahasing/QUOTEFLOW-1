"use client";

export default function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="rounded-lg px-3 py-1.5 text-sm font-semibold text-graphite-700 hover:bg-white"
    >
      Download PDF
    </button>
  );
}

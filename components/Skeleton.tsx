/** Grey placeholder block shaped like the content that is loading. */
export function Bone({ className = "" }: { className?: string }) {
  return <div className={`skeleton rounded-md ${className}`} aria-hidden />;
}

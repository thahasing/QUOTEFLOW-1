export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="paper max-w-md rounded-2xl p-8 text-center">
        <h1 className="text-xl font-bold">This proposal link doesn&apos;t work</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-graphite-500">
          The link may be mistyped, or the proposal was deleted. Ask the person who sent it for a new link.
        </p>
      </div>
    </div>
  );
}

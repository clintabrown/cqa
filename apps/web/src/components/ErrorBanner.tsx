export function ErrorBanner({ message }: { message: string }) {
  return (
    <section className="error-banner" role="alert">
      <h2>The quote could not be generated</h2>
      <p>{message}</p>
    </section>
  );
}

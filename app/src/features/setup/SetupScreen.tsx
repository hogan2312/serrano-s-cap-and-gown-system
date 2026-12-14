export function SetupScreen() {
  return (
    <main className="setup-screen">
      <section className="setup-card">
        <p className="eyebrow">Serrano’s Cap and Gown</p>
        <h1>Connect the application</h1>
        <p>
          The frontend is ready. Add your Supabase project URL and publishable
          key to a local <code>.env</code> file to connect it to the database.
        </p>
        <ol>
          <li>Create a Supabase project.</li>
          <li>
            Apply the initial migration in <code>supabase/migrations</code>.
          </li>
          <li>
            Copy <code>.env.example</code> to <code>.env</code> and enter the
            project values.
          </li>
        </ol>
        <p className="muted">
          No business data is stored in this browser until the project is
          connected.
        </p>
      </section>
    </main>
  );
}
